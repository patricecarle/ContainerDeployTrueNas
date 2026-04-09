import { app, shell, BrowserWindow } from 'electron'
import { join } from 'path'
import { electronApp, optimizer, is } from '@electron-toolkit/utils'
import { registerServerIpc } from './ipc/server.ipc'
import { registerDeployIpc } from './ipc/deploy.ipc'
import { registerLogIpc } from './ipc/log.ipc'
import { registerSettingsIpc } from './ipc/settings.ipc'
import { registerContainerIpc } from './ipc/container.ipc'
import { registerAppsIpc } from './ipc/apps.ipc'
import { registerTransferIpc } from './ipc/transfer.ipc'
import { AppsService } from './services/apps-service'
import { TransferService } from './services/transfer-service'
import { ConfigManager } from './services/config-manager'
import { SSHService } from './services/ssh-service'
import { GitService } from './services/git-service'
import { EnvironmentDetector } from './services/environment-detector'
import { HistoryService } from './services/history-service'
import { LogService } from './services/log-service'
import { DeployService } from './services/deploy-service'

let mainWindow: BrowserWindow | null = null

// Initialize services
const configManager = new ConfigManager()
const logService = LogService.getInstance()
const sshService = new SSHService()
const gitService = new GitService(sshService, logService)
const envDetector = new EnvironmentDetector(sshService, logService)
const historyService = new HistoryService()
const deployService = new DeployService(
  sshService,
  gitService,
  envDetector,
  historyService,
  logService,
  configManager
)
const transferService = new TransferService(sshService, configManager, logService)
const appsService = new AppsService(
  sshService,
  gitService,
  historyService,
  logService,
  configManager
)

function createWindow(): void {
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 800,
    minWidth: 900,
    minHeight: 600,
    show: false,
    autoHideMenuBar: true,
    title: 'TrueNAS Container Deploy',
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      sandbox: false
    }
  })

  mainWindow.on('ready-to-show', () => {
    mainWindow?.show()
  })

  mainWindow.webContents.setWindowOpenHandler((details) => {
    shell.openExternal(details.url)
    return { action: 'deny' }
  })

  // Register IPC handlers
  registerServerIpc(configManager, sshService, envDetector)
  registerDeployIpc(deployService, gitService, mainWindow)
  registerLogIpc(historyService)
  registerSettingsIpc(configManager)
  registerContainerIpc(sshService, configManager)
  registerAppsIpc(appsService, sshService, configManager, mainWindow)
  registerTransferIpc(transferService, mainWindow)

  // Forward log events to renderer
  logService.on('log', (entry) => {
    mainWindow?.webContents.send('log:stream', entry)
  })

  // Load renderer
  if (is.dev && process.env['ELECTRON_RENDERER_URL']) {
    mainWindow.loadURL(process.env['ELECTRON_RENDERER_URL'])
  } else {
    mainWindow.loadFile(join(__dirname, '../renderer/index.html'))
  }
}

app.whenReady().then(() => {
  electronApp.setAppUserModelId('com.truenas-container-deploy')

  app.on('browser-window-created', (_, window) => {
    optimizer.watchWindowShortcuts(window)
  })

  createWindow()

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

app.on('window-all-closed', () => {
  sshService.disconnectAll()
  if (process.platform !== 'darwin') {
    app.quit()
  }
})
