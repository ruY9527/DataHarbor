import net from 'node:net'
import { getEngineSpec } from '@shared/db-registry'
import type {
  CellMutation,
  ConnectionConfig,
  ConnectionSecret,
  DatabaseMeta,
  DbType,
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
import {
  buildStandardMutationSql,
  normalizeSqlValue,
  qualifyTable,
  quoteIdent,
  type DbDriver
} from './base'

function parseFirstSeed(clusterNodes?: string, fallbackHost = '127.0.0.1', fallbackPort = 80): { host: string; port: number } {
  const first = clusterNodes
    ?.split(/[\s,;]+/)
    .map((s) => s.trim())
    .filter(Boolean)[0]
  if (!first) return { host: fallbackHost, port: fallbackPort }
  const cleaned = first.replace(/^https?:\/\//i, '')
  const idx = cleaned.lastIndexOf(':')
  if (idx > 0) {
    const p = Number(cleaned.slice(idx + 1))
    if (Number.isFinite(p) && p > 0) {
      return { host: cleaned.slice(0, idx), port: p }
    }
  }
  return { host: cleaned, port: fallbackPort }
}

/**
 * Pure Node.js Memcached TCP Text Protocol Driver (zero external dependencies).
 * Supports version, stats, get/set/delete/flush_all, and cluster seed node selection.
 */
export class MemcachedDriver implements DbDriver {
  readonly type = 'memcached' as const
  private host = '127.0.0.1'
  private port = 11211
  private socketPath?: string
  private connected = false

  capabilities(): DriverCapabilities {
    return {
      hasSchemas: false,
      supportsTransactions: false,
      supportsCancelQuery: false,
      supportsExplainJson: false,
      isKeyValue: true,
      supportsStreamingCursor: false
    }
  }

  private sendRaw(command: string): Promise<string> {
    return new Promise((resolve, reject) => {
      const sock = this.socketPath
        ? net.connect({ path: this.socketPath })
        : net.connect({ host: this.host, port: this.port })
      let data = ''
      let settled = false
      const done = (err?: Error): void => {
        if (settled) return
        settled = true
        sock.destroy()
        if (err) reject(err)
        else resolve(data)
      }
      sock.setTimeout(8000)
      sock.on('timeout', () => done(new Error('Memcached request timed out.')))
      sock.on('error', (err) => done(err))
      sock.on('data', (chunk) => {
        data += chunk.toString('utf8')
        if (
          data.includes('END\r\n') ||
          data.startsWith('VERSION ') ||
          data.includes('STORED\r\n') ||
          data.includes('NOT_STORED\r\n') ||
          data.includes('DELETED\r\n') ||
          data.includes('NOT_FOUND\r\n') ||
          data.includes('OK\r\n') ||
          data.includes('ERROR\r\n')
        ) {
          done()
        }
      })
      sock.on('connect', () => {
        sock.write(command.endsWith('\r\n') ? command : `${command}\r\n`)
      })
    })
  }

  async connect(config: ConnectionConfig): Promise<void> {
    this.socketPath = config.connectionMode === 'socket' || config.socketPath ? config.socketPath : undefined
    if (config.connectionMode === 'cluster' && config.clusterNodes) {
      const seed = parseFirstSeed(config.clusterNodes, config.host || '127.0.0.1', config.port || 11211)
      this.host = seed.host
      this.port = seed.port
    } else {
      this.host = config.host || '127.0.0.1'
      this.port = config.port || 11211
    }
    await this.ping()
    this.connected = true
  }

  async ping(): Promise<PingResult> {
    const start = Date.now()
    const raw = await this.sendRaw('version')
    return {
      version: raw.trim() || 'Memcached',
      latencyMs: Date.now() - start
    }
  }

  async disconnect(): Promise<void> {
    this.connected = false
  }

  async listDatabases(): Promise<DatabaseMeta[]> {
    return [{ name: 'default' }]
  }

  async listObjects(): Promise<ObjectMeta[]> {
    if (!this.connected) return []
    try {
      const raw = await this.sendRaw('stats items')
      const slabs = new Set<string>()
      for (const line of raw.split(/\r?\n/)) {
        const m = /^STAT items:(\d+):/.exec(line)
        if (m) slabs.add(`slab_${m[1]}`)
      }
      return Array.from(slabs).map((name) => ({ name, type: 'table' as const }))
    } catch {
      return []
    }
  }

  async describeTable(target: TableRef): Promise<TableSchema> {
    return {
      ref: target,
      columns: [
        { name: 'key', dataType: 'TEXT', nullable: false, defaultValue: null, isPrimaryKey: true, isAutoIncrement: false, ordinalPosition: 1 },
        { name: 'value', dataType: 'TEXT', nullable: true, defaultValue: null, isPrimaryKey: false, isAutoIncrement: false, ordinalPosition: 2 }
      ],
      indexes: [],
      foreignKeys: [],
      primaryKeyColumns: ['key']
    }
  }

  async getTableDdl(target: TableRef): Promise<string> {
    return `-- Memcached slab/namespace: ${target.table}`
  }

  async executeQuery(req: QueryRequest): Promise<QueryResult> {
    const start = Date.now()
    const cmd = req.sql.trim() || 'stats'
    const raw = await this.sendRaw(cmd)
    const lines = raw
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => l && l !== 'END')
    const rows: Record<string, SqlValue>[] = lines.map((line, idx): Record<string, SqlValue> => {
      const statMatch = /^STAT\s+(\S+)\s+(.*)$/.exec(line)
      if (statMatch) {
        return { metric: statMatch[1], value: statMatch[2] }
      }
      return { line: idx + 1, output: line }
    })
    const columns = rows.length > 0 ? Object.keys(rows[0]).map((name) => ({ name })) : [{ name: 'output' }]
    return {
      queryId: req.queryId,
      columns,
      rows,
      rowCount: rows.length,
      durationMs: Date.now() - start,
      executedSql: cmd
    }
  }

  async cancelQuery(): Promise<boolean> {
    return false
  }
  async executeInTransaction(): Promise<number> {
    return 0
  }
  async explainQuery(queryId: string, sql: string): Promise<ExplainResult> {
    return { queryId, dialect: 'memcached', rawText: sql, nodes: [], durationMs: 0 }
  }
  async fetchTablePage(req: PageRequest): Promise<QueryResult> {
    return this.executeQuery({ queryId: req.queryId, sql: 'stats' })
  }
  buildMutationSql(): string[] {
    return []
  }
  buildTableDdl(): string[] {
    return []
  }
  async streamQueryRows(): Promise<number> {
    return 0
  }
}

/**
 * Universal HTTP / REST / Cloud SQL / Vector / Search / Graph / Time-Series Driver.
 * Pure Node.js using global `fetch` (zero external dependencies, zero Electron imports).
 * Supports Bearer Token, API Key, Basic Auth, mTLS/HTTPS endpoints, and engine-specific REST protocols.
 */
export class UniversalHttpDriver implements DbDriver {
  readonly type: DbType
  private config: ConnectionConfig | null = null
  private secret: ConnectionSecret | undefined
  private baseUrl = ''
  private readonly label: string

  constructor(type: DbType) {
    this.type = type
    this.label = getEngineSpec(type).name
  }

  capabilities(): DriverCapabilities {
    const isKv = this.type === 'upstash_redis' || this.type === 'dynamodb'
    const isDoc =
      this.type === 'couchdb' ||
      this.type === 'meilisearch' ||
      this.type === 'qdrant' ||
      this.type === 'milvus' ||
      this.type === 'chromadb' ||
      this.type === 'weaviate'
    return {
      hasSchemas: this.type === 'trino' || this.type === 'presto' || this.type === 'snowflake' || this.type === 'bigquery',
      supportsTransactions: false,
      supportsCancelQuery: false,
      supportsExplainJson: false,
      supportsViews: false,
      isKeyValue: isKv,
      isDocument: isDoc,
      supportsStreamingCursor: false
    }
  }

  private resolveBaseUrl(config: ConnectionConfig): string {
    if (config.httpEndpoint?.trim()) {
      return config.httpEndpoint.trim().replace(/\/+$/, '')
    }
    const spec = getEngineSpec(this.type)
    const defaultPort = spec.defaultPort || 443
    const seed =
      config.connectionMode === 'cluster' && config.clusterNodes
        ? parseFirstSeed(config.clusterNodes, config.host || '127.0.0.1', config.port || defaultPort)
        : { host: config.host || '127.0.0.1', port: config.port || defaultPort }
    const scheme = config.sslConfig?.enabled || seed.port === 443 ? 'https' : 'http'
    const portSuffix = (scheme === 'https' && seed.port === 443) || (scheme === 'http' && seed.port === 80) ? '' : `:${seed.port}`
    return `${scheme}://${seed.host}${portSuffix}`
  }

  private buildHeaders(extra?: Record<string, string>): Record<string, string> {
    const headers: Record<string, string> = {
      Accept: 'application/json',
      ...extra
    }
    const authMode = this.config?.authMode || 'password'
    const token = this.secret?.apiToken || this.secret?.password || ''
    if (authMode === 'token' && token) {
      headers.Authorization = `Bearer ${token}`
    } else if (authMode === 'apikey' && token) {
      headers['api-key'] = token
      headers['x-api-key'] = token
      headers.Authorization = `Bearer ${token}`
    } else if (authMode === 'password' && (this.config?.username || this.secret?.password)) {
      const cred = Buffer.from(`${this.config?.username ?? ''}:${this.secret?.password ?? ''}`).toString('base64')
      headers.Authorization = `Basic ${cred}`
    }
    if (this.type === 'trino' && this.config?.username) {
      headers['X-Trino-User'] = this.config.username
    }
    if (this.type === 'presto' && this.config?.username) {
      headers['X-Presto-User'] = this.config.username
    }
    if (this.type === 'surrealdb' && this.config?.extraOptions?.namespace) {
      headers['surreal-ns'] = this.config.extraOptions.namespace
      if (this.config.defaultDb) headers['surreal-db'] = this.config.defaultDb
    }
    return headers
  }

  private healthPath(): string {
    switch (this.type) {
      case 'trino':
        return '/v1/info'
      case 'presto':
        return '/v1/info'
      case 'influxdb':
        return '/health'
      case 'qdrant':
        return '/collections'
      case 'meilisearch':
        return '/health'
      case 'chromadb':
        return '/api/v1/heartbeat'
      case 'weaviate':
        return '/v1/.well-known/ready'
      case 'rqlite':
        return '/status'
      case 'surrealdb':
        return '/health'
      case 'couchdb':
        return '/'
      case 'tdengine':
        return '/rest/sql'
      case 'upstash_redis':
        return '/ping'
      default:
        return '/'
    }
  }

  async connect(config: ConnectionConfig, secret?: ConnectionSecret): Promise<void> {
    this.config = config
    this.secret = secret
    this.baseUrl = this.resolveBaseUrl(config)
    await this.ping()
  }

  async ping(): Promise<PingResult> {
    const start = Date.now()
    const url = `${this.baseUrl}${this.healthPath()}`
    const isTd = this.type === 'tdengine'
    const res = await fetch(url, {
      method: isTd ? 'POST' : 'GET',
      headers: this.buildHeaders(isTd ? { 'Content-Type': 'text/plain' } : undefined),
      body: isTd ? 'SELECT SERVER_VERSION()' : undefined
    })
    if (!res.ok && res.status >= 500) {
      throw new Error(`${this.label} health check failed with HTTP ${res.status}`)
    }
    return {
      version: `${this.label} HTTP (${res.status})`,
      latencyMs: Date.now() - start
    }
  }

  async disconnect(): Promise<void> {
    this.config = null
    this.secret = undefined
  }

  async listDatabases(): Promise<DatabaseMeta[]> {
    if (this.type === 'couchdb') {
      try {
        const res = await fetch(`${this.baseUrl}/_all_dbs`, { headers: this.buildHeaders() })
        if (res.ok) {
          const dbs = (await res.json()) as string[]
          return dbs.map((name) => ({ name }))
        }
      } catch {
        // fall through
      }
    }
    return [{ name: this.config?.defaultDb || 'default' }]
  }

  async listObjects(): Promise<ObjectMeta[]> {
    try {
      if (this.type === 'qdrant') {
        const res = await fetch(`${this.baseUrl}/collections`, { headers: this.buildHeaders() })
        if (res.ok) {
          const json = (await res.json()) as { result?: { collections?: Array<{ name: string }> } }
          return (json.result?.collections ?? []).map((c) => ({ name: c.name, type: 'table' as const }))
        }
      } else if (this.type === 'meilisearch') {
        const res = await fetch(`${this.baseUrl}/indexes`, { headers: this.buildHeaders() })
        if (res.ok) {
          const json = (await res.json()) as { results?: Array<{ uid: string }> }
          return (json.results ?? []).map((idx) => ({ name: idx.uid, type: 'table' as const }))
        }
      } else if (this.type === 'chromadb') {
        const res = await fetch(`${this.baseUrl}/api/v1/collections`, { headers: this.buildHeaders() })
        if (res.ok) {
          const json = (await res.json()) as Array<{ name: string }>
          return json.map((c) => ({ name: c.name, type: 'table' as const }))
        }
      } else if (this.type === 'weaviate') {
        const res = await fetch(`${this.baseUrl}/v1/schema`, { headers: this.buildHeaders() })
        if (res.ok) {
          const json = (await res.json()) as { classes?: Array<{ class: string }> }
          return (json.classes ?? []).map((c) => ({ name: c.class, type: 'table' as const }))
        }
      }
    } catch {
      // fall through
    }
    return []
  }

  async describeTable(target: TableRef): Promise<TableSchema> {
    return { ref: target, columns: [], indexes: [], foreignKeys: [], primaryKeyColumns: [] }
  }

  async getTableDdl(target: TableRef): Promise<string> {
    return `-- ${this.label} resource: ${qualifyTable(target, this.type)}`
  }

  async executeQuery(req: QueryRequest): Promise<QueryResult> {
    const start = Date.now()
    const input = req.sql.trim()
    // Support generic REST syntax: "GET /path" or "POST /path {json}"
    const restMatch = /^(GET|POST|PUT|DELETE|PATCH)\s+(\/\S*)(?:\s+([\s\S]+))?$/i.exec(input)
    let url = this.baseUrl
    let method = 'POST'
    let body: string | undefined = input
    let contentType = 'text/plain'

    if (restMatch) {
      method = restMatch[1].toUpperCase()
      url = `${this.baseUrl}${restMatch[2]}`
      body = restMatch[3]?.trim()
      contentType = body && (body.startsWith('{') || body.startsWith('[')) ? 'application/json' : 'text/plain'
    } else if (this.type === 'trino' || this.type === 'presto') {
      url = `${this.baseUrl}/v1/statement`
    } else if (this.type === 'tdengine') {
      url = `${this.baseUrl}/rest/sql`
    } else if (this.type === 'surrealdb') {
      url = `${this.baseUrl}/sql`
    } else if (this.type === 'rqlite') {
      url = `${this.baseUrl}/db/query?q=${encodeURIComponent(input)}`
      method = 'GET'
      body = undefined
    } else if (this.type === 'influxdb') {
      const org = encodeURIComponent(this.config?.extraOptions?.org || '')
      url = `${this.baseUrl}/api/v2/query${org ? `?org=${org}` : ''}`
      contentType = 'application/vnd.flux'
    } else if (this.type === 'turso') {
      url = `${this.baseUrl}/v2/pipeline`
      contentType = 'application/json'
      body = JSON.stringify({ requests: [{ type: 'execute', stmt: { sql: input } }, { type: 'close' }] })
    } else if (this.type === 'upstash_redis') {
      url = `${this.baseUrl}`
      contentType = 'application/json'
      body = JSON.stringify(input.split(/\s+/).filter(Boolean))
    } else if (this.type === 'cloudflare_d1') {
      const acct = this.config?.extraOptions?.accountId || ''
      const dbId = this.config?.extraOptions?.databaseId || this.config?.defaultDb || ''
      url = `${this.baseUrl}/client/v4/accounts/${acct}/d1/database/${dbId}/query`
      contentType = 'application/json'
      body = JSON.stringify({ sql: input })
    } else {
      method = 'GET'
      url = `${this.baseUrl}${this.healthPath()}`
      body = undefined
    }

    const res = await fetch(url, {
      method,
      headers: this.buildHeaders(body ? { 'Content-Type': contentType } : undefined),
      body
    })
    const text = await res.text()
    let rows: Record<string, SqlValue>[] = []
    try {
      const parsed = JSON.parse(text) as unknown
      if (Array.isArray(parsed)) {
        rows = parsed.map((item, idx) =>
          item && typeof item === 'object' && !Array.isArray(item)
            ? Object.fromEntries(Object.entries(item as Record<string, unknown>).map(([k, v]) => [k, normalizeSqlValue(v)]))
            : { index: idx, value: normalizeSqlValue(item) }
        )
      } else if (parsed && typeof parsed === 'object') {
        rows = [
          Object.fromEntries(
            Object.entries(parsed as Record<string, unknown>).map(([k, v]) => [k, normalizeSqlValue(v)])
          )
        ]
      } else {
        rows = [{ result: normalizeSqlValue(parsed) }]
      }
    } catch {
      rows = [{ status: res.status, response: text.slice(0, 4000) }]
    }

    const columns = rows.length > 0 ? Object.keys(rows[0]).map((name) => ({ name })) : [{ name: 'result' }]
    return {
      queryId: req.queryId,
      columns,
      rows,
      rowCount: rows.length,
      durationMs: Date.now() - start,
      executedSql: input
    }
  }

  async cancelQuery(): Promise<boolean> {
    return false
  }
  async executeInTransaction(): Promise<number> {
    return 0
  }
  async explainQuery(queryId: string, sql: string): Promise<ExplainResult> {
    return { queryId, dialect: this.type, rawText: sql, nodes: [], durationMs: 0 }
  }
  async fetchTablePage(req: PageRequest): Promise<QueryResult> {
    return this.executeQuery({
      queryId: req.queryId,
      sql: `SELECT * FROM ${qualifyTable(req.target, this.type)} LIMIT ${req.pageSize}`
    })
  }
  buildMutationSql(mutations: CellMutation[], schema: TableSchema): string[] {
    return buildStandardMutationSql(mutations, schema, this.type)
  }
  buildTableDdl(change: TableDesignerChange): string[] {
    const tbl = qualifyTable(change.target, this.type)
    const cols = change.columns
      .map((c) => `${quoteIdent(c.name, this.type)} ${c.dataType}${c.nullable ? '' : ' NOT NULL'}`)
      .join(', ')
    return [`CREATE TABLE ${tbl} (${cols});`]
  }
  async streamQueryRows(): Promise<number> {
    return 0
  }
}
