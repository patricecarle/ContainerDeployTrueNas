import { create } from 'zustand'
import type { ServerConfig, ServerStatus } from '@shared/types'
import { IPC_CHANNELS } from '@shared/types'

interface ServerStore {
  servers: ServerConfig[]
  statuses: Map<string, ServerStatus>
  loading: boolean
  error: string | null

  fetchServers: () => Promise<void>
  createServer: (input: any, password?: string, passphrase?: string) => Promise<ServerConfig>
  updateServer: (id: string, updates: any, password?: string, passphrase?: string) => Promise<ServerConfig>
  deleteServer: (id: string) => Promise<void>
  testServer: (id: string) => Promise<{ success: boolean; message: string }>
  fetchStatus: (id: string) => Promise<ServerStatus>
}

export const useServerStore = create<ServerStore>((set, get) => ({
  servers: [],
  statuses: new Map(),
  loading: false,
  error: null,

  fetchServers: async () => {
    set({ loading: true, error: null })
    try {
      const servers = (await window.api.invoke(IPC_CHANNELS.SERVER_LIST)) as ServerConfig[]
      set({ servers, loading: false })
    } catch (err) {
      set({ error: err instanceof Error ? err.message : String(err), loading: false })
    }
  },

  createServer: async (input, password, passphrase) => {
    const server = (await window.api.invoke(
      IPC_CHANNELS.SERVER_CREATE,
      input,
      password,
      passphrase
    )) as ServerConfig
    await get().fetchServers()
    return server
  },

  updateServer: async (id, updates, password, passphrase) => {
    const server = (await window.api.invoke(
      IPC_CHANNELS.SERVER_UPDATE,
      id,
      updates,
      password,
      passphrase
    )) as ServerConfig
    await get().fetchServers()
    return server
  },

  deleteServer: async (id) => {
    await window.api.invoke(IPC_CHANNELS.SERVER_DELETE, id)
    await get().fetchServers()
  },

  testServer: async (id) => {
    return (await window.api.invoke(IPC_CHANNELS.SERVER_TEST, id)) as {
      success: boolean
      message: string
    }
  },

  fetchStatus: async (id) => {
    const status = (await window.api.invoke(IPC_CHANNELS.SERVER_STATUS, id)) as ServerStatus
    set((state) => {
      const newStatuses = new Map(state.statuses)
      newStatuses.set(id, status)
      return { statuses: newStatuses }
    })
    return status
  }
}))
