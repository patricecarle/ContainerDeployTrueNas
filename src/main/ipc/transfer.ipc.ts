import { ipcMain, type BrowserWindow } from 'electron'
import { IPC_CHANNELS } from '@shared/types'
import type { TransferRequest } from '@shared/types'
import type { TransferService } from '../services/transfer-service'

export function registerTransferIpc(
  transferService: TransferService,
  mainWindow: BrowserWindow | null
): void {
  // Forward progress to renderer
  transferService.on('progress', (data) => {
    mainWindow?.webContents.send(IPC_CHANNELS.TRANSFER_PROGRESS, data)
  })

  ipcMain.handle(
    IPC_CHANNELS.TRANSFER_BROWSE,
    async (_event, serverId: string, path: string) => {
      return transferService.browse(serverId, path)
    }
  )

  ipcMain.handle(
    IPC_CHANNELS.TRANSFER_MKDIR,
    async (_event, serverId: string, path: string) => {
      return transferService.mkdir(serverId, path)
    }
  )

  ipcMain.handle(
    IPC_CHANNELS.TRANSFER_START,
    async (_event, request: TransferRequest) => {
      return transferService.transfer(request)
    }
  )

  ipcMain.handle(IPC_CHANNELS.TRANSFER_CANCEL, async () => {
    transferService.cancel()
    return true
  })
}
