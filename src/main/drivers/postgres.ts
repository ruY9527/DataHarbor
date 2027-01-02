import { Pool, type PoolClient } from 'pg'
import type {
  CellMutation,
  ColumnMeta,
  ConnectionConfig,
  ConnectionSecret,
  DatabaseMeta,
  DriverCapabilities,
  ExplainPlanNode,
  ExplainResult,
  ForeignKeyMeta,
  IndexMeta,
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
  buildStandardMutationSql,
  isVersionAtLeast,
  normalizeSqlValue,
  parseServerVersion,
  qualifyTable,
  quoteIdent,
  splitSqlStatements,
  type DbDriver,
  type ParsedServerVersion
} from './base'

export class PostgresDriver implements DbDriver {
  readonly type = 'postgres' as const
  private pool: Pool | null = null
  private readonly dbPools = new Map<string, Pool>()
  private basePoolOpts: {
    host: string
    port: number
    user: string
    password: string
    ssl?: { rejectUnauthorized: boolean; ca?: string; cert?: string; key?: string }
  } | null = null
  private config: ConnectionConfig | null = null
  private serverVersion: ParsedServerVersion | null = null
  private readonly activePids = new Map<string, number>()

  capabilities(): DriverCapabilities {
    const v = this.serverVersion
    return {
      hasSchemas: true,
      supportsTransactions: true,
      supportsCancelQuery: v?.flavor !== 'redshift',
      supportsExplainJson: v?.flavor !== 'redshift' && isVersionAtLeast(v, 9, 0),
      supportsExplainAnalyze: isVersionAtLeast(v, 9, 0)
    }
  }

  private ensurePool(database?: string): Pool {
    if (!this.pool) {
      throw new Error('PostgreSQL connection pool is not initialized.')
    }
    const targetDb = database?.trim()
    const defaultDb = this.config?.defaultDb || 'postgres'
    if (!targetDb || targetDb === defaultDb || !this.basePoolOpts) {
      return this.pool
    }
    let dbPool = this.dbPools.get(targetDb)
    if (!dbPool) {
      dbPool = new Pool({
        ...this.basePoolOpts,
        database: targetDb,
        max: 4,
        connectionTimeoutMillis: 10000
      })
      this.dbPools.set(targetDb, dbPool)
    }
    return dbPool
  }

  async connect(config: ConnectionConfig, secret?: ConnectionSecret): Promise<void> {
    this.config = config
    const ssl = config.sslConfig?.enabled
      ? {
          rejectUnauthorized: config.sslConfig.rejectUnauthorized ?? true,
          ca: config.sslConfig.ca || undefined,
          cert: config.sslConfig.cert || undefined,
          key: secret?.clientKeyPem || config.sslConfig.key || undefined
        }
      : undefined

    let host = config.connectionMode === 'socket' && config.socketPath ? config.socketPath : config.host || '127.0.0.1'
    let port = config.port || 5432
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

    this.basePoolOpts = {
      host,
      port,
      user: config.username || 'postgres',
      password: secret?.password ?? '',
      ssl
    }

    this.pool = new Pool({
      ...this.basePoolOpts,
      database: config.defaultDb || 'postgres',
      max: 6,
      connectionTimeoutMillis: 10000
    })

    await this.ping()
  }

  async ping(): Promise<PingResult> {
    const start = Date.now()
    const pool = this.ensurePool()
    const res = await pool.query('SELECT version() AS version')
    const raw = String(res.rows[0]?.version ?? 'PostgreSQL')
    this.serverVersion = parseServerVersion(raw)
    const shortVer = raw.split(' on ')[0] || raw
    return {
      version: shortVer,
      latencyMs: Date.now() - start
    }
  }

  async disconnect(): Promise<void> {
    this.activePids.clear()
    for (const p of this.dbPools.values()) {
      await p.end().catch(() => undefined)
    }
    this.dbPools.clear()
    if (this.pool) {
      await this.pool.end()
      this.pool = null
    }
  }

  async listDatabases(): Promise<DatabaseMeta[]> {
    const pool = this.ensurePool()
    const res = await pool.query(
      `SELECT datname AS name FROM pg_database WHERE datistemplate = false ORDER BY datname`
    )
    return res.rows.map((r) => ({ name: String(r.name) }))
  }

  async listObjects(db: string, schema?: string): Promise<ObjectMeta[]> {
    const pool = this.ensurePool(db)
    const params: string[] = []
    let where = `table_schema NOT IN ('pg_catalog', 'information_schema')`
    if (schema) {
      params.push(schema)
      where = `table_schema = $1`
    }
    const res = await pool.query(
      `SELECT table_schema AS schema_name, table_name AS name, table_type AS type
       FROM information_schema.tables
       WHERE ${where}
       ORDER BY table_schema, table_type, table_name`,
      params
    )
    return res.rows.map((r) => ({
      schema: String(r.schema_name),
      name: String(r.name),
      type: String(r.type).includes('VIEW') ? 'view' : 'table'
    }))
  }

  async describeTable(target: TableRef): Promise<TableSchema> {
    const pool = this.ensurePool(target.database)
    const schemaName = target.schema || 'public'

    const supportsIdentity = isVersionAtLeast(this.serverVersion, 10, 0)
    const colRes = await pool.query(
      `SELECT
         c.column_name,
         c.data_type,
         c.udt_name,
         c.is_nullable,
         c.column_default,
         ${supportsIdentity ? 'c.is_identity' : "'NO' AS is_identity"},
         c.ordinal_position,
         EXISTS (
           SELECT 1 FROM information_schema.table_constraints tc
           JOIN information_schema.key_column_usage kcu
             ON tc.constraint_name = kcu.constraint_name
            AND tc.table_schema = kcu.table_schema
            AND tc.table_name = kcu.table_name
           WHERE tc.constraint_type = 'PRIMARY KEY'
             AND tc.table_schema = c.table_schema
             AND tc.table_name = c.table_name
             AND kcu.column_name = c.column_name
         ) AS is_pk
       FROM information_schema.columns c
       WHERE c.table_schema = $1 AND c.table_name = $2
       ORDER BY c.ordinal_position`,
      [schemaName, target.table]
    )

    const columns: ColumnMeta[] = colRes.rows.map((r) => ({
      name: String(r.column_name),
      dataType: String(r.data_type === 'USER-DEFINED' ? r.udt_name : r.data_type),
      nullable: String(r.is_nullable).toUpperCase() === 'YES',
      defaultValue: r.column_default !== null ? String(r.column_default) : null,
      isPrimaryKey: Boolean(r.is_pk),
      isAutoIncrement:
        String(r.is_identity ?? '').toUpperCase() === 'YES' ||
        String(r.column_default ?? '').includes('nextval('),
      ordinalPosition: Number(r.ordinal_position)
    }))

    let indexes: IndexMeta[] = []
    try {
      // Cast ix.indkey::int2[] to avoid int2vector error in CockroachDB / Kingbase / Redshift / older PG
      const idxRes = await pool.query(
        `SELECT
           i.relname AS index_name,
           ix.indisunique AS is_unique,
           ix.indisprimary AS is_primary,
           array_agg(a.attname ORDER BY array_position(ix.indkey::int2[], a.attnum)) AS cols
         FROM pg_class t
         JOIN pg_namespace n ON n.oid = t.relnamespace
         JOIN pg_index ix ON t.oid = ix.indrelid
         JOIN pg_class i ON i.oid = ix.indexrelid
         JOIN pg_attribute a ON a.attrelid = t.oid AND a.attnum = ANY(ix.indkey)
         WHERE n.nspname = $1 AND t.relname = $2
         GROUP BY i.relname, ix.indisunique, ix.indisprimary
         ORDER BY i.relname`,
        [schemaName, target.table]
      )
      indexes = idxRes.rows.map((r) => ({
        name: String(r.index_name),
        columns: Array.isArray(r.cols) ? r.cols.map(String) : [],
        isUnique: Boolean(r.is_unique),
        isPrimary: Boolean(r.is_primary)
      }))
    } catch {
      // Version fallback for PG < 9.5 or PG-wire engines without array_position()
      try {
        const fallbackIdx = await pool.query(
          `SELECT
             i.relname AS index_name,
             ix.indisunique AS is_unique,
             ix.indisprimary AS is_primary,
             array_agg(a.attname ORDER BY a.attnum) AS cols
           FROM pg_class t
           JOIN pg_namespace n ON n.oid = t.relnamespace
           JOIN pg_index ix ON t.oid = ix.indrelid
           JOIN pg_class i ON i.oid = ix.indexrelid
           JOIN pg_attribute a ON a.attrelid = t.oid AND a.attnum = ANY(ix.indkey)
           WHERE n.nspname = $1 AND t.relname = $2
           GROUP BY i.relname, ix.indisunique, ix.indisprimary
           ORDER BY i.relname`,
          [schemaName, target.table]
        )
        indexes = fallbackIdx.rows.map((r) => ({
          name: String(r.index_name),
          columns: Array.isArray(r.cols) ? r.cols.map(String) : [],
          isUnique: Boolean(r.is_unique),
          isPrimary: Boolean(r.is_primary)
        }))
      } catch {
        indexes = []
      }
    }

    const fkRes = await pool.query(
      `SELECT
         tc.constraint_name,
         kcu.column_name,
         ccu.table_schema AS ref_schema,
         ccu.table_name AS ref_table,
         ccu.column_name AS ref_column
       FROM information_schema.table_constraints tc
       JOIN information_schema.key_column_usage kcu
         ON tc.constraint_name = kcu.constraint_name
        AND tc.table_schema = kcu.table_schema
       JOIN information_schema.constraint_column_usage ccu
         ON ccu.constraint_name = tc.constraint_name
        AND ccu.table_schema = tc.table_schema
       WHERE tc.constraint_type = 'FOREIGN KEY'
         AND tc.table_schema = $1
         AND tc.table_name = $2
       ORDER BY tc.constraint_name`,
      [schemaName, target.table]
    )
    const foreignKeys: ForeignKeyMeta[] = fkRes.rows.map((r) => ({
      name: String(r.constraint_name),
      column: String(r.column_name),
      referencedSchema: String(r.ref_schema),
      referencedTable: String(r.ref_table),
      referencedColumn: String(r.ref_column)
    }))

    const primaryKeyColumns = columns.filter((c) => c.isPrimaryKey).map((c) => c.name)

    return {
      ref: { ...target, schema: schemaName },
      columns,
      indexes,
      foreignKeys,
      primaryKeyColumns
    }
  }

  async getTableDdl(target: TableRef): Promise<string> {
    const schema = await this.describeTable(target)
    const tbl = qualifyTable(target, 'postgres')
    const colLines = schema.columns.map((c) => {
      const parts = [quoteIdent(c.name, 'postgres'), c.dataType]
      if (!c.nullable) parts.push('NOT NULL')
      if (c.defaultValue !== null) parts.push(`DEFAULT ${c.defaultValue}`)
      return `  ${parts.join(' ')}`
    })
    if (schema.primaryKeyColumns.length > 0) {
      colLines.push(
        `  PRIMARY KEY (${schema.primaryKeyColumns.map((p) => quoteIdent(p, 'postgres')).join(', ')})`
      )
    }
    const idxLines = schema.indexes
      .filter((i) => !i.isPrimary)
      .map((i) => {
        const uniq = i.isUnique ? 'UNIQUE ' : ''
        const cols = i.columns.map((c) => quoteIdent(c, 'postgres')).join(', ')
        return `CREATE ${uniq}INDEX ${quoteIdent(i.name, 'postgres')} ON ${tbl} (${cols});`
      })
    return [`CREATE TABLE ${tbl} (\n${colLines.join(',\n')}\n);`, ...idxLines].join('\n\n')
  }

  async executeQuery(req: QueryRequest): Promise<QueryResult> {
    const start = Date.now()
    const pool = this.ensurePool(req.database)
    const client: PoolClient = await pool.connect()
    try {
      const pidRes = await client.query('SELECT pg_backend_pid() AS pid')
      const pid = Number(pidRes.rows[0]?.pid ?? 0)
      if (pid) this.activePids.set(req.queryId, pid)

      if (this.config?.readOnly) {
        // G097: Enforce DB-level read-only session guard
        await client.query('SET default_transaction_read_only = on').catch(() => undefined)
      }
      if (req.schema) {
        await client.query(`SET search_path TO ${quoteIdent(req.schema, 'postgres')}, public`)
      }

      const statements = splitSqlStatements(req.sql)
      if (statements.length === 0) {
        return {
          queryId: req.queryId,
          columns: [],
          rows: [],
          rowCount: 0,
          durationMs: 0,
          executedSql: req.sql,
          message: 'Empty query'
        }
      }

      const allResults: QueryResult[] = []

      for (const stmtSql of statements) {
        const stmtStart = Date.now()
        const limited = applySafeLimit(stmtSql, req.limit, req.allowUnsafe)
        const execSql = limited.sql
        const limitApplied = limited.limitApplied

        const res = await client.query(execSql)
        if (res.fields && res.fields.length > 0) {
          const truncated = Boolean(limitApplied && res.rows.length > limitApplied)
          const sliced = truncated && limitApplied ? res.rows.slice(0, limitApplied) : res.rows
          const columns = res.fields.map((f) => ({ name: f.name }))
          const rows = sliced.map((r) => {
            const mapped: Record<string, SqlValue> = {}
            for (const k of Object.keys(r)) {
              mapped[k] = normalizeSqlValue(r[k])
            }
            return mapped
          })
          allResults.push({
            queryId: req.queryId,
            columns,
            rows,
            rowCount: rows.length,
            durationMs: Date.now() - stmtStart,
            truncated,
            limitApplied,
            executedSql: stmtSql,
            message: truncated
              ? `Returned ${rows.length} rows (limited to ${limitApplied}).`
              : `Returned ${rows.length} rows.`
          })
        } else {
          const affected = res.rowCount ?? 0
          allResults.push({
            queryId: req.queryId,
            columns: [],
            rows: [],
            rowCount: 0,
            affectedRows: affected,
            durationMs: Date.now() - stmtStart,
            executedSql: stmtSql,
            message: `OK, ${affected} row(s) affected.`
          })
        }
      }

      if (allResults.length === 0) {
        return {
          queryId: req.queryId,
          columns: [],
          rows: [],
          rowCount: 0,
          durationMs: Date.now() - start,
          executedSql: req.sql
        }
      }
      const primary = allResults[0]
      return allResults.length > 1
        ? { ...primary, durationMs: Date.now() - start, extraResults: allResults.slice(1) }
        : primary
    } finally {
      this.activePids.delete(req.queryId)
      client.release()
    }
  }

  async cancelQuery(queryId: string): Promise<boolean> {
    const pid = this.activePids.get(queryId)
    if (!pid || !this.pool) return false
    try {
      await this.pool.query('SELECT pg_cancel_backend($1)', [pid])
      return true
    } catch {
      return false
    }
  }

  async executeInTransaction(statements: string[], database?: string, schema?: string): Promise<number> {
    const pool = this.ensurePool(database)
    const client = await pool.connect()
    let affected = 0
    try {
      await client.query('BEGIN')
      if (schema) {
        await client.query(`SET LOCAL search_path TO ${quoteIdent(schema, 'postgres')}, public`)
      }
      for (const sql of statements) {
        const trimmed = sql.trim()
        if (!trimmed) continue
        const res = await client.query(trimmed)
        affected += res.rowCount ?? 0
      }
      await client.query('COMMIT')
      return affected
    } catch (err) {
      await client.query('ROLLBACK')
      throw err
    } finally {
      client.release()
    }
  }

  async explainQuery(queryId: string, sql: string, database?: string, schema?: string): Promise<ExplainResult> {
    const start = Date.now()
    const pool = this.ensurePool(database)
    const client = await pool.connect()
    try {
      if (schema) {
        await client.query(`SET search_path TO ${quoteIdent(schema, 'postgres')}, public`)
      }
      const clean = sql.trim().replace(/;+$/, '')
      let planArr: unknown[] | undefined
      let rawText = ''
      try {
        const res = await client.query(`EXPLAIN (FORMAT JSON) ${clean}`)
        planArr = res.rows[0]?.['QUERY PLAN'] as unknown[] | undefined
        rawText = JSON.stringify(planArr ?? res.rows, null, 2)
      } catch {
        const res = await client.query(`EXPLAIN ${clean}`)
        rawText = res.rows.map((r) => String(Object.values(r)[0] ?? '')).join('\n')
      }
      const nodes: ExplainPlanNode[] = []
      if (Array.isArray(planArr) && planArr[0] && typeof planArr[0] === 'object') {
        const rootObj = (planArr[0] as Record<string, unknown>).Plan as Record<string, unknown> | undefined
        if (rootObj) {
          nodes.push(parsePgPlanNode(rootObj, 'pg-0'))
        }
      }
      return {
        queryId,
        dialect: 'postgres',
        rawText,
        rawJson: planArr,
        nodes,
        durationMs: Date.now() - start
      }
    } finally {
      client.release()
    }
  }

  async fetchTablePage(req: PageRequest): Promise<QueryResult> {
    const start = Date.now()
    const pool = this.ensurePool(req.target.database)
    const tableSql = qualifyTable(req.target, 'postgres')
    const schema = await this.describeTable(req.target)
    const pkSet = new Set(schema.primaryKeyColumns)

    const whereSql = req.filterClause?.trim() ? ` WHERE ${req.filterClause.trim()}` : ''
    let orderSql = ''
    if (req.sortColumn) {
      const dir = req.sortDirection === 'desc' ? 'DESC' : 'ASC'
      orderSql = ` ORDER BY ${quoteIdent(req.sortColumn, 'postgres')} ${dir}`
    }

    const offset = Math.max(0, (req.page - 1) * req.pageSize)
    const countRes = await pool.query(`SELECT COUNT(*)::int AS cnt FROM ${tableSql}${whereSql}`)
    const totalRows = Number(countRes.rows[0]?.cnt ?? 0)
    const sql = `SELECT * FROM ${tableSql}${whereSql}${orderSql} LIMIT ${req.pageSize} OFFSET ${offset}`
    const res = await pool.query(sql)
    const columns = res.fields.map((f) => ({
      name: f.name,
      isPrimaryKey: pkSet.has(f.name)
    }))
    const rows = res.rows.map((r) => {
      const mapped: Record<string, SqlValue> = {}
      for (const k of Object.keys(r)) {
        mapped[k] = normalizeSqlValue(r[k])
      }
      return mapped
    })

    return {
      queryId: req.queryId,
      columns,
      rows,
      rowCount: rows.length,
      durationMs: Date.now() - start,
      page: req.page,
      pageSize: req.pageSize,
      totalRows,
      executedSql: sql,
      message: `Loaded ${rows.length} of ${totalRows} row(s).`
    }
  }

  buildMutationSql(mutations: CellMutation[], schema: TableSchema): string[] {
    return buildStandardMutationSql(mutations, schema, 'postgres')
  }

  buildTableDdl(change: TableDesignerChange, currentSchema?: TableSchema): string[] {
    const tbl = qualifyTable(change.target, 'postgres')
    const stmts: string[] = []

    const formatCol = (col: ColumnMeta): string => {
      const parts = [quoteIdent(col.name, 'postgres'), col.dataType || 'TEXT']
      if (!cIsNull(col)) parts.push('NOT NULL')
      if (col.defaultValue !== null && col.defaultValue !== '') {
        parts.push(`DEFAULT ${col.defaultValue}`)
      }
      return parts.join(' ')
    }

    if (change.isNewTable || !currentSchema) {
      const defs = change.columns.map(formatCol)
      const pks = change.columns.filter((c) => c.isPrimaryKey).map((c) => quoteIdent(c.name, 'postgres'))
      if (pks.length > 0) defs.push(`PRIMARY KEY (${pks.join(', ')})`)
      for (const fk of change.foreignKeys ?? []) {
        const onDel = fk.onDelete ? ` ON DELETE ${fk.onDelete}` : ''
        const onUpd = fk.onUpdate ? ` ON UPDATE ${fk.onUpdate}` : ''
        defs.push(
          `CONSTRAINT ${quoteIdent(fk.name || `fk_${fk.column}`, 'postgres')} FOREIGN KEY (${quoteIdent(fk.column, 'postgres')}) REFERENCES ${quoteIdent(fk.referencedTable, 'postgres')} (${quoteIdent(fk.referencedColumn, 'postgres')})${onDel}${onUpd}`
        )
      }
      for (const chk of change.checkConstraints ?? []) {
        if (chk.expression.trim()) {
          defs.push(`CONSTRAINT ${quoteIdent(chk.name || 'chk_constraint', 'postgres')} CHECK (${chk.expression})`)
        }
      }
      const partition = change.partitionClause ? ` ${change.partitionClause}` : ''
      stmts.push(`CREATE TABLE ${tbl} (\n  ${defs.join(',\n  ')}\n)${partition};`)
      for (const idx of change.indexes) {
        if (idx.isPrimary) continue
        const uniq = idx.isUnique ? 'UNIQUE ' : ''
        const cols = idx.columns.map((c) => quoteIdent(c, 'postgres')).join(', ')
        stmts.push(`CREATE ${uniq}INDEX ${quoteIdent(idx.name, 'postgres')} ON ${tbl} (${cols});`)
      }
      if (change.tableComment) {
        stmts.push(`COMMENT ON TABLE ${tbl} IS '${change.tableComment.replace(/'/g, "''")}';`)
      }
      for (const col of change.columns) {
        if (col.comment) {
          stmts.push(`COMMENT ON COLUMN ${tbl}.${quoteIdent(col.name, 'postgres')} IS '${col.comment.replace(/'/g, "''")}';`)
        }
      }
      return stmts
    }

    const existingMap = new Map(currentSchema.columns.map((c) => [c.name, c]))
    for (const col of change.columns) {
      const prev = existingMap.get(col.name)
      if (!prev) {
        stmts.push(`ALTER TABLE ${tbl} ADD COLUMN ${formatCol(col)};`)
      } else if (prev.dataType !== col.dataType) {
        stmts.push(
          `ALTER TABLE ${tbl} ALTER COLUMN ${quoteIdent(col.name, 'postgres')} TYPE ${col.dataType};`
        )
      }
    }
    if (change.droppedColumns) {
      for (const name of change.droppedColumns) {
        stmts.push(`ALTER TABLE ${tbl} DROP COLUMN ${quoteIdent(name, 'postgres')};`)
      }
    }
    return stmts
  }

  async streamQueryRows(
    req: { sql: string; database?: string; schema?: string; batchSize: number },
    onBatch: (columns: string[], rows: Record<string, SqlValue>[]) => Promise<void> | void
  ): Promise<number> {
    const pool = this.ensurePool(req.database)
    const cleanSql = req.sql.replace(/;+$/, '')
    let total = 0
    let offset = 0
    let columns: string[] = []
    while (true) {
      const pageSql = `SELECT * FROM (${cleanSql}) AS _dh_exp LIMIT ${req.batchSize} OFFSET ${offset}`
      const res = await pool.query(pageSql)
      if (columns.length === 0) {
        columns = res.fields.map((f) => f.name)
      }
      if (res.rows.length === 0) break
      const rows = res.rows.map((r) => {
        const mapped: Record<string, SqlValue> = {}
        for (const k of columns) {
          mapped[k] = normalizeSqlValue(r[k])
        }
        return mapped
      })
      await onBatch(columns, rows)
      total += rows.length
      offset += rows.length
      if (res.rows.length < req.batchSize) break
    }
    return total
  }
}

function cIsNull(col: ColumnMeta): boolean {
  return col.nullable && !col.isPrimaryKey
}

function parsePgPlanNode(plan: Record<string, unknown>, id: string): ExplainPlanNode {
  const rawChildren = Array.isArray(plan.Plans) ? (plan.Plans as Record<string, unknown>[]) : []
  const relation = plan['Relation Name'] ? ` on ${String(plan['Relation Name'])}` : ''
  const indexName = plan['Index Name'] ? ` (${String(plan['Index Name'])})` : ''
  return {
    id,
    title: `${String(plan['Node Type'] ?? 'Node')}${relation}`,
    detail: `Startup: ${String(plan['Startup Cost'] ?? 0)} | Total: ${String(plan['Total Cost'] ?? 0)}${indexName}`,
    cost: typeof plan['Total Cost'] === 'number' ? plan['Total Cost'] : null,
    rows: typeof plan['Plan Rows'] === 'number' ? plan['Plan Rows'] : null,
    children: rawChildren.map((child, idx) => parsePgPlanNode(child, `${id}-${idx}`))
  }
}
