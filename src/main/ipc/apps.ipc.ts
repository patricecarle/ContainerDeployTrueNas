import { ipcMain, type BrowserWindow } from 'electron'
import { IPC_CHANNELS } from '@shared/types'
import { SSHService } from '../services/ssh-service'
import type { AppsService } from '../services/apps-service'
import type { ConfigManager } from '../services/config-manager'

export function registerAppsIpc(
  appsService: AppsService,
  sshService: SSHService,
  configManager: ConfigManager,
  mainWindow: BrowserWindow | null
): void {
  // Forward real-time output to renderer
  appsService.on('output', (data: { message: string; timestamp: string }) => {
    mainWindow?.webContents.send(IPC_CHANNELS.APPS_OUTPUT, data)
  })
  async function ensureConnected(serverId: string): Promise<void> {
    if (!sshService.isConnected(serverId)) {
      const server = await configManager.getServer(serverId)
      if (!server) throw new Error(`Server ${serverId} not found`)
      const config = await SSHService.buildConnectionConfig(server, configManager)
      await sshService.connect(serverId, config)
    }
  }

  ipcMain.handle(IPC_CHANNELS.APPS_LIST, async (_event, serverId: string) => {
    await ensureConnected(serverId)
    return appsService.listApps(serverId)
  })

  ipcMain.handle(
    IPC_CHANNELS.APPS_UPDATE,
    async (_event, serverId: string, appPath: string) => {
      await ensureConnected(serverId)
      return appsService.updateApp(serverId, appPath)
    }
  )

  ipcMain.handle(
    IPC_CHANNELS.APPS_FRESH_DEPLOY,
    async (_event, serverId: string, appPath: string) => {
      await ensureConnected(serverId)
      return appsService.freshDeploy(serverId, appPath)
    }
  )

  ipcMain.handle(
    IPC_CHANNELS.APPS_ROLLBACK,
    async (_event, serverId: string, appPath: string, commit: string) => {
      await ensureConnected(serverId)
      return appsService.rollbackApp(serverId, appPath, commit)
    }
  )

  ipcMain.handle(
    IPC_CHANNELS.APPS_STOP_ALL,
    async (_event, serverId: string, appPath: string) => {
      await ensureConnected(serverId)
      return appsService.stopAll(serverId, appPath)
    }
  )

  ipcMain.handle(
    IPC_CHANNELS.APPS_START_ALL,
    async (_event, serverId: string, appPath: string) => {
      await ensureConnected(serverId)
      return appsService.startAll(serverId, appPath)
    }
  )

  ipcMain.handle(
    IPC_CHANNELS.APPS_LOGS,
    async (_event, serverId: string, appPath: string, lines?: number) => {
      await ensureConnected(serverId)
      return appsService.getAppLogs(serverId, appPath, lines)
    }
  )
}
