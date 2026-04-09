export const IPC_CHANNELS = {
  // Server management
  SERVER_LIST: 'server:list',
  SERVER_GET: 'server:get',
  SERVER_CREATE: 'server:create',
  SERVER_UPDATE: 'server:update',
  SERVER_DELETE: 'server:delete',
  SERVER_TEST: 'server:test',
  SERVER_STATUS: 'server:status',

  // Deploy operations
  DEPLOY_START: 'deploy:start',
  DEPLOY_CANCEL: 'deploy:cancel',
  DEPLOY_ROLLBACK: 'deploy:rollback',
  DEPLOY_STATUS: 'deploy:status',

  // Git
  GIT_FETCH_COMMITS: 'git:fetch-commits',

  // Events (main → renderer)
  DEPLOY_STEP_UPDATE: 'deploy:step-update',
  LOG_STREAM: 'log:stream',
  DEPLOY_COMPLETE: 'deploy:complete',

  // History
  HISTORY_LIST: 'history:list',
  HISTORY_GET: 'history:get',
  HISTORY_CLEAR: 'history:clear',

  // Apps management
  APPS_OUTPUT: 'apps:output',
  APPS_LIST: 'apps:list',
  APPS_UPDATE: 'apps:update',
  APPS_FRESH_DEPLOY: 'apps:fresh-deploy',
  APPS_ROLLBACK: 'apps:rollback',
  APPS_STOP_ALL: 'apps:stop-all',
  APPS_START_ALL: 'apps:start-all',
  APPS_LOGS: 'apps:logs',

  // Transfer
  TRANSFER_BROWSE: 'transfer:browse',
  TRANSFER_MKDIR: 'transfer:mkdir',
  TRANSFER_START: 'transfer:start',
  TRANSFER_PROGRESS: 'transfer:progress',
  TRANSFER_CANCEL: 'transfer:cancel',

  // Container management
  CONTAINER_START: 'container:start',
  CONTAINER_STOP: 'container:stop',
  CONTAINER_RESTART: 'container:restart',
  CONTAINER_REMOVE: 'container:remove',
  CONTAINER_LOGS: 'container:logs',

  // Settings
  SETTINGS_GET: 'settings:get',
  SETTINGS_SET: 'settings:set',

  // Dialogs
  DIALOG_OPEN_FILE: 'dialog:open-file',
  DIALOG_OPEN_DIRECTORY: 'dialog:open-directory'
} as const

export type IPCChannel = (typeof IPC_CHANNELS)[keyof typeof IPC_CHANNELS]
