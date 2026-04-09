import { EventEmitter } from 'events'
import type { DeployedApp, AppActionResult, ContainerInfo } from '@shared/types'
import { COMPOSE_FILES, DOCKERFILE } from '@shared/constants'
import { shellEscape } from '../util/shell-escape'
import type { SSHService } from './ssh-service'
import type { GitService } from './git-service'
import type { HistoryService } from './history-service'
import type { LogService } from './log-service'
import type { ConfigManager } from './config-manager'

export class AppsService extends EventEmitter {
  constructor(
    private ssh: SSHService,
    private git: GitService,
    private history: HistoryService,
    private log: LogService,
    private configManager: ConfigManager
  ) {
    super()
  }

  private emitLog(message: string): void {
    this.emit('output', { message, timestamp: new Date().toISOString() })
  }

  private async ensureConnected(serverId: string): Promise<void> {
    if (!this.ssh.isConnected(serverId)) {
      this.emitLog('Reconnecting SSH...')
      const server = await this.configManager.getServer(serverId)
      if (!server) throw new Error('Server not found')
      const { SSHService } = await import('./ssh-service')
      const config = await SSHService.buildConnectionConfig(server, this.configManager)
      await this.ssh.connect(serverId, config)
    }
  }

  async listApps(serverId: string): Promise<DeployedApp[]> {
    const server = await this.configManager.getServer(serverId)
    if (!server) return []

    const apps = new Map<string, DeployedApp>()

    // 1. From deploy history
    const historyRecords = await this.history.list(serverId, 100)
    const successfulDeploys = new Map<string, typeof historyRecords[0]>()
    for (const record of historyRecords) {
      const repoName = record.repoUrl.split('/').pop()?.replace('.git', '') ?? ''
      if (record.status === 'success' && !successfulDeploys.has(repoName)) {
        successfulDeploys.set(repoName, record)
      }
    }

    for (const [name, record] of successfulDeploys) {
      const appPath = `${server.deployBasePath}/${name}`
      const exists = await this.ssh.exec(serverId, `test -d ${shellEscape(appPath)} && echo yes`)
      if (exists.stdout.trim() === 'yes') {
        apps.set(appPath, {
          name,
          path: appPath,
          serverId,
          serverName: server.name,
          serverHost: server.host,
          method: (record.deployMethod as DeployedApp['method']) ?? 'unknown',
          containers: [],
          lastDeploy: record,
          branch: record.branch,
          managedByTool: true
        })
      }
    }

    // 2. Auto-detect compose projects in deploy base path
    const scanResult = await this.ssh.exec(
      serverId,
      `ls -d ${shellEscape(server.deployBasePath)}/*/ 2>/dev/null || echo ""`
    )
    if (scanResult.code === 0 && scanResult.stdout.trim()) {
      const dirs = scanResult.stdout.trim().split('\n').filter(Boolean)
      for (const dir of dirs) {
        const cleanDir = dir.replace(/\/+$/, '')
        if (apps.has(cleanDir)) continue

        // Check for compose files or Dockerfile
        let method: DeployedApp['method'] = 'unknown'
        let composeFile: string | undefined

        for (const cf of COMPOSE_FILES) {
          const check = await this.ssh.exec(serverId, `test -f ${shellEscape(cleanDir)}/${cf} && echo found`)
          if (check.stdout.trim() === 'found') {
            method = 'docker-compose'
            composeFile = cf
            break
          }
        }

        if (method === 'unknown') {
          const dfCheck = await this.ssh.exec(serverId, `test -f ${shellEscape(cleanDir)}/${DOCKERFILE} && echo found`)
          if (dfCheck.stdout.trim() === 'found') {
            method = 'dockerfile'
          }
        }

        if (method === 'unknown') continue

        const name = cleanDir.split('/').pop() ?? cleanDir

        // Try to get git info
        let branch: string | undefined
        let currentCommit: string | undefined
        const isGitRepo = await this.ssh.exec(serverId, `test -d ${shellEscape(cleanDir)}/.git && echo yes`)
        if (isGitRepo.stdout.trim() === 'yes') {
          try {
            branch = (await this.git.getCurrentBranch(serverId, cleanDir)) || undefined
            currentCommit = (await this.git.getCurrentCommit(serverId, cleanDir)) || undefined
          } catch {
            // not a git repo or git not available
          }
        }

        apps.set(cleanDir, {
          name,
          path: cleanDir,
          serverId,
          serverName: server.name,
          serverHost: server.host,
          method,
          composeFile,
          containers: [],
          branch,
          currentCommit,
          managedByTool: false
        })
      }
    }

    // 3. Get git info for tool-managed apps
    for (const app of apps.values()) {
      if (app.managedByTool) {
        try {
          app.currentCommit = await this.git.getCurrentCommit(serverId, app.path)
          if (!app.branch) {
            app.branch = await this.git.getCurrentBranch(serverId, app.path)
          }
        } catch {
          // ignore
        }
      }
    }

    // 4. Get containers for each app
    const SEP = '|||'
    const psResult = await this.ssh.exec(
      serverId,
      `docker ps -a --format '{{.Names}}${SEP}{{.Image}}${SEP}{{.Status}}${SEP}{{.Ports}}${SEP}{{.State}}${SEP}{{.Labels}}'`
    )
    if (psResult.code === 0 && psResult.stdout.trim()) {
      const allContainers = psResult.stdout.trim().split('\n').map((line) => {
        const [name, image, status, ports, state, labels] = line.split(SEP)
        return { name, image, status, ports: ports || '', state, labels: labels || '' }
      })

      for (const app of apps.values()) {
        // Match containers by working_dir label (exact path match), then project name, then name prefix
        const appNameLower = app.name.toLowerCase().replace(/[^a-z0-9]/g, '')
        app.containers = allContainers
          .filter((c) => {
            if (c.name.startsWith('ix-')) return false

            // Best match: working directory label matches app path
            const workDirLabel = c.labels.match(/com\.docker\.compose\.project\.working_dir=([^,]+)/)
            if (workDirLabel) {
              const labelPath = workDirLabel[1].replace(/\/+$/, '').toLowerCase()
              const appPathLower = app.path.replace(/\/+$/, '').toLowerCase()
              if (labelPath === appPathLower) return true
            }

            // Fallback: compose project name contains the app name
            const projectLabel = c.labels.match(/com\.docker\.compose\.project=([^,]+)/)
            if (projectLabel) {
              const projectClean = projectLabel[1].toLowerCase().replace(/[^a-z0-9]/g, '')
              return projectClean.includes(appNameLower) || appNameLower.includes(projectClean)
            }

            // Last resort: container name starts with app name
            return c.name.toLowerCase().startsWith(appNameLower)
          })
          .map((c) => ({
            name: c.name,
            image: c.image,
            status: c.status,
            ports: c.ports,
            state: c.state
          }))
      }
    }

    return [...apps.values()].sort((a, b) => a.name.localeCompare(b.name))
  }

  private async streamExec(serverId: string, cmd: string, timeout = 600_000) {
    await this.ensureConnected(serverId)
    const onData = (data: string) => this.emitLog(data)
    return this.ssh.exec(serverId, cmd, { timeout, onStdout: onData, onStderr: onData })
  }

  async updateApp(serverId: string, appPath: string): Promise<AppActionResult> {
    const server = await this.configManager.getServer(serverId)
    if (!server) throw new Error('Server not found')

    let output = ''
    const log = (msg: string) => {
      output += msg + '\n'
      this.emitLog(msg)
    }

    try {
      log('=== Update to Latest ===')

      // Get current branch or default to master/main
      const branchResult = await this.ssh.exec(serverId, `cd ${shellEscape(appPath)} && git rev-parse --abbrev-ref HEAD`)
      let branch = branchResult.stdout.trim()
      if (branch === 'HEAD') {
        // Detached HEAD — try to find the default branch
        const remoteBranch = await this.ssh.exec(serverId, `cd ${shellEscape(appPath)} && git remote show origin 2>/dev/null | grep 'HEAD branch' | awk '{print $NF}'`)
        branch = remoteBranch.stdout.trim() || 'master'
        log(`Detached HEAD detected, switching to branch: ${branch}`)
        await this.streamExec(serverId, `cd ${shellEscape(appPath)} && git checkout ${shellEscape(branch)} 2>&1`, 30_000)
      }

      log('Pulling latest changes...')
      const pullResult = await this.streamExec(serverId, `cd ${shellEscape(appPath)} && git pull origin ${shellEscape(branch)} 2>&1`, 120_000)
      output += pullResult.stdout

      const composeCmd = await this.getComposeCmd(serverId)

      log('Building...')
      const buildResult = await this.streamExec(
        serverId,
        `cd ${shellEscape(appPath)} && BUILDKIT_PROGRESS=plain ${composeCmd} build 2>&1`
      )
      output += buildResult.stdout
      if (buildResult.code !== 0) {
        log('Build failed!')
        return { success: false, message: `Build failed (exit ${buildResult.code})`, logs: output }
      }

      log('Starting containers...')
      const upResult = await this.streamExec(
        serverId,
        `cd ${shellEscape(appPath)} && ${composeCmd} up -d --build 2>&1`,
        300_000
      )
      output += upResult.stdout
      if (upResult.code !== 0) {
        log('Start failed!')
        return { success: false, message: `Start failed (exit ${upResult.code})`, logs: output }
      }

      log('=== Update complete! ===')
      return { success: true, message: 'Updated to latest', logs: output }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err)
      log(`ERROR: ${msg}`)
      return { success: false, message: msg, logs: output }
    }
  }

  async freshDeploy(serverId: string, appPath: string): Promise<AppActionResult> {
    let output = ''
    const log = (msg: string) => {
      output += msg + '\n'
      this.emitLog(msg)
    }

    try {
      const composeCmd = await this.getComposeCmd(serverId)

      log('=== Fresh Deploy ===')
      log('Stopping containers and removing volumes...')
      const downResult = await this.streamExec(
        serverId,
        `cd ${shellEscape(appPath)} && ${composeCmd} down -v 2>&1`,
        60_000
      )
      output += downResult.stdout

      // Ensure we're on a branch, not detached HEAD
      const branchResult = await this.ssh.exec(serverId, `cd ${shellEscape(appPath)} && git rev-parse --abbrev-ref HEAD`)
      let branch = branchResult.stdout.trim()
      if (branch === 'HEAD') {
        const remoteBranch = await this.ssh.exec(serverId, `cd ${shellEscape(appPath)} && git remote show origin 2>/dev/null | grep 'HEAD branch' | awk '{print $NF}'`)
        branch = remoteBranch.stdout.trim() || 'master'
        log(`Detached HEAD detected, switching to branch: ${branch}`)
        await this.streamExec(serverId, `cd ${shellEscape(appPath)} && git checkout ${shellEscape(branch)} 2>&1`, 30_000)
      }

      log('Pulling latest changes...')
      const pullResult = await this.streamExec(
        serverId,
        `cd ${shellEscape(appPath)} && git pull origin ${shellEscape(branch)} 2>&1`,
        120_000
      )
      output += pullResult.stdout

      log('Building from scratch (no cache)...')
      const buildResult = await this.streamExec(
        serverId,
        `cd ${shellEscape(appPath)} && BUILDKIT_PROGRESS=plain ${composeCmd} build --no-cache 2>&1`
      )
      output += buildResult.stdout
      if (buildResult.code !== 0) {
        log('Build failed!')
        return { success: false, message: `Build failed (exit ${buildResult.code})`, logs: output }
      }

      log('Starting containers...')
      const upResult = await this.streamExec(
        serverId,
        `cd ${shellEscape(appPath)} && ${composeCmd} up -d --build 2>&1`,
        300_000
      )
      output += upResult.stdout
      if (upResult.code !== 0) {
        log('Start failed!')
        return { success: false, message: `Start failed (exit ${upResult.code})`, logs: output }
      }

      log('=== Fresh deploy complete! ===')
      return { success: true, message: 'Fresh deploy successful', logs: output }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err)
      log(`ERROR: ${msg}`)
      return { success: false, message: msg, logs: output }
    }
  }

  async rollbackApp(serverId: string, appPath: string, commit: string): Promise<AppActionResult> {
    let output = ''
    const log = (msg: string) => {
      output += msg + '\n'
      this.emitLog(msg)
    }

    try {
      const composeCmd = await this.getComposeCmd(serverId)

      log(`=== Rollback to ${commit.substring(0, 7)} ===`)
      await this.git.checkout(serverId, appPath, commit)
      log(`Checked out ${commit.substring(0, 7)}`)

      log('Building...')
      const buildResult = await this.streamExec(
        serverId,
        `cd ${shellEscape(appPath)} && BUILDKIT_PROGRESS=plain ${composeCmd} build 2>&1`
      )
      output += buildResult.stdout
      if (buildResult.code !== 0) {
        log('Build failed!')
        return { success: false, message: `Build failed (exit ${buildResult.code})`, logs: output }
      }

      log('Starting containers...')
      const upResult = await this.streamExec(
        serverId,
        `cd ${shellEscape(appPath)} && ${composeCmd} up -d --build 2>&1`,
        300_000
      )
      output += upResult.stdout

      log(`=== Rolled back to ${commit.substring(0, 7)} ===`)
      return { success: true, message: `Rolled back to ${commit.substring(0, 7)}`, logs: output }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err)
      log(`ERROR: ${msg}`)
      return { success: false, message: msg, logs: output }
    }
  }

  async stopAll(serverId: string, appPath: string): Promise<AppActionResult> {
    const composeCmd = await this.getComposeCmd(serverId)
    const result = await this.ssh.exec(
      serverId,
      `cd ${shellEscape(appPath)} && ${composeCmd} stop 2>&1`,
      { timeout: 60_000 }
    )
    return {
      success: result.code === 0,
      message: result.code === 0 ? 'All containers stopped' : `Failed: ${result.stdout}`,
      logs: result.stdout
    }
  }

  async startAll(serverId: string, appPath: string): Promise<AppActionResult> {
    const composeCmd = await this.getComposeCmd(serverId)
    const result = await this.ssh.exec(
      serverId,
      `cd ${shellEscape(appPath)} && ${composeCmd} start 2>&1`,
      { timeout: 60_000 }
    )
    return {
      success: result.code === 0,
      message: result.code === 0 ? 'All containers started' : `Failed: ${result.stdout}`,
      logs: result.stdout
    }
  }

  async getAppLogs(serverId: string, appPath: string, lines = 100): Promise<string> {
    const composeCmd = await this.getComposeCmd(serverId)
    const result = await this.ssh.exec(
      serverId,
      `cd ${shellEscape(appPath)} && ${composeCmd} logs --tail ${lines} 2>&1`,
      { timeout: 30_000 }
    )
    return result.stdout
  }

  private async getComposeCmd(serverId: string): Promise<string> {
    const v2 = await this.ssh.exec(serverId, 'docker compose version 2>/dev/null')
    return v2.code === 0 ? 'docker compose' : 'docker-compose'
  }
}
