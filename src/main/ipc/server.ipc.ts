import { ipcMain, dialog } from 'electron'
import { IPC_CHANNELS } from '@shared/types'
import type { CreateServerInput } from '@shared/types'
import type { ConfigManager } from '../services/config-manager'
import { SSHService } from '../services/ssh-service'
import type { EnvironmentDetector } from '../services/environment-detector'

export function registerServerIpc(
  configManager: ConfigManager,
  sshService: SSHService,
  envDetector: EnvironmentDetector
): void {
  ipcMain.handle(IPC_CHANNELS.SERVER_LIST, async () => {
    return configManager.listServers()
  })

  ipcMain.handle(IPC_CHANNELS.SERVER_GET, async (_event, id: string) => {
    return configManager.getServer(id)
  })

  ipcMain.handle(
    IPC_CHANNELS.SERVER_CREATE,
    async (_event, input: CreateServerInput, password?: string, passphrase?: string) => {
      return configManager.createServer(input, password, passphrase)
    }
  )

  ipcMain.handle(
    IPC_CHANNELS.SERVER_UPDATE,
    async (
      _event,
      id: string,
      updates: Partial<CreateServerInput>,
      password?: string,
      passphrase?: string
    ) => {
      return configManager.updateServer(id, updates, password, passphrase)
    }
  )

  ipcMain.handle(IPC_CHANNELS.SERVER_DELETE, async (_event, id: string) => {
    await configManager.deleteServer(id)
    return true
  })

  ipcMain.handle(IPC_CHANNELS.SERVER_TEST, async (_event, id: string) => {
    const server = await configManager.getServer(id)
    if (!server) throw new Error(`Server ${id} not found`)

    try {
      const config = await SSHService.buildConnectionConfig(server, configManager)
      await sshService.connect(server.id, config)
      const result = await sshService.exec(server.id, 'echo ok')
      await sshService.disconnect(server.id)
      return { success: true, message: result.stdout.trim() }
    } catch (err) {
      return { success: false, message: err instanceof Error ? err.message : String(err) }
    }
  })

  ipcMain.handle(IPC_CHANNELS.SERVER_STATUS, async (_event, id: string) => {
    const server = await configManager.getServer(id)
    if (!server) throw new Error(`Server ${id} not found`)

    try {
      const config = await SSHService.buildConnectionConfig(server, configManager)
      if (!sshService.isConnected(id)) {
        await sshService.connect(id, config)
      }
      const report = await envDetector.getEnvironmentReport(id)

      // Fetch all containers, split into user and TrueNAS system
      let containers: Array<{ name: string; image: string; status: string; ports: string; state: string }> = []
      let systemContainers: typeof containers = []
      if (report.docker.available) {
        const SEP = '|||'
        const psResult = await sshService.exec(
          id,
          `docker ps -a --format '{{.Names}}${SEP}{{.Image}}${SEP}{{.Status}}${SEP}{{.Ports}}${SEP}{{.State}}'`
        )
        if (psResult.code === 0 && psResult.stdout.trim()) {
          const all = psResult.stdout
            .trim()
            .split('\n')
            .map((line) => {
              const [name, image, status, ports, state] = line.split(SEP)
              return { name, image, status, ports: ports || '', state }
            })
          containers = all.filter((c) => !c.name.startsWith('ix-'))
          systemContainers = all.filter((c) => c.name.startsWith('ix-'))
        }
      }

      return {
        serverId: id,
        online: true,
        serverType: report.serverType,
        dockerAvailable: report.docker.available,
        dockerComposeAvailable: report.dockerCompose.available,
        gitAvailable: report.git.available,
        dockerVersion: report.docker.version,
        gitVersion: report.git.version,
        diskSpace: report.diskSpace,
        containers,
        systemContainers,
        lastChecked: new Date().toISOString()
      }
    } catch {
      return {
        serverId: id,
        online: false,
        serverType: null,
        dockerAvailable: false,
        dockerComposeAvailable: false,
        gitAvailable: false,
        lastChecked: new Date().toISOString()
      }
    }
  })

  ipcMain.handle(IPC_CHANNELS.DIALOG_OPEN_FILE, async (_event, options?: { filters?: Array<{ name: string; extensions: string[] }> }) => {
    const result = await dialog.showOpenDialog({
      properties: ['openFile'],
      filters: options?.filters
    })
    return result.canceled ? null : result.filePaths[0]
  })

  ipcMain.handle(IPC_CHANNELS.DIALOG_OPEN_DIRECTORY, async () => {
    const result = await dialog.showOpenDialog({ properties: ['openDirectory'] })
    return result.canceled ? null : result.filePaths[0]
  })
}
