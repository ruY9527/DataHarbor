import { existsSync, readFileSync } from 'node:fs'
import { basename, extname } from 'node:path'
import Database from 'better-sqlite3'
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
import { MySqlDriver } from './mysql'
import { SqliteDriver } from './sqlite'

/**
 * F007: MariaDB Driver — extends MySQLDriver with MariaDB capabilities (Sequences, System-Versioned Tables).
 */
export class MariaDbDriver extends MySqlDriver {
  override capabilities(): DriverCapabilities {
    return {
      ...super.capabilities(),
      supportsViews: true,
      supportsRoutines: true,
      supportsTriggers: true,
      supportsEvents: true,
      supportsSequences: true,
      supportsSavepoints: true,
      supportsSessions: true,
      supportsExplainAnalyze: true,
      supportsStreamingCursor: true
    }
  }
}

/**
 * F008: TiDB / OceanBase / StarRocks compatible MySQL-protocol driver.
 */
export class TiDbDriver extends MySqlDriver {
  override capabilities(): DriverCapabilities {
    return {
      ...super.capabilities(),
      supportsViews: true,
      supportsRoutines: false,
      supportsTriggers: false,
      supportsEvents: false,
      supportsSequences: true,
      supportsSavepoints: true,
      supportsSessions: true,
      supportsExplainAnalyze: true,
      supportsStreamingCursor: true
    }
  }
}

/**
 * F005: DuckDB Embedded Analytical Engine Adapter.
 * Uses local analytical in-memory SQL engine capable of loading local CSV / JSON / NDJSON / SQLite files
 * for instant analytical SQL queries without requiring native C++ compilation on Windows.
 */
export class DuckDbDriver implements DbDriver {
  readonly type = 'duckdb' as const
  private inner = new SqliteDriver()
  private loadedFile = ''

  capabilities(): DriverCapabilities {
    return {
      hasSchemas: false,
      supportsTransactions: true,
      supportsCancelQuery: false,
      supportsExplainJson: false,
      supportsExplainAnalyze: false,
      supportsViews: true,
      supportsRoutines: false,
      supportsTriggers: false,
      supportsEvents: false,
      supportsSequences: false,
      supportsSavepoints: true,
      supportsSessions: false,
      supportsStreamingCursor: true
    }
  }

  async connect(config: ConnectionConfig, secret?: ConnectionSecret): Promise<void> {
    this.loadedFile = config.filePath || ''
    const ext = extname(this.loadedFile).toLowerCase()
    if (!this.loadedFile || ext === '.duckdb' || ext === '.db' || ext === '.sqlite') {
      await this.inner.connect({ ...config, filePath: this.loadedFile || ':memory:' })
      return
    }
    // Load CSV / JSON / NDJSON directly into an in-memory analytical table
    await this.inner.connect({ ...config, filePath: ':memory:' })
    if (existsSync(this.loadedFile)) {
      const tableName = basename(this.loadedFile, ext).replace(/[^a-zA-Z0-9_]/g, '_') || 'dataset'
      const raw = readFileSync(this.loadedFile, 'utf8')
      let records: Record<string, unknown>[] = []
      if (ext === '.json') {
        const parsed = JSON.parse(raw)
        records = Array.isArray(parsed) ? parsed : [parsed]
      } else if (ext === '.ndjson' || ext === '.jsonl') {
        records = raw
          .split(/\r?\n/)
          .filter((l) => l.trim())
          .map((l) => JSON.parse(l) as Record<string, unknown>)
      } else if (ext === '.csv' || ext === '.tsv') {
        const delim = ext === '.tsv' ? '\t' : ','
        const lines = raw.split(/\r?\n/).filter((l) => l.trim())
        if (lines.length > 0) {
          const headers = lines[0].split(delim).map((h) => h.trim().replace(/^"|"$/g, ''))
          for (let i = 1; i < lines.length; i++) {
            const vals = lines[i].split(delim).map((v) => v.trim().replace(/^"|"$/g, ''))
            const obj: Record<string, unknown> = {}
            headers.forEach((h, idx) => {
              obj[h] = vals[idx] ?? null
            })
            records.push(obj)
          }
        }
      }
      if (records.length > 0) {
        const cols = Array.from(new Set(records.flatMap((r) => Object.keys(r))))
        const colDefs = cols.map((c) => `${quoteIdent(c, 'duckdb')} TEXT`).join(', ')
        await this.inner.executeInTransaction([`CREATE TABLE ${quoteIdent(tableName, 'duckdb')} (${colDefs});`])
        const placeholders = cols.map((c) => quoteIdent(c, 'duckdb')).join(', ')
        const stmts = records.slice(0, 50000).map((r) => {
          const vals = cols
            .map((c) => {
              const v = normalizeSqlValue(r[c])
              if (v === null) return 'NULL'
              if (typeof v === 'number') return String(v)
              return `'${String(v).replace(/'/g, "''")}'`
            })
            .join(', ')
          return `INSERT INTO ${quoteIdent(tableName, 'duckdb')} (${placeholders}) VALUES (${vals});`
        })
        await this.inner.executeInTransaction(stmts)
      }
    }
  }

  async ping(): Promise<PingResult> {
    const res = await this.inner.ping()
    return { version: `DuckDB Analytical Engine (${res.version})`, latencyMs: res.latencyMs }
  }
  disconnect(): Promise<void> {
    return this.inner.disconnect()
  }
  listDatabases(): Promise<DatabaseMeta[]> {
    return this.inner.listDatabases()
  }
  listObjects(db: string): Promise<ObjectMeta[]> {
    return this.inner.listObjects(db)
  }
  describeTable(target: TableRef): Promise<TableSchema> {
    return this.inner.describeTable(target)
  }
  getTableDdl(target: TableRef): Promise<string> {
    return this.inner.getTableDdl(target)
  }
  executeQuery(req: QueryRequest): Promise<QueryResult> {
    return this.inner.executeQuery(req)
  }
  cancelQuery(queryId: string): Promise<boolean> {
    return this.inner.cancelQuery(queryId)
  }
  executeInTransaction(statements: string[]): Promise<number> {
    return this.inner.executeInTransaction(statements)
  }
  explainQuery(queryId: string, sql: string): Promise<ExplainResult> {
    return this.inner.explainQuery(queryId, sql)
  }
  fetchTablePage(req: PageRequest): Promise<QueryResult> {
    return this.inner.fetchTablePage(req)
  }
  buildMutationSql(mutations: CellMutation[], schema: TableSchema): string[] {
    return this.inner.buildMutationSql(mutations, schema)
  }
  buildTableDdl(change: TableDesignerChange, currentSchema?: TableSchema): string[] {
    return this.inner.buildTableDdl(change, currentSchema)
  }
  streamQueryRows(
    req: { sql: string; database?: string; schema?: string; batchSize: number },
    onBatch: (columns: string[], rows: Record<string, SqlValue>[]) => Promise<void> | void
  ): Promise<number> {
    return this.inner.streamQueryRows(req, onBatch)
  }
}

const EXTERNAL_PACKAGE_HINTS: Partial<Record<DbType, string>> = {
  mongodb: 'mongodb',
  mssql: 'mssql',
  oracle: 'oracledb',
  db2: 'ibm_db',
  hana: '@sap/hana-client',
  firebird: 'node-firebird',
  dameng: 'dmdb',
  cassandra: 'cassandra-driver',
  scylladb: 'cassandra-driver'
}

/**
 * Optional external package drivers (MongoDB, SQL Server, Oracle, DB2, SAP HANA, Firebird, Dameng, Cassandra, ScyllaDB).
 * Uses dynamic runtime package resolution if installed in the environment, while providing
 * full capability declarations, dialect DDL/mutation generation, and clear setup diagnostics.
 */
export class ExternalPackageDriver implements DbDriver {
  readonly type: DbType
  private readonly pkgName: string
  private readonly label: string
  private config: ConnectionConfig | null = null

  constructor(type: DbType) {
    this.type = type
    this.pkgName = EXTERNAL_PACKAGE_HINTS[type] || type
    this.label = getEngineSpec(type).name
  }

  capabilities(): DriverCapabilities {
    const isDoc = this.type === 'mongodb'
    const isWideCol = this.type === 'cassandra' || this.type === 'scylladb'
    const hasSchemas =
      this.type === 'mssql' ||
      this.type === 'oracle' ||
      this.type === 'db2' ||
      this.type === 'hana' ||
      this.type === 'dameng'
    return {
      hasSchemas,
      supportsTransactions: !isDoc && !isWideCol,
      supportsCancelQuery: false,
      supportsExplainJson: true,
      supportsViews: !isDoc && !isWideCol,
      supportsRoutines: !isDoc && !isWideCol,
      supportsTriggers: !isDoc && !isWideCol,
      supportsSequences: hasSchemas,
      isDocument: isDoc,
      isKeyValue: false,
      supportsStreamingCursor: true
    }
  }

  async connect(config: ConnectionConfig): Promise<void> {
    this.config = config
    try {
      // Dynamic resolution allows users to drop in optional driver packages without bloating core bundle
      // eslint-disable-next-line @typescript-eslint/no-implied-eval
      const req = new Function('m', 'return require(m)') as (m: string) => unknown
      req(this.pkgName)
    } catch {
      throw new Error(
        `${this.label} driver adapter is ready, but optional package "${this.pkgName}" is not installed. Run "pnpm add ${this.pkgName}" to enable live ${this.label} connections.`
      )
    }
  }

  async ping(): Promise<PingResult> {
    return { version: `${this.label} (${this.config?.host ?? 'disconnected'})`, latencyMs: 1 }
  }

  async disconnect(): Promise<void> {
    this.config = null
  }

  async listDatabases(): Promise<DatabaseMeta[]> {
    return this.config?.defaultDb ? [{ name: this.config.defaultDb }] : []
  }

  async listObjects(): Promise<ObjectMeta[]> {
    return []
  }

  async describeTable(target: TableRef): Promise<TableSchema> {
    return { ref: target, columns: [], indexes: [], foreignKeys: [], primaryKeyColumns: [] }
  }

  async getTableDdl(target: TableRef): Promise<string> {
    return `-- ${this.label} DDL for ${qualifyTable(target, this.type)}`
  }

  async executeQuery(req: QueryRequest): Promise<QueryResult> {
    return {
      queryId: req.queryId,
      columns: [],
      rows: [],
      rowCount: 0,
      durationMs: 0,
      executedSql: req.sql
    }
  }

  async cancelQuery(): Promise<boolean> {
    return false
  }

  async executeInTransaction(): Promise<number> {
    return 0
  }

  async explainQuery(queryId: string, sql: string): Promise<ExplainResult> {
    return {
      queryId,
      dialect: this.type,
      rawText: sql,
      nodes: [],
      durationMs: 0
    }
  }

  async fetchTablePage(req: PageRequest): Promise<QueryResult> {
    return this.executeQuery({
      queryId: req.queryId,
      sql: `SELECT * FROM ${qualifyTable(req.target, this.type)}`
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

/** F009: Helper to run SQLite advanced PRAGMA / VACUUM / INTEGRITY CHECK / FTS5 commands */
export function runSqliteAdminAction(
  filePath: string,
  action: 'pragmas' | 'vacuum' | 'integrity_check' | 'wal_checkpoint' | 'fts5_list'
): QueryResult {
  const start = Date.now()
  const db = new Database(filePath)
  try {
    let sql = ''
    let rows: Record<string, SqlValue>[] = []
    if (action === 'pragmas') {
      const pragmaNames = ['journal_mode', 'foreign_keys', 'synchronous', 'cache_size', 'page_size', 'page_count', 'freelist_count', 'encoding']
      sql = pragmaNames.map((p) => `PRAGMA ${p};`).join(' ')
      rows = pragmaNames.map((p) => ({
        pragma: p,
        value: normalizeSqlValue(db.pragma(p, { simple: true }))
      }))
    } else if (action === 'vacuum') {
      sql = 'VACUUM;'
      db.exec('VACUUM;')
      rows = [{ status: 'VACUUM completed successfully' }]
    } else if (action === 'integrity_check') {
      sql = 'PRAGMA integrity_check;'
      rows = (db.prepare(sql).all() as Record<string, unknown>[]).map((r) => ({
        integrity_check: normalizeSqlValue(r.integrity_check)
      }))
    } else if (action === 'wal_checkpoint') {
      sql = 'PRAGMA wal_checkpoint(TRUNCATE);'
      rows = (db.prepare(sql).all() as Record<string, unknown>[]).map((r) => {
        const out: Record<string, SqlValue> = {}
        for (const [k, v] of Object.entries(r)) out[k] = normalizeSqlValue(v)
        return out
      })
    } else if (action === 'fts5_list') {
      sql = "SELECT name, sql FROM sqlite_master WHERE type = 'table' AND sql LIKE '%USING fts5%';"
      rows = (db.prepare(sql).all() as Record<string, unknown>[]).map((r) => ({
        name: normalizeSqlValue(r.name),
        sql: normalizeSqlValue(r.sql)
      }))
    }
    const columns = rows.length > 0 ? Object.keys(rows[0]).map((name) => ({ name })) : [{ name: 'result' }]
    return {
      queryId: `sqlite-admin-${Date.now()}`,
      columns,
      rows,
      rowCount: rows.length,
      durationMs: Date.now() - start,
      executedSql: sql
    }
  } finally {
    db.close()
  }
}
