import http from 'node:http'
import https from 'node:https'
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
import { normalizeSqlValue, type DbDriver } from './base'

/**
 * F172: Pure Node.js Elasticsearch / OpenSearch HTTP Driver (zero external dependencies).
 * Supports index browsing, mapping inspection, and JSON DSL `_search` execution.
 */
export class ElasticsearchDriver implements DbDriver {
  readonly type = 'elasticsearch' as const
  private config: ConnectionConfig | null = null
  private password = ''

  capabilities(): DriverCapabilities {
    return {
      hasSchemas: false,
      supportsTransactions: false,
      supportsCancelQuery: false,
      supportsExplainJson: true,
      isDocument: true,
      supportsStreamingCursor: false
    }
  }

  private async request(method: string, path: string, body?: string): Promise<unknown> {
    if (!this.config) throw new Error('Elasticsearch is not connected.')
    const useHttps = Boolean(this.config.sslConfig?.enabled)
    const host = this.config.host || '127.0.0.1'
    const port = this.config.port || 9200
    const headers: Record<string, string> = { 'Content-Type': 'application/json' }
    if (this.config.username || this.password) {
      headers.Authorization = `Basic ${Buffer.from(`${this.config.username}:${this.password}`).toString('base64')}`
    }
    return new Promise((resolve, reject) => {
      const client = useHttps ? https : http
      const req = client.request(
        {
          host,
          port,
          path,
          method,
          headers,
          rejectUnauthorized: this.config?.sslConfig?.rejectUnauthorized ?? false
        },
        (res) => {
          const chunks: Buffer[] = []
          res.on('data', (c: Buffer) => chunks.push(c))
          res.on('end', () => {
            const raw = Buffer.concat(chunks).toString('utf8')
            if ((res.statusCode ?? 500) >= 400) {
              reject(new Error(`Elasticsearch HTTP ${res.statusCode}: ${raw.slice(0, 300)}`))
              return
            }
            try {
              resolve(raw ? JSON.parse(raw) : {})
            } catch {
              resolve({ raw })
            }
          })
        }
      )
      req.on('error', reject)
      if (body) req.write(body)
      req.end()
    })
  }

  async connect(config: ConnectionConfig, secret?: ConnectionSecret): Promise<void> {
    this.config = config
    this.password = secret?.password ?? ''
    await this.ping()
  }

  async ping(): Promise<PingResult> {
    const start = Date.now()
    const info = (await this.request('GET', '/')) as { version?: { number?: string } }
    return {
      version: `Elasticsearch ${info.version?.number ?? ''}`.trim(),
      latencyMs: Date.now() - start
    }
  }

  async disconnect(): Promise<void> {
    this.config = null
  }

  async listDatabases(): Promise<DatabaseMeta[]> {
    return [{ name: '_cluster' }]
  }

  async listObjects(): Promise<ObjectMeta[]> {
    const res = (await this.request('GET', '/_cat/indices?format=json')) as {
      index: string
      'docs.count'?: string
      health?: string
    }[]
    return (Array.isArray(res) ? res : [])
      .filter((i) => !i.index.startsWith('.'))
      .map((i) => ({
        name: i.index,
        type: 'collection',
        rowCountEstimate: Number(i['docs.count'] ?? 0),
        comment: `health: ${i.health ?? 'unknown'}`
      }))
  }

  async describeTable(target: TableRef): Promise<TableSchema> {
    const mapping = (await this.request('GET', `/${encodeURIComponent(target.table)}/_mapping`)) as Record<
      string,
      { mappings?: { properties?: Record<string, { type?: string }> } }
    >
    const props = mapping[target.table]?.mappings?.properties ?? {}
    const columns = Object.entries(props).map(([name, def], idx) => ({
      name,
      dataType: def.type || 'object',
      nullable: true,
      defaultValue: null,
      isPrimaryKey: false,
      isAutoIncrement: false,
      ordinalPosition: idx + 1
    }))
    return { ref: target, columns, indexes: [], foreignKeys: [], primaryKeyColumns: ['_id'] }
  }

  async getTableDdl(target: TableRef): Promise<string> {
    const mapping = await this.request('GET', `/${encodeURIComponent(target.table)}/_mapping`)
    return JSON.stringify(mapping, null, 2)
  }

  async executeQuery(req: QueryRequest): Promise<QueryResult> {
    const start = Date.now()
    const index = req.database && req.database !== '_cluster' ? `/${encodeURIComponent(req.database)}` : ''
    const body = req.sql.trim().startsWith('{') ? req.sql.trim() : JSON.stringify({ query: { match_all: {} }, size: req.limit ?? 100 })
    const res = (await this.request('POST', `${index}/_search`, body)) as {
      hits?: { hits?: { _id: string; _index: string; _score: number; _source?: Record<string, unknown> }[] }
    }
    const hits = res.hits?.hits ?? []
    const rows = hits.map((h) => ({
      _id: h._id,
      _index: h._index,
      _score: h._score ?? 0,
      _source: normalizeSqlValue(h._source ?? {})
    }))
    return {
      queryId: req.queryId,
      columns: [{ name: '_id' }, { name: '_index' }, { name: '_score' }, { name: '_source' }],
      rows,
      rowCount: rows.length,
      durationMs: Date.now() - start,
      executedSql: body
    }
  }

  async cancelQuery(): Promise<boolean> {
    return false
  }
  async executeInTransaction(): Promise<number> {
    return 0
  }
  async explainQuery(queryId: string, sql: string): Promise<ExplainResult> {
    return { queryId, dialect: 'elasticsearch', rawText: sql, nodes: [], durationMs: 0 }
  }
  async fetchTablePage(req: PageRequest): Promise<QueryResult> {
    const from = (req.page - 1) * req.pageSize
    return this.executeQuery({
      queryId: req.queryId,
      database: req.target.table,
      sql: JSON.stringify({ from, size: req.pageSize, query: { match_all: {} } })
    })
  }
  buildMutationSql(_m: CellMutation[], _s: TableSchema): string[] {
    return []
  }
  buildTableDdl(change: TableDesignerChange): string[] {
    return [`PUT /${change.target.table}`]
  }
  async streamQueryRows(
    req: { sql: string; database?: string; batchSize: number },
    onBatch: (columns: string[], rows: Record<string, SqlValue>[]) => Promise<void> | void
  ): Promise<number> {
    const res = await this.executeQuery({ queryId: `es-${Date.now()}`, sql: req.sql, database: req.database })
    if (res.rows.length > 0) await onBatch(res.columns.map((c) => c.name), res.rows)
    return res.rows.length
  }
}
