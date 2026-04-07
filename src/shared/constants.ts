export const APP_NAME = 'TrueNAS Container Deploy'
export const APP_ID = 'truenas-container-deploy'

export const KEYCHAIN_SERVICE = 'truenas-container-deploy'

export const DEFAULT_SSH_PORT = 22
export const DEFAULT_SSH_TIMEOUT = 10_000
export const DEFAULT_SSH_KEEPALIVE = 5_000
export const SSH_MAX_RETRIES = 3
export const SSH_RETRY_DELAY = 2_000
export const SSH_IDLE_TIMEOUT = 5 * 60 * 1_000

export const DEFAULT_DEPLOY_BASE_PATH = '/mnt/pool/apps'
export const DEFAULT_BRANCH = 'main'
export const DEFAULT_HEALTH_CHECK_TIMEOUT = 60
export const HEALTH_CHECK_POLL_INTERVAL = 5_000

export const COMPOSE_FILES = [
  'docker-compose.yml',
  'docker-compose.yaml',
  'compose.yml',
  'compose.yaml'
]

export const DOCKERFILE = 'Dockerfile'

export const HISTORY_FILE = '.deploy-history.jsonl'
export const MAX_HISTORY_RECORDS = 500

export const LOG_REDACTION_PATTERNS = [
  /ghp_[a-zA-Z0-9]{36,}/g,
  /github_pat_[a-zA-Z0-9_]{22,}/g,
  /gho_[a-zA-Z0-9]{36,}/g,
  /:\/\/[^@\s]+@/g
]

export const DEPLOY_STEPS_ORDER: readonly string[] = [
  'validate-connection',
  'detect-environment',
  'check-dependencies',
  'clone-or-pull',
  'checkout-commit',
  'detect-deploy-method',
  'build-image',
  'stop-existing',
  'start-containers',
  'health-check',
  'record-history'
] as const
