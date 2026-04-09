import { useEffect, useState, useCallback } from 'react'
import { useServerStore } from '../stores/server-store'
import { useAppsStore } from '../stores/apps-store'
import { useLogStore } from '../stores/log-store'
import { IPC_CHANNELS } from '@shared/types'
import { AppList } from '../components/apps/AppList'
import { AppDetail } from '../components/apps/AppDetail'
import { Button } from '../components/common/Button'
import { RefreshCw, Boxes } from 'lucide-react'

export function AppsPage() {
  const { servers, fetchServers } = useServerStore()
  const {
    apps, selectedApp, loading, actionLoading, actionResult, actionLogs, streamLines,
    fetchApps, selectApp, updateApp, freshDeploy, rollbackApp, stopAll, startAll, fetchLogs,
    addStreamLine, clearActionResult
  } = useAppsStore()
  const { history, fetchHistory } = useLogStore()

  const [serverId, setServerId] = useState('')

  useEffect(() => {
    fetchServers()
  }, [])

  // Auto-select first server
  useEffect(() => {
    if (servers.length > 0 && !serverId) {
      setServerId(servers[0].id)
    }
  }, [servers])

  // Fetch apps when server changes
  useEffect(() => {
    if (serverId) {
      fetchApps(serverId)
      fetchHistory(serverId, 100)
    }
  }, [serverId])

  // Listen for streaming output
  useEffect(() => {
    const unsub = window.api.on(IPC_CHANNELS.APPS_OUTPUT, (data: unknown) => {
      const { message, timestamp } = data as { message: string; timestamp: string }
      addStreamLine({ message, timestamp })
    })
    return unsub
  }, [addStreamLine])

  // Filter history for selected app
  const appHistory = selectedApp
    ? history.filter((h) => {
        const repoName = h.repoUrl.split('/').pop()?.replace('.git', '') ?? ''
        return repoName === selectedApp.name
      })
    : []

  const handleRefresh = () => {
    if (serverId) {
      fetchApps(serverId)
      fetchHistory(serverId, 100)
    }
  }

  return (
    <div className="flex h-full gap-6">
      {/* Left panel — server selector + app list */}
      <div className="flex w-72 shrink-0 flex-col rounded-xl border border-gray-200 bg-white dark:border-gray-700 dark:bg-gray-900">
        <div className="space-y-3 border-b border-gray-200 p-4 dark:border-gray-700">
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-sm font-semibold text-gray-900 dark:text-gray-100">
              <Boxes className="h-4 w-4" />
              Apps
            </h2>
            <button
              onClick={handleRefresh}
              disabled={loading}
              className="rounded p-1 text-gray-400 hover:bg-gray-100 hover:text-gray-600 dark:hover:bg-gray-800"
              title="Refresh"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            </button>
          </div>
          <select
            value={serverId}
            onChange={(e) => {
              setServerId(e.target.value)
              selectApp(null)
            }}
            className="block w-full rounded-lg border border-gray-300 bg-white px-3 py-1.5 text-sm dark:border-gray-600 dark:bg-gray-800 dark:text-gray-100"
          >
            <option value="">Select server...</option>
            {servers.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name} ({s.host})
              </option>
            ))}
          </select>
        </div>

        <div className="flex-1 overflow-y-auto p-2">
          <AppList
            apps={apps}
            selectedApp={selectedApp}
            onSelect={selectApp}
            loading={loading}
          />
        </div>
      </div>

      {/* Right panel — app detail */}
      <div className="flex-1 overflow-y-auto">
        {selectedApp ? (
          <AppDetail
            app={selectedApp}
            actionLoading={actionLoading}
            actionResult={actionResult}
            actionLogs={actionLogs}
            streamLines={streamLines}
            history={appHistory}
            onUpdate={() => updateApp(serverId, selectedApp.path)}
            onFreshDeploy={() => freshDeploy(serverId, selectedApp.path)}
            onRollback={(commit) => rollbackApp(serverId, selectedApp.path, commit)}
            onStopAll={() => stopAll(serverId, selectedApp.path)}
            onStartAll={() => startAll(serverId, selectedApp.path)}
            onFetchLogs={() => fetchLogs(serverId, selectedApp.path)}
            onClearResult={clearActionResult}
          />
        ) : (
          <div className="flex h-full items-center justify-center text-gray-400">
            <div className="text-center">
              <Boxes className="mx-auto h-12 w-12 text-gray-300" />
              <p className="mt-3 text-sm">
                {serverId ? 'Select an app from the list' : 'Select a server to view apps'}
              </p>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
