import { createHash } from 'crypto'
import { machineIdSync } from 'node-machine-id'
import { v4 as uuidv4 } from 'uuid'

// electron-store v10 exports default as a named property in CJS
// eslint-disable-next-line @typescript-eslint/no-require-imports
const ElectronStore = require('electron-store').default ?? require('electron-store')
import type { ServerConfig, CreateServerInput } from '@shared/types'
import { ServerConfigSchema } from '@shared/validators'
import { ConfigError } from '@shared/errors'
import { getSecret, setSecret, deleteAllSecrets } from '../util/keychain'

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

interface StoreSchema {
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

export class ConfigManager {
  private store: any

  constructor(storePath?: string) {
    const encryptionKey = createHash('sha256').update(machineIdSync()).digest('hex')

    this.store = new ElectronStore({
      name: 'truenas-container-deploy-config',
      encryptionKey,
      defaults: {
        servers: [],
        settings: DEFAULT_SETTINGS
      },
      ...(storePath ? { cwd: storePath } : {})
    })
  }

  async listServers(): Promise<ServerConfig[]> {
    return this.store.get('servers', [])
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
    const servers = await this.listServers()

    if (servers.some((s) => s.name.toLowerCase() === validated.name.toLowerCase())) {
      throw new ConfigError(`Server "${validated.name}" already exists`)
    }

    const now = new Date().toISOString()
    const server: ServerConfig = {
      ...validated,
      id: uuidv4(),
      createdAt: now,
      updatedAt: now
    }

    if (password) {
      await setSecret(server.id, 'ssh-password', password)
    }
    if (passphrase) {
      await setSecret(server.id, 'key-passphrase', passphrase)
    }

    servers.push(server)
    this.store.set('servers', servers)
    return server
  }

  async updateServer(
    id: string,
    updates: Partial<CreateServerInput>,
    password?: string,
    passphrase?: string
  ): Promise<ServerConfig> {
    const servers = await this.listServers()
    const index = servers.findIndex((s) => s.id === id)

    if (index === -1) {
      throw new ConfigError(`Server with id "${id}" not found`)
    }

    const existing = servers[index]
    const merged = { ...existing, ...updates, updatedAt: new Date().toISOString() }
    servers[index] = merged

    if (password) {
      await setSecret(id, 'ssh-password', password)
    }
    if (passphrase) {
      await setSecret(id, 'key-passphrase', passphrase)
    }

    this.store.set('servers', servers)
    return merged
  }

  async deleteServer(id: string): Promise<void> {
    const servers = await this.listServers()
    const filtered = servers.filter((s) => s.id !== id)

    if (filtered.length === servers.length) {
      throw new ConfigError(`Server with id "${id}" not found`)
    }

    await deleteAllSecrets(id)
    this.store.set('servers', filtered)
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
    return this.store.get('settings', DEFAULT_SETTINGS)
  }

  async updateSettings(updates: Partial<AppSettings>): Promise<AppSettings> {
    const current = await this.getSettings()
    const merged = { ...current, ...updates }
    this.store.set('settings', merged)
    return merged
  }
}

export type { AppSettings }
