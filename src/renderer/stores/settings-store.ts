import { create } from 'zustand'
import { IPC_CHANNELS } from '@shared/types'

interface AppSettings {
  defaultDeployBasePath: string
  defaultBranch: string
  defaultHealthCheckTimeout: number
  sshTimeout: number
  sshKeepalive: number
  sshMaxRetries: number
  theme: 'light' | 'dark' | 'system'
  logBufferSize: number
}

interface SettingsStore {
  settings: AppSettings | null
  loading: boolean

  fetchSettings: () => Promise<void>
  updateSettings: (updates: Partial<AppSettings>) => Promise<void>
}

export const useSettingsStore = create<SettingsStore>((set) => ({
  settings: null,
  loading: false,

  fetchSettings: async () => {
    set({ loading: true })
    const settings = (await window.api.invoke(IPC_CHANNELS.SETTINGS_GET)) as AppSettings
    set({ settings, loading: false })
  },

  updateSettings: async (updates) => {
    const settings = (await window.api.invoke(IPC_CHANNELS.SETTINGS_SET, updates)) as AppSettings
    set({ settings })
  }
}))
