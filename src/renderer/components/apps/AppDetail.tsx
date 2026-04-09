import { useState, useRef, useEffect } from 'react'
import {
  RefreshCw, Trash2, RotateCcw, Play, Square, ScrollText,
  ExternalLink, GitBranch, GitCommit, FolderOpen, Clock
} from 'lucide-react'
import type { DeployedApp, AppActionResult, ContainerInfo, HistoryRecord } from '@shared/types'
import { IPC_CHANNELS } from '@shared/types'
import { Button } from '../common/Button'
import { Badge } from '../common/Badge'

interface AppDetailProps {
  app: DeployedApp
  actionLoading: string | null
  actionResult: AppActionResult | null
  actionLogs: string
  streamLines: Array<{ timestamp: string; message: string }>
  history: HistoryRecord[]
  onUpdate: () => void
  onFreshDeploy: () => void
  onRollback: (commit: string) => void
  onStopAll: () => void
  onStartAll: () => void
  onFetchLogs: () => void
  onClearResult: () => void
}

export function AppDetail({
  app,
  actionLoading,
  actionResult,
  actionLogs,
  streamLines,
  history,
  onUpdate,
  onFreshDeploy,
  onRollback,
  onStopAll,
  onStartAll,
  onFetchLogs,
  onClearResult
}: AppDetailProps) {
  const [showLogs, setShowLogs] = useState(false)
  const [showRollback, setShowRollback] = useState(false)
  const [containerLogs, setContainerLogs] = useState<{ name: string; content: string } | null>(null)

  const runningCount = app.containers.filter((c) => c.state === 'running').length
  const allRunning = runningCount === app.containers.length && app.containers.length > 0
  const allStopped = runningCount === 0

  const handleFreshDeploy = () => {
    if (confirm(
      `Fresh Deploy "${app.name}"\n\n` +
      `This will:\n` +
      `- Stop all containers\n` +
      `- Remove all Docker volumes (DATA LOSS)\n` +
      `- Pull latest code\n` +
      `- Rebuild from scratch (no cache)\n` +
      `- Start containers\n\n` +
      `Proceed?`
    )) {
      onFreshDeploy()
    }
  }

  const handleViewContainerLogs = async (containerName: string) => {
    if (containerLogs?.name === containerName) {
      setContainerLogs(null)
      return
    }
    try {
      const logs = (await window.api.invoke(
        IPC_CHANNELS.CONTAINER_LOGS,
        app.serverId,
        containerName,
        80
      )) as string
      setContainerLogs({ name: containerName, content: logs })
    } catch (err) {
      setContainerLogs({ name: containerName, content: `Error: ${err}` })
    }
  }

  // Get previous successful deploys for rollback
  const rollbackVersions = history
    .filter((h) => h.status === 'success' && h.commit !== app.currentCommit)
    .slice(0, 10)

  return (
    <div className="space-y-4">
      {/* Header */}
      <div>
        <h2 className="text-xl font-bold text-gray-900 dark:text-gray-100">{app.name}</h2>
        <div className="mt-1 flex flex-wrap items-center gap-3 text-xs text-gray-500">
          <span className="flex items-center gap-1">
            <FolderOpen className="h-3 w-3" />
            {app.path}
          </span>
          {app.branch && (
            <span className="flex items-center gap-1">
              <GitBranch className="h-3 w-3" />
              {app.branch}
            </span>
          )}
          {app.currentCommit && (
            <span className="flex items-center gap-1">
              <GitCommit className="h-3 w-3" />
              {app.currentCommit.substring(0, 7)}
            </span>
          )}
          <Badge variant={app.method === 'docker-compose' ? 'info' : 'neutral'}>
            {app.method}
          </Badge>
          {!app.managedByTool && <Badge variant="warning">Manual deploy</Badge>}
        </div>
      </div>

      {/* Action result */}
      {actionResult && (
        <div
          className={`rounded-lg border px-4 py-3 ${
            actionResult.success
              ? 'border-green-200 bg-green-50 text-green-800 dark:border-green-800 dark:bg-green-950 dark:text-green-200'
              : 'border-red-200 bg-red-50 text-red-800 dark:border-red-800 dark:bg-red-950 dark:text-red-200'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium">{actionResult.message}</span>
            <button onClick={onClearResult} className="text-xs opacity-60 hover:opacity-100">
              Dismiss
            </button>
          </div>
        </div>
      )}

      {/* Action buttons */}
      <div className="flex flex-wrap gap-2">
        <Button
          size="sm"
          variant="primary"
          loading={actionLoading === 'update'}
          disabled={!!actionLoading}
          onClick={onUpdate}
          icon={<RefreshCw className="h-3.5 w-3.5" />}
        >
          Update to Latest
        </Button>
        <Button
          size="sm"
          variant="danger"
          loading={actionLoading === 'fresh-deploy'}
          disabled={!!actionLoading}
          onClick={handleFreshDeploy}
          icon={<Trash2 className="h-3.5 w-3.5" />}
        >
          Fresh Deploy
        </Button>
        {rollbackVersions.length > 0 && (
          <Button
            size="sm"
            variant="secondary"
            disabled={!!actionLoading}
            onClick={() => setShowRollback(!showRollback)}
            icon={<RotateCcw className="h-3.5 w-3.5" />}
          >
            Rollback
          </Button>
        )}
        <div className="mx-1 border-l border-gray-200 dark:border-gray-700" />
        {allRunning ? (
          <Button
            size="sm"
            variant="secondary"
            loading={actionLoading === 'stop'}
            disabled={!!actionLoading}
            onClick={onStopAll}
            icon={<Square className="h-3.5 w-3.5" />}
          >
            Stop All
          </Button>
        ) : (
          <Button
            size="sm"
            variant="secondary"
            loading={actionLoading === 'start'}
            disabled={!!actionLoading}
            onClick={onStartAll}
            icon={<Play className="h-3.5 w-3.5" />}
          >
            {allStopped ? 'Start All' : 'Start All'}
          </Button>
        )}
        <Button
          size="sm"
          variant="ghost"
          onClick={() => {
            setShowLogs(!showLogs)
            if (!showLogs) onFetchLogs()
          }}
          icon={<ScrollText className="h-3.5 w-3.5" />}
        >
          Logs
        </Button>
      </div>

      {/* Rollback version picker */}
      {showRollback && (
        <div className="rounded-lg border border-gray-200 bg-gray-50 p-3 dark:border-gray-700 dark:bg-gray-800">
          <h4 className="mb-2 text-xs font-medium text-gray-700 dark:text-gray-300">
            Select version to rollback to:
          </h4>
          <div className="max-h-40 space-y-1 overflow-y-auto">
            {rollbackVersions.map((h) => (
              <button
                key={h.deployId}
                onClick={() => {
                  if (confirm(`Rollback to ${h.version}?`)) {
                    onRollback(h.commit)
                    setShowRollback(false)
                  }
                }}
                disabled={!!actionLoading}
                className="flex w-full items-center justify-between rounded-md px-3 py-2 text-left text-xs hover:bg-gray-100 disabled:opacity-50 dark:hover:bg-gray-700"
              >
                <div className="flex items-center gap-2">
                  <Clock className="h-3 w-3 text-gray-400" />
                  <code className="text-blue-600 dark:text-blue-400">{h.version}</code>
                  <span className="text-gray-500">{h.branch}</span>
                </div>
                <span className="text-gray-400">
                  {new Date(h.startedAt).toLocaleDateString()}
                </span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Containers */}
      <div>
        <h3 className="mb-2 text-sm font-semibold text-gray-700 dark:text-gray-300">
          Containers ({runningCount}/{app.containers.length})
        </h3>
        {app.containers.length === 0 ? (
          <p className="text-xs text-gray-500">No containers found for this app.</p>
        ) : (
          <div className="space-y-1.5">
            {app.containers.map((c) => (
              <ContainerItem
                key={c.name}
                container={c}
                serverHost={app.serverHost}
                serverId={app.serverId}
                logsOpen={containerLogs?.name === c.name}
                logsContent={containerLogs?.name === c.name ? containerLogs.content : ''}
                onViewLogs={handleViewContainerLogs}
              />
            ))}
          </div>
        )}
      </div>

      {/* Live console — shown during actions or when viewing logs */}
      {(streamLines.length > 0 || actionLoading) && (
        <div>
          <h3 className="mb-2 flex items-center gap-2 text-sm font-semibold text-gray-700 dark:text-gray-300">
            {actionLoading && (
              <svg className="h-3.5 w-3.5 animate-spin text-blue-500" viewBox="0 0 24 24" fill="none">
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
              </svg>
            )}
            Console
          </h3>
          <LiveConsole lines={streamLines} />
        </div>
      )}

      {/* Combined compose logs */}
      {showLogs && (
        <div>
          <h3 className="mb-2 text-sm font-semibold text-gray-700 dark:text-gray-300">
            Container Logs
          </h3>
          <pre className="max-h-64 overflow-auto rounded-lg border border-gray-200 bg-gray-950 px-3 py-2 font-mono text-[11px] leading-relaxed text-gray-300 dark:border-gray-700">
            {actionLogs || 'No logs available. Click "Logs" to fetch.'}
          </pre>
        </div>
      )}

      {/* Deploy history for this app */}
      {history.length > 0 && (
        <div>
          <h3 className="mb-2 text-sm font-semibold text-gray-700 dark:text-gray-300">
            Deploy History
          </h3>
          <div className="space-y-1">
            {history.slice(0, 10).map((h) => (
              <div
                key={h.deployId}
                className="flex items-center justify-between rounded-md border border-gray-100 px-3 py-2 text-xs dark:border-gray-800"
              >
                <div className="flex items-center gap-2">
                  <Badge
                    variant={
                      h.status === 'success' ? 'success' : h.status === 'failed' ? 'error' : 'info'
                    }
                    dot
                  >
                    {h.status}
                  </Badge>
                  <code className="text-blue-600 dark:text-blue-400">{h.version}</code>
                </div>
                <span className="text-gray-400">{new Date(h.startedAt).toLocaleString()}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}

/* Container row within app detail */
/* Live console with auto-scroll */
function LiveConsole({ lines }: { lines: Array<{ timestamp: string; message: string }> }) {
  const ref = useRef<HTMLDivElement>(null)
  const autoScroll = useRef(true)

  useEffect(() => {
    if (autoScroll.current && ref.current) {
      ref.current.scrollTop = ref.current.scrollHeight
    }
  }, [lines])

  const handleScroll = () => {
    const el = ref.current
    if (!el) return
    autoScroll.current = el.scrollHeight - el.scrollTop - el.clientHeight < 50
  }

  return (
    <div
      ref={ref}
      onScroll={handleScroll}
      className="max-h-80 overflow-auto rounded-lg border border-gray-200 bg-gray-950 font-mono text-[11px] dark:border-gray-700"
    >
      <div className="p-3 text-gray-300">
        {lines.length === 0 && (
          <div className="text-gray-600">Waiting for output...</div>
        )}
        {lines.map((line, i) => (
          <div key={i} className="whitespace-pre-wrap break-all leading-relaxed">
            <span className="mr-2 text-[10px] text-gray-600">
              {new Date(line.timestamp).toLocaleTimeString()}
            </span>
            <span
              className={
                line.message.includes('ERROR') || line.message.includes('failed')
                  ? 'text-red-400'
                  : line.message.includes('===')
                    ? 'font-bold text-green-400'
                    : line.message.includes('WARNING')
                      ? 'text-amber-400'
                      : ''
              }
            >
              {line.message}
            </span>
          </div>
        ))}
      </div>
    </div>
  )
}

function ContainerItem({
  container: c,
  serverHost,
  serverId,
  logsOpen,
  logsContent,
  onViewLogs
}: {
  container: ContainerInfo
  serverHost: string
  serverId: string
  logsOpen: boolean
  logsContent: string
  onViewLogs: (name: string) => void
}) {
  const isRunning = c.state === 'running'
  const portMatches = [...(c.ports || '').matchAll(/0\.0\.0\.0:(\d+)->/g)]
  const hostPorts = portMatches.map((m) => m[1])

  return (
    <div className="rounded-lg border border-gray-200 bg-white dark:border-gray-700 dark:bg-gray-900">
      <div className="flex items-center justify-between px-3 py-2">
        <div className="flex items-center gap-2">
          <span
            className={`h-2 w-2 rounded-full ${
              isRunning ? 'bg-green-500' : c.state === 'exited' ? 'bg-red-500' : 'bg-amber-500'
            }`}
          />
          <span className="text-sm font-medium text-gray-800 dark:text-gray-200">{c.name}</span>
          <span className="text-xs text-gray-500">{c.status}</span>
        </div>
        <div className="flex items-center gap-2">
          {hostPorts.map((port) => (
            <a
              key={port}
              href={`http://${serverHost}:${port}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-0.5 rounded bg-blue-50 px-1.5 py-0.5 text-[10px] font-mono text-blue-700 hover:bg-blue-100 dark:bg-blue-950 dark:text-blue-300"
            >
              :{port}
              <ExternalLink className="h-2.5 w-2.5" />
            </a>
          ))}
          <button
            onClick={() => onViewLogs(c.name)}
            className={`rounded px-1.5 py-0.5 text-[10px] ${
              logsOpen
                ? 'bg-blue-100 text-blue-700 dark:bg-blue-900 dark:text-blue-300'
                : 'text-gray-500 hover:bg-gray-100 dark:hover:bg-gray-800'
            }`}
          >
            Logs
          </button>
        </div>
      </div>
      {logsOpen && (
        <pre className="max-h-32 overflow-auto border-t border-gray-100 bg-gray-950 px-3 py-2 font-mono text-[10px] leading-relaxed text-gray-300 dark:border-gray-700">
          {logsContent || 'Loading...'}
        </pre>
      )}
    </div>
  )
}
