#!/usr/bin/env node
import { Command } from 'commander'
import { serversCommand } from './commands/servers'
import { deployCommand } from './commands/deploy'
import { statusCommand } from './commands/status'
import { logsCommand } from './commands/logs'

const program = new Command()

program
  .name('truenas-deploy')
  .description('Deploy containers to TrueNAS servers over SSH')
  .version('1.0.0')

program.addCommand(serversCommand)
program.addCommand(deployCommand)
program.addCommand(statusCommand)
program.addCommand(logsCommand)

program.parse()
