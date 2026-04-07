import { Command } from 'commander'
import { CLIConfigManager } from '../cli-config-manager'
import { SSHService } from '../../main/services/ssh-service'
import { GitService } from '../../main/services/git-service'
import { EnvironmentDetector } from '../../main/services/environment-detector'
import { HistoryService } from '../../main/services/history-service'
import { LogService } from '../../main/services/log-service'
import { DeployService } from '../../main/services/deploy-service'
import type { DeployRequest } from '@shared/types'

export const deployCommand = new Command('deploy')
  .description('Deploy a repository to a TrueNAS server')
  .argument('<server>', 'Server name')
  .argument('<repo>', 'Git repository URL')
  .option('-b, --branch <branch>', 'Git branch', 'main')
  .option('-c, --commit <hash>', 'Specific commit hash to deploy')
  .option('--sub-dir <dir>', 'Subdirectory containing Dockerfile/docker-compose')
  .option('--dry-run', 'Simulate deployment without making changes', false)
  .option('--force-rebuild', 'Build without Docker cache', false)
  .option('-e, --env <keyval...>', 'Environment variables (KEY=VALUE)')
  .option('--health-url <url>', 'Health check URL')
  .option('--health-timeout <sec>', 'Health check timeout in seconds', '60')
  .option('--token <token>', 'GitHub token for private repos')
  .action(async (serverName: string, repoUrl: string, opts) => {
    const config = new CLIConfigManager()
    const server = await config.getServerByName(serverName)

    if (!server) {
      console.error(`Server "${serverName}" not found. Use "truenas-deploy servers list" to see available servers.`)
      process.exit(1)
    }

    const logService = LogService.getInstance(config.getLogDir())
    const ssh = new SSHService()
    const git = new GitService(ssh, logService)
    const envDetector = new EnvironmentDetector(ssh, logService)
    const history = new HistoryService(config.getHistoryDir())
    const deployService = new DeployService(ssh, git, envDetector, history, logService, config as any)

    // Parse env vars
    const envVars: Record<string, string> = {}
    if (opts.env) {
      for (const kv of opts.env) {
        const [key, ...valueParts] = kv.split('=')
        if (key && valueParts.length > 0) {
          envVars[key] = valueParts.join('=')
        }
      }
    }

    const request: DeployRequest = {
      serverId: server.id,
      repoUrl,
      branch: opts.branch,
      commit: opts.commit,
      subDirectory: opts.subDir,
      envVars,
      dryRun: opts.dryRun,
      forceRebuild: opts.forceRebuild,
      gitToken: opts.token,
      healthCheckUrl: opts.healthUrl,
      healthCheckTimeoutSec: parseInt(opts.healthTimeout, 10)
    }

    // Stream logs to console
    deployService.on('log', ({ message }: { message: string }) => {
      process.stdout.write(message.endsWith('\n') ? message : message + '\n')
    })

    deployService.on('step-update', ({ step }: { step: { name: string; status: string; message?: string } }) => {
      const icon =
        step.status === 'success' ? '✓' :
        step.status === 'failed' ? '✗' :
        step.status === 'running' ? '●' :
        step.status === 'skipped' ? '○' : '·'
      console.log(`  ${icon} ${step.name}${step.message ? ` — ${step.message}` : ''}`)
    })

    console.log(`\nDeploying ${repoUrl} to ${server.name}${opts.dryRun ? ' (DRY RUN)' : ''}`)
    console.log('─'.repeat(60))

    const result = await deployService.deploy(request)

    console.log('─'.repeat(60))
    if (result.status === 'success') {
      console.log(`\nDeployment successful! Version: ${result.version}`)
    } else if (result.status === 'dry-run') {
      console.log(`\nDry run complete. Version would be: ${result.version}`)
    } else if (result.status === 'rolled-back') {
      console.log(`\nDeployment failed — rolled back to previous version`)
      console.log(`Error: ${result.errorMessage}`)
      process.exit(1)
    } else {
      console.log(`\nDeployment failed: ${result.errorMessage}`)
      process.exit(1)
    }

    await ssh.disconnectAll()
  })
