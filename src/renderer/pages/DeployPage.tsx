import { useState, useEffect } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Rocket } from 'lucide-react'
import { useServerStore } from '../stores/server-store'
import { useDeployStore } from '../stores/deploy-store'
import { useDeployEvents } from '../hooks/useDeployEvents'
import { Input } from '../components/common/Input'
import { Button } from '../components/common/Button'
import { Badge } from '../components/common/Badge'
import { Tooltip, LabelWithHelp } from '../components/common/Tooltip'
import { CommitBrowser } from '../components/deploy/CommitBrowser'
import { DeployStepIndicator } from '../components/deploy/DeployStepIndicator'
import { TerminalOutput } from '../components/logs/TerminalOutput'
import type { DeployRequest } from '@shared/types'

export function DeployPage() {
  const [searchParams] = useSearchParams()
  const preselectedServer = searchParams.get('server')

  const { servers, fetchServers } = useServerStore()
  const {
    steps,
    logs,
    result,
    deploying,
    commits,
    fetchingCommits,
    startDeploy,
    cancelDeploy,
    fetchCommits,
    clearState
  } = useDeployStore()

  useDeployEvents()

  const [serverId, setServerId] = useState(preselectedServer ?? '')

  // Sync with URL param when navigating from a server card
  useEffect(() => {
    if (preselectedServer) {
      setServerId(preselectedServer)
    }
  }, [preselectedServer])
  const [repoUrl, setRepoUrl] = useState('')
  const [branch, setBranch] = useState('main')
  const [selectedCommit, setSelectedCommit] = useState<string | null>(null)
  const [subDirectory, setSubDirectory] = useState('')
  const [dryRun, setDryRun] = useState(false)
  const [forceRebuild, setForceRebuild] = useState(false)
  const [gitToken, setGitToken] = useState('')
  const [healthCheckUrl, setHealthCheckUrl] = useState('')
  const [envVarInput, setEnvVarInput] = useState('')
  const [commitError, setCommitError] = useState('')
  const [showToken, setShowToken] = useState(false)

  useEffect(() => {
    fetchServers()
    return () => clearState()
  }, [])

  const handleFetchCommits = async () => {
    if (!repoUrl) return
    setCommitError('')
    try {
      await fetchCommits(repoUrl, branch, gitToken || undefined)
    } catch (err) {
      setCommitError(err instanceof Error ? err.message : String(err))
    }
  }

  const handleDeploy = async () => {
    if (!serverId || !repoUrl) return

    const selectedServer = servers.find((s) => s.id === serverId)
    if (!selectedServer) return

    const repoName = repoUrl.split('/').pop()?.replace('.git', '') ?? repoUrl
    const deployPath = `${selectedServer.deployBasePath}/${repoName}`
    const commitLabel = selectedCommit ? selectedCommit.substring(0, 7) : `latest on ${branch}`

    const confirmed = confirm(
      `Deploy Confirmation\n\n` +
      `Repository: ${repoName}\n` +
      `Branch: ${branch}\n` +
      `Commit: ${commitLabel}\n` +
      `Server: ${selectedServer.name} (${selectedServer.host})\n` +
      `Path: ${deployPath}\n` +
      `${dryRun ? '\nMode: DRY RUN (no changes will be made)\n' : ''}` +
      `\nProceed with deployment?`
    )
    if (!confirmed) return

    const envVars: Record<string, string> = {}
    if (envVarInput.trim()) {
      for (const line of envVarInput.split('\n')) {
        const [key, ...val] = line.split('=')
        if (key?.trim() && val.length > 0) {
          envVars[key.trim()] = val.join('=').trim()
        }
      }
    }

    const request: DeployRequest = {
      serverId,
      repoUrl,
      branch,
      commit: selectedCommit ?? undefined,
      subDirectory: subDirectory || undefined,
      envVars,
      dryRun,
      forceRebuild,
      gitToken: gitToken || undefined,
      healthCheckUrl: healthCheckUrl || undefined,
      healthCheckTimeoutSec: 60
    }

    await startDeploy(request)
  }

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold text-gray-900 dark:text-gray-100">Deploy</h1>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Left: Configuration */}
        <div className="space-y-4 rounded-xl border border-gray-200 bg-white p-5 dark:border-gray-700 dark:bg-gray-900">
          <h2 className="text-lg font-semibold text-gray-900 dark:text-gray-100">Configuration</h2>

          {/* Server selector */}
          <div className="space-y-1">
            <LabelWithHelp
              label="Target Server"
              tooltip="The TrueNAS server where the application will be deployed. Add servers in the Servers page first."
            />
            <select
              value={serverId}
              onChange={(e) => setServerId(e.target.value)}
              className="block w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm dark:border-gray-600 dark:bg-gray-800 dark:text-gray-100"
            >
              <option value="">Select a server...</option>
              {servers.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} ({s.host})
                </option>
              ))}
            </select>
            {servers.length === 0 && (
              <p className="text-xs text-amber-600 dark:text-amber-400">
                No servers configured yet. Go to the Servers page to add one first.
              </p>
            )}
          </div>

          <Input
            label="Repository URL"
            value={repoUrl}
            onChange={(e) => setRepoUrl(e.target.value)}
            placeholder="https://github.com/user/repo.git"
            tooltip={
              <span>
                The Git repository URL to deploy. Supports GitHub, GitLab, Bitbucket, or any HTTPS git URL.
                <br /><br />
                <strong>Examples:</strong>
                <br /><code>https://github.com/user/my-app.git</code>
                <br /><code>https://gitlab.com/team/project.git</code>
                <br /><br />
                The repo must contain a <code>docker-compose.yml</code> or <code>Dockerfile</code> at its root (or in the subdirectory you specify).
                <br /><br />
                For private repos, provide a GitHub token below.
              </span>
            }
          />

          <div className="grid grid-cols-2 gap-3">
            <Input
              label="Branch"
              value={branch}
              onChange={(e) => setBranch(e.target.value)}
              tooltip={
                <span>
                  The git branch to deploy from (e.g. <code>main</code>, <code>develop</code>, <code>release/v2</code>).
                  <br /><br />
                  If you also select a specific commit below, the branch is used for the initial clone/pull, then the selected commit is checked out.
                </span>
              }
            />
            <Input
              label="Subdirectory"
              value={subDirectory}
              onChange={(e) => setSubDirectory(e.target.value)}
              hint="Optional"
              tooltip={
                <span>
                  If the <code>docker-compose.yml</code> or <code>Dockerfile</code> is not at the repository root, specify the subfolder path here.
                  <br /><br />
                  <strong>Example:</strong> If your Dockerfile is at <code>services/api/Dockerfile</code>, enter <code>services/api</code>.
                  <br /><br />
                  Leave empty if the deploy files are at the repo root.
                </span>
              }
            />
          </div>

          <div className="relative">
          <Input
            label="GitHub Token"
            type={showToken ? 'text' : 'password'}
            value={gitToken}
            onChange={(e) => setGitToken(e.target.value)}
            autoComplete="off"
            data-1p-ignore="true"
            data-lpignore="true"
            hint="Required for private repos and to browse commits"
            tooltip={
              <span>
                A GitHub Personal Access Token for accessing private repositories and fetching commit history.
                <br /><br />
                <strong>How to create one:</strong>
                <ol className="mt-1 list-inside list-decimal space-y-0.5">
                  <li>Go to <strong>github.com &gt; Settings &gt; Developer settings &gt; Personal access tokens &gt; Tokens (classic)</strong></li>
                  <li>Click "Generate new token (classic)"</li>
                  <li>Select scope: <code>repo</code> (full control of private repositories)</li>
                  <li>Copy the generated token (starts with <code>ghp_</code>)</li>
                </ol>
                <br />
                For public repos, a token is optional but recommended to avoid GitHub API rate limits when browsing commits.
                <br /><br />
                The token is never stored on disk and is redacted from all logs.
              </span>
            }
          />
          <button
            type="button"
            onClick={() => setShowToken(!showToken)}
            className="absolute right-2 top-7 text-xs text-gray-500 hover:text-gray-700 dark:hover:text-gray-300"
          >
            {showToken ? 'Hide' : 'Show'}
          </button>
          </div>

          {/* Commit browser */}
          <CommitBrowser
            commits={commits}
            loading={fetchingCommits}
            selectedCommit={selectedCommit}
            onSelect={setSelectedCommit}
            onFetch={handleFetchCommits}
            error={commitError}
          />

          <Input
            label="Health Check URL"
            value={healthCheckUrl}
            onChange={(e) => setHealthCheckUrl(e.target.value)}
            placeholder="http://localhost:8080/health"
            hint="Optional — verified after deploy via SSH curl on the server"
            tooltip={
              <span>
                An HTTP URL that will be called <em>from the TrueNAS server</em> after deployment to verify the app is running.
                <br /><br />
                The tool will poll this URL every 5 seconds for up to 60 seconds, expecting an HTTP 2xx response.
                <br /><br />
                <strong>Examples:</strong>
                <br /><code>http://localhost:8080/health</code>
                <br /><code>http://localhost:3000/api/status</code>
                <br /><br />
                Use <code>localhost</code> since the check runs on the server itself. Use the port your app exposes in its docker-compose or Dockerfile.
                <br /><br />
                If left empty, the tool just checks that Docker containers are in a "running" state.
              </span>
            }
          />

          <div className="space-y-1">
            <LabelWithHelp
              label="Environment Variables"
              tooltip={
                <span>
                  Variables written to a <code>.env</code> file in the repo directory before building.
                  Docker Compose automatically reads <code>.env</code> files.
                  <br /><br />
                  <strong>Format:</strong> One variable per line as <code>KEY=VALUE</code>
                  <br /><br />
                  <strong>Examples:</strong>
                  <br /><code>DATABASE_URL=postgres://user:pass@db:5432/app</code>
                  <br /><code>NODE_ENV=production</code>
                  <br /><code>API_KEY=your-secret-key</code>
                  <br /><br />
                  These override any existing <code>.env</code> file in the repository.
                </span>
              }
            />
            <textarea
              value={envVarInput}
              onChange={(e) => setEnvVarInput(e.target.value)}
              placeholder={"DB_HOST=localhost\nDB_PORT=5432"}
              rows={3}
              className="block w-full rounded-lg border border-gray-300 bg-white px-3 py-2 font-mono text-sm dark:border-gray-600 dark:bg-gray-800 dark:text-gray-100"
            />
            <p className="text-xs text-gray-500">One per line: KEY=VALUE</p>
          </div>

          <div className="flex items-center gap-6">
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={dryRun}
                onChange={(e) => setDryRun(e.target.checked)}
                className="rounded text-blue-600"
              />
              Dry Run
              <Tooltip
                content={
                  <span>
                    Simulates the deployment without making any changes on the server.
                    <br /><br />
                    Steps 1-6 (connect, detect, check deps, clone/pull, detect method) run normally.
                    Build, stop, start, and health check are <strong>skipped</strong>.
                    <br /><br />
                    Use this to verify your configuration is correct before committing to a real deploy.
                  </span>
                }
              />
            </label>
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={forceRebuild}
                onChange={(e) => setForceRebuild(e.target.checked)}
                className="rounded text-blue-600"
              />
              Force Rebuild
              <Tooltip
                content={
                  <span>
                    Builds Docker images from scratch, ignoring cached layers (<code>--no-cache</code>).
                    <br /><br />
                    Use this when you need a completely clean build, e.g. after changing base images or system dependencies.
                    <br /><br />
                    Normal builds reuse cached layers and are much faster.
                  </span>
                }
              />
            </label>
          </div>

          <div className="flex gap-3 pt-2">
            <Button
              onClick={handleDeploy}
              loading={deploying}
              disabled={!serverId || !repoUrl}
              icon={<Rocket className="h-4 w-4" />}
            >
              {dryRun ? 'Dry Run' : 'Deploy'}
            </Button>
            {deploying && (
              <Button variant="danger" onClick={cancelDeploy}>
                Cancel
              </Button>
            )}
          </div>
        </div>

        {/* Right: Progress & Output */}
        <div className="space-y-4">
          {/* Result banner */}
          {result && (
            <div
              className={`rounded-xl border px-5 py-4 ${
                result.status === 'success'
                  ? 'border-green-200 bg-green-50 dark:border-green-800 dark:bg-green-950'
                  : result.status === 'dry-run'
                    ? 'border-blue-200 bg-blue-50 dark:border-blue-800 dark:bg-blue-950'
                    : 'border-red-200 bg-red-50 dark:border-red-800 dark:bg-red-950'
              }`}
            >
              <div className="flex items-center gap-2">
                <Badge
                  variant={
                    result.status === 'success'
                      ? 'success'
                      : result.status === 'dry-run'
                        ? 'info'
                        : 'error'
                  }
                >
                  {result.status.toUpperCase()}
                </Badge>
                {result.version && (
                  <code className="text-sm font-mono">{result.version}</code>
                )}
              </div>
              {result.errorMessage && (
                <p className="mt-2 text-sm text-red-700 dark:text-red-300">
                  {result.errorMessage}
                </p>
              )}
              {result.rollbackPerformed && (
                <p className="mt-1 text-sm text-amber-700 dark:text-amber-300">
                  Automatic rollback was performed.
                </p>
              )}
            </div>
          )}

          {/* Step indicator */}
          {steps.length > 0 && (
            <div className="rounded-xl border border-gray-200 bg-white p-5 dark:border-gray-700 dark:bg-gray-900">
              <h3 className="mb-3 text-sm font-semibold text-gray-700 dark:text-gray-300">
                Pipeline Steps
              </h3>
              <DeployStepIndicator steps={steps} />
            </div>
          )}

          {/* Terminal output */}
          {logs.length > 0 && (
            <div>
              <h3 className="mb-2 text-sm font-semibold text-gray-700 dark:text-gray-300">
                Output
              </h3>
              <TerminalOutput lines={logs} maxHeight="500px" />
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
