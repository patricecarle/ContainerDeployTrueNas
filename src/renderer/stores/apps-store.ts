import { create } from 'zustand'
import type { DeployedApp, AppActionResult, HistoryRecord } from '@shared/types'
import { IPC_CHANNELS } from '@shared/types'

interface AppsStore {
  apps: DeployedApp[]
  selectedApp: DeployedApp | null
  loading: boolean
  actionLoading: string | null
  actionResult: AppActionResult | null
  actionLogs: string
  streamLines: Array<{ timestamp: string; message: string }>

  fetchApps: (serverId: string) => Promise<void>
  selectApp: (app: DeployedApp | null) => void
  updateApp: (serverId: string, appPath: string) => Promise<AppActionResult>
  freshDeploy: (serverId: string, appPath: string) => Promise<AppActionResult>
  rollbackApp: (serverId: string, appPath: string, commit: string) => Promise<AppActionResult>
  stopAll: (serverId: string, appPath: string) => Promise<AppActionResult>
  startAll: (serverId: string, appPath: string) => Promise<AppActionResult>
  fetchLogs: (serverId: string, appPath: string) => Promise<string>
  addStreamLine: (line: { timestamp: string; message: string }) => void
  clearActionResult: () => void
}

export const useAppsStore = create<AppsStore>((set, get) => ({
  apps: [],
  selectedApp: null,
  loading: false,
  actionLoading: null,
  actionResult: null,
  actionLogs: '',
  streamLines: [],

  fetchApps: async (serverId) => {
    set({ loading: true })
    try {
      const apps = (await window.api.invoke(IPC_CHANNELS.APPS_LIST, serverId)) as DeployedApp[]
      set({ apps, loading: false })
      // Re-select the same app if it's still in the list
      const selected = get().selectedApp
      if (selected) {
        const updated = apps.find((a) => a.path === selected.path)
        set({ selectedApp: updated ?? null })
      }
    } catch {
      set({ loading: false, apps: [] })
    }
  },

  selectApp: (app) => set({ selectedApp: app, actionResult: null, actionLogs: '' }),

  updateApp: async (serverId, appPath) => {
    set({ actionLoading: 'update', actionResult: null, actionLogs: '', streamLines: [] })
    const result = (await window.api.invoke(IPC_CHANNELS.APPS_UPDATE, serverId, appPath)) as AppActionResult
    set({ actionLoading: null, actionResult: result, actionLogs: result.logs ?? '' })
    await get().fetchApps(serverId)
    return result
  },

  freshDeploy: async (serverId, appPath) => {
    set({ actionLoading: 'fresh-deploy', actionResult: null, actionLogs: '', streamLines: [] })
    const result = (await window.api.invoke(IPC_CHANNELS.APPS_FRESH_DEPLOY, serverId, appPath)) as AppActionResult
    set({ actionLoading: null, actionResult: result, actionLogs: result.logs ?? '' })
    await get().fetchApps(serverId)
    return result
  },

  rollbackApp: async (serverId, appPath, commit) => {
    set({ actionLoading: 'rollback', actionResult: null, actionLogs: '', streamLines: [] })
    const result = (await window.api.invoke(IPC_CHANNELS.APPS_ROLLBACK, serverId, appPath, commit)) as AppActionResult
    set({ actionLoading: null, actionResult: result, actionLogs: result.logs ?? '' })
    await get().fetchApps(serverId)
    return result
  },

  stopAll: async (serverId, appPath) => {
    set({ actionLoading: 'stop' })
    const result = (await window.api.invoke(IPC_CHANNELS.APPS_STOP_ALL, serverId, appPath)) as AppActionResult
    set({ actionLoading: null, actionResult: result })
    await get().fetchApps(serverId)
    return result
  },

  startAll: async (serverId, appPath) => {
    set({ actionLoading: 'start' })
    const result = (await window.api.invoke(IPC_CHANNELS.APPS_START_ALL, serverId, appPath)) as AppActionResult
    set({ actionLoading: null, actionResult: result })
    await get().fetchApps(serverId)
    return result
  },

  fetchLogs: async (serverId, appPath) => {
    const logs = (await window.api.invoke(IPC_CHANNELS.APPS_LOGS, serverId, appPath)) as string
    set({ actionLogs: logs })
    return logs
  },

  addStreamLine: (line) => {
    set((state) => ({
      streamLines: [...state.streamLines, line].slice(-500)
    }))
  },

  clearActionResult: () => set({ actionResult: null, actionLogs: '', streamLines: [] })
}))
