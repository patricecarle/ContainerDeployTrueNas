import type { HistoryRecord } from '@shared/types'
import { Badge } from '../common/Badge'

const statusVariant = {
  success: 'success' as const,
  failed: 'error' as const,
  'rolled-back': 'warning' as const,
  'dry-run': 'info' as const,
  started: 'neutral' as const
}

export function HistoryTable({ records }: { records: HistoryRecord[] }) {
  if (records.length === 0) {
    return (
      <div className="py-12 text-center text-gray-500">
        No deployment history yet.
      </div>
    )
  }

  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-gray-200 text-left dark:border-gray-700">
            <th className="px-3 py-2 font-medium text-gray-600 dark:text-gray-400">Date</th>
            <th className="px-3 py-2 font-medium text-gray-600 dark:text-gray-400">Server</th>
            <th className="px-3 py-2 font-medium text-gray-600 dark:text-gray-400">Repository</th>
            <th className="px-3 py-2 font-medium text-gray-600 dark:text-gray-400">Version</th>
            <th className="px-3 py-2 font-medium text-gray-600 dark:text-gray-400">Status</th>
            <th className="px-3 py-2 font-medium text-gray-600 dark:text-gray-400">Duration</th>
          </tr>
        </thead>
        <tbody>
          {records.map((record) => {
            const repoName =
              record.repoUrl.split('/').pop()?.replace('.git', '') ?? record.repoUrl

            return (
              <tr
                key={record.deployId}
                className="border-b border-gray-100 hover:bg-gray-50 dark:border-gray-800 dark:hover:bg-gray-800/50"
              >
                <td className="px-3 py-2.5 text-gray-600 dark:text-gray-400">
                  {new Date(record.startedAt).toLocaleString()}
                </td>
                <td className="px-3 py-2.5 font-medium text-gray-900 dark:text-gray-100">
                  {record.serverName}
                </td>
                <td className="px-3 py-2.5">
                  <span className="text-gray-700 dark:text-gray-300">{repoName}</span>
                  <span className="ml-1 text-gray-400">@{record.branch}</span>
                </td>
                <td className="px-3 py-2.5">
                  <code className="text-xs text-blue-600 dark:text-blue-400">{record.version}</code>
                </td>
                <td className="px-3 py-2.5">
                  <Badge variant={statusVariant[record.status] ?? 'neutral'}>
                    {record.status}
                    {record.rollbackPerformed && ' (rolled back)'}
                  </Badge>
                </td>
                <td className="px-3 py-2.5 text-gray-600 dark:text-gray-400">
                  {(record.durationMs / 1000).toFixed(1)}s
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}
