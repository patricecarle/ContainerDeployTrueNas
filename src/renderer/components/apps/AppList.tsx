import { Box } from 'lucide-react'
import type { DeployedApp } from '@shared/types'
import { Badge } from '../common/Badge'

interface AppListProps {
  apps: DeployedApp[]
  selectedApp: DeployedApp | null
  onSelect: (app: DeployedApp) => void
  loading: boolean
}

export function AppList({ apps, selectedApp, onSelect, loading }: AppListProps) {
  if (loading) {
    return (
      <div className="flex items-center justify-center py-12 text-sm text-gray-500">
        <svg className="mr-2 h-4 w-4 animate-spin" viewBox="0 0 24 24" fill="none">
          <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
          <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
        </svg>
        Scanning apps...
      </div>
    )
  }

  if (apps.length === 0) {
    return (
      <div className="py-12 text-center text-sm text-gray-500">
        <Box className="mx-auto mb-2 h-8 w-8 text-gray-300" />
        No apps found on this server.
      </div>
    )
  }

  return (
    <div className="space-y-1">
      {apps.map((app) => {
        const isSelected = selectedApp?.path === app.path
        const runningCount = app.containers.filter((c) => c.state === 'running').length
        const totalCount = app.containers.length

        return (
          <button
            key={app.path}
            onClick={() => onSelect(app)}
            className={`flex w-full items-start gap-3 rounded-lg px-3 py-2.5 text-left transition-colors ${
              isSelected
                ? 'bg-blue-50 ring-1 ring-blue-200 dark:bg-blue-950 dark:ring-blue-800'
                : 'hover:bg-gray-50 dark:hover:bg-gray-800'
            }`}
          >
            <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-gray-100 dark:bg-gray-800">
              <Box className={`h-4 w-4 ${isSelected ? 'text-blue-600' : 'text-gray-500'}`} />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <span className="truncate text-sm font-medium text-gray-900 dark:text-gray-100">
                  {app.name}
                </span>
                {!app.managedByTool && (
                  <Badge variant="neutral">manual</Badge>
                )}
              </div>
              <div className="mt-0.5 flex items-center gap-2 text-xs text-gray-500">
                {totalCount > 0 ? (
                  <span className="flex items-center gap-1">
                    <span
                      className={`h-1.5 w-1.5 rounded-full ${
                        runningCount === totalCount
                          ? 'bg-green-500'
                          : runningCount > 0
                            ? 'bg-amber-500'
                            : 'bg-red-500'
                      }`}
                    />
                    {runningCount}/{totalCount} running
                  </span>
                ) : (
                  <span>No containers</span>
                )}
                {app.branch && (
                  <span className="truncate text-gray-400">@{app.branch}</span>
                )}
              </div>
              {app.lastDeploy && (
                <div className="mt-0.5 text-[10px] text-gray-400">
                  Last deploy: {new Date(app.lastDeploy.startedAt).toLocaleDateString()}
                </div>
              )}
            </div>
          </button>
        )
      })}
    </div>
  )
}
