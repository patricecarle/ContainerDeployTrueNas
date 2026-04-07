import { ipcMain } from 'electron'
import { IPC_CHANNELS } from '@shared/types'
import { shellEscape } from '../util/shell-escape'
import { SSHService } from '../services/ssh-service'
import type { ConfigManager } from '../services/config-manager'

export function registerContainerIpc(
  sshService: SSHService,
  configManager: ConfigManager
): void {
  async function ensureConnected(serverId: string): Promise<void> {
    if (!sshService.isConnected(serverId)) {
      const server = await configManager.getServer(serverId)
      if (!server) throw new Error(`Server ${serverId} not found`)
      const config = await SSHService.buildConnectionConfig(server, configManager)
      await sshService.connect(serverId, config)
    }
  }

  ipcMain.handle(
    IPC_CHANNELS.CONTAINER_STOP,
    async (_event, serverId: string, containerName: string) => {
      await ensureConnected(serverId)
      const result = await sshService.exec(
        serverId,
        `docker stop ${shellEscape(containerName)}`,
        { timeout: 30_000 }
      )
      if (result.code !== 0) {
        throw new Error(`Failed to stop ${containerName}: ${result.stderr}`)
      }
      return { success: true, message: `Stopped ${containerName}` }
    }
  )

  ipcMain.handle(
    IPC_CHANNELS.CONTAINER_START,
    async (_event, serverId: string, containerName: string) => {
      await ensureConnected(serverId)
      const result = await sshService.exec(
        serverId,
        `docker start ${shellEscape(containerName)}`,
        { timeout: 30_000 }
      )
      if (result.code !== 0) {
        throw new Error(`Failed to start ${containerName}: ${result.stderr}`)
      }
      return { success: true, message: `Started ${containerName}` }
    }
  )

  ipcMain.handle(
    IPC_CHANNELS.CONTAINER_RESTART,
    async (_event, serverId: string, containerName: string) => {
      await ensureConnected(serverId)
      const result = await sshService.exec(
        serverId,
        `docker restart ${shellEscape(containerName)}`,
        { timeout: 60_000 }
      )
      if (result.code !== 0) {
        throw new Error(`Failed to restart ${containerName}: ${result.stderr}`)
      }
      return { success: true, message: `Restarted ${containerName}` }
    }
  )

  ipcMain.handle(
    IPC_CHANNELS.CONTAINER_REMOVE,
    async (_event, serverId: string, containerName: string) => {
      await ensureConnected(serverId)
      // Stop first, then remove
      await sshService.exec(serverId, `docker stop ${shellEscape(containerName)}`, {
        timeout: 30_000
      })
      const result = await sshService.exec(
        serverId,
        `docker rm ${shellEscape(containerName)}`,
        { timeout: 15_000 }
      )
      if (result.code !== 0) {
        throw new Error(`Failed to remove ${containerName}: ${result.stderr}`)
      }
      return { success: true, message: `Removed ${containerName}` }
    }
  )

  ipcMain.handle(
    IPC_CHANNELS.CONTAINER_LOGS,
    async (_event, serverId: string, containerName: string, lines = 100) => {
      await ensureConnected(serverId)
      const result = await sshService.exec(
        serverId,
        `docker logs --tail ${lines} ${shellEscape(containerName)} 2>&1`,
        { timeout: 15_000 }
      )
      return result.stdout
    }
  )
}
