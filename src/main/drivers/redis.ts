import net from 'node:net'
import tls from 'node:tls'
import type {
  CellMutation,
  ConnectionConfig,
  ConnectionSecret,
  DatabaseMeta,
  DriverCapabilities,
  ExplainResult,
  ObjectMeta,
  PageRequest,
  PingResult,
  QueryRequest,
  QueryResult,
  SqlValue,
  TableDesignerChange,
  TableRef,
  TableSchema
} from '@shared/types'
import { type DbDriver, normalizeSqlValue } from './base'

type RespValue = string | number | null | RespValue[]

function encodeRespCommand(args: string[]): Buffer {
  const parts: Buffer[] = [Buffer.from(`*${args.length}\r\n`, 'utf8')]
  for (const arg of args) {
    const buf = Buffer.from(arg, 'utf8')
    parts.push(Buffer.from(`$${buf.length}\r\n`, 'utf8'), buf, Buffer.from('\r\n', 'utf8'))
  }
  return Buffer.concat(parts)
}

function parseRespValue(buf: Buffer, offset = 0): { value: RespValue; nextOffset: number } | null {
  if (offset >= buf.length) return null
  const prefix = buf[offset]
  const lineEnd = buf.indexOf('\r\n', offset)
  if (lineEnd === -1) return null

  const line = buf.subarray(offset + 1, lineEnd).toString('utf8')
  if (prefix === 43 /* + */) {
    return { value: line, nextOffset: lineEnd + 2 }
  }
  if (prefix === 45 /* - */) {
    throw new Error(`Redis error: ${line}`)
  }
  if (prefix === 58 /* : */) {
    return { value: Number(line), nextOffset: lineEnd + 2 }
  }
  if (prefix === 36 /* $ */) {
    const len = Number(line)
    if (len === -1) return { value: null, nextOffset: lineEnd + 2 }
    const start = lineEnd + 2
    const end = start + len
    if (end + 2 > buf.length) return null
    return { value: buf.subarray(start, end).toString('utf8'), nextOffset: end + 2 }
  }
  if (prefix === 42 /* * */) {
    const count = Number(line)
    if (count === -1) return { value: null, nextOffset: lineEnd + 2 }
    const arr: RespValue[] = []
    let pos = lineEnd + 2
    for (let i = 0; i < count; i++) {
      const item = parseRespValue(buf, pos)
      if (!item) return null
      arr.push(item.value)
      pos = item.nextOffset
    }
    return { value: arr, nextOffset: pos }
  }
  throw new Error(`Unexpected RESP prefix byte: ${prefix}`)
}

function tokenizeRedisCommand(input: string): string[] {
  const args: string[] = []
  let cur = ''
  let quote: '"' | "'" | null = null
  for (let i = 0; i < input.length; i++) {
    const ch = input[i]
    if (quote) {
      if (ch === '\\' && i + 1 < input.length) {
        cur += input[++i]
      } else if (ch === quote) {
        quote = null
      } else {
        cur += ch
      }
    } else if (ch === '"' || ch === "'") {
      quote = ch
    } else if (/\s/.test(ch)) {
      if (cur) {
        args.push(cur)
        cur = ''
      }
    } else {
      cur += ch
    }
  }
  if (cur) args.push(cur)
  return args
}

/**
 * F001: Pure Node.js Redis RESP2 Driver (zero external dependencies).
 * Supports key tree browsing via SCAN, TTL, type inspection, and raw Redis command execution.
 */
export class RedisDriver implements DbDriver {
  readonly type = 'redis' as const
  private socket: net.Socket | tls.TLSSocket | null = null
  private config: ConnectionConfig | null = null
  private currentDb = 0
  private pendingQueue: Promise<unknown> = Promise.resolve()

  capabilities(): DriverCapabilities {
    return {
      hasSchemas: false,
      supportsTransactions: false,
      supportsCancelQuery: false,
      supportsExplainJson: false,
      supportsExplainAnalyze: false,
      supportsViews: false,
      supportsRoutines: false,
      supportsTriggers: false,
      supportsEvents: false,
      supportsSequences: false,
      supportsSavepoints: false,
      supportsSessions: true,
      isKeyValue: true,
      isDocument: false,
      supportsStreamingCursor: true
    }
  }

  private async sendCommand(args: string[]): Promise<RespValue> {
    const task = this.pendingQueue.then(async () => {
      const sock = this.socket
      if (!sock || sock.destroyed) throw new Error('Redis is not connected.')
      return new Promise<RespValue>((resolve, reject) => {
        let buffer = Buffer.alloc(0)
        const cleanup = (): void => {
          sock.off('data', onData)
          sock.off('error', onError)
          sock.off('close', onClose)
        }
        const onData = (chunk: Buffer): void => {
          buffer = Buffer.concat([buffer, chunk])
          try {
            const parsed = parseRespValue(buffer, 0)
            if (parsed) {
              cleanup()
              resolve(parsed.value)
            }
          } catch (err) {
            cleanup()
            reject(err)
          }
        }
        const onError = (err: Error): void => {
          cleanup()
          reject(err)
        }
        const onClose = (): void => {
          cleanup()
          reject(new Error('Redis connection closed unexpectedly.'))
        }
        sock.on('data', onData)
        sock.on('error', onError)
        sock.on('close', onClose)
        sock.write(encodeRespCommand(args))
      })
    })
    this.pendingQueue = task.catch(() => undefined)
    return task
  }

  async connect(config: ConnectionConfig, secret?: ConnectionSecret): Promise<void> {
    await this.disconnect()
    this.config = config
    let host = config.host || '127.0.0.1'
    let port = config.port || 6379
    if (config.connectionMode === 'cluster' && config.clusterNodes) {
      const first = config.clusterNodes.split(/[\s,;]+/).map((s) => s.trim()).filter(Boolean)[0]
      if (first) {
        const idx = first.lastIndexOf(':')
        if (idx > 0 && Number.isFinite(Number(first.slice(idx + 1)))) {
          host = first.slice(0, idx)
          port = Number(first.slice(idx + 1))
        } else {
          host = first
        }
      }
    }
    const useSocket = config.connectionMode === 'socket' && Boolean(config.socketPath)
    this.socket = await new Promise<net.Socket | tls.TLSSocket>((resolve, reject) => {
      const onError = (err: Error): void => reject(err)
      const sock = useSocket
        ? net.connect({ path: config.socketPath! })
        : config.sslConfig?.enabled
          ? tls.connect({
              host,
              port,
              rejectUnauthorized: config.sslConfig.rejectUnauthorized ?? false,
              ca: config.sslConfig.ca || undefined,
              cert: config.sslConfig.cert || undefined,
              key: secret?.clientKeyPem || config.sslConfig.key || undefined
            })
          : net.connect({ host, port })
      sock.setTimeout(15000)
      sock.once('error', onError)
      sock.once(!useSocket && config.sslConfig?.enabled ? 'secureConnect' : 'connect', () => {
        sock.off('error', onError)
        sock.setTimeout(0)
        resolve(sock)
      })
    })

    if (secret?.password) {
      if (config.username) {
        await this.sendCommand(['AUTH', config.username, secret.password])
      } else {
        await this.sendCommand(['AUTH', secret.password])
      }
    }
    const dbIdx = Number.parseInt((config.defaultDb || '0').replace(/^db/i, ''), 10)
    if (Number.isFinite(dbIdx) && dbIdx >= 0) {
      await this.sendCommand(['SELECT', String(dbIdx)])
      this.currentDb = dbIdx
    }
  }

  async ping(): Promise<PingResult> {
    const start = Date.now()
    await this.sendCommand(['PING'])
    let version = 'Redis'
    try {
      const info = String((await this.sendCommand(['INFO', 'server'])) ?? '')
      const m = info.match(/redis_version:([^\r\n]+)/)
      if (m) version = `Redis ${m[1].trim()}`
    } catch {
      // ignore
    }
    return { version, latencyMs: Date.now() - start }
  }

  async disconnect(): Promise<void> {
    if (this.socket && !this.socket.destroyed) {
      this.socket.end()
      this.socket.destroy()
    }
    this.socket = null
  }

  async listDatabases(): Promise<DatabaseMeta[]> {
    const dbs: DatabaseMeta[] = []
    for (let i = 0; i < 16; i++) {
      dbs.push({ name: `db${i}` })
    }
    return dbs
  }

  private async selectDbIfNeeded(database?: string): Promise<void> {
    if (!database) return
    const idx = Number.parseInt(database.replace(/^db/i, ''), 10)
    if (Number.isFinite(idx) && idx !== this.currentDb) {
      await this.sendCommand(['SELECT', String(idx)])
      this.currentDb = idx
    }
  }

  async listObjects(db: string): Promise<ObjectMeta[]> {
    await this.selectDbIfNeeded(db)
    const scanRes = await this.sendCommand(['SCAN', '0', 'COUNT', '200'])
    const keys = Array.isArray(scanRes) && Array.isArray(scanRes[1]) ? (scanRes[1] as string[]) : []
    const objects: ObjectMeta[] = []
    for (const key of keys.slice(0, 200)) {
      const kType = String((await this.sendCommand(['TYPE', key])) ?? 'string')
      const ttl = Number((await this.sendCommand(['TTL', key])) ?? -1)
      objects.push({
        name: key,
        type: 'key',
        comment: `${kType} | TTL: ${ttl}s`,
        extra: { redisType: kType, ttl }
      })
    }
    return objects
  }

  async describeTable(target: TableRef): Promise<TableSchema> {
    await this.selectDbIfNeeded(target.database)
    const kType = String((await this.sendCommand(['TYPE', target.table])) ?? 'string')
    const ttl = Number((await this.sendCommand(['TTL', target.table])) ?? -1)
    return {
      ref: target,
      columns: [
        { name: 'key', dataType: 'string', nullable: false, defaultValue: null, isPrimaryKey: true, isAutoIncrement: false, ordinalPosition: 1 },
        { name: 'type', dataType: 'string', nullable: false, defaultValue: kType, isPrimaryKey: false, isAutoIncrement: false, ordinalPosition: 2 },
        { name: 'ttl', dataType: 'integer', nullable: false, defaultValue: String(ttl), isPrimaryKey: false, isAutoIncrement: false, ordinalPosition: 3 },
        { name: 'value', dataType: kType, nullable: true, defaultValue: null, isPrimaryKey: false, isAutoIncrement: false, ordinalPosition: 4 }
      ],
      indexes: [],
      foreignKeys: [],
      primaryKeyColumns: ['key'],
      comment: `Redis ${kType} (TTL: ${ttl})`
    }
  }

  async getTableDdl(target: TableRef): Promise<string> {
    await this.selectDbIfNeeded(target.database)
    const kType = String((await this.sendCommand(['TYPE', target.table])) ?? 'string')
    const ttl = Number((await this.sendCommand(['TTL', target.table])) ?? -1)
    return `-- Redis Key: ${target.table}\n-- Type: ${kType}\n-- TTL: ${ttl}s\nGET "${target.table}"`
  }

  async executeQuery(req: QueryRequest): Promise<QueryResult> {
    const start = Date.now()
    await this.selectDbIfNeeded(req.database)
    const args = tokenizeRedisCommand(req.sql.trim())
    if (args.length === 0) {
      return {
        queryId: req.queryId,
        columns: [],
        rows: [],
        rowCount: 0,
        durationMs: 0,
        executedSql: req.sql
      }
    }
    const raw = await this.sendCommand(args)
    const rows: Record<string, SqlValue>[] = []
    if (Array.isArray(raw)) {
      raw.forEach((item, idx) => {
        rows.push({
          index: idx,
          value: normalizeSqlValue(Array.isArray(item) ? JSON.stringify(item) : item)
        })
      })
      return {
        queryId: req.queryId,
        columns: [
          { name: 'index', dataType: 'integer' },
          { name: 'value', dataType: 'string' }
        ],
        rows,
        rowCount: rows.length,
        durationMs: Date.now() - start,
        executedSql: req.sql
      }
    }
    rows.push({ result: normalizeSqlValue(raw) })
    return {
      queryId: req.queryId,
      columns: [{ name: 'result', dataType: 'string' }],
      rows,
      rowCount: 1,
      durationMs: Date.now() - start,
      executedSql: req.sql
    }
  }

  async cancelQuery(): Promise<boolean> {
    return false
  }

  async executeInTransaction(statements: string[], database?: string): Promise<number> {
    await this.selectDbIfNeeded(database)
    let count = 0
    for (const stmt of statements) {
      const args = tokenizeRedisCommand(stmt)
      if (args.length > 0) {
        await this.sendCommand(args)
        count++
      }
    }
    return count
  }

  async explainQuery(queryId: string, sql: string): Promise<ExplainResult> {
    return {
      queryId,
      dialect: 'redis',
      rawText: `Redis command plan: ${sql}`,
      nodes: [{ id: 'redis-0', title: 'Redis Command', detail: sql, children: [] }],
      durationMs: 0
    }
  }

  async fetchTablePage(req: PageRequest): Promise<QueryResult> {
    const start = Date.now()
    await this.selectDbIfNeeded(req.target.database)
    const key = req.target.table
    const kType = String((await this.sendCommand(['TYPE', key])) ?? 'none')
    const ttl = Number((await this.sendCommand(['TTL', key])) ?? -1)
    const rows: Record<string, SqlValue>[] = []

    if (kType === 'string') {
      const val = await this.sendCommand(['GET', key])
      rows.push({ key, type: kType, ttl, value: normalizeSqlValue(val) })
    } else if (kType === 'hash') {
      const arr = (await this.sendCommand(['HGETALL', key])) as RespValue[]
      for (let i = 0; i < arr.length; i += 2) {
        rows.push({
          field: normalizeSqlValue(arr[i]),
          value: normalizeSqlValue(arr[i + 1])
        })
      }
      return {
        queryId: req.queryId,
        columns: [{ name: 'field' }, { name: 'value' }],
        rows,
        rowCount: rows.length,
        durationMs: Date.now() - start,
        executedSql: `HGETALL "${key}"`
      }
    } else if (kType === 'list') {
      const offset = (req.page - 1) * req.pageSize
      const arr = (await this.sendCommand(['LRANGE', key, String(offset), String(offset + req.pageSize - 1)])) as RespValue[]
      arr.forEach((v, idx) => rows.push({ index: offset + idx, value: normalizeSqlValue(v) }))
      return {
        queryId: req.queryId,
        columns: [{ name: 'index' }, { name: 'value' }],
        rows,
        rowCount: rows.length,
        durationMs: Date.now() - start,
        executedSql: `LRANGE "${key}" ${offset} ${offset + req.pageSize - 1}`
      }
    } else if (kType === 'set') {
      const arr = (await this.sendCommand(['SMEMBERS', key])) as RespValue[]
      arr.forEach((v, idx) => rows.push({ index: idx, member: normalizeSqlValue(v) }))
      return {
        queryId: req.queryId,
        columns: [{ name: 'index' }, { name: 'member' }],
        rows,
        rowCount: rows.length,
        durationMs: Date.now() - start,
        executedSql: `SMEMBERS "${key}"`
      }
    } else if (kType === 'zset') {
      const offset = (req.page - 1) * req.pageSize
      const arr = (await this.sendCommand(['ZRANGE', key, String(offset), String(offset + req.pageSize - 1), 'WITHSCORES'])) as RespValue[]
      for (let i = 0; i < arr.length; i += 2) {
        rows.push({ member: normalizeSqlValue(arr[i]), score: Number(arr[i + 1]) })
      }
      return {
        queryId: req.queryId,
        columns: [{ name: 'member' }, { name: 'score' }],
        rows,
        rowCount: rows.length,
        durationMs: Date.now() - start,
        executedSql: `ZRANGE "${key}" ${offset} ${offset + req.pageSize - 1} WITHSCORES`
      }
    }

    return {
      queryId: req.queryId,
      columns: [{ name: 'key' }, { name: 'type' }, { name: 'ttl' }, { name: 'value' }],
      rows,
      rowCount: rows.length,
      durationMs: Date.now() - start,
      executedSql: `GET "${key}"`
    }
  }

  buildMutationSql(mutations: CellMutation[]): string[] {
    const cmds: string[] = []
    for (const m of mutations) {
      const key = String(m.primaryKeyValues?.key ?? m.target.table)
      if (m.type === 'delete') {
        cmds.push(`DEL "${key}"`)
      } else if (m.values && 'value' in m.values) {
        cmds.push(`SET "${key}" "${String(m.values.value ?? '')}"`)
      }
    }
    return cmds
  }

  buildTableDdl(change: TableDesignerChange): string[] {
    return [`SET "${change.target.table}" ""`]
  }

  async streamQueryRows(
    req: { sql: string; database?: string; batchSize: number },
    onBatch: (columns: string[], rows: Record<string, SqlValue>[]) => Promise<void> | void
  ): Promise<number> {
    const res = await this.executeQuery({
      queryId: `stream-${Date.now()}`,
      sql: req.sql,
      database: req.database
    })
    if (res.rows.length > 0) {
      await onBatch(
        res.columns.map((c) => c.name),
        res.rows
      )
    }
    return res.rows.length
  }
}
