import { ipcMain } from 'electron'
import { IPC_CHANNELS } from '@shared/types'
import type { ConfigManager, AppSettings } from '../services/config-manager'

export function registerSettingsIpc(configManager: ConfigManager): void {
  ipcMain.handle(IPC_CHANNELS.SETTINGS_GET, async () => {
    return configManager.getSettings()
  })

  ipcMain.handle(IPC_CHANNELS.SETTINGS_SET, async (_event, updates: Partial<AppSettings>) => {
    return configManager.updateSettings(updates)
  })
}
