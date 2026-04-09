export type ServerType = 'SCALE' | 'CORE'

export type AuthMethod = 'key' | 'password'

export interface ServerConfig {
  id: string
  name: string
  host: string
  port: number
  username: string
  authMethod: AuthMethod
  privateKeyPath?: string
  serverType?: ServerType
  deployBasePath: string
  tags: string[]
  createdAt: string
  updatedAt: string
}

export interface ContainerInfo {
  name: string
  image: string
  status: string
  ports: string
  state: 'running' | 'exited' | 'restarting' | 'paused' | 'dead' | string
}

export interface ServerStatus {
  serverId: string
  online: boolean
  serverType: ServerType | null
  dockerAvailable: boolean
  dockerComposeAvailable: boolean
  gitAvailable: boolean
  lastChecked: string
  uptime?: string
  dockerVersion?: string
  gitVersion?: string
  diskSpace?: { path: string; available: string; used: string }
  containers?: ContainerInfo[]
  systemContainers?: ContainerInfo[]
}

export interface CreateServerInput {
  name: string
  host: string
  port: number
  username: string
  authMethod: AuthMethod
  privateKeyPath?: string
  serverType?: ServerType
  deployBasePath: string
  tags: string[]
}
