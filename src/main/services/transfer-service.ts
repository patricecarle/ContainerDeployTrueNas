import { EventEmitter } from 'events'
import { join } from 'path'
import { tmpdir } from 'os'
import { existsSync, mkdirSync, unlinkSync, statSync } from 'fs'
import type { TransferRequest, TransferResult, TransferProgress, RemoteFileEntry } from '@shared/types'
import { shellEscape } from '../util/shell-escape'
import { SSHService } from './ssh-service'
import type { ConfigManager } from './config-manager'
import type { LogService } from './log-service'

export class TransferService extends EventEmitter {
  private cancelled = false

  constructor(
    private ssh: SSHService,
    private configManager: ConfigManager,
    private log: LogService
  ) {
    super()
  }

  private emitProgress(progress: TransferProgress): void {
    this.emit('progress', progress)
  }

  private async ensureConnected(serverId: string): Promise<void> {
    if (!this.ssh.isConnected(serverId)) {
      const server = await this.configManager.getServer(serverId)
      if (!server) throw new Error(`Server ${serverId} not found`)
      const config = await SSHService.buildConnectionConfig(server, this.configManager)
      await this.ssh.connect(serverId, config)
    }
  }

  async browse(serverId: string, path: string): Promise<RemoteFileEntry[]> {
    await this.ensureConnected(serverId)

    const result = await this.ssh.exec(
      serverId,
      `ls -la --time-style=long-iso ${shellEscape(path)} 2>/dev/null | tail -n +2`,
      { timeout: 10_000 }
    )

    if (result.code !== 0) return []

    const entries: RemoteFileEntry[] = []
    for (const line of result.stdout.trim().split('\n')) {
      if (!line.trim()) continue
      // drwxr-xr-x 2 user group 4096 2026-04-07 10:00 dirname
      const parts = line.split(/\s+/)
      if (parts.length < 8) continue

      const permissions = parts[0]
      const size = parts[4]
      const date = parts[5]
      const time = parts[6]
      const name = parts.slice(7).join(' ')

      if (name === '.' || name === '..') continue

      const isDirectory = permissions.startsWith('d')
      const fullPath = path.endsWith('/') ? `${path}${name}` : `${path}/${name}`

      entries.push({
        name,
        path: fullPath,
        isDirectory,
        size: this.formatSize(parseInt(size, 10) || 0),
        modified: `${date} ${time}`,
        permissions
      })
    }

    // Sort: directories first, then alphabetically
    return entries.sort((a, b) => {
      if (a.isDirectory !== b.isDirectory) return a.isDirectory ? -1 : 1
      return a.name.localeCompare(b.name)
    })
  }

  async transfer(request: TransferRequest): Promise<TransferResult> {
    this.cancelled = false
    const startTime = Date.now()

    const sourceServer = await this.configManager.getServer(request.sourceServerId)
    const targetServer = await this.configManager.getServer(request.targetServerId)
    if (!sourceServer || !targetServer) throw new Error('Server not found')

    try {
      await this.ensureConnected(request.sourceServerId)
      await this.ensureConnected(request.targetServerId)

      if (request.useTar) {
        return await this.transferViaTar(request, sourceServer.name, targetServer.name, startTime)
      } else {
        return await this.transferViaLocal(request, sourceServer.name, targetServer.name, startTime)
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err)
      this.emitProgress({ status: 'failed', message: msg })
      return {
        success: false,
        message: msg,
        sourcePath: request.sourcePath,
        targetPath: request.targetPath,
        duration: Date.now() - startTime
      }
    }
  }

  /**
   * Transfer via local machine as intermediary:
   * source server → SFTP download → local temp → SFTP upload → target server
   */
  private async transferViaLocal(
    request: TransferRequest,
    sourceName: string,
    targetName: string,
    startTime: number
  ): Promise<TransferResult> {
    const tempDir = join(tmpdir(), 'truenas-deploy-transfer')
    if (!existsSync(tempDir)) mkdirSync(tempDir, { recursive: true })

    // Check if source is a directory
    const isDir = await this.isRemoteDirectory(request.sourceServerId, request.sourcePath)
    const fileName = request.sourcePath.split('/').pop() ?? 'transfer'

    if (isDir) {
      // Tar the directory on source, download, upload, extract on target
      return this.transferViaTar(request, sourceName, targetName, startTime)
    }

    // Single file transfer
    const localTempFile = join(tempDir, fileName)

    try {
      // Download from source
      this.emitProgress({
        status: 'transferring',
        message: `Downloading from ${sourceName}: ${request.sourcePath}`
      })

      await this.ensureConnected(request.sourceServerId)
      await this.ssh.uploadFile(request.sourceServerId, '', '') // just to verify connection
        .catch(() => {}) // ignore

      const sourceEntry = this.ssh as any
      const sourceClient = sourceEntry.connections?.get(request.sourceServerId)?.client
      if (!sourceClient) throw new Error('Source SSH connection lost')

      await new Promise<void>((resolve, reject) => {
        sourceClient.sftp((err: Error | null, sftp: any) => {
          if (err) return reject(err)
          sftp.fastGet(request.sourcePath, localTempFile, (err: Error | null) => {
            sftp.end()
            if (err) reject(err)
            else resolve()
          })
        })
      })

      if (this.cancelled) throw new Error('Transfer cancelled')

      const fileSize = statSync(localTempFile).size

      // Upload to target
      this.emitProgress({
        status: 'transferring',
        message: `Uploading to ${targetName}: ${request.targetPath}`,
        totalSize: this.formatSize(fileSize)
      })

      await this.ensureConnected(request.targetServerId)

      // Ensure target directory exists
      const targetDir = request.targetPath.substring(0, request.targetPath.lastIndexOf('/'))
      await this.ssh.exec(request.targetServerId, `mkdir -p ${shellEscape(targetDir)}`)

      await this.ssh.uploadFile(request.targetServerId, localTempFile, request.targetPath)

      this.emitProgress({
        status: 'complete',
        message: `Transfer complete: ${this.formatSize(fileSize)}`,
        totalSize: this.formatSize(fileSize)
      })

      return {
        success: true,
        message: `Transferred ${fileName} (${this.formatSize(fileSize)})`,
        sourcePath: request.sourcePath,
        targetPath: request.targetPath,
        duration: Date.now() - startTime,
        size: this.formatSize(fileSize)
      }
    } finally {
      // Cleanup temp file
      try { if (existsSync(localTempFile)) unlinkSync(localTempFile) } catch {}
    }
  }

  /**
   * Transfer via tar: compress on source, download, upload, extract on target.
   * Best for directories and large datasets.
   */
  private async transferViaTar(
    request: TransferRequest,
    sourceName: string,
    targetName: string,
    startTime: number
  ): Promise<TransferResult> {
    const tempDir = join(tmpdir(), 'truenas-deploy-transfer')
    if (!existsSync(tempDir)) mkdirSync(tempDir, { recursive: true })

    const archiveName = `transfer-${Date.now()}.tar.gz`
    const remoteSourceArchive = `/tmp/${archiveName}`
    const remoteTargetArchive = `/tmp/${archiveName}`
    const localArchive = join(tempDir, archiveName)

    try {
      // Step 1: Compress on source
      this.emitProgress({
        status: 'compressing',
        message: `Compressing on ${sourceName}: ${request.sourcePath}`
      })

      await this.ensureConnected(request.sourceServerId)

      const parentDir = request.sourcePath.substring(0, request.sourcePath.lastIndexOf('/'))
      const baseName = request.sourcePath.split('/').pop() ?? ''

      const tarResult = await this.ssh.exec(
        request.sourceServerId,
        `cd ${shellEscape(parentDir)} && tar czf ${shellEscape(remoteSourceArchive)} ${shellEscape(baseName)} 2>&1`,
        {
          timeout: 600_000,
          onStdout: (data) => this.emitProgress({ status: 'compressing', message: data.trim() })
        }
      )

      if (tarResult.code !== 0) {
        throw new Error(`Compression failed: ${tarResult.stdout || tarResult.stderr}`)
      }

      if (this.cancelled) throw new Error('Transfer cancelled')

      // Get archive size
      const sizeResult = await this.ssh.exec(
        request.sourceServerId,
        `stat -c '%s' ${shellEscape(remoteSourceArchive)} 2>/dev/null || stat -f '%z' ${shellEscape(remoteSourceArchive)}`
      )
      const archiveSize = parseInt(sizeResult.stdout.trim(), 10) || 0

      // Step 2: Download archive from source
      this.emitProgress({
        status: 'transferring',
        message: `Downloading archive from ${sourceName} (${this.formatSize(archiveSize)})`,
        totalSize: this.formatSize(archiveSize)
      })

      const sourceClient = (this.ssh as any).connections?.get(request.sourceServerId)?.client
      if (!sourceClient) throw new Error('Source SSH connection lost')

      await new Promise<void>((resolve, reject) => {
        sourceClient.sftp((err: Error | null, sftp: any) => {
          if (err) return reject(err)
          sftp.fastGet(remoteSourceArchive, localArchive, (err: Error | null) => {
            sftp.end()
            if (err) reject(err)
            else resolve()
          })
        })
      })

      if (this.cancelled) throw new Error('Transfer cancelled')

      // Step 3: Upload archive to target
      this.emitProgress({
        status: 'transferring',
        message: `Uploading archive to ${targetName} (${this.formatSize(archiveSize)})`,
        totalSize: this.formatSize(archiveSize)
      })

      await this.ensureConnected(request.targetServerId)
      await this.ssh.uploadFile(request.targetServerId, localArchive, remoteTargetArchive)

      if (this.cancelled) throw new Error('Transfer cancelled')

      // Step 4: Extract on target
      this.emitProgress({
        status: 'extracting',
        message: `Extracting on ${targetName}: ${request.targetPath}`
      })

      // Create target directory
      const mkdirResult = await this.ssh.exec(
        request.targetServerId,
        `mkdir -p ${shellEscape(request.targetPath)} 2>&1`,
        { timeout: 10_000 }
      )
      if (mkdirResult.code !== 0) {
        throw new Error(
          `Cannot create target directory "${request.targetPath}": Permission denied.\n` +
          `Choose a path you have write access to (e.g. /home/truenas_admin/ or your deploy base path).`
        )
      }

      const extractResult = await this.ssh.exec(
        request.targetServerId,
        `tar xzf ${shellEscape(remoteTargetArchive)} --no-same-owner --no-same-permissions -C ${shellEscape(request.targetPath)} 2>&1`,
        {
          timeout: 600_000,
          onStdout: (data) => this.emitProgress({ status: 'extracting', message: data.trim() })
        }
      )

      if (extractResult.code !== 0) {
        throw new Error(`Extraction failed: ${extractResult.stdout || extractResult.stderr}`)
      }

      // Cleanup remote archives
      await this.ssh.exec(request.sourceServerId, `rm -f ${shellEscape(remoteSourceArchive)}`)
      await this.ssh.exec(request.targetServerId, `rm -f ${shellEscape(remoteTargetArchive)}`)

      this.emitProgress({
        status: 'complete',
        message: `Transfer complete: ${this.formatSize(archiveSize)} compressed`,
        totalSize: this.formatSize(archiveSize)
      })

      return {
        success: true,
        message: `Transferred ${baseName} (${this.formatSize(archiveSize)} compressed)`,
        sourcePath: request.sourcePath,
        targetPath: request.targetPath,
        duration: Date.now() - startTime,
        size: this.formatSize(archiveSize)
      }
    } finally {
      try { if (existsSync(localArchive)) unlinkSync(localArchive) } catch {}
    }
  }

  async mkdir(serverId: string, path: string): Promise<{ success: boolean; message: string }> {
    await this.ensureConnected(serverId)
    const result = await this.ssh.exec(serverId, `mkdir -p ${shellEscape(path)} 2>&1`, { timeout: 10_000 })
    if (result.code !== 0) {
      return { success: false, message: `Failed to create directory: ${result.stdout}` }
    }
    return { success: true, message: `Created ${path}` }
  }

  cancel(): void {
    this.cancelled = true
  }

  private async isRemoteDirectory(serverId: string, path: string): Promise<boolean> {
    const result = await this.ssh.exec(serverId, `test -d ${shellEscape(path)} && echo dir || echo file`)
    return result.stdout.trim() === 'dir'
  }

  private formatSize(bytes: number): string {
    if (bytes === 0) return '0 B'
    const units = ['B', 'KB', 'MB', 'GB', 'TB']
    const i = Math.floor(Math.log(bytes) / Math.log(1024))
    return `${(bytes / Math.pow(1024, i)).toFixed(1)} ${units[i]}`
  }
}
