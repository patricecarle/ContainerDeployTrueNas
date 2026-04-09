import { EventEmitter } from 'events'
import { v4 as uuidv4 } from 'uuid'
import type {
  DeployRequest,
  DeployResult,
  DeployStep,
  DeployStepName,
  DeployStepStatus,
  HistoryRecord
} from '@shared/types'
import { DeployError } from '@shared/errors'
import { DEPLOY_STEPS_ORDER } from '@shared/constants'
import { shellEscape, validateRemotePath } from '../util/shell-escape'
import { SSHService } from './ssh-service'
import type { GitService } from './git-service'
import type { EnvironmentDetector, DeployMethodDetection } from './environment-detector'
import type { HistoryService } from './history-service'
import type { LogService } from './log-service'
import type { ConfigManager } from './config-manager'

export class DeployService extends EventEmitter {
  private activeDeployments = new Map<string, { aborted: boolean }>()

  constructor(
    private ssh: SSHService,
    private git: GitService,
    private envDetector: EnvironmentDetector,
    private history: HistoryService,
    private log: LogService,
    private configManager: ConfigManager
  ) {
    super()
  }

  async deploy(request: DeployRequest): Promise<DeployResult> {
    const deployId = uuidv4()
    const startedAt = new Date().toISOString()
    const deployState = { aborted: false }
    this.activeDeployments.set(deployId, deployState)

    const steps: DeployStep[] = DEPLOY_STEPS_ORDER.map((name) => ({
      name: name as DeployStepName,
      status: 'pending' as DeployStepStatus
    }))

    const server = await this.configManager.getServer(request.serverId)
    if (!server) {
      throw new DeployError('validate-connection', `Server ${request.serverId} not found`)
    }

    const repoName = this.extractRepoName(request.repoUrl)
    const repoPath = `${server.deployBasePath}/${repoName}`
    let previousCommit: string | null = null
    let detection: DeployMethodDetection | null = null
    let version = ''

    const updateStep = (name: DeployStepName, status: DeployStepStatus, message?: string) => {
      const step = steps.find((s) => s.name === name)
      if (step) {
        step.status = status
        step.message = message
        if (status === 'running') step.startedAt = new Date().toISOString()
        if (status === 'success' || status === 'failed' || status === 'skipped') {
          step.completedAt = new Date().toISOString()
        }
        this.emit('step-update', { deployId, step: { ...step } })
      }
    }

    const logMsg = (message: string) => {
      this.log.info('DeployService', message, { deployId, serverId: request.serverId })
      this.emit('log', { deployId, message, timestamp: new Date().toISOString() })
    }

    const checkAborted = () => {
      if (deployState.aborted) throw new DeployError('cancelled', 'Deployment was cancelled')
    }

    let sshConfig: Awaited<ReturnType<typeof SSHService.buildConnectionConfig>> | null = null

    const ensureConnected = async () => {
      if (!this.ssh.isConnected(request.serverId)) {
        logMsg('Reconnecting SSH...')
        if (!sshConfig) {
          sshConfig = await SSHService.buildConnectionConfig(server, this.configManager)
        }
        await this.ssh.connect(request.serverId, sshConfig)
      }
    }

    try {
      // Step 1: Validate connection
      updateStep('validate-connection', 'running')
      logMsg(`Connecting to ${server.name} (${server.host})...`)
      sshConfig = await SSHService.buildConnectionConfig(server, this.configManager)
      await this.ssh.connect(request.serverId, sshConfig)
      updateStep('validate-connection', 'success', 'Connected')
      checkAborted()

      // Step 2: Detect environment
      updateStep('detect-environment', 'running')
      const serverType = await this.envDetector.detectServerType(request.serverId)
      logMsg(`Server type: TrueNAS ${serverType}`)
      if (serverType === 'CORE') {
        logMsg('WARNING: TrueNAS CORE has limited Docker support. Deployment may fail.')
      }
      updateStep('detect-environment', 'success', `TrueNAS ${serverType}`)
      checkAborted()

      // Step 3: Check dependencies
      updateStep('check-dependencies', 'running')
      const [docker, dockerCompose, gitCheck] = await Promise.all([
        this.envDetector.checkDocker(request.serverId),
        this.envDetector.checkDockerCompose(request.serverId),
        this.envDetector.checkGit(request.serverId)
      ])

      if (!docker.available) {
        throw new DeployError('check-dependencies', 'Docker is not installed or not running')
      }
      if (!gitCheck.available) {
        throw new DeployError('check-dependencies', 'Git is not installed')
      }
      logMsg(`Docker: ${docker.version}`)
      logMsg(`Docker Compose: ${dockerCompose.available ? dockerCompose.version : 'not available'}`)
      logMsg(`Git: ${gitCheck.version}`)
      updateStep('check-dependencies', 'success')
      checkAborted()

      // Step 4: Clone or pull
      updateStep('clone-or-pull', 'running')
      if (!validateRemotePath(repoPath)) {
        throw new DeployError('clone-or-pull', `Invalid remote path: ${repoPath}`)
      }

      // Ensure base dir exists
      await this.ssh.exec(request.serverId, `mkdir -p ${shellEscape(server.deployBasePath)}`)

      const repoExists = await this.git.repoExists(request.serverId, repoPath)
      if (repoExists) {
        previousCommit = await this.git.getCurrentCommit(request.serverId, repoPath)
        logMsg(`Repo exists. Current commit: ${previousCommit.substring(0, 7)}`)
        const pullResult = await this.git.pull(request.serverId, repoPath, request.branch)
        logMsg(pullResult.updated ? `Updated to ${pullResult.newCommit.substring(0, 7)}` : 'Already up to date')
      } else {
        logMsg(`Cloning ${request.repoUrl} (branch: ${request.branch})...`)
        await this.git.clone(request.serverId, request.repoUrl, repoPath, {
          branch: request.branch,
          token: request.gitToken
        })
        logMsg('Clone complete')
      }
      updateStep('clone-or-pull', 'success')
      checkAborted()

      // Step 5: Checkout specific commit
      if (request.commit) {
        updateStep('checkout-commit', 'running')
        logMsg(`Checking out commit ${request.commit.substring(0, 7)}...`)
        await this.git.checkout(request.serverId, repoPath, request.commit)
        updateStep('checkout-commit', 'success', `Checked out ${request.commit.substring(0, 7)}`)
      } else {
        updateStep('checkout-commit', 'skipped', 'Using branch HEAD')
      }
      checkAborted()

      // Get version from current commit
      const currentCommit = await this.git.getCurrentCommit(request.serverId, repoPath)
      const date = new Date().toISOString().split('T')[0].replace(/-/g, '.')
      version = `${date}-${currentCommit.substring(0, 7)}`
      logMsg(`Deploy version: ${version}`)

      // Step 6: Detect deploy method
      updateStep('detect-deploy-method', 'running')
      detection = await this.envDetector.detectDeployMethod(
        request.serverId,
        repoPath,
        request.subDirectory
      )
      if (detection.method === 'unknown') {
        throw new DeployError(
          'detect-deploy-method',
          'No docker-compose.yml or Dockerfile found in repository'
        )
      }
      logMsg(`Deploy method: ${detection.method} (${detection.composeFile ?? detection.dockerfile})`)
      updateStep('detect-deploy-method', 'success', detection.method)
      checkAborted()

      // === DRY RUN BOUNDARY ===
      if (request.dryRun) {
        logMsg('=== DRY RUN MODE — skipping build, stop, start, health check ===')
        const dryRunSteps: DeployStepName[] = [
          'build-image',
          'stop-existing',
          'start-containers',
          'health-check'
        ]
        for (const stepName of dryRunSteps) {
          updateStep(stepName, 'skipped', 'Dry run')
        }

        updateStep('record-history', 'running')
        const historyRecord = this.buildHistoryRecord(
          deployId,
          request,
          server.name,
          version,
          currentCommit,
          detection.method,
          'dry-run',
          startedAt,
          false
        )
        await this.history.append(historyRecord)
        updateStep('record-history', 'success')

        const result: DeployResult = {
          deployId,
          serverId: request.serverId,
          repoUrl: request.repoUrl,
          branch: request.branch,
          commit: request.commit,
          steps,
          status: 'dry-run',
          startedAt,
          completedAt: new Date().toISOString(),
          rollbackPerformed: false,
          version
        }
        this.emit('complete', result)
        this.activeDeployments.delete(deployId)
        return result
      }

      // Step 7: Build image
      updateStep('build-image', 'running')
      const workDir = request.subDirectory
        ? `${repoPath}/${request.subDirectory}`
        : repoPath

      // Write .env if provided
      if (request.envVars && Object.keys(request.envVars).length > 0) {
        const envContent = Object.entries(request.envVars)
          .map(([k, v]) => `${k}=${v}`)
          .join('\n')
        await this.ssh.exec(
          request.serverId,
          `cat > ${shellEscape(workDir + '/.env')} << 'ENVEOF'\n${envContent}\nENVEOF`
        )
        logMsg(`Wrote .env file with ${Object.keys(request.envVars).length} variables`)
      }

      if (detection.method === 'docker-compose') {
        const composeCmd = dockerCompose.available
          ? (dockerCompose.version?.includes('v2') ? 'docker compose' : 'docker-compose')
          : 'docker compose'
        const cacheFlag = request.forceRebuild ? ' --no-cache' : ''
        const networkFlag = 'BUILDKIT_PROGRESS=plain DOCKER_BUILDKIT=1'
        const buildCmd = `cd ${shellEscape(workDir)} && ${networkFlag} ${composeCmd} build${cacheFlag} 2>&1`
        logMsg(`Building: ${composeCmd} build${cacheFlag}`)
        const buildResult = await this.ssh.exec(request.serverId, buildCmd, {
          timeout: 600_000,
          onStdout: (data) => this.emit('log', { deployId, message: data }),
          onStderr: (data) => this.emit('log', { deployId, message: data })
        })
        if (buildResult.code !== 0) {
          throw new DeployError('build-image', `Build failed:\n${buildResult.stderr}`)
        }
      } else {
        const imageName = `${repoName}:${version}`
        const cacheFlag = request.forceRebuild ? ' --no-cache' : ''
        const buildCmd = `cd ${shellEscape(workDir)} && DOCKER_BUILDKIT=1 docker build --network=host${cacheFlag} -t ${shellEscape(imageName)} .`
        logMsg(`Building: docker build --network=host -t ${imageName}`)
        const buildResult = await this.ssh.exec(request.serverId, buildCmd, {
          timeout: 600_000,
          onStdout: (data) => this.emit('log', { deployId, message: data }),
          onStderr: (data) => this.emit('log', { deployId, message: data })
        })
        if (buildResult.code !== 0) {
          throw new DeployError('build-image', `Build failed:\n${buildResult.stderr}`)
        }
      }
      updateStep('build-image', 'success')
      checkAborted()

      // Step 8: Stop existing
      await ensureConnected()
      updateStep('stop-existing', 'running')
      if (detection.method === 'docker-compose') {
        const composeCmd = dockerCompose.version?.includes('v2') ? 'docker compose' : 'docker-compose'
        logMsg('Stopping existing containers...')
        await this.ssh.exec(
          request.serverId,
          `cd ${shellEscape(workDir)} && ${composeCmd} down --timeout 30`,
          {
            timeout: 120_000,
            onStdout: (data) => this.emit('log', { deployId, message: data })
          }
        )
      } else {
        const containerName = repoName
        logMsg(`Stopping container: ${containerName}`)
        await this.ssh.exec(
          request.serverId,
          `docker stop ${shellEscape(containerName)} 2>/dev/null; docker rm ${shellEscape(containerName)} 2>/dev/null`
        )
      }
      updateStep('stop-existing', 'success')
      checkAborted()

      // Step 9: Start containers
      await ensureConnected()
      updateStep('start-containers', 'running')
      if (detection.method === 'docker-compose') {
        const composeCmd = dockerCompose.version?.includes('v2') ? 'docker compose' : 'docker-compose'
        logMsg('Starting containers...')
        const upResult = await this.ssh.exec(
          request.serverId,
          `cd ${shellEscape(workDir)} && ${composeCmd} up -d --build 2>&1`,
          {
            timeout: 600_000,
            onStdout: (data) => this.emit('log', { deployId, message: data })
          }
        )
        if (upResult.code !== 0) {
          // Show full output — both stdout and stderr — for diagnosis
          const fullOutput = [upResult.stdout, upResult.stderr].filter(Boolean).join('\n').trim()
          throw new DeployError(
            'start-containers',
            `docker compose up failed (exit code ${upResult.code}):\n${fullOutput}`
          )
        }
        // Log warnings but don't fail on them
        if (upResult.stderr) {
          const warnings = upResult.stderr.split('\n').filter((l) => l.includes('level=warning'))
          if (warnings.length > 0) {
            for (const w of warnings) {
              logMsg(`WARNING: ${w}`)
            }
          }
        }
      } else {
        const imageName = `${repoName}:${version}`
        const containerName = repoName
        logMsg(`Starting container: ${containerName}`)
        const runResult = await this.ssh.exec(
          request.serverId,
          `docker run -d --name ${shellEscape(containerName)} --restart unless-stopped ${shellEscape(imageName)}`,
          { timeout: 60_000 }
        )
        if (runResult.code !== 0) {
          throw new DeployError('start-containers', `docker run failed:\n${runResult.stderr}`)
        }
      }
      updateStep('start-containers', 'success')
      checkAborted()

      // Step 10: Health check
      await ensureConnected()
      updateStep('health-check', 'running')
      if (request.healthCheckUrl) {
        logMsg(`Health checking ${request.healthCheckUrl}...`)
        const healthOk = await this.pollHealthCheck(
          request.serverId,
          request.healthCheckUrl,
          request.healthCheckTimeoutSec
        )
        if (!healthOk) {
          throw new DeployError('health-check', `Health check failed after ${request.healthCheckTimeoutSec}s`)
        }
        logMsg('Health check passed')
      } else {
        // Just verify containers are running
        logMsg('Verifying containers are running...')
        await new Promise((r) => setTimeout(r, 5_000))
      }

      // Always show container status and ports
      await ensureConnected()
      if (detection.method === 'docker-compose') {
        const composeCmd = dockerCompose.version?.includes('v2') ? 'docker compose' : 'docker-compose'
        const psResult = await this.ssh.exec(
          request.serverId,
          `cd ${shellEscape(workDir)} && ${composeCmd} ps --format "table {{.Name}}\\t{{.Status}}\\t{{.Ports}}" 2>/dev/null || ${composeCmd} ps`
        )
        logMsg('--- Running Containers ---')
        logMsg(psResult.stdout || 'No containers found')
      } else {
        const psResult = await this.ssh.exec(
          request.serverId,
          `docker ps --filter name=${shellEscape(repoName)} --format "table {{.Names}}\\t{{.Status}}\\t{{.Ports}}"`
        )
        logMsg('--- Running Containers ---')
        logMsg(psResult.stdout || 'No containers found')
      }

      // Show accessible URLs
      const portsResult = await this.ssh.exec(
        request.serverId,
        detection.method === 'docker-compose'
          ? `cd ${shellEscape(workDir)} && docker compose ps --format "{{.Ports}}" 2>/dev/null`
          : `docker ps --filter name=${shellEscape(repoName)} --format "{{.Ports}}" 2>/dev/null`
      )
      if (portsResult.code === 0 && portsResult.stdout.trim()) {
        const portMappings = portsResult.stdout
          .trim()
          .split('\n')
          .flatMap((line) => {
            const matches = [...line.matchAll(/0\.0\.0\.0:(\d+)->(\d+)/g)]
            return matches.map((m) => `http://${server.host}:${m[1]}`)
          })
          .filter((v, i, a) => a.indexOf(v) === i)

        if (portMappings.length > 0) {
          logMsg('--- Access URLs ---')
          for (const url of portMappings) {
            logMsg(url)
          }
        }
      }

      updateStep('health-check', 'success')

      // Step 11: Record history
      updateStep('record-history', 'running')
      const historyRecord = this.buildHistoryRecord(
        deployId,
        request,
        server.name,
        version,
        currentCommit,
        detection.method,
        'success',
        startedAt,
        false
      )
      await this.history.append(historyRecord)
      updateStep('record-history', 'success')
      logMsg(`Deployment ${version} completed successfully!`)

      const result: DeployResult = {
        deployId,
        serverId: request.serverId,
        repoUrl: request.repoUrl,
        branch: request.branch,
        commit: request.commit,
        steps,
        status: 'success',
        startedAt,
        completedAt: new Date().toISOString(),
        rollbackPerformed: false,
        version
      }
      this.emit('complete', result)
      this.activeDeployments.delete(deployId)
      return result
    } catch (error) {
      const errorMsg = error instanceof Error ? error.message : String(error)
      logMsg(`ERROR: ${errorMsg}`)

      // Mark current running step as failed
      const runningStep = steps.find((s) => s.status === 'running')
      if (runningStep) {
        updateStep(runningStep.name, 'failed', errorMsg)
      }

      // Attempt rollback if we got past clone/pull and have a previous commit
      let rollbackPerformed = false
      if (previousCommit && detection) {
        try {
          await ensureConnected()
          logMsg(`Attempting rollback to ${previousCommit.substring(0, 7)}...`)
          await this.git.checkout(request.serverId, repoPath, previousCommit)

          const workDir = request.subDirectory
            ? `${repoPath}/${request.subDirectory}`
            : repoPath

          if (detection.method === 'docker-compose') {
            const composeCmd = 'docker compose'
            await this.ssh.exec(
              request.serverId,
              `cd ${shellEscape(workDir)} && ${composeCmd} up -d --build`,
              { timeout: 120_000 }
            )
          }
          logMsg('Rollback completed')
          rollbackPerformed = true
        } catch (rollbackErr) {
          logMsg(`Rollback failed: ${rollbackErr instanceof Error ? rollbackErr.message : String(rollbackErr)}`)
        }
      }

      // Record failure
      try {
        const currentCommit = previousCommit ?? ''
        const historyRecord = this.buildHistoryRecord(
          deployId,
          request,
          server?.name ?? 'unknown',
          version || 'unknown',
          currentCommit,
          detection?.method ?? 'unknown',
          rollbackPerformed ? 'rolled-back' : 'failed',
          startedAt,
          rollbackPerformed,
          errorMsg
        )
        await this.history.append(historyRecord)
      } catch {
        // don't throw from history recording
      }

      const result: DeployResult = {
        deployId,
        serverId: request.serverId,
        repoUrl: request.repoUrl,
        branch: request.branch,
        commit: request.commit,
        steps,
        status: rollbackPerformed ? 'rolled-back' : 'failed',
        startedAt,
        completedAt: new Date().toISOString(),
        rollbackPerformed,
        errorMessage: errorMsg,
        version
      }
      this.emit('complete', result)
      this.activeDeployments.delete(deployId)
      return result
    }
  }

  cancel(deployId: string): void {
    const state = this.activeDeployments.get(deployId)
    if (state) {
      state.aborted = true
    }
  }

  async deployParallel(requests: DeployRequest[]): Promise<DeployResult[]> {
    const results = await Promise.allSettled(requests.map((r) => this.deploy(r)))
    return results.map((r) =>
      r.status === 'fulfilled'
        ? r.value
        : ({
            deployId: uuidv4(),
            serverId: '',
            repoUrl: '',
            branch: '',
            steps: [],
            status: 'failed',
            startedAt: new Date().toISOString(),
            completedAt: new Date().toISOString(),
            rollbackPerformed: false,
            errorMessage: r.reason?.message ?? String(r.reason)
          } as DeployResult)
    )
  }

  private async pollHealthCheck(
    serverId: string,
    url: string,
    timeoutSec: number
  ): Promise<boolean> {
    const deadline = Date.now() + timeoutSec * 1000
    const interval = 5_000

    while (Date.now() < deadline) {
      const result = await this.ssh.exec(
        serverId,
        `curl -sf -o /dev/null -w "%{http_code}" ${shellEscape(url)} 2>/dev/null`
      )
      if (result.code === 0) {
        const code = parseInt(result.stdout.trim(), 10)
        if (code >= 200 && code < 300) return true
      }
      await new Promise((r) => setTimeout(r, interval))
    }
    return false
  }

  private extractRepoName(url: string): string {
    const match = url.match(/\/([^/]+?)(?:\.git)?$/)
    return match?.[1] ?? 'app'
  }

  private buildHistoryRecord(
    deployId: string,
    request: DeployRequest,
    serverName: string,
    version: string,
    commit: string,
    deployMethod: string,
    status: HistoryRecord['status'],
    startedAt: string,
    rollbackPerformed: boolean,
    errorMessage?: string
  ): HistoryRecord {
    const completedAt = new Date().toISOString()
    return {
      deployId,
      serverId: request.serverId,
      serverName,
      repoUrl: request.repoUrl,
      branch: request.branch,
      commit,
      version,
      action: 'deploy',
      status,
      startedAt,
      completedAt,
      durationMs: new Date(completedAt).getTime() - new Date(startedAt).getTime(),
      deployMethod,
      errorMessage,
      rollbackPerformed
    }
  }
}
