import { create } from 'zustand'
import type { RemoteFileEntry, TransferRequest, TransferResult, TransferProgress } from '@shared/types'
import { IPC_CHANNELS } from '@shared/types'

interface TransferStore {
  sourceEntries: RemoteFileEntry[]
  targetEntries: RemoteFileEntry[]
  sourcePath: string
  targetPath: string
  transferring: boolean
  progress: TransferProgress | null
  result: TransferResult | null

  browseSource: (serverId: string, path: string) => Promise<void>
  browseTarget: (serverId: string, path: string) => Promise<void>
  setSourcePath: (path: string) => void
  setTargetPath: (path: string) => void
  startTransfer: (request: TransferRequest) => Promise<TransferResult>
  cancelTransfer: () => void
  setProgress: (progress: TransferProgress) => void
  clearResult: () => void
}

export const useTransferStore = create<TransferStore>((set, get) => ({
  sourceEntries: [],
  targetEntries: [],
  sourcePath: '/',
  targetPath: '/',
  transferring: false,
  progress: null,
  result: null,

  browseSource: async (serverId, path) => {
    const entries = (await window.api.invoke(IPC_CHANNELS.TRANSFER_BROWSE, serverId, path)) as RemoteFileEntry[]
    set({ sourceEntries: entries, sourcePath: path })
  },

  browseTarget: async (serverId, path) => {
    const entries = (await window.api.invoke(IPC_CHANNELS.TRANSFER_BROWSE, serverId, path)) as RemoteFileEntry[]
    set({ targetEntries: entries, targetPath: path })
  },

  setSourcePath: (path) => set({ sourcePath: path }),
  setTargetPath: (path) => set({ targetPath: path }),

  startTransfer: async (request) => {
    set({ transferring: true, progress: null, result: null })
    try {
      const result = (await window.api.invoke(IPC_CHANNELS.TRANSFER_START, request)) as TransferResult
      set({ transferring: false, result })
      return result
    } catch (err) {
      set({ transferring: false })
      throw err
    }
  },

  cancelTransfer: () => {
    window.api.invoke(IPC_CHANNELS.TRANSFER_CANCEL)
  },

  setProgress: (progress) => set({ progress }),
  clearResult: () => set({ result: null, progress: null })
}))
