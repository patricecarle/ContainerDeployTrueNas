import { EventEmitter } from 'events'
import { createLogger, format, transports, type Logger } from 'winston'
import { join } from 'path'
import { app } from 'electron'
import { LOG_REDACTION_PATTERNS } from '@shared/constants'

export type LogLevel = 'info' | 'warn' | 'error' | 'debug'

export interface LogEntry {
  timestamp: string
  level: LogLevel
  source: string
  message: string
  deployId?: string
  serverId?: string
}

function redact(message: string): string {
  let result = message
  for (const pattern of LOG_REDACTION_PATTERNS) {
    result = result.replace(pattern, '***REDACTED***')
  }
  return result
}

export class LogService extends EventEmitter {
  private logger: Logger
  private static instance: LogService | null = null

  constructor(logDir?: string) {
    super()
    this.setMaxListeners(50)

    const dir = logDir ?? (app?.getPath?.('userData') ? join(app.getPath('userData'), 'logs') : './logs')

    const redactFormat = format((info) => {
      info.message = redact(info.message as string)
      return info
    })

    this.logger = createLogger({
      level: 'debug',
      format: format.combine(
        redactFormat(),
        format.timestamp({ format: 'YYYY-MM-DD HH:mm:ss.SSS' }),
        format.json()
      ),
      transports: [
        new transports.File({
          filename: join(dir, 'app.log'),
          maxsize: 5 * 1024 * 1024,
          maxFiles: 3
        }),
        new transports.File({
          filename: join(dir, 'error.log'),
          level: 'error',
          maxsize: 5 * 1024 * 1024,
          maxFiles: 2
        })
      ]
    })

    if (process.env.NODE_ENV === 'development') {
      this.logger.add(
        new transports.Console({
          format: format.combine(format.colorize(), format.simple())
        })
      )
    }
  }

  static getInstance(logDir?: string): LogService {
    if (!LogService.instance) {
      LogService.instance = new LogService(logDir)
    }
    return LogService.instance
  }

  log(
    level: LogLevel,
    source: string,
    message: string,
    meta?: { deployId?: string; serverId?: string }
  ): void {
    const redactedMessage = redact(message)
    this.logger.log(level, redactedMessage, { source, ...meta })

    const entry: LogEntry = {
      timestamp: new Date().toISOString(),
      level,
      source,
      message: redactedMessage,
      deployId: meta?.deployId,
      serverId: meta?.serverId
    }

    this.emit('log', entry)
  }

  info(source: string, message: string, meta?: { deployId?: string; serverId?: string }): void {
    this.log('info', source, message, meta)
  }

  warn(source: string, message: string, meta?: { deployId?: string; serverId?: string }): void {
    this.log('warn', source, message, meta)
  }

  error(source: string, message: string, meta?: { deployId?: string; serverId?: string }): void {
    this.log('error', source, message, meta)
  }

  debug(source: string, message: string, meta?: { deployId?: string; serverId?: string }): void {
    this.log('debug', source, message, meta)
  }
}
