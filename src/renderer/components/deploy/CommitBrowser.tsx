import { GitCommit } from 'lucide-react'
import type { GitCommitInfo } from '@shared/types'
import { Button } from '../common/Button'

interface CommitBrowserProps {
  commits: GitCommitInfo[]
  loading: boolean
  selectedCommit: string | null
  onSelect: (sha: string | null) => void
  onFetch: () => void
  error?: string
}

export function CommitBrowser({
  commits,
  loading,
  selectedCommit,
  onSelect,
  onFetch,
  error
}: CommitBrowserProps) {
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <label className="block text-sm font-medium text-gray-700 dark:text-gray-300">
          Select Commit
        </label>
        <Button size="sm" variant="secondary" loading={loading} onClick={onFetch}>
          Fetch Commits
        </Button>
      </div>

      {error && (
        <p className="text-xs text-red-600 dark:text-red-400">{error}</p>
      )}

      {commits.length > 0 && (
        <div className="max-h-64 space-y-1 overflow-y-auto rounded-lg border border-gray-200 bg-gray-50 p-1 dark:border-gray-700 dark:bg-gray-800">
          {/* Branch HEAD option */}
          <button
            type="button"
            onClick={() => onSelect(null)}
            className={`flex w-full items-center gap-2 rounded-md px-3 py-2 text-left text-sm transition-colors ${
              selectedCommit === null
                ? 'bg-blue-100 text-blue-800 dark:bg-blue-900/50 dark:text-blue-200'
                : 'hover:bg-gray-100 dark:hover:bg-gray-700'
            }`}
          >
            <GitCommit className="h-4 w-4 shrink-0 text-gray-400" />
            <div className="flex-1 truncate">
              <span className="font-medium">Latest (branch HEAD)</span>
            </div>
          </button>

          {commits.map((commit) => (
            <button
              key={commit.sha}
              type="button"
              onClick={() => onSelect(commit.sha)}
              className={`flex w-full items-center gap-2 rounded-md px-3 py-2 text-left text-sm transition-colors ${
                selectedCommit === commit.sha
                  ? 'bg-blue-100 text-blue-800 dark:bg-blue-900/50 dark:text-blue-200'
                  : 'hover:bg-gray-100 dark:hover:bg-gray-700'
              }`}
            >
              <GitCommit className="h-4 w-4 shrink-0 text-gray-400" />
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <code className="shrink-0 text-xs font-mono text-blue-600 dark:text-blue-400">
                    {commit.shortSha}
                  </code>
                  <span className="truncate">{commit.message}</span>
                </div>
                <div className="text-xs text-gray-500">
                  {commit.author} &middot; {new Date(commit.date).toLocaleDateString()}
                </div>
              </div>
            </button>
          ))}
        </div>
      )}

      {commits.length === 0 && !loading && (
        <p className="text-xs text-gray-500">
          Click "Fetch Commits" to browse available commits from GitHub.
        </p>
      )}
    </div>
  )
}
