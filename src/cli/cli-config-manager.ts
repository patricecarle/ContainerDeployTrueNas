import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'fs'
import { join } from 'path'
import { homedir } from 'os'
import { createHash } from 'crypto'
import { v4 as uuidv4 } from 'uuid'
import type { ServerConfig, CreateServerInput } from '@shared/types'
import { ServerConfigSchema } from '@shared/validators'
import { ConfigError } from '@shared/errors'
import { getSecret, setSecret, deleteAllSecrets } from '../main/util/keychain'

interface AppSettings {
  defaultDeployBasePath: string
  defaultBranch: string
  defaultHealthCheckTimeout: number
  sshTimeout: number
  sshKeepalive: number
  sshMaxRetries: number
  theme: 'light' | 'dark' | 'system'
  logBufferSize: number
}

interface CLIConfig {
  servers: ServerConfig[]
  settings: AppSettings
}

const DEFAULT_SETTINGS: AppSettings = {
  defaultDeployBasePath: '/mnt/pool/apps',
  defaultBranch: 'main',
  defaultHealthCheckTimeout: 60,
  sshTimeout: 10_000,
  sshKeepalive: 5_000,
  sshMaxRetries: 3,
  theme: 'system',
  logBufferSize: 10_000
}

export class CLIConfigManager {
  private configDir: string
  private configPath: string

  constructor() {
    this.configDir = join(homedir(), '.truenas-deploy')
    this.configPath = join(this.configDir, 'config.json')

    if (!existsSync(this.configDir)) {
      mkdirSync(this.configDir, { recursive: true })
    }
  }

  private read(): CLIConfig {
    if (!existsSync(this.configPath)) {
      return { servers: [], settings: DEFAULT_SETTINGS }
    }
    const content = readFileSync(this.configPath, 'utf-8')
    return JSON.parse(content) as CLIConfig
  }

  private write(config: CLIConfig): void {
    writeFileSync(this.configPath, JSON.stringify(config, null, 2), 'utf-8')
  }

  async listServers(): Promise<ServerConfig[]> {
    return this.read().servers
  }

  async getServer(id: string): Promise<ServerConfig | null> {
    const servers = await this.listServers()
    return servers.find((s) => s.id === id) ?? null
  }

  async getServerByName(name: string): Promise<ServerConfig | null> {
    const servers = await this.listServers()
    return servers.find((s) => s.name.toLowerCase() === name.toLowerCase()) ?? null
  }

  async createServer(
    input: CreateServerInput,
    password?: string,
    passphrase?: string
  ): Promise<ServerConfig> {
    const validated = ServerConfigSchema.parse(input)
    const config = this.read()

    if (config.servers.some((s) => s.name.toLowerCase() === validated.name.toLowerCase())) {
      throw new ConfigError(`Server "${validated.name}" already exists`)
    }

    const now = new Date().toISOString()
    const server: ServerConfig = {
      ...validated,
      id: uuidv4(),
      createdAt: now,
      updatedAt: now
    }

    if (password) await setSecret(server.id, 'ssh-password', password)
    if (passphrase) await setSecret(server.id, 'key-passphrase', passphrase)

    config.servers.push(server)
    this.write(config)
    return server
  }

  async deleteServer(id: string): Promise<void> {
    const config = this.read()
    const filtered = config.servers.filter((s) => s.id !== id)
    if (filtered.length === config.servers.length) {
      throw new ConfigError(`Server with id "${id}" not found`)
    }
    await deleteAllSecrets(id)
    config.servers = filtered
    this.write(config)
  }

  async getServerPassword(serverId: string): Promise<string | null> {
    return getSecret(serverId, 'ssh-password')
  }

  async getServerPassphrase(serverId: string): Promise<string | null> {
    return getSecret(serverId, 'key-passphrase')
  }

  async getGitToken(serverId: string): Promise<string | null> {
    return getSecret(serverId, 'git-token')
  }

  async setGitToken(serverId: string, token: string): Promise<void> {
    await setSecret(serverId, 'git-token', token)
  }

  async getSettings(): Promise<AppSettings> {
    return this.read().settings ?? DEFAULT_SETTINGS
  }

  async updateSettings(updates: Partial<AppSettings>): Promise<AppSettings> {
    const config = this.read()
    config.settings = { ...config.settings, ...updates }
    this.write(config)
    return config.settings
  }

  getHistoryDir(): string {
    const dir = join(this.configDir, 'history')
    if (!existsSync(dir)) mkdirSync(dir, { recursive: true })
    return dir
  }

  getLogDir(): string {
    const dir = join(this.configDir, 'logs')
    if (!existsSync(dir)) mkdirSync(dir, { recursive: true })
    return dir
  }
}
