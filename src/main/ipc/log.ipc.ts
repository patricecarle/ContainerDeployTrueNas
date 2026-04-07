import { ipcMain } from 'electron'
import { IPC_CHANNELS } from '@shared/types'
import type { HistoryService } from '../services/history-service'

export function registerLogIpc(historyService: HistoryService): void {
  ipcMain.handle(
    IPC_CHANNELS.HISTORY_LIST,
    async (_event, serverId?: string, limit?: number) => {
      if (serverId) {
        return historyService.list(serverId, limit)
      }
      return historyService.listAll(limit)
    }
  )

  ipcMain.handle(IPC_CHANNELS.HISTORY_CLEAR, async (_event, serverId: string) => {
    await historyService.clear(serverId)
    return true
  })
}
