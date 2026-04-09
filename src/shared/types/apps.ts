import type { ContainerInfo } from './server'
import type { HistoryRecord } from './history'

export interface DeployedApp {
  name: string
  path: string
  serverId: string
  serverName: string
  serverHost: string
  method: 'docker-compose' | 'dockerfile' | 'unknown'
  composeFile?: string
  containers: ContainerInfo[]
  lastDeploy?: HistoryRecord
  branch?: string
  currentCommit?: string
  managedByTool: boolean
}

export interface AppActionResult {
  success: boolean
  message: string
  logs?: string
}
