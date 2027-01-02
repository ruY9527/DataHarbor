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

/**
 * Pure Node.js DbDriver contract.
 * DO NOT import `electron` anywhere inside `src/main/drivers/`.
 */
export interface DbDriver {
  readonly type: DbType
  capabilities(): DriverCapabilities

  connect(config: ConnectionConfig, secret?: ConnectionSecret): Promise<void>
  ping(): Promise<PingResult>
  disconnect(): Promise<void>

  listDatabases(): Promise<DatabaseMeta[]>
  listObjects(db: string, schema?: string): Promise<ObjectMeta[]>
  describeTable(target: TableRef): Promise<TableSchema>
  getTableDdl(target: TableRef): Promise<string>

  executeQuery(req: QueryRequest): Promise<QueryResult>
  cancelQuery(queryId: string): Promise<boolean>
  executeInTransaction(statements: string[], database?: string, schema?: string): Promise<number>
  explainQuery(queryId: string, sql: string, database?: string, schema?: string): Promise<ExplainResult>

  fetchTablePage(req: PageRequest): Promise<QueryResult>
  buildMutationSql(mutations: CellMutation[], schema: TableSchema): string[]
  buildTableDdl(change: TableDesignerChange, currentSchema?: TableSchema): string[]

  /** Stream rows in batches for disk export without buffering full tables in memory. */
  streamQueryRows(
    req: { sql: string; database?: string; schema?: string; batchSize: number },
    onBatch: (columns: string[], rows: Record<string, SqlValue>[]) => Promise<void> | void
  ): Promise<number>
}

export function quoteIdent(name: string, dialect: DbType): string {
  const family = getEngineSpec(dialect).protocolFamily
  if (family === 'mysql' || family === 'clickhouse' || dialect === 'bigquery') {
    return `\`${name.replace(/`/g, '``')}\``
  }
  if (dialect === 'mssql') {
    return `[${name.replace(/]/g, ']]')}]`
  }
  return `"${name.replace(/"/g, '""')}"`
}

export function qualifyTable(ref: TableRef, dialect: DbType): string {
  const family = getEngineSpec(dialect).protocolFamily
  if (family === 'postgres' || dialect === 'mssql' || dialect === 'oracle' || dialect === 'dameng' || dialect === 'db2' || dialect === 'hana') {
    const schema = ref.schema || (dialect === 'mssql' ? 'dbo' : 'public')
    return `${quoteIdent(schema, dialect)}.${quoteIdent(ref.table, dialect)}`
  }
  if ((family === 'mysql' || family === 'clickhouse') && ref.database) {
    return `${quoteIdent(ref.database, dialect)}.${quoteIdent(ref.table, dialect)}`
  }
  return quoteIdent(ref.table, dialect)
}

export function formatSqlLiteral(value: SqlValue): string {
  if (value === null || value === undefined) return 'NULL'
  if (typeof value === 'boolean') return value ? 'TRUE' : 'FALSE'
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) return 'NULL'
    return String(value)
  }
  return `'${String(value).replace(/'/g, "''")}'`
}

export function normalizeSqlValue(value: unknown): SqlValue {
  if (value === null || value === undefined) return null
  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
    return value
  }
  if (typeof value === 'bigint') return value.toString()
  if (value instanceof Date) return value.toISOString()
  if (Buffer.isBuffer(value)) return `<BLOB ${value.length}B>`
  try {
    return JSON.stringify(value)
  } catch {
    return String(value)
  }
}

export function isReadOnlySql(sql: string): boolean {
  const cleaned = sql
    .replace(/--.*$/gm, '')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .trim()
  if (!cleaned) return true
  const statements = splitSqlStatements(cleaned)
  const allowedStart = /^(SELECT|WITH|SHOW|DESCRIBE|DESC|EXPLAIN|PRAGMA\s+table_info|PRAGMA\s+index_list|PRAGMA\s+index_info|PRAGMA\s+foreign_key_list|VALUES)\b/i
  const forbidden = /\b(INSERT|UPDATE|DELETE|DROP|ALTER|TRUNCATE|CREATE|REPLACE|GRANT|REVOKE|MERGE|CALL|ATTACH|DETACH|VACUUM)\b/i
  for (const stmt of statements) {
    if (!allowedStart.test(stmt)) return false
    if (!/^EXPLAIN\b/i.test(stmt) && forbidden.test(stmt.replace(/'[^']*'/g, "''"))) {
      return false
    }
  }
  return true
}

export interface ParsedServerVersion {
  raw: string
  major: number
  minor: number
  patch: number
  flavor: string
}

/** Parse server version string across MySQL/MariaDB/TiDB/PG/ClickHouse/ES/Redis/SQLite */
export function parseServerVersion(raw: string): ParsedServerVersion {
  const cleaned = raw.trim()
  const lower = cleaned.toLowerCase()
  let flavor = 'generic'
  if (lower.includes('mariadb')) flavor = 'mariadb'
  else if (lower.includes('tidb')) flavor = 'tidb'
  else if (lower.includes('oceanbase')) flavor = 'oceanbase'
  else if (lower.includes('starrocks')) flavor = 'starrocks'
  else if (lower.includes('doris')) flavor = 'doris'
  else if (lower.includes('cockroach')) flavor = 'cockroachdb'
  else if (lower.includes('kingbase')) flavor = 'kingbase'
  else if (lower.includes('opengauss')) flavor = 'opengauss'
  else if (lower.includes('redshift')) flavor = 'redshift'
  else if (lower.includes('opensearch')) flavor = 'opensearch'
  else if (lower.includes('valkey')) flavor = 'valkey'
  else if (lower.includes('dragonfly')) flavor = 'dragonfly'

  const m = /(\d+)\.(\d+)(?:\.(\d+))?/.exec(cleaned)
  return {
    raw: cleaned,
    major: m ? Number(m[1]) : 0,
    minor: m ? Number(m[2]) : 0,
    patch: m && m[3] ? Number(m[3]) : 0,
    flavor
  }
}

export function isVersionAtLeast(v: ParsedServerVersion | null, major: number, minor = 0, patch = 0): boolean {
  if (!v || v.major === 0) return true // unknown version -> optimistic default
  if (v.major !== major) return v.major > major
  if (v.minor !== minor) return v.minor > minor
  return v.patch >= patch
}

export function isSelectLikeSql(sql: string): boolean {
  const cleaned = sql
    .replace(/--.*$/gm, '')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .trim()
  return /^(SELECT|WITH)\b/i.test(cleaned)
}

export function hasExplicitLimit(sql: string): boolean {
  const cleaned = sql
    .replace(/--.*$/gm, '')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/'(?:''|[^'])*'/g, "''")
    .trim()
    .replace(/;+$/, '')
  return /\bLIMIT\s+\d+/i.test(cleaned) || /\bFETCH\s+(FIRST|NEXT)\s+\d+/i.test(cleaned)
}

/**
 * Safely apply a row limit to SELECT/WITH queries without wrapping in a subquery
 * (subquery wrapping breaks duplicate JOIN column names like `SELECT a.id, b.id FROM a JOIN b`
 * and fails on SHOW/DESCRIBE/EXPLAIN/PRAGMA/FOR UPDATE/FORMAT clauses).
 */
export function applySafeLimit(
  sql: string,
  limit?: number,
  allowUnsafe?: boolean
): { sql: string; limitApplied?: number } {
  if (allowUnsafe || !limit || limit <= 0 || !isSelectLikeSql(sql) || hasExplicitLimit(sql)) {
    return { sql }
  }
  const stripped = sql.trim().replace(/;+\s*$/, '')
  // Do not mutate queries with locking, outfile, or trailing ClickHouse FORMAT clauses
  if (/\b(FOR\s+UPDATE|FOR\s+SHARE|LOCK\s+IN\s+SHARE\s+MODE|INTO\s+OUTFILE|INTO\s+DUMPFILE)\b/i.test(stripped)) {
    return { sql }
  }
  const formatMatch = /(\s+FORMAT\s+\w+)\s*$/i.exec(stripped)
  if (formatMatch) {
    const beforeFormat = stripped.slice(0, formatMatch.index)
    return { sql: `${beforeFormat} LIMIT ${limit + 1}${formatMatch[1]}`, limitApplied: limit }
  }
  return { sql: `${stripped} LIMIT ${limit + 1}`, limitApplied: limit }
}

/** F031: Smart SQL statement splitter supporting strings, comments, and DELIMITER */
export function splitSqlStatements(sql: string): string[] {
  const out: string[] = []
  let current = ''
  let delimiter = ';'
  let inSingle = false
  let inDouble = false
  let inBacktick = false
  let inLineComment = false
  let inBlockComment = false

  for (let i = 0; i < sql.length; i++) {
    const ch = sql[i]
    const next = sql[i + 1]

    if (inLineComment) {
      current += ch
      if (ch === '\n') inLineComment = false
      continue
    }
    if (inBlockComment) {
      current += ch
      if (ch === '*' && next === '/') {
        current += '/'
        i++
        inBlockComment = false
      }
      continue
    }
    if (!inSingle && !inDouble && !inBacktick) {
      // Handle DELIMITER directive at line start
      if ((i === 0 || sql[i - 1] === '\n') && /^DELIMITER\s+(\S+)/i.test(sql.slice(i))) {
        const match = sql.slice(i).match(/^DELIMITER\s+(\S+)[^\n]*/i)
        if (match) {
          delimiter = match[1]
          i += match[0].length - 1
          continue
        }
      }
      if (ch === '-' && next === '-') {
        current += ch + next
        i++
        inLineComment = true
        continue
      }
      if (ch === '/' && next === '*') {
        current += ch + next
        i++
        inBlockComment = true
        continue
      }
    }
    if (ch === "'" && !inDouble && !inBacktick) {
      current += ch
      if (inSingle && next === "'") {
        current += next
        i++
      } else {
        inSingle = !inSingle
      }
      continue
    }
    if (ch === '"' && !inSingle && !inBacktick) {
      inDouble = !inDouble
      current += ch
      continue
    }
    if (ch === '`' && !inSingle && !inDouble) {
      inBacktick = !inBacktick
      current += ch
      continue
    }
    if (!inSingle && !inDouble && !inBacktick && sql.startsWith(delimiter, i)) {
      const trimmed = current.trim()
      if (trimmed) out.push(trimmed)
      current = ''
      i += delimiter.length - 1
      continue
    }
    current += ch
  }
  const tail = current.trim()
  if (tail) out.push(tail)
  return out
}

/** F032: Substitute :param / {{var}} placeholders safely */
export function bindSqlParameters(sql: string, params?: Record<string, SqlValue>): string {
  if (!params || Object.keys(params).length === 0) return sql
  let result = sql.replace(/\{\{\s*([a-zA-Z_][a-zA-Z0-9_]*)\s*\}\}/g, (_m, name: string) => {
    if (name in params) return formatSqlLiteral(params[name] ?? null)
    return _m
  })
  result = result.replace(/(?<!:):([a-zA-Z_][a-zA-Z0-9_]*)/g, (_m, name: string) => {
    if (name in params) return formatSqlLiteral(params[name] ?? null)
    return _m
  })
  return result
}

export function buildStandardMutationSql(
  mutations: CellMutation[],
  schema: TableSchema,
  dialect: DbType
): string[] {
  if (schema.primaryKeyColumns.length === 0) {
    const hasRowTarget = mutations.some((m) => m.type === 'update' || m.type === 'delete')
    if (hasRowTarget) {
      throw new Error(
        `Table "${schema.ref.table}" has no primary key. Inline UPDATE/DELETE is disabled to prevent unintended multi-row changes.`
      )
    }
  }
  const tableName = qualifyTable(schema.ref, dialect)
  const stmts: string[] = []

  for (const m of mutations) {
    if (m.type === 'insert') {
      const vals = m.values ?? {}
      const keys = Object.keys(vals)
      if (keys.length === 0) continue
      const colsSql = keys.map((k) => quoteIdent(k, dialect)).join(', ')
      const valsSql = keys.map((k) => formatSqlLiteral(vals[k] ?? null)).join(', ')
      stmts.push(`INSERT INTO ${tableName} (${colsSql}) VALUES (${valsSql});`)
    } else if (m.type === 'update') {
      const vals = m.values ?? {}
      const setKeys = Object.keys(vals)
      if (setKeys.length === 0) continue
      const pkVals = m.primaryKeyValues ?? {}
      const whereParts = schema.primaryKeyColumns.map(
        (pk) => `${quoteIdent(pk, dialect)} = ${formatSqlLiteral(pkVals[pk] ?? null)}`
      )
      if (whereParts.length === 0) {
        throw new Error(`Missing primary key values for UPDATE on "${schema.ref.table}".`)
      }
      const setParts = setKeys.map(
        (k) => `${quoteIdent(k, dialect)} = ${formatSqlLiteral(vals[k] ?? null)}`
      )
      stmts.push(`UPDATE ${tableName} SET ${setParts.join(', ')} WHERE ${whereParts.join(' AND ')};`)
    } else if (m.type === 'delete') {
      const pkVals = m.primaryKeyValues ?? {}
      const whereParts = schema.primaryKeyColumns.map(
        (pk) => `${quoteIdent(pk, dialect)} = ${formatSqlLiteral(pkVals[pk] ?? null)}`
      )
      if (whereParts.length === 0) {
        throw new Error(`Missing primary key values for DELETE on "${schema.ref.table}".`)
      }
      stmts.push(`DELETE FROM ${tableName} WHERE ${whereParts.join(' AND ')};`)
    }
  }
  return stmts
}
