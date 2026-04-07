import { useEffect, useState } from 'react'
import { useLogStore } from '../stores/log-store'
import { useServerStore } from '../stores/server-store'
import { HistoryTable } from '../components/logs/HistoryTable'
import { Button } from '../components/common/Button'

export function LogsPage() {
  const { history, loading, fetchHistory } = useLogStore()
  const { servers, fetchServers } = useServerStore()
  const [filterServer, setFilterServer] = useState<string>('')
  const [filterStatus, setFilterStatus] = useState<string>('')

  useEffect(() => {
    fetchServers()
    fetchHistory(undefined, 100)
  }, [])

  const handleRefresh = () => {
    fetchHistory(filterServer || undefined, 100)
  }

  const filtered = history.filter((r) => {
    if (filterServer && r.serverId !== filterServer) return false
    if (filterStatus && r.status !== filterStatus) return false
    return true
  })

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-gray-900 dark:text-gray-100">Deployment History</h1>
        <Button variant="secondary" onClick={handleRefresh} loading={loading}>
          Refresh
        </Button>
      </div>

      <div className="flex gap-3">
        <select
          value={filterServer}
          onChange={(e) => setFilterServer(e.target.value)}
          className="rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm dark:border-gray-600 dark:bg-gray-800 dark:text-gray-100"
        >
          <option value="">All Servers</option>
          {servers.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>

        <select
          value={filterStatus}
          onChange={(e) => setFilterStatus(e.target.value)}
          className="rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm dark:border-gray-600 dark:bg-gray-800 dark:text-gray-100"
        >
          <option value="">All Statuses</option>
          <option value="success">Success</option>
          <option value="failed">Failed</option>
          <option value="rolled-back">Rolled Back</option>
          <option value="dry-run">Dry Run</option>
        </select>
      </div>

      <div className="rounded-xl border border-gray-200 bg-white dark:border-gray-700 dark:bg-gray-900">
        <HistoryTable records={filtered} />
      </div>
    </div>
  )
}
