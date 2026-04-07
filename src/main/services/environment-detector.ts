import type { ServerType, DeployMethod } from '@shared/types'
import { COMPOSE_FILES, DOCKERFILE } from '@shared/constants'
import type { SSHService } from './ssh-service'
import type { LogService } from './log-service'

export interface EnvironmentReport {
  serverType: ServerType
  docker: { available: boolean; version?: string }
  dockerCompose: { available: boolean; version?: string }
  git: { available: boolean; version?: string }
  diskSpace?: { path: string; available: string; used: string; percent: string }
}

export interface DeployMethodDetection {
  method: DeployMethod
  composeFile?: string
  dockerfile?: string
}

export class EnvironmentDetector {
  constructor(
    private ssh: SSHService,
    private log: LogService
  ) {}

  async detectServerType(serverId: string): Promise<ServerType> {
    // Try midclt (TrueNAS SCALE specific)
    const midcltResult = await this.ssh.exec(serverId, 'midclt call system.product_type 2>/dev/null')
    if (midcltResult.code === 0) {
      const output = midcltResult.stdout.trim().replace(/"/g, '')
      if (output === 'SCALE' || output === 'SCALE_ENTERPRISE') {
        this.log.info('EnvironmentDetector', `Detected TrueNAS SCALE via midclt`, { serverId })
        return 'SCALE'
      }
    }

    // Fallback: check uname
    const unameResult = await this.ssh.exec(serverId, 'uname -s')
    if (unameResult.code === 0) {
      const kernel = unameResult.stdout.trim()
      if (kernel === 'Linux') {
        this.log.info('EnvironmentDetector', `Detected Linux kernel, assuming SCALE`, { serverId })
        return 'SCALE'
      }
      if (kernel === 'FreeBSD') {
        this.log.warn('EnvironmentDetector', `Detected FreeBSD kernel — TrueNAS CORE`, { serverId })
        return 'CORE'
      }
    }

    this.log.warn('EnvironmentDetector', `Could not detect server type, defaulting to SCALE`, {
      serverId
    })
    return 'SCALE'
  }

  async checkDocker(serverId: string): Promise<{ available: boolean; version?: string }> {
    const result = await this.ssh.exec(serverId, 'docker --version 2>/dev/null')
    if (result.code === 0 && result.stdout.includes('Docker')) {
      const version = result.stdout.trim()
      return { available: true, version }
    }
    return { available: false }
  }

  async checkDockerCompose(serverId: string): Promise<{ available: boolean; version?: string }> {
    // Try v2 first (docker compose), then v1 (docker-compose)
    const v2 = await this.ssh.exec(serverId, 'docker compose version 2>/dev/null')
    if (v2.code === 0 && v2.stdout.includes('Docker Compose')) {
      return { available: true, version: v2.stdout.trim() }
    }

    const v1 = await this.ssh.exec(serverId, 'docker-compose --version 2>/dev/null')
    if (v1.code === 0) {
      return { available: true, version: v1.stdout.trim() }
    }

    return { available: false }
  }

  async checkGit(serverId: string): Promise<{ available: boolean; version?: string }> {
    const result = await this.ssh.exec(serverId, 'git --version 2>/dev/null')
    if (result.code === 0 && result.stdout.includes('git version')) {
      return { available: true, version: result.stdout.trim() }
    }
    return { available: false }
  }

  async getEnvironmentReport(serverId: string): Promise<EnvironmentReport> {
    const [serverType, docker, dockerCompose, git] = await Promise.all([
      this.detectServerType(serverId),
      this.checkDocker(serverId),
      this.checkDockerCompose(serverId),
      this.checkGit(serverId)
    ])

    let diskSpace: EnvironmentReport['diskSpace']
    const dfResult = await this.ssh.exec(
      serverId,
      "df -h /mnt 2>/dev/null | tail -1 | awk '{print $2,$3,$4,$5}'"
    )
    if (dfResult.code === 0 && dfResult.stdout.trim()) {
      const parts = dfResult.stdout.trim().split(/\s+/)
      if (parts.length >= 4) {
        diskSpace = {
          path: '/mnt',
          available: parts[2],
          used: parts[1],
          percent: parts[3]
        }
      }
    }

    return { serverType, docker, dockerCompose, git, diskSpace }
  }

  async detectDeployMethod(
    serverId: string,
    repoPath: string,
    subDirectory?: string
  ): Promise<DeployMethodDetection> {
    const workDir = subDirectory ? `${repoPath}/${subDirectory}` : repoPath

    // Check for compose files
    for (const file of COMPOSE_FILES) {
      const result = await this.ssh.exec(serverId, `test -f ${workDir}/${file} && echo found`)
      if (result.code === 0 && result.stdout.trim() === 'found') {
        this.log.info('EnvironmentDetector', `Found compose file: ${file}`, { serverId })
        return { method: 'docker-compose', composeFile: file }
      }
    }

    // Check for Dockerfile
    const dockerfileResult = await this.ssh.exec(
      serverId,
      `test -f ${workDir}/${DOCKERFILE} && echo found`
    )
    if (dockerfileResult.code === 0 && dockerfileResult.stdout.trim() === 'found') {
      this.log.info('EnvironmentDetector', `Found Dockerfile`, { serverId })
      return { method: 'dockerfile', dockerfile: DOCKERFILE }
    }

    this.log.warn('EnvironmentDetector', `No docker-compose or Dockerfile found in ${workDir}`, {
      serverId
    })
    return { method: 'unknown' }
  }
}
