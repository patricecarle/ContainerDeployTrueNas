import { EventEmitter } from 'events'
import { Client, type ConnectConfig } from 'ssh2'
import { readFileSync, existsSync } from 'fs'
import { homedir } from 'os'
import { resolve as resolvePath } from 'path'
import type { ServerConfig, SSHConnectionConfig, SSHExecResult, SSHExecOptions } from '@shared/types'
import { SSHConnectionError, SSHExecError } from '@shared/errors'
import {
  SSH_MAX_RETRIES,
  SSH_RETRY_DELAY,
  SSH_IDLE_TIMEOUT,
  DEFAULT_SSH_TIMEOUT,
  DEFAULT_SSH_KEEPALIVE
} from '@shared/constants'
import type { ConfigManager } from './config-manager'

interface ConnectionEntry {
  client: Client
  serverId: string
  lastUsed: number
  reconnecting: boolean
}

export class SSHService extends EventEmitter {
  private connections = new Map<string, ConnectionEntry>()
  private idleTimer: ReturnType<typeof setInterval> | null = null

  constructor() {
    super()
    this.startIdleCleanup()
  }

  private startIdleCleanup(): void {
    this.idleTimer = setInterval(() => {
      const now = Date.now()
      for (const [id, entry] of this.connections) {
        if (now - entry.lastUsed > SSH_IDLE_TIMEOUT) {
          this.disconnect(id)
        }
      }
    }, 60_000)
  }

  async connect(serverId: string, config: SSHConnectionConfig): Promise<void> {
    if (this.isConnected(serverId)) {
      return
    }

    const client = new Client()

    const connectConfig: ConnectConfig = {
      host: config.host,
      port: config.port,
      username: config.username,
      readyTimeout: config.readyTimeout,
      keepaliveInterval: config.keepaliveInterval,
      keepaliveCountMax: 3
    }

    if (config.privateKey) {
      connectConfig.privateKey = config.privateKey
      if (config.passphrase) {
        connectConfig.passphrase = config.passphrase
      }
    } else if (config.password) {
      connectConfig.password = config.password
    }

    return new Promise<void>((resolve, reject) => {
      const timeout = setTimeout(() => {
        client.end()
        reject(new SSHConnectionError(config.host, 'Connection timed out'))
      }, config.readyTimeout)

      client.once('ready', () => {
        clearTimeout(timeout)
        this.connections.set(serverId, {
          client,
          serverId,
          lastUsed: Date.now(),
          reconnecting: false
        })
        this.emit('connected', serverId)
        resolve()
      })

      client.once('error', (err) => {
        clearTimeout(timeout)
        this.connections.delete(serverId)
        reject(new SSHConnectionError(config.host, err.message))
      })

      client.once('close', () => {
        this.connections.delete(serverId)
        this.emit('disconnected', serverId)
      })

      client.connect(connectConfig)
    })
  }

  async disconnect(serverId: string): Promise<void> {
    const entry = this.connections.get(serverId)
    if (entry) {
      entry.client.end()
      this.connections.delete(serverId)
      this.emit('disconnected', serverId)
    }
  }

  async disconnectAll(): Promise<void> {
    const ids = [...this.connections.keys()]
    await Promise.all(ids.map((id) => this.disconnect(id)))
    if (this.idleTimer) {
      clearInterval(this.idleTimer)
      this.idleTimer = null
    }
  }

  isConnected(serverId: string): boolean {
    return this.connections.has(serverId)
  }

  async exec(serverId: string, command: string, options?: SSHExecOptions): Promise<SSHExecResult> {
    const entry = this.connections.get(serverId)
    if (!entry) {
      throw new SSHConnectionError('unknown', `No active connection for server ${serverId}`)
    }

    entry.lastUsed = Date.now()

    let fullCommand = command
    if (options?.cwd) {
      fullCommand = `cd ${options.cwd} && ${command}`
    }
    if (options?.env) {
      const exports = Object.entries(options.env)
        .map(([k, v]) => `export ${k}='${v.replace(/'/g, "'\\''")}'`)
        .join(' && ')
      fullCommand = `${exports} && ${fullCommand}`
    }

    return new Promise<SSHExecResult>((resolve, reject) => {
      const timeout = options?.timeout ?? 120_000
      let timedOut = false
      let stdout = ''
      let stderr = ''

      const timer = setTimeout(() => {
        timedOut = true
        resolve({ code: -1, stdout, stderr, timedOut: true })
      }, timeout)

      entry.client.exec(fullCommand, (err, stream) => {
        if (err) {
          clearTimeout(timer)
          reject(new SSHExecError(command, -1, err.message))
          return
        }

        stream.on('data', (data: Buffer) => {
          const text = data.toString()
          stdout += text
          options?.onStdout?.(text)
        })

        stream.stderr.on('data', (data: Buffer) => {
          const text = data.toString()
          stderr += text
          options?.onStderr?.(text)
        })

        stream.on('close', (code: number | null) => {
          clearTimeout(timer)
          if (!timedOut) {
            resolve({ code: code ?? 0, stdout, stderr, timedOut: false })
          }
        })
      })
    })
  }

  async execWithRetry(
    serverId: string,
    command: string,
    options?: SSHExecOptions & { maxRetries?: number; retryDelay?: number }
  ): Promise<SSHExecResult> {
    const maxRetries = options?.maxRetries ?? SSH_MAX_RETRIES
    const retryDelay = options?.retryDelay ?? SSH_RETRY_DELAY
    let lastError: Error | null = null

    for (let attempt = 0; attempt <= maxRetries; attempt++) {
      try {
        const result = await this.exec(serverId, command, options)
        if (result.code === 0 || !result.timedOut) {
          return result
        }
        lastError = new Error(`Command timed out after attempt ${attempt + 1}`)
      } catch (err) {
        lastError = err as Error
        if (attempt < maxRetries) {
          await new Promise((r) => setTimeout(r, retryDelay * Math.pow(2, attempt)))
        }
      }
    }

    throw lastError ?? new Error('Exec failed after retries')
  }

  async uploadFile(
    serverId: string,
    localPath: string,
    remotePath: string
  ): Promise<void> {
    const entry = this.connections.get(serverId)
    if (!entry) {
      throw new SSHConnectionError('unknown', `No active connection for server ${serverId}`)
    }

    return new Promise<void>((resolve, reject) => {
      entry.client.sftp((err, sftp) => {
        if (err) {
          reject(err)
          return
        }

        sftp.fastPut(localPath, remotePath, (err) => {
          sftp.end()
          if (err) reject(err)
          else resolve()
        })
      })
    })
  }

  async fileExists(serverId: string, remotePath: string): Promise<boolean> {
    const result = await this.exec(serverId, `test -e ${remotePath} && echo exists || echo missing`)
    return result.stdout.trim() === 'exists'
  }

  static async buildConnectionConfig(
    server: ServerConfig,
    configManager: ConfigManager
  ): Promise<SSHConnectionConfig> {
    const settings = await configManager.getSettings()

    const config: SSHConnectionConfig = {
      host: server.host,
      port: server.port,
      username: server.username,
      readyTimeout: settings.sshTimeout ?? DEFAULT_SSH_TIMEOUT,
      keepaliveInterval: settings.sshKeepalive ?? DEFAULT_SSH_KEEPALIVE
    }

    if (server.authMethod === 'key' && server.privateKeyPath) {
      // Expand ~ to home directory and resolve the path
      let keyPath = server.privateKeyPath
      if (keyPath.startsWith('~')) {
        keyPath = keyPath.replace(/^~/, homedir())
      }
      keyPath = resolvePath(keyPath)

      if (!existsSync(keyPath)) {
        throw new SSHConnectionError(
          server.host,
          `SSH private key not found at: ${keyPath}\n\nTo create one, run: ssh-keygen -t ed25519\nThen copy the public key to your server: ssh-copy-id -i ~/.ssh/id_ed25519.pub ${server.username}@${server.host}`
        )
      }

      config.privateKey = readFileSync(keyPath)
      const passphrase = await configManager.getServerPassphrase(server.id)
      if (passphrase) {
        config.passphrase = passphrase
      }
    } else if (server.authMethod === 'password') {
      const password = await configManager.getServerPassword(server.id)
      if (password) {
        config.password = password
      }
    }

    return config
  }
}
