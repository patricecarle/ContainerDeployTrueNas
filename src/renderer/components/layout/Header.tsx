import { useDeployStore } from '../../stores/deploy-store'

export function Header() {
  const { deploying } = useDeployStore()

  return (
    <header className="flex h-14 items-center justify-between border-b border-gray-200 bg-white px-6 dark:border-gray-800 dark:bg-gray-900">
      <div className="flex items-center gap-3">
        {deploying && (
          <div className="flex items-center gap-2">
            <div className="h-2 w-2 animate-pulse rounded-full bg-amber-500" />
            <span className="text-sm text-amber-600 dark:text-amber-400">Deploying...</span>
          </div>
        )}
      </div>
      <div className="text-xs text-gray-400">TrueNAS Container Deploy</div>
    </header>
  )
}
