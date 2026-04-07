export interface HistoryRecord {
  deployId: string
  serverId: string
  serverName: string
  repoUrl: string
  branch: string
  commit: string
  version: string
  action: 'deploy' | 'rollback'
  status: 'started' | 'success' | 'failed' | 'rolled-back' | 'dry-run'
  startedAt: string
  completedAt: string
  durationMs: number
  deployMethod: string
  errorMessage?: string
  rollbackPerformed: boolean
}
