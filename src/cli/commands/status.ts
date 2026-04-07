import { Command } from 'commander'
import { CLIConfigManager } from '../cli-config-manager'
import { SSHService } from '../../main/services/ssh-service'
import { EnvironmentDetector } from '../../main/services/environment-detector'
import { LogService } from '../../main/services/log-service'

export const statusCommand = new Command('status')
  .description('Check status of a TrueNAS server')
  .argument('<server>', 'Server name')
  .action(async (serverName: string) => {
    const config = new CLIConfigManager()
    const server = await config.getServerByName(serverName)

    if (!server) {
      console.error(`Server "${serverName}" not found`)
      process.exit(1)
    }

    const logService = LogService.getInstance(config.getLogDir())
    const ssh = new SSHService()
    const envDetector = new EnvironmentDetector(ssh, logService)

    try {
      console.log(`Connecting to ${server.name} (${server.host}:${server.port})...`)
      const sshConfig = await SSHService.buildConnectionConfig(server, config as any)
      await ssh.connect(server.id, sshConfig)

      const report = await envDetector.getEnvironmentReport(server.id)

      console.log(`\nServer: ${server.name}`)
      console.log('─'.repeat(50))
      console.log(`  Type:           TrueNAS ${report.serverType}`)
      console.log(`  Docker:         ${report.docker.available ? report.docker.version : 'Not available'}`)
      console.log(`  Docker Compose: ${report.dockerCompose.available ? report.dockerCompose.version : 'Not available'}`)
      console.log(`  Git:            ${report.git.available ? report.git.version : 'Not available'}`)

      if (report.diskSpace) {
        console.log(`  Disk (/mnt):    ${report.diskSpace.available} free (${report.diskSpace.percent} used)`)
      }

      // List running containers
      const containers = await ssh.exec(
        server.id,
        'docker ps --format "table {{.Names}}\\t{{.Image}}\\t{{.Status}}\\t{{.Ports}}" 2>/dev/null'
      )
      if (containers.code === 0 && containers.stdout.trim()) {
        console.log(`\nRunning Containers:`)
        console.log(containers.stdout)
      }

      await ssh.disconnect(server.id)
    } catch (err) {
      console.error(`Error: ${err instanceof Error ? err.message : String(err)}`)
      process.exit(1)
    }
  })
