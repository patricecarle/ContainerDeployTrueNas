import { ipcMain, type BrowserWindow } from 'electron'
import { IPC_CHANNELS } from '@shared/types'
import type { DeployRequest } from '@shared/types'
import type { DeployService } from '../services/deploy-service'
import type { GitService } from '../services/git-service'

export function registerDeployIpc(
  deployService: DeployService,
  gitService: GitService,
  mainWindow: BrowserWindow | null
): void {
  // Forward deploy events to renderer
  deployService.on('step-update', (data) => {
    mainWindow?.webContents.send(IPC_CHANNELS.DEPLOY_STEP_UPDATE, data)
  })

  deployService.on('log', (data) => {
    mainWindow?.webContents.send(IPC_CHANNELS.LOG_STREAM, {
      timestamp: data.timestamp ?? new Date().toISOString(),
      level: 'info',
      source: 'deploy',
      message: data.message,
      deployId: data.deployId
    })
  })

  deployService.on('complete', (result) => {
    mainWindow?.webContents.send(IPC_CHANNELS.DEPLOY_COMPLETE, result)
  })

  ipcMain.handle(IPC_CHANNELS.DEPLOY_START, async (_event, request: DeployRequest) => {
    // Return deployId immediately, deployment runs in background
    const resultPromise = deployService.deploy(request)

    // Non-blocking — the events stream progress to the renderer
    resultPromise.catch(() => {
      // errors are emitted via the 'complete' event
    })

    // We still need to return something useful — return after the deploy finishes
    return resultPromise
  })

  ipcMain.handle(IPC_CHANNELS.DEPLOY_CANCEL, async (_event, deployId: string) => {
    deployService.cancel(deployId)
    return true
  })

  ipcMain.handle(
    IPC_CHANNELS.GIT_FETCH_COMMITS,
    async (_event, repoUrl: string, branch: string, token?: string) => {
      // Debug: log token length and first/last chars to diagnose autofill issues
      if (token) {
        const first = token.charCodeAt(0)
        const last = token.charCodeAt(token.length - 1)
        console.log(`[git:fetch-commits] token length=${token.length}, first charCode=${first}, last charCode=${last}, starts with ghp_=${token.startsWith('ghp_')}`)
      } else {
        console.log('[git:fetch-commits] no token provided')
      }
      return gitService.fetchCommitsFromGitHub(repoUrl, branch, token)
    }
  )
}
