import { useState } from 'react'
import {
  Server, Plug, Trash2, Pencil, Rocket, Box, ExternalLink,
  Play, Square, RotateCcw, Trash, ScrollText, ChevronDown, ChevronUp
} from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import type { ServerConfig, ServerStatus, ContainerInfo } from '@shared/types'
import { IPC_CHANNELS } from '@shared/types'
import { Button } from '../common/Button'
import { Badge } from '../common/Badge'
import { ServerStatusBadge } from './ServerStatusBadge'
import { useServerStore } from '../../stores/server-store'

interface ServerCardProps {
  server: ServerConfig
  status?: ServerStatus
  onDelete?: () => void
  onEdit?: () => void
}

export function ServerCard({ server, status, onDelete, onEdit }: ServerCardProps) {
  const navigate = useNavigate()
  const { testServer, fetchStatus } = useServerStore()
  const [testing, setTesting] = useState(false)
  const [testResult, setTestResult] = useState<{ success: boolean; message: string } | null>(null)
  const [expandContainers, setExpandContainers] = useState(true)
  const [actionLoading, setActionLoading] = useState<string | null>(null)
  const [logsContainer, setLogsContainer] = useState<string | null>(null)
  const [logsContent, setLogsContent] = useState('')
  const [logsLoading, setLogsLoading] = useState(false)
  const [expandSystemContainers, setExpandSystemContainers] = useState(false)

  const handleTest = async () => {
    setTesting(true)
    setTestResult(null)
    try {
      const result = await testServer(server.id)
      setTestResult(result)
      if (result.success) {
        await fetchStatus(server.id)
      }
    } catch (err) {
      setTestResult({ success: false, message: err instanceof Error ? err.message : String(err) })
    } finally {
      setTesting(false)
    }
  }

  const containerAction = async (
    action: 'start' | 'stop' | 'restart' | 'remove',
    containerName: string
  ) => {
    if (action === 'remove' && !confirm(`Remove container "${containerName}"? This cannot be undone.`)) {
      return
    }

    const channelMap = {
      start: IPC_CHANNELS.CONTAINER_START,
      stop: IPC_CHANNELS.CONTAINER_STOP,
      restart: IPC_CHANNELS.CONTAINER_RESTART,
      remove: IPC_CHANNELS.CONTAINER_REMOVE
    }

    setActionLoading(`${action}-${containerName}`)
    try {
      await window.api.invoke(channelMap[action], server.id, containerName)
      // Refresh status to update container list
      await fetchStatus(server.id)
    } catch (err) {
      setTestResult({ success: false, message: err instanceof Error ? err.message : String(err) })
    } finally {
      setActionLoading(null)
    }
  }

  const viewLogs = async (containerName: string) => {
    if (logsContainer === containerName) {
      setLogsContainer(null)
      return
    }
    setLogsContainer(containerName)
    setLogsLoading(true)
    try {
      const logs = (await window.api.invoke(
        IPC_CHANNELS.CONTAINER_LOGS,
        server.id,
        containerName,
        80
      )) as string
      setLogsContent(logs)
    } catch (err) {
      setLogsContent(`Error fetching logs: ${err instanceof Error ? err.message : String(err)}`)
    } finally {
      setLogsLoading(false)
    }
  }

  const containers = status?.containers ?? []
  const runningCount = containers.filter((c) => c.state === 'running').length
  const systemContainers = status?.systemContainers ?? []
  const systemRunningCount = systemContainers.filter((c) => c.state === 'running').length

  return (
    <div className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm transition-shadow hover:shadow-md dark:border-gray-700 dark:bg-gray-900">
      <div className="flex items-start justify-between">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-blue-50 dark:bg-blue-950">
            <Server className="h-5 w-5 text-blue-600 dark:text-blue-400" />
          </div>
          <div>
            <h3 className="font-semibold text-gray-900 dark:text-gray-100">{server.name}</h3>
            <p className="text-sm text-gray-500">
              {server.host}:{server.port}
            </p>
          </div>
        </div>
        <ServerStatusBadge status={status} />
      </div>

      <div className="mt-4 space-y-1.5 text-sm text-gray-600 dark:text-gray-400">
        <div className="flex justify-between">
          <span>User:</span>
          <span className="font-mono">{server.username}</span>
        </div>
        <div className="flex justify-between">
          <span>Auth:</span>
          <span>{server.authMethod === 'key' ? 'SSH Key' : 'Password'}</span>
        </div>
        <div className="flex justify-between">
          <span>Type:</span>
          <span>{server.serverType ?? 'Auto-detect'}</span>
        </div>
        <div className="flex justify-between">
          <span>Path:</span>
          <span className="truncate font-mono text-xs">{server.deployBasePath}</span>
        </div>
      </div>

      {server.tags.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-1">
          {server.tags.map((tag) => (
            <Badge key={tag} variant="neutral">{tag}</Badge>
          ))}
        </div>
      )}

      {testResult && (
        <div
          className={`mt-3 rounded-lg px-3 py-2 text-xs ${
            testResult.success
              ? 'bg-green-50 text-green-700 dark:bg-green-950 dark:text-green-300'
              : 'bg-red-50 text-red-700 dark:bg-red-950 dark:text-red-300'
          }`}
        >
          {testResult.message}
        </div>
      )}

      {status?.online && status.dockerAvailable && (
        <div className="mt-3 rounded-lg bg-gray-50 px-3 py-2 text-xs text-gray-600 dark:bg-gray-800 dark:text-gray-400">
          <div>Docker: {status.dockerVersion}</div>
          {status.diskSpace && (
            <div>
              Disk: {status.diskSpace.available} free ({status.diskSpace.percent} used)
            </div>
          )}
        </div>
      )}

      {/* User containers */}
      {status?.online && containers.length > 0 && (
        <div className="mt-3">
          <button
            onClick={() => setExpandContainers(!expandContainers)}
            className="mb-1.5 flex w-full items-center justify-between text-xs font-medium text-gray-700 dark:text-gray-300"
          >
            <span className="flex items-center gap-1.5">
              <Box className="h-3.5 w-3.5" />
              Containers ({runningCount}/{containers.length} running)
            </span>
            {expandContainers ? (
              <ChevronUp className="h-3.5 w-3.5 text-gray-400" />
            ) : (
              <ChevronDown className="h-3.5 w-3.5 text-gray-400" />
            )}
          </button>

          {expandContainers && (
            <div className="max-h-72 space-y-1.5 overflow-y-auto">
              {containers.map((c) => (
                <ContainerRow
                  key={c.name}
                  container={c}
                  serverHost={server.host}
                  serverId={server.id}
                  actionLoading={actionLoading}
                  logsOpen={logsContainer === c.name}
                  logsContent={logsContent}
                  logsLoading={logsLoading}
                  onAction={containerAction}
                  onViewLogs={viewLogs}
                />
              ))}
            </div>
          )}
        </div>
      )}

      {/* TrueNAS system containers */}
      {status?.online && systemContainers.length > 0 && (
        <div className="mt-3">
          <button
            onClick={() => setExpandSystemContainers(!expandSystemContainers)}
            className="mb-1.5 flex w-full items-center justify-between text-xs font-medium text-gray-500 dark:text-gray-400"
          >
            <span className="flex items-center gap-1.5">
              <Server className="h-3.5 w-3.5" />
              TrueNAS Apps ({systemRunningCount}/{systemContainers.length} running)
            </span>
            {expandSystemContainers ? (
              <ChevronUp className="h-3.5 w-3.5 text-gray-400" />
            ) : (
              <ChevronDown className="h-3.5 w-3.5 text-gray-400" />
            )}
          </button>

          {expandSystemContainers && (
            <div className="max-h-48 space-y-1.5 overflow-y-auto">
              {systemContainers.map((c) => (
                <ContainerRow
                  key={c.name}
                  container={c}
                  serverHost={server.host}
                  serverId={server.id}
                  actionLoading={actionLoading}
                  logsOpen={logsContainer === c.name}
                  logsContent={logsContent}
                  logsLoading={logsLoading}
                  onAction={containerAction}
                  onViewLogs={viewLogs}
                />
              ))}
            </div>
          )}
        </div>
      )}

      <div className="mt-4 flex gap-2">
        <Button size="sm" variant="secondary" loading={testing} onClick={handleTest} icon={<Plug className="h-3.5 w-3.5" />}>
          Test
        </Button>
        <Button size="sm" variant="primary" onClick={() => navigate(`/deploy?server=${server.id}`)} icon={<Rocket className="h-3.5 w-3.5" />}>
          Deploy
        </Button>
        {onEdit && (
          <Button size="sm" variant="ghost" onClick={onEdit} icon={<Pencil className="h-3.5 w-3.5" />}>
            Edit
          </Button>
        )}
        {onDelete && (
          <Button size="sm" variant="ghost" onClick={onDelete} icon={<Trash2 className="h-3.5 w-3.5 text-red-500" />} />
        )}
      </div>
    </div>
  )
}

/* ---- Container Row Sub-Component ---- */

function ContainerRow({
  container: c,
  serverHost,
  serverId,
  actionLoading,
  logsOpen,
  logsContent,
  logsLoading,
  onAction,
  onViewLogs
}: {
  container: ContainerInfo
  serverHost: string
  serverId: string
  actionLoading: string | null
  logsOpen: boolean
  logsContent: string
  logsLoading: boolean
  onAction: (action: 'start' | 'stop' | 'restart' | 'remove', name: string) => void
  onViewLogs: (name: string) => void
}) {
  const isRunning = c.state === 'running'
  const portMatches = [...(c.ports || '').matchAll(/0\.0\.0\.0:(\d+)->/g)]
  const hostPorts = portMatches.map((m) => m[1])

  return (
    <div className="rounded-lg border border-gray-200 bg-white dark:border-gray-700 dark:bg-gray-850">
      <div className="flex items-center justify-between px-2.5 py-2">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <span
              className={`h-2 w-2 shrink-0 rounded-full ${
                isRunning ? 'bg-green-500' : c.state === 'exited' ? 'bg-red-500' : 'bg-amber-500'
              }`}
            />
            <span className="truncate text-xs font-medium text-gray-800 dark:text-gray-200">
              {c.name}
            </span>
          </div>
          <div className="ml-3.5 truncate text-[10px] text-gray-500">{c.status}</div>
        </div>

        {/* Port badges */}
        {hostPorts.length > 0 && (
          <div className="ml-2 flex shrink-0 gap-1">
            {hostPorts.map((port) => (
              <a
                key={port}
                href={`http://${serverHost}:${port}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-0.5 rounded bg-blue-50 px-1.5 py-0.5 text-[10px] font-mono text-blue-700 hover:bg-blue-100 dark:bg-blue-950 dark:text-blue-300 dark:hover:bg-blue-900"
                title={`Open http://${serverHost}:${port}`}
              >
                :{port}
                <ExternalLink className="h-2.5 w-2.5" />
              </a>
            ))}
          </div>
        )}
      </div>

      {/* Action buttons */}
      <div className="flex items-center gap-0.5 border-t border-gray-100 px-1.5 py-1 dark:border-gray-700">
        {isRunning ? (
          <>
            <ActionBtn
              icon={<Square className="h-3 w-3" />}
              label="Stop"
              loading={actionLoading === `stop-${c.name}`}
              onClick={() => onAction('stop', c.name)}
              variant="danger"
            />
            <ActionBtn
              icon={<RotateCcw className="h-3 w-3" />}
              label="Restart"
              loading={actionLoading === `restart-${c.name}`}
              onClick={() => onAction('restart', c.name)}
            />
          </>
        ) : (
          <>
            <ActionBtn
              icon={<Play className="h-3 w-3" />}
              label="Start"
              loading={actionLoading === `start-${c.name}`}
              onClick={() => onAction('start', c.name)}
              variant="success"
            />
            <ActionBtn
              icon={<Trash className="h-3 w-3" />}
              label="Remove"
              loading={actionLoading === `remove-${c.name}`}
              onClick={() => onAction('remove', c.name)}
              variant="danger"
            />
          </>
        )}
        <ActionBtn
          icon={<ScrollText className="h-3 w-3" />}
          label="Logs"
          active={logsOpen}
          onClick={() => onViewLogs(c.name)}
        />
      </div>

      {/* Logs panel */}
      {logsOpen && (
        <div className="border-t border-gray-100 dark:border-gray-700">
          {logsLoading ? (
            <div className="px-3 py-2 text-xs text-gray-500">Loading logs...</div>
          ) : (
            <pre className="max-h-48 overflow-auto whitespace-pre-wrap break-all bg-gray-950 px-3 py-2 font-mono text-[10px] leading-relaxed text-gray-300">
              {logsContent || 'No logs available'}
            </pre>
          )}
        </div>
      )}
    </div>
  )
}

/* ---- Tiny action button ---- */

function ActionBtn({
  icon,
  label,
  loading,
  active,
  onClick,
  variant
}: {
  icon: React.ReactNode
  label: string
  loading?: boolean
  active?: boolean
  onClick: () => void
  variant?: 'danger' | 'success'
}) {
  const colorClass =
    variant === 'danger'
      ? 'text-red-600 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950'
      : variant === 'success'
        ? 'text-green-600 hover:bg-green-50 dark:text-green-400 dark:hover:bg-green-950'
        : active
          ? 'text-blue-600 bg-blue-50 dark:text-blue-400 dark:bg-blue-950'
          : 'text-gray-500 hover:bg-gray-100 dark:text-gray-400 dark:hover:bg-gray-800'

  return (
    <button
      onClick={onClick}
      disabled={loading}
      title={label}
      className={`inline-flex items-center gap-1 rounded px-1.5 py-1 text-[10px] font-medium transition-colors disabled:opacity-50 ${colorClass}`}
    >
      {loading ? (
        <svg className="h-3 w-3 animate-spin" viewBox="0 0 24 24" fill="none">
          <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
          <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
        </svg>
      ) : (
        icon
      )}
      {label}
    </button>
  )
}
