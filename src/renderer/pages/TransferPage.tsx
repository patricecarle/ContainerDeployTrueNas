import { useEffect, useState, useCallback } from 'react'
import {
  ArrowRight, Folder, File, ChevronUp, RefreshCw, ArrowLeftRight, Archive, FolderPlus
} from 'lucide-react'
import { useServerStore } from '../stores/server-store'
import { useTransferStore } from '../stores/transfer-store'
import { IPC_CHANNELS } from '@shared/types'
import type { RemoteFileEntry, TransferProgress } from '@shared/types'
import { Button } from '../components/common/Button'
import { Badge } from '../components/common/Badge'
import { Input } from '../components/common/Input'

export function TransferPage() {
  const { servers, fetchServers } = useServerStore()
  const {
    sourceEntries, targetEntries, sourcePath, targetPath,
    transferring, progress, result,
    browseSource, browseTarget, setSourcePath, setTargetPath,
    startTransfer, cancelTransfer, setProgress, clearResult
  } = useTransferStore()

  const [sourceServerId, setSourceServerId] = useState('')
  const [targetServerId, setTargetServerId] = useState('')
  const [selectedSource, setSelectedSource] = useState<string | null>(null)
  const [useTar, setUseTar] = useState(true)

  useEffect(() => {
    fetchServers()
  }, [])

  // Listen for progress events
  useEffect(() => {
    const unsub = window.api.on(IPC_CHANNELS.TRANSFER_PROGRESS, (data: unknown) => {
      setProgress(data as TransferProgress)
    })
    return unsub
  }, [setProgress])

  const [newFolderTarget, setNewFolderTarget] = useState<{ serverId: string; parentPath: string; refresh: (id: string, path: string) => Promise<void> } | null>(null)
  const [newFolderName, setNewFolderName] = useState('')

  const handleCreateFolder = (serverId: string, parentPath: string, refreshFn: (id: string, path: string) => Promise<void>) => {
    setNewFolderTarget({ serverId, parentPath, refresh: refreshFn })
    setNewFolderName('')
  }

  const submitNewFolder = async () => {
    if (!newFolderTarget || !newFolderName.trim()) return
    const cleanName = newFolderName.trim().replace(/[/\\]/g, '')
    const parent = newFolderTarget.parentPath
    const fullPath = parent.endsWith('/') ? `${parent}${cleanName}` : `${parent}/${cleanName}`
    try {
      const result = await window.api.invoke(IPC_CHANNELS.TRANSFER_MKDIR, newFolderTarget.serverId, fullPath) as { success: boolean; message: string }
      if (!result.success) {
        alert(result.message)
        return
      }
      await newFolderTarget.refresh(newFolderTarget.serverId, parent)
    } catch (err) {
      alert(`Failed: ${err instanceof Error ? err.message : String(err)}`)
    }
    setNewFolderTarget(null)
    setNewFolderName('')
  }

  const handleBrowseSource = (path: string) => {
    if (sourceServerId) {
      browseSource(sourceServerId, path)
      setSelectedSource(null)
    }
  }

  const handleBrowseTarget = (path: string) => {
    if (targetServerId) {
      browseTarget(targetServerId, path)
    }
  }

  const handleSourceServerChange = (id: string) => {
    setSourceServerId(id)
    setSelectedSource(null)
    if (id) browseSource(id, '/')
  }

  const handleTargetServerChange = (id: string) => {
    setTargetServerId(id)
    if (id) browseTarget(id, '/')
  }

  const handleTransfer = async () => {
    if (!sourceServerId || !targetServerId || !selectedSource) return

    const sourceName = selectedSource.split('/').pop() ?? ''
    const dest = targetPath.endsWith('/') ? `${targetPath}${sourceName}` : `${targetPath}/${sourceName}`

    const sourceServerName = servers.find((s) => s.id === sourceServerId)?.name ?? ''
    const targetServerName = servers.find((s) => s.id === targetServerId)?.name ?? ''

    if (!confirm(
      `Transfer Files\n\n` +
      `From: ${sourceServerName}\n` +
      `Path: ${selectedSource}\n\n` +
      `To: ${targetServerName}\n` +
      `Path: ${useTar ? targetPath : dest}\n\n` +
      `Method: ${useTar ? 'tar.gz (compressed)' : 'Direct copy'}\n\n` +
      `Proceed?`
    )) return

    clearResult()
    await startTransfer({
      sourceServerId,
      targetServerId,
      sourcePath: selectedSource,
      targetPath: useTar ? targetPath : dest,
      useTar
    })

    // Refresh target browser
    if (targetServerId) browseTarget(targetServerId, targetPath)
  }

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold text-gray-900 dark:text-gray-100">Transfer Files</h1>

      {/* Progress / Result */}
      {progress && transferring && (
        <div className="rounded-lg border border-blue-200 bg-blue-50 px-4 py-3 dark:border-blue-800 dark:bg-blue-950">
          <div className="flex items-center gap-2">
            <svg className="h-4 w-4 animate-spin text-blue-500" viewBox="0 0 24 24" fill="none">
              <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
              <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
            </svg>
            <span className="text-sm font-medium text-blue-800 dark:text-blue-200">
              {progress.status === 'compressing' && 'Compressing...'}
              {progress.status === 'transferring' && 'Transferring...'}
              {progress.status === 'extracting' && 'Extracting...'}
              {progress.status === 'preparing' && 'Preparing...'}
            </span>
            {progress.totalSize && (
              <Badge variant="info">{progress.totalSize}</Badge>
            )}
          </div>
          <p className="mt-1 text-xs text-blue-600 dark:text-blue-300">{progress.message}</p>
        </div>
      )}

      {result && (
        <div
          className={`rounded-lg border px-4 py-3 ${
            result.success
              ? 'border-green-200 bg-green-50 dark:border-green-800 dark:bg-green-950'
              : 'border-red-200 bg-red-50 dark:border-red-800 dark:bg-red-950'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className={`text-sm font-medium ${result.success ? 'text-green-800 dark:text-green-200' : 'text-red-800 dark:text-red-200'}`}>
              {result.message}
            </span>
            <span className="text-xs text-gray-500">{(result.duration / 1000).toFixed(1)}s</span>
          </div>
        </div>
      )}

      {/* Two-panel file browsers */}
      <div className="grid grid-cols-2 gap-4">
        {/* Source panel */}
        <div className="rounded-xl border border-gray-200 bg-white dark:border-gray-700 dark:bg-gray-900">
          <div className="border-b border-gray-200 p-3 dark:border-gray-700">
            <div className="mb-2 text-xs font-semibold uppercase text-gray-500">Source</div>
            <select
              value={sourceServerId}
              onChange={(e) => handleSourceServerChange(e.target.value)}
              className="mb-2 block w-full rounded-lg border border-gray-300 bg-white px-3 py-1.5 text-sm dark:border-gray-600 dark:bg-gray-800 dark:text-gray-100"
            >
              <option value="">Select server...</option>
              {servers.map((s) => (
                <option key={s.id} value={s.id}>{s.name} ({s.host})</option>
              ))}
            </select>
            <div className="flex gap-1">
              <input
                value={sourcePath}
                onChange={(e) => setSourcePath(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && handleBrowseSource(sourcePath)}
                className="block w-full rounded-lg border border-gray-300 bg-white px-2 py-1 font-mono text-xs dark:border-gray-600 dark:bg-gray-800 dark:text-gray-100"
                placeholder="/mnt/pool"
              />
              <button
                onClick={() => handleBrowseSource(sourcePath)}
                className="rounded-lg border border-gray-300 px-2 text-gray-500 hover:bg-gray-50 dark:border-gray-600 dark:hover:bg-gray-800"
              >
                <RefreshCw className="h-3 w-3" />
              </button>
            </div>
          </div>
          <div className="h-80 overflow-y-auto">
            <FileBrowser
              entries={sourceEntries}
              currentPath={sourcePath}
              selectedPath={selectedSource}
              onNavigate={handleBrowseSource}
              onSelect={setSelectedSource}
              onCreateFolder={sourceServerId ? (p) => handleCreateFolder(sourceServerId, p, browseSource) : undefined}
            />
          </div>
        </div>

        {/* Target panel */}
        <div className="rounded-xl border border-gray-200 bg-white dark:border-gray-700 dark:bg-gray-900">
          <div className="border-b border-gray-200 p-3 dark:border-gray-700">
            <div className="mb-2 text-xs font-semibold uppercase text-gray-500">Destination</div>
            <select
              value={targetServerId}
              onChange={(e) => handleTargetServerChange(e.target.value)}
              className="mb-2 block w-full rounded-lg border border-gray-300 bg-white px-3 py-1.5 text-sm dark:border-gray-600 dark:bg-gray-800 dark:text-gray-100"
            >
              <option value="">Select server...</option>
              {servers.map((s) => (
                <option key={s.id} value={s.id}>{s.name} ({s.host})</option>
              ))}
            </select>
            <div className="flex gap-1">
              <input
                value={targetPath}
                onChange={(e) => setTargetPath(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && handleBrowseTarget(targetPath)}
                className="block w-full rounded-lg border border-gray-300 bg-white px-2 py-1 font-mono text-xs dark:border-gray-600 dark:bg-gray-800 dark:text-gray-100"
                placeholder="/mnt/pool"
              />
              <button
                onClick={() => handleBrowseTarget(targetPath)}
                className="rounded-lg border border-gray-300 px-2 text-gray-500 hover:bg-gray-50 dark:border-gray-600 dark:hover:bg-gray-800"
              >
                <RefreshCw className="h-3 w-3" />
              </button>
            </div>
          </div>
          <div className="h-80 overflow-y-auto">
            <FileBrowser
              entries={targetEntries}
              currentPath={targetPath}
              onNavigate={handleBrowseTarget}
              onCreateFolder={targetServerId ? (p) => handleCreateFolder(targetServerId, p, browseTarget) : undefined}
            />
          </div>
        </div>
      </div>

      {/* New folder inline input */}
      {newFolderTarget && (
        <div className="flex items-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-4 py-2 dark:border-blue-800 dark:bg-blue-950">
          <FolderPlus className="h-4 w-4 text-blue-500" />
          <span className="text-sm text-blue-800 dark:text-blue-200">New folder in <code className="font-mono text-xs">{newFolderTarget.parentPath}</code>:</span>
          <input
            autoFocus
            value={newFolderName}
            onChange={(e) => setNewFolderName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') submitNewFolder()
              if (e.key === 'Escape') setNewFolderTarget(null)
            }}
            placeholder="folder name"
            className="rounded border border-blue-300 bg-white px-2 py-1 text-sm dark:border-blue-600 dark:bg-gray-800 dark:text-gray-100"
          />
          <Button size="sm" onClick={submitNewFolder} disabled={!newFolderName.trim()}>
            Create
          </Button>
          <Button size="sm" variant="ghost" onClick={() => setNewFolderTarget(null)}>
            Cancel
          </Button>
        </div>
      )}

      {/* Transfer controls */}
      <div className="flex items-center gap-4">
        <Button
          onClick={handleTransfer}
          loading={transferring}
          disabled={!sourceServerId || !targetServerId || !selectedSource}
          icon={<ArrowRight className="h-4 w-4" />}
        >
          Transfer
        </Button>
        {transferring && (
          <Button variant="danger" onClick={cancelTransfer}>
            Cancel
          </Button>
        )}

        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={useTar}
            onChange={(e) => setUseTar(e.target.checked)}
            className="rounded text-blue-600"
          />
          <Archive className="h-3.5 w-3.5 text-gray-500" />
          Compress with tar.gz
        </label>

        {selectedSource && (
          <div className="flex items-center gap-2 text-xs text-gray-500">
            <span className="font-mono">{selectedSource}</span>
            <ArrowRight className="h-3 w-3" />
            <span className="font-mono">{targetPath}</span>
          </div>
        )}
      </div>
    </div>
  )
}

/* ---- File Browser Component ---- */

function FileBrowser({
  entries,
  currentPath,
  selectedPath,
  onNavigate,
  onSelect,
  onCreateFolder
}: {
  entries: RemoteFileEntry[]
  currentPath: string
  selectedPath?: string | null
  onNavigate: (path: string) => void
  onSelect?: (path: string) => void
  onCreateFolder?: (parentPath: string) => void
}) {
  const parentPath = currentPath === '/' ? '/' : currentPath.substring(0, currentPath.lastIndexOf('/')) || '/'

  return (
    <div className="text-xs">
      {/* Toolbar: Go up + New Folder */}
      <div className="flex items-center border-b border-gray-100 dark:border-gray-800">
        {currentPath !== '/' && (
          <button
            onClick={() => onNavigate(parentPath)}
            className="flex items-center gap-1.5 px-3 py-1.5 text-left hover:bg-gray-50 dark:hover:bg-gray-800"
          >
            <ChevronUp className="h-3.5 w-3.5 text-gray-400" />
            <span className="text-gray-500">..</span>
          </button>
        )}
        <div className="flex-1" />
        {onCreateFolder && currentPath !== '/' && (
          <button
            onClick={() => onCreateFolder(currentPath)}
            className="flex items-center gap-1 px-2.5 py-1.5 text-gray-500 hover:bg-gray-50 hover:text-gray-700 dark:hover:bg-gray-800 dark:hover:text-gray-300"
            title="New Folder"
          >
            <FolderPlus className="h-3.5 w-3.5" />
            New Folder
          </button>
        )}
      </div>

      {entries.length === 0 && (
        <div className="px-3 py-8 text-center text-gray-400">
          {currentPath === '/' ? 'Select a server' : 'Empty directory'}
        </div>
      )}

      {entries.map((entry) => {
        const isSelected = selectedPath === entry.path

        return (
          <button
            key={entry.path}
            onClick={() => {
              // Single click always selects (files and folders)
              onSelect?.(entry.path)
            }}
            onDoubleClick={() => {
              // Double click navigates into folders
              if (entry.isDirectory) {
                onNavigate(entry.path)
              }
            }}
            className={`flex w-full items-center gap-2 px-3 py-1.5 text-left ${
              isSelected
                ? 'bg-blue-50 text-blue-800 dark:bg-blue-950 dark:text-blue-200'
                : 'hover:bg-gray-50 dark:hover:bg-gray-800'
            }`}
          >
            {entry.isDirectory ? (
              <Folder className="h-3.5 w-3.5 shrink-0 text-amber-500" />
            ) : (
              <File className="h-3.5 w-3.5 shrink-0 text-gray-400" />
            )}
            <span className="flex-1 truncate">{entry.name}</span>
            <span className="shrink-0 text-[10px] text-gray-400">{entry.size}</span>
          </button>
        )
      })}
    </div>
  )
}
