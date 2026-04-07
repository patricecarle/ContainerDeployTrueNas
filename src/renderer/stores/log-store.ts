import { create } from 'zustand'
import type { HistoryRecord } from '@shared/types'
import { IPC_CHANNELS } from '@shared/types'

interface LogStore {
  history: HistoryRecord[]
  loading: boolean

  fetchHistory: (serverId?: string, limit?: number) => Promise<void>
  clearHistory: (serverId: string) => Promise<void>
}

export const useLogStore = create<LogStore>((set) => ({
  history: [],
  loading: false,

  fetchHistory: async (serverId, limit = 50) => {
    set({ loading: true })
    try {
      const history = (await window.api.invoke(
        IPC_CHANNELS.HISTORY_LIST,
        serverId,
        limit
      )) as HistoryRecord[]
      set({ history, loading: false })
    } catch {
      set({ loading: false })
    }
  },

  clearHistory: async (serverId) => {
    await window.api.invoke(IPC_CHANNELS.HISTORY_CLEAR, serverId)
    set((state) => ({
      history: state.history.filter((h) => h.serverId !== serverId)
    }))
  }
}))
