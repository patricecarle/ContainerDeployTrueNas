import { join } from 'path'
import { existsSync, mkdirSync, readFileSync, appendFileSync } from 'fs'
import { app } from 'electron'
import type { HistoryRecord } from '@shared/types'
import { MAX_HISTORY_RECORDS } from '@shared/constants'

export class HistoryService {
  private historyDir: string

  constructor(baseDir?: string) {
    this.historyDir = baseDir ?? join(app?.getPath?.('userData') ?? '.', 'history')
    if (!existsSync(this.historyDir)) {
      mkdirSync(this.historyDir, { recursive: true })
    }
  }

  private getFilePath(serverId: string): string {
    return join(this.historyDir, `${serverId}.jsonl`)
  }

  async append(record: HistoryRecord): Promise<void> {
    const filePath = this.getFilePath(record.serverId)
    const line = JSON.stringify(record) + '\n'
    appendFileSync(filePath, line, 'utf-8')
  }

  async list(serverId: string, limit?: number): Promise<HistoryRecord[]> {
    const filePath = this.getFilePath(serverId)
    if (!existsSync(filePath)) {
      return []
    }

    const content = readFileSync(filePath, 'utf-8')
    const lines = content.trim().split('\n').filter(Boolean)

    const records: HistoryRecord[] = []
    for (const line of lines) {
      try {
        records.push(JSON.parse(line))
      } catch {
        // skip malformed lines
      }
    }

    records.sort((a, b) => new Date(b.startedAt).getTime() - new Date(a.startedAt).getTime())
    return records.slice(0, limit ?? MAX_HISTORY_RECORDS)
  }

  async listAll(limit?: number): Promise<HistoryRecord[]> {
    const files = existsSync(this.historyDir)
      ? require('fs')
          .readdirSync(this.historyDir)
          .filter((f: string) => f.endsWith('.jsonl'))
      : []

    const allRecords: HistoryRecord[] = []
    for (const file of files) {
      const serverId = file.replace('.jsonl', '')
      const records = await this.list(serverId)
      allRecords.push(...records)
    }

    allRecords.sort((a, b) => new Date(b.startedAt).getTime() - new Date(a.startedAt).getTime())
    return allRecords.slice(0, limit ?? MAX_HISTORY_RECORDS)
  }

  async getLastSuccessful(serverId: string): Promise<HistoryRecord | null> {
    const records = await this.list(serverId)
    return records.find((r) => r.status === 'success') ?? null
  }

  async clear(serverId: string): Promise<void> {
    const filePath = this.getFilePath(serverId)
    if (existsSync(filePath)) {
      require('fs').writeFileSync(filePath, '', 'utf-8')
    }
  }
}
