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
import {
  applySafeLimit,
  bindSqlParameters,
  buildStandardMutationSql,
  isSelectLikeSql,
  isVersionAtLeast,
  normalizeSqlValue,
  parseServerVersion,
  qualifyTable,
  quoteIdent,
  type DbDriver,
  type ParsedServerVersion
} from './base'

interface ClickHouseJsonResponse {
  meta?: { name: string; type: string }[]
  data?: Record<string, unknown>[]
  rows?: number
  statistics?: { elapsed: number; rows_read: number }
}

/**
 * F004: Pure Node.js ClickHouse OLAP Driver over ClickHouse HTTP Interface (port 8123 / 8443).
 */
export class ClickHouseDriver implements DbDriver {
  readonly type = 'clickhouse' as const
  private config: ConnectionConfig | null = null
  private password = ''
  private serverVersion: ParsedServerVersion | null = null

  capabilities(): DriverCapabilities {
    return {
      hasSchemas: false,
      supportsTransactions: false,
      supportsCancelQuery: false,
      supportsExplainJson: true,
      supportsExplainAnalyze: true,
      supportsViews: true,
      supportsRoutines: false,
      supportsTriggers: false,
      supportsEvents: false,
      supportsSequences: false,
      supportsSavepoints: false,
      supportsSessions: true,
      isKeyValue: false,
      isDocument: false,
      supportsStreamingCursor: true
    }
  }

  private async httpQuery(sql: string, database?: string, expectJson = true): Promise<string> {
    if (!this.config) throw new Error('ClickHouse is not connected.')
    const useHttps = Boolean(this.config.sslConfig?.enabled)
    const host = this.config.host || '127.0.0.1'
    const port = this.config.port || (useHttps ? 8443 : 8123)
    const db = database || this.config.defaultDb || 'default'
    const finalSql = expectJson && !/\bFORMAT\s+\w+\s*;?\s*$/i.test(sql.trim())
      ? `${sql.trim().replace(/;+$/, '')} FORMAT JSON`
      : sql.trim()

    const path = `/?database=${encodeURIComponent(db)}`
    const headers: Record<string, string> = {
      'Content-Type': 'text/plain; charset=utf-8'
    }
    if (this.config.username) {
      headers['X-ClickHouse-User'] = this.config.username
    }
    if (this.password) {
      headers['X-ClickHouse-Key'] = this.password
    }

    return new Promise<string>((resolve, reject) => {
      const client = useHttps ? https : http
      const req = client.request(
        {
          host,
          port,
          path,
          method: 'POST',
          headers,
          rejectUnauthorized: this.config?.sslConfig?.rejectUnauthorized ?? false
        },
        (res) => {
          const chunks: Buffer[] = []
          res.on('data', (c: Buffer) => chunks.push(c))
          res.on('end', () => {
            const body = Buffer.concat(chunks).toString('utf8')
            if ((res.statusCode ?? 500) >= 400) {
              reject(new Error(`ClickHouse HTTP ${res.statusCode}: ${body.trim()}`))
            } else {
              resolve(body)
            }
          })
        }
      )
      req.on('error', reject)
      req.write(finalSql)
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
    const raw = await this.httpQuery('SELECT version() AS ver', undefined, true)
    const parsed = JSON.parse(raw) as ClickHouseJsonResponse
    const ver = String(parsed.data?.[0]?.ver ?? 'ClickHouse')
    this.serverVersion = parseServerVersion(ver)
    return { version: `ClickHouse ${ver}`, latencyMs: Date.now() - start }
  }

  async disconnect(): Promise<void> {
    this.config = null
    this.password = ''
  }

  async listDatabases(): Promise<DatabaseMeta[]> {
    const raw = await this.httpQuery('SELECT name FROM system.databases ORDER BY name')
    const parsed = JSON.parse(raw) as ClickHouseJsonResponse
    return (parsed.data ?? []).map((r) => ({ name: String(r.name) }))
  }

  async listObjects(db: string): Promise<ObjectMeta[]> {
    const escDb = db.replace(/'/g, "''")
    let raw: string
    if (isVersionAtLeast(this.serverVersion, 20, 3)) {
      try {
        raw = await this.httpQuery(
          `SELECT name, engine, total_rows, comment FROM system.tables WHERE database = '${escDb}' ORDER BY name`
        )
      } catch {
        // Fallback for older ClickHouse (< 20.3) without `total_rows` column
        raw = await this.httpQuery(
          `SELECT name, engine, comment FROM system.tables WHERE database = '${escDb}' ORDER BY name`
        )
      }
    } else {
      raw = await this.httpQuery(
        `SELECT name, engine, comment FROM system.tables WHERE database = '${escDb}' ORDER BY name`
      )
    }
    const parsed = JSON.parse(raw) as ClickHouseJsonResponse
    return (parsed.data ?? []).map((r) => ({
      name: String(r.name),
      type: String(r.engine).toLowerCase().includes('view') ? 'view' : 'table',
      rowCountEstimate: r.total_rows != null ? Number(r.total_rows) : undefined,
      comment: r.comment ? String(r.comment) : String(r.engine ?? '')
    }))
  }

  async describeTable(target: TableRef): Promise<TableSchema> {
    const raw = await this.httpQuery(
      `SELECT name, type, default_expression, comment, is_in_primary_key, position FROM system.columns WHERE database = '${target.database.replace(/'/g, "''")}' AND table = '${target.table.replace(/'/g, "''")}' ORDER BY position`
    )
    const parsed = JSON.parse(raw) as ClickHouseJsonResponse
    const columns = (parsed.data ?? []).map((r, i) => ({
      name: String(r.name),
      dataType: String(r.type),
      nullable: String(r.type).startsWith('Nullable('),
      defaultValue: r.default_expression ? String(r.default_expression) : null,
      isPrimaryKey: Number(r.is_in_primary_key) === 1,
      isAutoIncrement: false,
      comment: r.comment ? String(r.comment) : undefined,
      ordinalPosition: Number(r.position ?? i + 1)
    }))
    return {
      ref: target,
      columns,
      indexes: [],
      foreignKeys: [],
      primaryKeyColumns: columns.filter((c) => c.isPrimaryKey).map((c) => c.name)
    }
  }

  async getTableDdl(target: TableRef): Promise<string> {
    const raw = await this.httpQuery(`SHOW CREATE TABLE ${qualifyTable(target, 'clickhouse')}`, target.database, false)
    return raw.trim()
  }

  async executeQuery(req: QueryRequest): Promise<QueryResult> {
    const start = Date.now()
    const bound = bindSqlParameters(req.sql.trim(), req.params)
    const selectLike = isSelectLikeSql(bound)
    const limited = applySafeLimit(bound, req.limit, req.allowUnsafe)
    const sql = limited.sql
    const limitApplied = limited.limitApplied
    const raw = await this.httpQuery(sql, req.database, selectLike)
    if (!selectLike) {
      return {
        queryId: req.queryId,
        columns: [],
        rows: [],
        rowCount: 0,
        durationMs: Date.now() - start,
        message: raw.trim() || 'Statement executed successfully.',
        executedSql: sql
      }
    }
    const parsed = JSON.parse(raw) as ClickHouseJsonResponse
    const columns = (parsed.meta ?? []).map((m) => ({ name: m.name, dataType: m.type }))
    const rows = (parsed.data ?? []).map((r) => {
      const out: Record<string, SqlValue> = {}
      for (const col of columns) out[col.name] = normalizeSqlValue(r[col.name])
      return out
    })
    return {
      queryId: req.queryId,
      columns,
      rows,
      rowCount: rows.length,
      durationMs: Date.now() - start,
      limitApplied,
      truncated: limitApplied ? rows.length >= limitApplied : false,
      executedSql: sql
    }
  }

  async cancelQuery(): Promise<boolean> {
    return false
  }

  async executeInTransaction(statements: string[], database?: string): Promise<number> {
    let executed = 0
    for (const stmt of statements) {
      await this.httpQuery(stmt, database, false)
      executed++
    }
    return executed
  }

  async explainQuery(queryId: string, sql: string, database?: string): Promise<ExplainResult> {
    const start = Date.now()
    const raw = await this.httpQuery(`EXPLAIN ${sql}`, database, false)
    return {
      queryId,
      dialect: 'clickhouse',
      rawText: raw,
      nodes: [{ id: 'ch-0', title: 'ClickHouse Plan', detail: raw.trim(), children: [] }],
      durationMs: Date.now() - start
    }
  }

  async fetchTablePage(req: PageRequest): Promise<QueryResult> {
    const tbl = qualifyTable(req.target, 'clickhouse')
    const offset = (req.page - 1) * req.pageSize
    const where = req.filterClause?.trim() ? ` WHERE ${req.filterClause.trim()}` : ''
    const order = req.sortColumn
      ? ` ORDER BY ${quoteIdent(req.sortColumn, 'clickhouse')} ${req.sortDirection === 'desc' ? 'DESC' : 'ASC'}`
      : ''
    return this.executeQuery({
      queryId: req.queryId,
      sql: `SELECT * FROM ${tbl}${where}${order} LIMIT ${req.pageSize} OFFSET ${offset}`,
      database: req.target.database
    })
  }

  buildMutationSql(mutations: CellMutation[], schema: TableSchema): string[] {
    return buildStandardMutationSql(mutations, schema, 'clickhouse')
  }

  buildTableDdl(change: TableDesignerChange): string[] {
    const tbl = qualifyTable(change.target, 'clickhouse')
    const cols = change.columns.map((c) => `${quoteIdent(c.name, 'clickhouse')} ${c.dataType}`).join(', ')
    const pk = change.columns.filter((c) => c.isPrimaryKey).map((c) => quoteIdent(c.name, 'clickhouse'))
    const orderBy = pk.length > 0 ? pk.join(', ') : 'tuple()'
    return [`CREATE TABLE ${tbl} (${cols}) ENGINE = MergeTree() ORDER BY (${orderBy});`]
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
    const cols = res.columns.map((c) => c.name)
    for (let i = 0; i < res.rows.length; i += req.batchSize) {
      await onBatch(cols, res.rows.slice(i, i + req.batchSize))
    }
    return res.rows.length
  }
}
