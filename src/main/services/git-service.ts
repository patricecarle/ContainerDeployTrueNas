import type { GitCommitInfo } from '@shared/types'
import { GitError } from '@shared/errors'
import { shellEscape } from '../util/shell-escape'
import type { SSHService } from './ssh-service'
import type { LogService } from './log-service'

export class GitService {
  constructor(
    private ssh: SSHService,
    private log: LogService
  ) {}

  async repoExists(serverId: string, path: string): Promise<boolean> {
    const result = await this.ssh.exec(serverId, `test -d ${path}/.git && echo exists`)
    return result.stdout.trim() === 'exists'
  }

  async clone(
    serverId: string,
    repoUrl: string,
    targetPath: string,
    options?: { branch?: string; depth?: number; token?: string }
  ): Promise<void> {
    const authUrl = this.buildAuthUrl(repoUrl, options?.token)
    const args = ['git', 'clone']

    if (options?.branch) {
      args.push('-b', options.branch)
    }
    if (options?.depth) {
      args.push('--depth', String(options.depth))
    }

    args.push(authUrl, targetPath)

    const cmd = args.map((a) => (a === 'git' || a === 'clone' || a === '-b' || a === '--depth' ? a : shellEscape(a))).join(' ')

    this.log.info('GitService', `Cloning ${repoUrl} to ${targetPath}`, { serverId })
    const result = await this.ssh.exec(serverId, cmd, {
      timeout: 300_000,
      onStdout: (data) => this.log.debug('GitService', data, { serverId }),
      onStderr: (data) => this.log.debug('GitService', data, { serverId })
    })

    if (result.code !== 0) {
      throw new GitError(`Git clone failed: ${result.stderr}`)
    }
  }

  async pull(
    serverId: string,
    repoPath: string,
    branch?: string
  ): Promise<{ updated: boolean; newCommit: string }> {
    const beforeCommit = await this.getCurrentCommit(serverId, repoPath)

    const cmd = branch
      ? `cd ${shellEscape(repoPath)} && git fetch origin && git reset --hard origin/${shellEscape(branch)}`
      : `cd ${shellEscape(repoPath)} && git pull --ff-only`

    this.log.info('GitService', `Pulling latest in ${repoPath}`, { serverId })
    const result = await this.ssh.exec(serverId, cmd, {
      timeout: 120_000,
      onStdout: (data) => this.log.debug('GitService', data, { serverId }),
      onStderr: (data) => this.log.debug('GitService', data, { serverId })
    })

    if (result.code !== 0) {
      throw new GitError(`Git pull failed: ${result.stderr}`)
    }

    const afterCommit = await this.getCurrentCommit(serverId, repoPath)
    return { updated: beforeCommit !== afterCommit, newCommit: afterCommit }
  }

  async checkout(serverId: string, repoPath: string, ref: string): Promise<void> {
    const cmd = `cd ${shellEscape(repoPath)} && git checkout ${shellEscape(ref)}`
    this.log.info('GitService', `Checking out ${ref} in ${repoPath}`, { serverId })
    const result = await this.ssh.exec(serverId, cmd, { timeout: 30_000 })

    if (result.code !== 0) {
      throw new GitError(`Git checkout failed: ${result.stderr}`)
    }
  }

  async getCurrentCommit(serverId: string, repoPath: string): Promise<string> {
    const result = await this.ssh.exec(
      serverId,
      `cd ${shellEscape(repoPath)} && git rev-parse HEAD`
    )
    if (result.code !== 0) {
      throw new GitError(`Failed to get current commit: ${result.stderr}`)
    }
    return result.stdout.trim()
  }

  async getCurrentBranch(serverId: string, repoPath: string): Promise<string> {
    const result = await this.ssh.exec(
      serverId,
      `cd ${shellEscape(repoPath)} && git rev-parse --abbrev-ref HEAD`
    )
    if (result.code !== 0) {
      throw new GitError(`Failed to get current branch: ${result.stderr}`)
    }
    return result.stdout.trim()
  }

  /**
   * Fetch commits from GitHub API (works for both public and private repos with token).
   */
  async fetchCommitsFromGitHub(
    repoUrl: string,
    branch: string,
    token?: string,
    limit = 20
  ): Promise<GitCommitInfo[]> {
    const { owner, repo } = this.parseGitHubUrl(repoUrl)
    const apiUrl = `https://api.github.com/repos/${owner}/${repo}/commits?sha=${encodeURIComponent(branch)}&per_page=${limit}`

    const headers: Record<string, string> = {
      Accept: 'application/vnd.github.v3+json',
      'User-Agent': 'truenas-container-deploy'
    }
    if (token) {
      // Strip any non-ASCII characters (e.g. bullet chars from password field autofill)
      const cleanToken = token.replace(/[^\x20-\x7E]/g, '').trim()
      if (cleanToken) {
        headers.Authorization = `Bearer ${cleanToken}`
      }
    }

    const response = await fetch(apiUrl, { headers })
    if (!response.ok) {
      const body = await response.text().catch(() => '')
      const detail = response.status === 404
        ? `Repository "${owner}/${repo}" not found. Check that the URL is correct and the token has access.`
        : response.status === 401
          ? `Authentication failed. Check that your GitHub token is valid and has the "repo" scope.`
          : `${response.statusText}${body ? ': ' + body : ''}`
      throw new GitError(
        `GitHub API error ${response.status}: ${detail}`,
        { url: apiUrl }
      )
    }

    const data = (await response.json()) as Array<{
      sha: string
      commit: {
        message: string
        author: { name: string; date: string }
      }
    }>

    return data.map((item) => ({
      sha: item.sha,
      shortSha: item.sha.substring(0, 7),
      message: item.commit.message.split('\n')[0],
      author: item.commit.author.name,
      date: item.commit.author.date
    }))
  }

  private parseGitHubUrl(url: string): { owner: string; repo: string } {
    // Normalize: trim whitespace and trailing slashes/".git"
    const cleaned = url.trim().replace(/\/+$/, '').replace(/\.git$/, '')

    // Handle HTTPS: https://github.com/owner/repo
    const httpsMatch = cleaned.match(/github\.com[/:]([^/]+)\/([^/]+)$/)
    if (httpsMatch) {
      return { owner: httpsMatch[1], repo: httpsMatch[2] }
    }
    throw new GitError(`Cannot parse GitHub URL: "${url}". Expected format: https://github.com/owner/repo`)
  }

  private buildAuthUrl(repoUrl: string, token?: string): string {
    if (!token) return repoUrl
    if (repoUrl.startsWith('https://')) {
      return repoUrl.replace('https://', `https://${token}@`)
    }
    return repoUrl
  }
}
