export type DeployMethod = 'docker-compose' | 'dockerfile' | 'unknown'

export type DeployStepName =
  | 'validate-connection'
  | 'detect-environment'
  | 'check-dependencies'
  | 'clone-or-pull'
  | 'checkout-commit'
  | 'detect-deploy-method'
  | 'build-image'
  | 'stop-existing'
  | 'start-containers'
  | 'health-check'
  | 'record-history'

export type DeployStepStatus = 'pending' | 'running' | 'success' | 'failed' | 'skipped'

export interface DeployStep {
  name: DeployStepName
  status: DeployStepStatus
  message?: string
  startedAt?: string
  completedAt?: string
}

export interface DeployRequest {
  serverId: string
  repoUrl: string
  branch: string
  commit?: string
  subDirectory?: string
  envVars?: Record<string, string>
  dryRun: boolean
  forceRebuild: boolean
  gitToken?: string
  healthCheckUrl?: string
  healthCheckTimeoutSec: number
}

export interface DeployResult {
  deployId: string
  serverId: string
  repoUrl: string
  branch: string
  commit?: string
  steps: DeployStep[]
  status: 'success' | 'failed' | 'rolled-back' | 'dry-run'
  startedAt: string
  completedAt: string
  rollbackPerformed: boolean
  errorMessage?: string
  version?: string
}

export interface GitCommitInfo {
  sha: string
  shortSha: string
  message: string
  author: string
  date: string
}
