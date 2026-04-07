import { Command } from 'commander'
import { CLIConfigManager } from '../cli-config-manager'
import { SSHService } from '../../main/services/ssh-service'

export const serversCommand = new Command('servers')
  .description('Manage TrueNAS server configurations')

serversCommand
  .command('list')
  .description('List all configured servers')
  .action(async () => {
    const config = new CLIConfigManager()
    const servers = await config.listServers()

    if (servers.length === 0) {
      console.log('No servers configured. Use "truenas-deploy servers add" to add one.')
      return
    }

    console.log('\nConfigured Servers:')
    console.log('─'.repeat(70))
    for (const s of servers) {
      console.log(`  ${s.name}`)
      console.log(`    Host: ${s.host}:${s.port}`)
      console.log(`    User: ${s.username}`)
      console.log(`    Auth: ${s.authMethod}`)
      console.log(`    Type: ${s.serverType ?? 'auto-detect'}`)
      console.log(`    Path: ${s.deployBasePath}`)
      if (s.tags.length > 0) console.log(`    Tags: ${s.tags.join(', ')}`)
      console.log()
    }
  })

serversCommand
  .command('add')
  .description('Add a new server configuration')
  .requiredOption('-n, --name <name>', 'Server name')
  .requiredOption('-H, --host <host>', 'Server hostname or IP')
  .option('-p, --port <port>', 'SSH port', '22')
  .requiredOption('-u, --username <username>', 'SSH username')
  .option('-a, --auth <method>', 'Auth method: key or password', 'key')
  .option('-k, --key-path <path>', 'Path to SSH private key')
  .option('--password <password>', 'SSH password (will be stored in keychain)')
  .option('-t, --type <type>', 'Server type: SCALE or CORE')
  .option('-d, --deploy-path <path>', 'Remote deploy base path', '/mnt/pool/apps')
  .option('--tags <tags>', 'Comma-separated tags')
  .action(async (opts) => {
    const config = new CLIConfigManager()

    try {
      const server = await config.createServer(
        {
          name: opts.name,
          host: opts.host,
          port: parseInt(opts.port, 10),
          username: opts.username,
          authMethod: opts.auth as 'key' | 'password',
          privateKeyPath: opts.keyPath,
          serverType: opts.type as 'SCALE' | 'CORE' | undefined,
          deployBasePath: opts.deployPath,
          tags: opts.tags ? opts.tags.split(',').map((t: string) => t.trim()) : []
        },
        opts.password
      )
      console.log(`Server "${server.name}" added successfully (id: ${server.id})`)
    } catch (err) {
      console.error(`Error: ${err instanceof Error ? err.message : String(err)}`)
      process.exit(1)
    }
  })

serversCommand
  .command('remove <name>')
  .description('Remove a server configuration')
  .action(async (name: string) => {
    const config = new CLIConfigManager()
    const server = await config.getServerByName(name)

    if (!server) {
      console.error(`Server "${name}" not found`)
      process.exit(1)
    }

    await config.deleteServer(server.id)
    console.log(`Server "${name}" removed`)
  })

serversCommand
  .command('test <name>')
  .description('Test SSH connection to a server')
  .action(async (name: string) => {
    const config = new CLIConfigManager()
    const server = await config.getServerByName(name)

    if (!server) {
      console.error(`Server "${name}" not found`)
      process.exit(1)
    }

    const ssh = new SSHService()
    try {
      console.log(`Testing connection to ${server.name} (${server.host}:${server.port})...`)
      const sshConfig = await SSHService.buildConnectionConfig(server, config as any)
      await ssh.connect(server.id, sshConfig)

      const result = await ssh.exec(server.id, 'echo "Connection successful" && uname -a')
      console.log(`Connected! ${result.stdout.trim()}`)

      await ssh.disconnect(server.id)
    } catch (err) {
      console.error(`Connection failed: ${err instanceof Error ? err.message : String(err)}`)
      process.exit(1)
    }
  })
