import mysql, { type Pool, type PoolConnection, type RowDataPacket, type FieldPacket } from 'mysql2/promise'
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

export class MySqlDriver implements DbDriver {
  readonly type = 'mysql' as const
  private pool: Pool | null = null
  private config: ConnectionConfig | null = null
  private serverVersion: ParsedServerVersion | null = null
  private readonly activeThreads = new Map<string, number>()

  capabilities(): DriverCapabilities {
    const v = this.serverVersion
    const isMaria = v?.flavor === 'mariadb'
    const isModernAnalyze = isMaria
      ? isVersionAtLeast(v, 10, 1)
      : isVersionAtLeast(v, 8, 0, 18)
    return {
      hasSchemas: false,
      supportsTransactions: true,
      supportsCancelQuery: true,
      supportsExplainJson: isMaria ? isVersionAtLeast(v, 10, 1) : isVersionAtLeast(v, 5, 6),
      supportsExplainAnalyze: isModernAnalyze
    }
  }

  private ensurePool(): Pool {
    if (!this.pool) {
      throw new Error('MySQL connection pool is not initialized.')
    }
    return this.pool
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

    let host = config.host || '127.0.0.1'
    let port = config.port || 3306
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
    this.pool = mysql.createPool({
      ...(useSocket ? { socketPath: config.socketPath } : { host, port }),
      user: config.username || 'root',
      password: secret?.password ?? '',
      database: config.defaultDb || undefined,
      ssl,
      waitForConnections: true,
      connectionLimit: 6,
      queueLimit: 0,
      connectTimeout: 10000,
      multipleStatements: false,
      dateStrings: false
    })

    // Verify connectivity
    await this.ping()
  }

  async ping(): Promise<PingResult> {
    const start = Date.now()
    const pool = this.ensurePool()
    const [rows] = await pool.query<RowDataPacket[]>('SELECT VERSION() AS version')
    const version = String(rows[0]?.version ?? 'MySQL')
    this.serverVersion = parseServerVersion(version)
    return {
      version: `MySQL ${version}`,
      latencyMs: Date.now() - start
    }
  }

  async disconnect(): Promise<void> {
    this.activeThreads.clear()
    if (this.pool) {
      await this.pool.end()
      this.pool = null
    }
  }

  async listDatabases(): Promise<DatabaseMeta[]> {
    const pool = this.ensurePool()
    const [rows] = await pool.query<RowDataPacket[]>('SHOW DATABASES')
    return rows.map((r) => ({ name: String(Object.values(r)[0]) }))
  }

  async listObjects(db: string): Promise<ObjectMeta[]> {
    const pool = this.ensurePool()
    const [rows] = await pool.query<RowDataPacket[]>(
      `SELECT TABLE_NAME AS name, TABLE_TYPE AS type, TABLE_ROWS AS row_est, TABLE_COMMENT AS comment
       FROM information_schema.TABLES
       WHERE TABLE_SCHEMA = ?
       ORDER BY TABLE_TYPE, TABLE_NAME`,
      [db]
    )
    return rows.map((r) => ({
      name: String(r.name),
      type: String(r.type).includes('VIEW') ? 'view' : 'table',
      rowCountEstimate: r.row_est !== null ? Number(r.row_est) : undefined,
      comment: r.comment ? String(r.comment) : undefined
    }))
  }

  async describeTable(target: TableRef): Promise<TableSchema> {
    const pool = this.ensurePool()
    const [colRows] = await pool.query<RowDataPacket[]>(
      `SELECT COLUMN_NAME, COLUMN_TYPE, IS_NULLABLE, COLUMN_DEFAULT, COLUMN_KEY, EXTRA, COLUMN_COMMENT, ORDINAL_POSITION
       FROM information_schema.COLUMNS
       WHERE TABLE_SCHEMA = ? AND TABLE_NAME = ?
       ORDER BY ORDINAL_POSITION`,
      [target.database, target.table]
    )
    const columns: ColumnMeta[] = colRows.map((r) => ({
      name: String(r.COLUMN_NAME),
      dataType: String(r.COLUMN_TYPE),
      nullable: String(r.IS_NULLABLE).toUpperCase() === 'YES',
      defaultValue: r.COLUMN_DEFAULT !== null ? String(r.COLUMN_DEFAULT) : null,
      isPrimaryKey: String(r.COLUMN_KEY).toUpperCase() === 'PRI',
      isAutoIncrement: String(r.EXTRA ?? '').toLowerCase().includes('auto_increment'),
      comment: r.COLUMN_COMMENT ? String(r.COLUMN_COMMENT) : undefined,
      ordinalPosition: Number(r.ORDINAL_POSITION)
    }))

    const [idxRows] = await pool.query<RowDataPacket[]>(
      `SELECT INDEX_NAME, COLUMN_NAME, NON_UNIQUE, INDEX_TYPE, SEQ_IN_INDEX
       FROM information_schema.STATISTICS
       WHERE TABLE_SCHEMA = ? AND TABLE_NAME = ?
       ORDER BY INDEX_NAME, SEQ_IN_INDEX`,
      [target.database, target.table]
    )
    const idxMap = new Map<string, IndexMeta>()
    for (const r of idxRows) {
      const name = String(r.INDEX_NAME)
      if (!idxMap.has(name)) {
        idxMap.set(name, {
          name,
          columns: [],
          isUnique: Number(r.NON_UNIQUE) === 0,
          isPrimary: name === 'PRIMARY',
          type: String(r.INDEX_TYPE)
        })
      }
      idxMap.get(name)!.columns.push(String(r.COLUMN_NAME))
    }

    const [fkRows] = await pool.query<RowDataPacket[]>(
      `SELECT CONSTRAINT_NAME, COLUMN_NAME, REFERENCED_TABLE_NAME, REFERENCED_COLUMN_NAME
       FROM information_schema.KEY_COLUMN_USAGE
       WHERE TABLE_SCHEMA = ? AND TABLE_NAME = ? AND REFERENCED_TABLE_NAME IS NOT NULL
       ORDER BY CONSTRAINT_NAME, ORDINAL_POSITION`,
      [target.database, target.table]
    )
    const foreignKeys: ForeignKeyMeta[] = fkRows.map((r) => ({
      name: String(r.CONSTRAINT_NAME),
      column: String(r.COLUMN_NAME),
      referencedTable: String(r.REFERENCED_TABLE_NAME),
      referencedColumn: String(r.REFERENCED_COLUMN_NAME)
    }))

    const primaryKeyColumns = columns.filter((c) => c.isPrimaryKey).map((c) => c.name)

    return {
      ref: target,
      columns,
      indexes: Array.from(idxMap.values()),
      foreignKeys,
      primaryKeyColumns
    }
  }

  async getTableDdl(target: TableRef): Promise<string> {
    const pool = this.ensurePool()
    const [rows] = await pool.query<RowDataPacket[]>(
      `SHOW CREATE TABLE ${qualifyTable(target, 'mysql')}`
    )
    const row = rows[0]
    if (!row) return `-- No DDL available for ${target.table}`
    const ddl = row['Create Table'] ?? row['Create View'] ?? Object.values(row)[1]
    return `${String(ddl)};`
  }

  private async getConnectionWithDb(database?: string): Promise<PoolConnection> {
    const pool = this.ensurePool()
    const conn = await pool.getConnection()
    if (this.config?.readOnly) {
      // G097: Enforce DB-level read-only session guard
      await conn.query('SET SESSION TRANSACTION READ ONLY').catch(() => undefined)
    }
    const targetDb = database || this.config?.defaultDb
    if (targetDb) {
      // Use standard `USE` instead of `COM_CHANGE_USER` (changeUser breaks TiDB/OceanBase/StarRocks/Doris/ProxySQL)
      await conn.query(`USE ${quoteIdent(targetDb, 'mysql')}`)
    }
    return conn
  }

  async executeQuery(req: QueryRequest): Promise<QueryResult> {
    const start = Date.now()
    const conn = await this.getConnectionWithDb(req.database)
    try {
      const threadId = conn.threadId
      if (threadId) {
        this.activeThreads.set(req.queryId, threadId)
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
      let totalAffected = 0

      for (const stmtSql of statements) {
        const stmtStart = Date.now()
        const limited = applySafeLimit(stmtSql, req.limit, req.allowUnsafe)
        const execSql = limited.sql
        const limitApplied = limited.limitApplied

        const [result, fields] = (await conn.query(execSql)) as [unknown, FieldPacket[] | undefined]
        if (Array.isArray(result)) {
          const rawRows = result as RowDataPacket[]
          const truncated = Boolean(limitApplied && rawRows.length > limitApplied)
          const sliced = truncated && limitApplied ? rawRows.slice(0, limitApplied) : rawRows
          const columns = (fields ?? []).map((f) => ({ name: f.name }))
          const rows = sliced.map((r) => {
            const mapped: Record<string, SqlValue> = {}
            for (const key of Object.keys(r)) {
              mapped[key] = normalizeSqlValue(r[key])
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
          const header = result as { affectedRows?: number }
          const affected = header?.affectedRows ?? 0
          totalAffected += affected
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
      this.activeThreads.delete(req.queryId)
      conn.release()
    }
  }

  async cancelQuery(queryId: string): Promise<boolean> {
    const threadId = this.activeThreads.get(queryId)
    if (!threadId || !this.pool) return false
    try {
      await this.pool.query('KILL QUERY ?', [threadId])
      return true
    } catch {
      return false
    }
  }

  async executeInTransaction(statements: string[], database?: string): Promise<number> {
    const conn = await this.getConnectionWithDb(database)
    let affected = 0
    try {
      await conn.beginTransaction()
      for (const sql of statements) {
        const trimmed = sql.trim()
        if (!trimmed) continue
        const [res] = (await conn.query(trimmed)) as [{ affectedRows?: number }, unknown]
        affected += res?.affectedRows ?? 0
      }
      await conn.commit()
      return affected
    } catch (err) {
      await conn.rollback()
      throw err
    } finally {
      conn.release()
    }
  }

  async explainQuery(queryId: string, sql: string, database?: string): Promise<ExplainResult> {
    const start = Date.now()
    const conn = await this.getConnectionWithDb(database)
    try {
      const clean = sql.trim().replace(/;+$/, '')
      let rows: RowDataPacket[]
      let rawStr: string
      try {
        const [jsonRows] = await conn.query<RowDataPacket[]>(`EXPLAIN FORMAT=JSON ${clean}`)
        rows = jsonRows
        rawStr = String(rows[0]?.EXPLAIN ?? JSON.stringify(rows, null, 2))
      } catch {
        // Fallback for older MySQL (<5.6) / TiDB / StarRocks / Doris where FORMAT=JSON may be unavailable
        const [plainRows] = await conn.query<RowDataPacket[]>(`EXPLAIN ${clean}`)
        rows = plainRows
        rawStr = JSON.stringify(rows, null, 2)
      }
      let parsed: Record<string, unknown> | undefined
      try {
        parsed = JSON.parse(rawStr) as Record<string, unknown>
      } catch {
        parsed = undefined
      }

      const nodes: ExplainPlanNode[] = []
      if (parsed && parsed.query_block && typeof parsed.query_block === 'object') {
        const qb = parsed.query_block as Record<string, unknown>
        const costInfo = qb.cost_info as Record<string, unknown> | undefined
        nodes.push({
          id: 'qb-0',
          title: `Query Block #${String(qb.select_id ?? 1)}`,
          detail: qb.table ? 'Single table lookup' : 'Nested / composite plan',
          cost: costInfo?.query_cost ? Number(costInfo.query_cost) : null,
          children: extractMysqlChildren(qb)
        })
      }

      return {
        queryId,
        dialect: 'mysql',
        rawText: rawStr,
        rawJson: parsed,
        nodes,
        durationMs: Date.now() - start
      }
    } finally {
      conn.release()
    }
  }

  async fetchTablePage(req: PageRequest): Promise<QueryResult> {
    const start = Date.now()
    const pool = this.ensurePool()
    const tableSql = qualifyTable(req.target, 'mysql')
    const schema = await this.describeTable(req.target)
    const pkSet = new Set(schema.primaryKeyColumns)

    const whereSql = req.filterClause?.trim() ? ` WHERE ${req.filterClause.trim()}` : ''
    let orderSql = ''
    if (req.sortColumn) {
      const dir = req.sortDirection === 'desc' ? 'DESC' : 'ASC'
      orderSql = ` ORDER BY ${quoteIdent(req.sortColumn, 'mysql')} ${dir}`
    }

    const offset = Math.max(0, (req.page - 1) * req.pageSize)
    const [countRows] = await pool.query<RowDataPacket[]>(
      `SELECT COUNT(*) AS cnt FROM ${tableSql}${whereSql}`
    )
    const totalRows = Number(countRows[0]?.cnt ?? 0)
    const sql = `SELECT * FROM ${tableSql}${whereSql}${orderSql} LIMIT ${req.pageSize} OFFSET ${offset}`
    const [rawRows, fields] = await pool.query<RowDataPacket[]>(sql)
    const columns = fields.map((f) => ({
      name: f.name,
      isPrimaryKey: pkSet.has(f.name)
    }))
    const rows = rawRows.map((r) => {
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
    return buildStandardMutationSql(mutations, schema, 'mysql')
  }

  buildTableDdl(change: TableDesignerChange, currentSchema?: TableSchema): string[] {
    const tbl = qualifyTable(change.target, 'mysql')
    const stmts: string[] = []

    const formatCol = (col: ColumnMeta): string => {
      const parts = [quoteIdent(col.name, 'mysql'), col.dataType || 'VARCHAR(255)']
      if (col.generatedExpression) {
        parts.push(`GENERATED ALWAYS AS (${col.generatedExpression}) STORED`)
      } else {
        parts.push(col.nullable ? 'NULL' : 'NOT NULL')
        if (col.isAutoIncrement) parts.push('AUTO_INCREMENT')
        if (col.defaultValue !== null && col.defaultValue !== '') {
          parts.push(`DEFAULT ${col.defaultValue}`)
        }
      }
      if (col.comment) {
        parts.push(`COMMENT '${col.comment.replace(/'/g, "''")}'`)
      }
      return parts.join(' ')
    }

    if (change.isNewTable || !currentSchema) {
      const defs = change.columns.map(formatCol)
      const pks = change.columns.filter((c) => c.isPrimaryKey).map((c) => quoteIdent(c.name, 'mysql'))
      if (pks.length > 0) defs.push(`PRIMARY KEY (${pks.join(', ')})`)
      for (const idx of change.indexes) {
        if (idx.isPrimary) continue
        const prefix = idx.isUnique ? 'UNIQUE KEY' : 'KEY'
        const cols = idx.columns.map((c) => quoteIdent(c, 'mysql')).join(', ')
        defs.push(`${prefix} ${quoteIdent(idx.name, 'mysql')} (${cols})`)
      }
      for (const fk of change.foreignKeys ?? []) {
        const onDel = fk.onDelete ? ` ON DELETE ${fk.onDelete}` : ''
        const onUpd = fk.onUpdate ? ` ON UPDATE ${fk.onUpdate}` : ''
        defs.push(
          `CONSTRAINT ${quoteIdent(fk.name || `fk_${fk.column}`, 'mysql')} FOREIGN KEY (${quoteIdent(fk.column, 'mysql')}) REFERENCES ${quoteIdent(fk.referencedTable, 'mysql')} (${quoteIdent(fk.referencedColumn, 'mysql')})${onDel}${onUpd}`
        )
      }
      for (const chk of change.checkConstraints ?? []) {
        if (chk.expression.trim()) {
          defs.push(`CONSTRAINT ${quoteIdent(chk.name || 'chk_constraint', 'mysql')} CHECK (${chk.expression})`)
        }
      }
      const engine = change.engine || 'InnoDB'
      const charset = change.charset || 'utf8mb4'
      const collate = change.collation ? ` COLLATE=${change.collation}` : ''
      const autoInc = change.autoIncrementStart ? ` AUTO_INCREMENT=${change.autoIncrementStart}` : ''
      const comment = change.tableComment ? ` COMMENT='${change.tableComment.replace(/'/g, "''")}'` : ''
      const partition = change.partitionClause ? `\n${change.partitionClause}` : ''
      stmts.push(`CREATE TABLE ${tbl} (\n  ${defs.join(',\n  ')}\n) ENGINE=${engine} DEFAULT CHARSET=${charset}${collate}${autoInc}${comment}${partition};`)
      return stmts
    }

    const existingMap = new Map(currentSchema.columns.map((c) => [c.name, c]))
    for (let i = 0; i < change.columns.length; i++) {
      const col = change.columns[i]
      const prev = existingMap.get(col.name)
      const posClause = i === 0 ? ' FIRST' : ` AFTER ${quoteIdent(change.columns[i - 1].name, 'mysql')}`
      if (!prev) {
        stmts.push(`ALTER TABLE ${tbl} ADD COLUMN ${formatCol(col)}${posClause};`)
      } else if (
        prev.dataType !== col.dataType ||
        prev.nullable !== col.nullable ||
        prev.defaultValue !== col.defaultValue ||
        prev.isAutoIncrement !== col.isAutoIncrement ||
        (prev.comment ?? '') !== (col.comment ?? '')
      ) {
        stmts.push(`ALTER TABLE ${tbl} MODIFY COLUMN ${formatCol(col)};`)
      }
    }
    if (change.droppedColumns) {
      for (const name of change.droppedColumns) {
        stmts.push(`ALTER TABLE ${tbl} DROP COLUMN ${quoteIdent(name, 'mysql')};`)
      }
    }
    for (const idx of change.indexes) {
      if (idx.isPrimary) continue
      const exists = currentSchema.indexes.some((i) => i.name === idx.name)
      if (!exists) {
        const prefix = idx.isUnique ? 'UNIQUE INDEX' : 'INDEX'
        const cols = idx.columns.map((c) => quoteIdent(c, 'mysql')).join(', ')
        stmts.push(`ALTER TABLE ${tbl} ADD ${prefix} ${quoteIdent(idx.name, 'mysql')} (${cols});`)
      }
    }
    for (const fk of change.foreignKeys ?? []) {
      const exists = currentSchema.foreignKeys.some((f) => f.name === fk.name)
      if (!exists) {
        const onDel = fk.onDelete ? ` ON DELETE ${fk.onDelete}` : ''
        const onUpd = fk.onUpdate ? ` ON UPDATE ${fk.onUpdate}` : ''
        stmts.push(
          `ALTER TABLE ${tbl} ADD CONSTRAINT ${quoteIdent(fk.name || `fk_${fk.column}`, 'mysql')} FOREIGN KEY (${quoteIdent(fk.column, 'mysql')}) REFERENCES ${quoteIdent(fk.referencedTable, 'mysql')} (${quoteIdent(fk.referencedColumn, 'mysql')})${onDel}${onUpd};`
        )
      }
    }
    for (const chk of change.checkConstraints ?? []) {
      if (chk.expression.trim()) {
        stmts.push(`ALTER TABLE ${tbl} ADD CONSTRAINT ${quoteIdent(chk.name || 'chk_constraint', 'mysql')} CHECK (${chk.expression});`)
      }
    }
    if (change.tableComment !== undefined && change.tableComment !== (currentSchema.comment ?? '')) {
      stmts.push(`ALTER TABLE ${tbl} COMMENT = '${change.tableComment.replace(/'/g, "''")}';`)
    }
    return stmts
  }

  async streamQueryRows(
    req: { sql: string; database?: string; schema?: string; batchSize: number },
    onBatch: (columns: string[], rows: Record<string, SqlValue>[]) => Promise<void> | void
  ): Promise<number> {
    const conn = await this.getConnectionWithDb(req.database)
    const cleanSql = req.sql.replace(/;+$/, '')
    let total = 0
    let offset = 0
    let columns: string[] = []
    try {
      while (true) {
        const pageSql = `SELECT * FROM (${cleanSql}) AS _dh_exp LIMIT ${req.batchSize} OFFSET ${offset}`
        const [rawRows, fields] = await conn.query<RowDataPacket[]>(pageSql)
        if (columns.length === 0) {
          columns = fields.map((f) => f.name)
        }
        if (rawRows.length === 0) break
        const rows = rawRows.map((r) => {
          const mapped: Record<string, SqlValue> = {}
          for (const k of columns) {
            mapped[k] = normalizeSqlValue(r[k])
          }
          return mapped
        })
        await onBatch(columns, rows)
        total += rows.length
        offset += rows.length
        if (rawRows.length < req.batchSize) break
      }
      return total
    } finally {
      conn.release()
    }
  }
}

function extractMysqlChildren(obj: Record<string, unknown>, prefix = 'n'): ExplainPlanNode[] {
  const children: ExplainPlanNode[] = []
  if (obj.table && typeof obj.table === 'object') {
    const t = obj.table as Record<string, unknown>
    children.push({
      id: `${prefix}-t-${String(t.table_name ?? 'tbl')}`,
      title: String(t.table_name ?? 'table'),
      detail: `access=${String(t.access_type ?? 'N/A')} key=${String(t.key ?? 'NONE')}`,
      rows: t.rows_examined_per_scan ? Number(t.rows_examined_per_scan) : null,
      children: []
    })
  }
  if (Array.isArray(obj.nested_loop)) {
    obj.nested_loop.forEach((entry, idx) => {
      if (entry && typeof entry === 'object') {
        children.push(...extractMysqlChildren(entry as Record<string, unknown>, `${prefix}-nl${idx}`))
      }
    })
  }
  if (obj.ordering_operation && typeof obj.ordering_operation === 'object') {
    const ord = obj.ordering_operation as Record<string, unknown>
    children.push({
      id: `${prefix}-ord`,
      title: 'ORDER BY',
      detail: ord.using_filesort ? 'Using filesort' : 'Index ordered',
      children: extractMysqlChildren(ord, `${prefix}-ord`)
    })
  }
  if (obj.grouping_operation && typeof obj.grouping_operation === 'object') {
    const grp = obj.grouping_operation as Record<string, unknown>
    children.push({
      id: `${prefix}-grp`,
      title: 'GROUP BY',
      detail: grp.using_temporary_table ? 'Using temporary' : 'Stream grouped',
      children: extractMysqlChildren(grp, `${prefix}-grp`)
    })
  }
  return children
}
