import { Command } from 'commander'
import { CLIConfigManager } from '../cli-config-manager'
import { HistoryService } from '../../main/services/history-service'

export const logsCommand = new Command('logs')
  .description('View deployment history for a server')
  .argument('<server>', 'Server name')
  .option('-n, --limit <n>', 'Number of records to show', '20')
  .option('--all', 'Show history for all servers', false)
  .action(async (serverName: string, opts) => {
    const config = new CLIConfigManager()
    const history = new HistoryService(config.getHistoryDir())
    const limit = parseInt(opts.limit, 10)

    if (opts.all) {
      const records = await history.listAll(limit)
      if (records.length === 0) {
        console.log('No deployment history found.')
        return
      }
      printHistory(records)
      return
    }

    const server = await config.getServerByName(serverName)
    if (!server) {
      console.error(`Server "${serverName}" not found`)
      process.exit(1)
    }

    const records = await history.list(server.id, limit)
    if (records.length === 0) {
      console.log(`No deployment history for "${serverName}".`)
      return
    }

    printHistory(records)
  })

function printHistory(records: Array<{ startedAt: string; serverName: string; repoUrl: string; branch: string; commit: string; status: string; version: string; durationMs: number; errorMessage?: string }>) {
  console.log('\nDeployment History:')
  console.log('─'.repeat(90))

  for (const r of records) {
    const date = new Date(r.startedAt).toLocaleString()
    const duration = `${(r.durationMs / 1000).toFixed(1)}s`
    const statusIcon = r.status === 'success' ? '✓' : r.status === 'failed' ? '✗' : r.status === 'dry-run' ? '○' : '⟲'
    const repoName = r.repoUrl.split('/').pop()?.replace('.git', '') ?? r.repoUrl

    console.log(`  ${statusIcon} ${date}  ${r.serverName}  ${repoName}@${r.branch}  ${r.version}  ${duration}  [${r.status}]`)
    if (r.errorMessage) {
      console.log(`    Error: ${r.errorMessage.split('\n')[0]}`)
    }
  }
  console.log()
}
