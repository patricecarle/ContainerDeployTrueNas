import { useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { Server, Rocket, Clock, AlertTriangle } from 'lucide-react'
import { useServerStore } from '../stores/server-store'
import { useLogStore } from '../stores/log-store'
import { ServerCard } from '../components/server/ServerCard'
import { Button } from '../components/common/Button'
import { Badge } from '../components/common/Badge'

export function DashboardPage() {
  const navigate = useNavigate()
  const { servers, statuses, fetchServers } = useServerStore()
  const { history, fetchHistory } = useLogStore()

  useEffect(() => {
    fetchServers()
    fetchHistory(undefined, 5)
  }, [])

  const recentDeploys = history.slice(0, 5)
  const successCount = history.filter((h) => h.status === 'success').length
  const failCount = history.filter((h) => h.status === 'failed').length

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-gray-900 dark:text-gray-100">Dashboard</h1>
        <Button onClick={() => navigate('/deploy')} icon={<Rocket className="h-4 w-4" />}>
          New Deployment
        </Button>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-4 gap-4">
        <div className="rounded-xl border border-gray-200 bg-white p-4 dark:border-gray-700 dark:bg-gray-900">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-blue-50 dark:bg-blue-950">
              <Server className="h-5 w-5 text-blue-600" />
            </div>
            <div>
              <p className="text-2xl font-bold text-gray-900 dark:text-gray-100">{servers.length}</p>
              <p className="text-xs text-gray-500">Servers</p>
            </div>
          </div>
        </div>
        <div className="rounded-xl border border-gray-200 bg-white p-4 dark:border-gray-700 dark:bg-gray-900">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-green-50 dark:bg-green-950">
              <Rocket className="h-5 w-5 text-green-600" />
            </div>
            <div>
              <p className="text-2xl font-bold text-gray-900 dark:text-gray-100">{successCount}</p>
              <p className="text-xs text-gray-500">Successful Deploys</p>
            </div>
          </div>
        </div>
        <div className="rounded-xl border border-gray-200 bg-white p-4 dark:border-gray-700 dark:bg-gray-900">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-red-50 dark:bg-red-950">
              <AlertTriangle className="h-5 w-5 text-red-600" />
            </div>
            <div>
              <p className="text-2xl font-bold text-gray-900 dark:text-gray-100">{failCount}</p>
              <p className="text-xs text-gray-500">Failed Deploys</p>
            </div>
          </div>
        </div>
        <div className="rounded-xl border border-gray-200 bg-white p-4 dark:border-gray-700 dark:bg-gray-900">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-purple-50 dark:bg-purple-950">
              <Clock className="h-5 w-5 text-purple-600" />
            </div>
            <div>
              <p className="text-2xl font-bold text-gray-900 dark:text-gray-100">{history.length}</p>
              <p className="text-xs text-gray-500">Total Deployments</p>
            </div>
          </div>
        </div>
      </div>

      {/* Servers */}
      <div>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-lg font-semibold text-gray-900 dark:text-gray-100">Servers</h2>
          <Button size="sm" variant="secondary" onClick={() => navigate('/servers')}>
            Manage
          </Button>
        </div>

        {servers.length === 0 ? (
          <div className="rounded-xl border border-dashed border-gray-300 bg-white p-8 text-center dark:border-gray-600 dark:bg-gray-900">
            <Server className="mx-auto h-8 w-8 text-gray-400" />
            <p className="mt-2 text-sm text-gray-500">No servers configured yet.</p>
            <Button size="sm" className="mt-3" onClick={() => navigate('/servers')}>
              Add Server
            </Button>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
            {servers.map((server) => (
              <ServerCard
                key={server.id}
                server={server}
                status={statuses.get(server.id)}
              />
            ))}
          </div>
        )}
      </div>

      {/* Recent Deployments */}
      {recentDeploys.length > 0 && (
        <div>
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-lg font-semibold text-gray-900 dark:text-gray-100">
              Recent Deployments
            </h2>
            <Button size="sm" variant="secondary" onClick={() => navigate('/logs')}>
              View All
            </Button>
          </div>
          <div className="space-y-2">
            {recentDeploys.map((r) => (
              <div
                key={r.deployId}
                className="flex items-center justify-between rounded-lg border border-gray-200 bg-white px-4 py-3 dark:border-gray-700 dark:bg-gray-900"
              >
                <div className="flex items-center gap-3">
                  <Badge
                    variant={
                      r.status === 'success' ? 'success' : r.status === 'failed' ? 'error' : 'info'
                    }
                    dot
                  >
                    {r.status}
                  </Badge>
                  <div>
                    <span className="text-sm font-medium text-gray-900 dark:text-gray-100">
                      {r.serverName}
                    </span>
                    <span className="ml-2 text-sm text-gray-500">
                      {r.repoUrl.split('/').pop()?.replace('.git', '')}@{r.branch}
                    </span>
                  </div>
                </div>
                <div className="text-xs text-gray-400">
                  {new Date(r.startedAt).toLocaleString()}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
