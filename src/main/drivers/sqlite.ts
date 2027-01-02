import Database from 'better-sqlite3'
import { existsSync } from 'node:fs'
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
  buildStandardMutationSql,
  hasExplicitLimit,
  isSelectLikeSql,
  normalizeSqlValue,
  quoteIdent,
  splitSqlStatements,
  type DbDriver
} from './base'

export class SqliteDriver implements DbDriver {
  readonly type = 'sqlite' as const
  private db: Database.Database | null = null
  private config: ConnectionConfig | null = null
  private readonly cancelledQueries = new Set<string>()

  capabilities(): DriverCapabilities {
    return {
      hasSchemas: false,
      supportsTransactions: true,
      supportsCancelQuery: true,
      supportsExplainJson: false
    }
  }

  private ensureDb(): Database.Database {
    if (!this.db) {
      throw new Error('SQLite connection is not open.')
    }
    return this.db
  }

  async connect(config: ConnectionConfig, secret?: ConnectionSecret): Promise<void> {
    const filePath = config.filePath?.trim() || ':memory:'
    const isMemory = filePath === ':memory:'
    if (!isMemory && config.readOnly && !existsSync(filePath)) {
      throw new Error(`SQLite database file not found: ${filePath}`)
    }
    this.db = new Database(filePath, {
      readonly: Boolean(config.readOnly && !isMemory),
      fileMustExist: Boolean(config.readOnly && !isMemory)
    })
    if (config.dbType === 'sqlcipher' && secret?.password) {
      const escapedKey = secret.password.replace(/'/g, "''")
      this.db.pragma(`key = '${escapedKey}'`)
    }
    if (!config.readOnly || isMemory) {
      this.db.pragma('foreign_keys = ON')
    }
    this.config = config
  }

  async ping(): Promise<PingResult> {
    const start = Date.now()
    const db = this.ensureDb()
    const row = db.prepare('SELECT sqlite_version() AS version').get() as { version: string }
    return {
      version: `SQLite ${row.version}`,
      latencyMs: Date.now() - start
    }
  }

  async disconnect(): Promise<void> {
    if (this.db) {
      this.db.close()
      this.db = null
    }
  }

  async listDatabases(): Promise<DatabaseMeta[]> {
    const db = this.ensureDb()
    const rows = db.pragma('database_list') as { seq: number; name: string; file: string }[]
    return rows.map((r) => ({ name: r.name }))
  }

  async listObjects(_db: string): Promise<ObjectMeta[]> {
    const db = this.ensureDb()
    const rows = db
      .prepare(
        `SELECT name, type FROM sqlite_master
         WHERE type IN ('table', 'view') AND name NOT LIKE 'sqlite_%'
         ORDER BY type, name COLLATE NOCASE`
      )
      .all() as { name: string; type: 'table' | 'view' }[]
    return rows.map((r) => ({
      name: r.name,
      type: r.type
    }))
  }

  async describeTable(target: TableRef): Promise<TableSchema> {
    const db = this.ensureDb()
    const tblQuoted = quoteIdent(target.table, 'sqlite')
    const colRows = db.pragma(`table_info(${tblQuoted})`) as {
      cid: number
      name: string
      type: string
      notnull: number
      dflt_value: string | null
      pk: number
    }[]

    const ddlRow = db
      .prepare(`SELECT sql FROM sqlite_master WHERE type IN ('table','view') AND name = ?`)
      .get(target.table) as { sql: string | null } | undefined

    const columns: ColumnMeta[] = colRows.map((c) => ({
      name: c.name,
      dataType: c.type || 'TEXT',
      nullable: c.notnull === 0 && c.pk === 0,
      defaultValue: c.dflt_value,
      isPrimaryKey: c.pk > 0,
      isAutoIncrement:
        c.pk === 1 &&
        /INTEGER/i.test(c.type || '') &&
        Boolean(ddlRow?.sql && /AUTOINCREMENT/i.test(ddlRow.sql)),
      ordinalPosition: c.cid
    }))

    const idxList = db.pragma(`index_list(${tblQuoted})`) as {
      seq: number
      name: string
      unique: number
      origin: string
    }[]
    const indexes: IndexMeta[] = idxList.map((idx) => {
      const infoRows = db.pragma(`index_info(${quoteIdent(idx.name, 'sqlite')})`) as {
        seqno: number
        cid: number
        name: string
      }[]
      return {
        name: idx.name,
        columns: infoRows.sort((a, b) => a.seqno - b.seqno).map((i) => i.name),
        isUnique: idx.unique === 1,
        isPrimary: idx.origin === 'pk'
      }
    })

    const fkRows = db.pragma(`foreign_key_list(${tblQuoted})`) as {
      id: number
      seq: number
      table: string
      from: string
      to: string
      on_update: string
      on_delete: string
    }[]
    const foreignKeys: ForeignKeyMeta[] = fkRows.map((fk) => ({
      name: `fk_${target.table}_${fk.from}_${fk.id}`,
      column: fk.from,
      referencedTable: fk.table,
      referencedColumn: fk.to || fk.from,
      onUpdate: fk.on_update,
      onDelete: fk.on_delete
    }))

    const primaryKeyColumns = colRows
      .filter((c) => c.pk > 0)
      .sort((a, b) => a.pk - b.pk)
      .map((c) => c.name)

    return {
      ref: target,
      columns,
      indexes,
      foreignKeys,
      primaryKeyColumns
    }
  }

  async getTableDdl(target: TableRef): Promise<string> {
    const db = this.ensureDb()
    const row = db
      .prepare(`SELECT sql FROM sqlite_master WHERE type IN ('table', 'view') AND name = ?`)
      .get(target.table) as { sql: string | null } | undefined
    const indexRows = db
      .prepare(
        `SELECT sql FROM sqlite_master WHERE type = 'index' AND tbl_name = ? AND sql IS NOT NULL`
      )
      .all(target.table) as { sql: string }[]
    const parts: string[] = []
    if (row?.sql) parts.push(`${row.sql};`)
    for (const idx of indexRows) {
      parts.push(`${idx.sql};`)
    }
    return parts.join('\n\n') || `-- No DDL available for ${target.table}`
  }

  async executeQuery(req: QueryRequest): Promise<QueryResult> {
    const start = Date.now()
    const db = this.ensureDb()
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

    let lastResult: QueryResult | null = null
    let totalAffected = 0

    for (const stmtSql of statements) {
      if (this.cancelledQueries.has(req.queryId)) {
        this.cancelledQueries.delete(req.queryId)
        throw new Error('Query cancelled by user.')
      }

      let execSql = stmtSql
      let limitApplied: number | undefined
      const wantsLimit =
        !req.allowUnsafe && req.limit && req.limit > 0 && isSelectLikeSql(stmtSql) && !hasExplicitLimit(stmtSql)
      if (wantsLimit && req.limit) {
        execSql = `SELECT * FROM (${stmtSql.replace(/;+$/, '')}) AS _dh_sub LIMIT ${req.limit + 1}`
        limitApplied = req.limit
      }

      const stmt = db.prepare(execSql)
      if (stmt.reader) {
        const rawRows = stmt.all() as Record<string, unknown>[]
        const truncated = Boolean(limitApplied && rawRows.length > limitApplied)
        const sliced = truncated && limitApplied ? rawRows.slice(0, limitApplied) : rawRows
        const colDefs = stmt.columns().map((c) => ({ name: c.name, dataType: c.type ?? undefined }))
        const rows = sliced.map((r) => {
          const mapped: Record<string, SqlValue> = {}
          for (const key of Object.keys(r)) {
            mapped[key] = normalizeSqlValue(r[key])
          }
          return mapped
        })
        lastResult = {
          queryId: req.queryId,
          columns: colDefs,
          rows,
          rowCount: rows.length,
          durationMs: Date.now() - start,
          truncated,
          limitApplied,
          executedSql: stmtSql,
          message: truncated
            ? `Returned ${rows.length} rows (limited to ${limitApplied}).`
            : `Returned ${rows.length} rows.`
        }
      } else {
        const info = stmt.run()
        totalAffected += info.changes
        lastResult = {
          queryId: req.queryId,
          columns: [],
          rows: [],
          rowCount: 0,
          affectedRows: totalAffected,
          durationMs: Date.now() - start,
          executedSql: stmtSql,
          message: `OK, ${info.changes} row(s) affected.`
        }
      }
    }

    this.cancelledQueries.delete(req.queryId)
    return (
      lastResult ?? {
        queryId: req.queryId,
        columns: [],
        rows: [],
        rowCount: 0,
        durationMs: Date.now() - start,
        executedSql: req.sql
      }
    )
  }

  async cancelQuery(queryId: string): Promise<boolean> {
    this.cancelledQueries.add(queryId)
    return true
  }

  async executeInTransaction(statements: string[]): Promise<number> {
    const db = this.ensureDb()
    let affected = 0
    const tx = db.transaction((list: string[]) => {
      for (const sql of list) {
        const trimmed = sql.trim()
        if (!trimmed) continue
        const info = db.prepare(trimmed).run()
        affected += info.changes
      }
    })
    tx(statements)
    return affected
  }

  async explainQuery(queryId: string, sql: string): Promise<ExplainResult> {
    const start = Date.now()
    const db = this.ensureDb()
    const cleanSql = sql.trim().replace(/;+$/, '')
    const rows = db.prepare(`EXPLAIN QUERY PLAN ${cleanSql}`).all() as {
      id: number
      parent: number
      notused: number
      detail: string
    }[]

    const nodeMap = new Map<number, ExplainPlanNode>()
    const roots: ExplainPlanNode[] = []
    for (const r of rows) {
      const node: ExplainPlanNode = {
        id: String(r.id),
        title: r.detail.split(' ')[0] || 'STEP',
        detail: r.detail,
        children: []
      }
      nodeMap.set(r.id, node)
    }
    for (const r of rows) {
      const node = nodeMap.get(r.id)!
      if (r.parent && nodeMap.has(r.parent)) {
        nodeMap.get(r.parent)!.children.push(node)
      } else {
        roots.push(node)
      }
    }

    return {
      queryId,
      dialect: 'sqlite',
      rawText: rows.map((r) => `${r.id}|${r.parent}|${r.detail}`).join('\n'),
      rawJson: rows,
      nodes: roots,
      durationMs: Date.now() - start
    }
  }

  async fetchTablePage(req: PageRequest): Promise<QueryResult> {
    const start = Date.now()
    const db = this.ensureDb()
    const tableQuoted = quoteIdent(req.target.table, 'sqlite')
    const schema = await this.describeTable(req.target)
    const pkSet = new Set(schema.primaryKeyColumns)

    const whereSql = req.filterClause?.trim() ? ` WHERE ${req.filterClause.trim()}` : ''
    let orderSql = ''
    if (req.sortColumn) {
      const dir = req.sortDirection === 'desc' ? 'DESC' : 'ASC'
      orderSql = ` ORDER BY ${quoteIdent(req.sortColumn, 'sqlite')} ${dir}`
    }

    const offset = Math.max(0, (req.page - 1) * req.pageSize)
    const countRow = db
      .prepare(`SELECT COUNT(*) AS cnt FROM ${tableQuoted}${whereSql}`)
      .get() as { cnt: number }
    const sql = `SELECT * FROM ${tableQuoted}${whereSql}${orderSql} LIMIT ${req.pageSize} OFFSET ${offset}`
    const stmt = db.prepare(sql)
    const rawRows = stmt.all() as Record<string, unknown>[]
    const columns = stmt.columns().map((c) => ({
      name: c.name,
      dataType: c.type ?? undefined,
      isPrimaryKey: pkSet.has(c.name)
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
      totalRows: countRow.cnt,
      executedSql: sql,
      message: `Loaded ${rows.length} of ${countRow.cnt} row(s).`
    }
  }

  buildMutationSql(mutations: CellMutation[], schema: TableSchema): string[] {
    return buildStandardMutationSql(mutations, schema, 'sqlite')
  }

  buildTableDdl(change: TableDesignerChange, currentSchema?: TableSchema): string[] {
    const tbl = quoteIdent(change.target.table, 'sqlite')
    const stmts: string[] = []

    const formatCol = (col: ColumnMeta): string => {
      const parts = [quoteIdent(col.name, 'sqlite'), col.dataType || 'TEXT']
      if (col.isPrimaryKey && change.columns.filter((c) => c.isPrimaryKey).length === 1) {
        parts.push('PRIMARY KEY')
        if (col.isAutoIncrement && /INTEGER/i.test(col.dataType)) {
          parts.push('AUTOINCREMENT')
        }
      }
      if (!col.nullable && !col.isPrimaryKey) parts.push('NOT NULL')
      if (col.defaultValue !== null && col.defaultValue !== '') {
        parts.push(`DEFAULT ${col.defaultValue}`)
      }
      return parts.join(' ')
    }

    if (change.isNewTable || !currentSchema) {
      const colDefs = change.columns.map(formatCol)
      const pks = change.columns.filter((c) => c.isPrimaryKey).map((c) => quoteIdent(c.name, 'sqlite'))
      if (pks.length > 1) {
        colDefs.push(`PRIMARY KEY (${pks.join(', ')})`)
      }
      stmts.push(`CREATE TABLE ${tbl} (\n  ${colDefs.join(',\n  ')}\n);`)
      for (const idx of change.indexes) {
        if (idx.isPrimary) continue
        const unique = idx.isUnique ? 'UNIQUE ' : ''
        const cols = idx.columns.map((c) => quoteIdent(c, 'sqlite')).join(', ')
        stmts.push(`CREATE ${unique}INDEX ${quoteIdent(idx.name, 'sqlite')} ON ${tbl} (${cols});`)
      }
      return stmts
    }

    const existingNames = new Set(currentSchema.columns.map((c) => c.name))
    for (const col of change.columns) {
      if (!existingNames.has(col.name)) {
        stmts.push(`ALTER TABLE ${tbl} ADD COLUMN ${formatCol(col)};`)
      }
    }
    if (change.droppedColumns) {
      for (const name of change.droppedColumns) {
        stmts.push(`ALTER TABLE ${tbl} DROP COLUMN ${quoteIdent(name, 'sqlite')};`)
      }
    }
    for (const idx of change.indexes) {
      if (idx.isPrimary) continue
      const exists = currentSchema.indexes.some((i) => i.name === idx.name)
      if (!exists) {
        const unique = idx.isUnique ? 'UNIQUE ' : ''
        const cols = idx.columns.map((c) => quoteIdent(c, 'sqlite')).join(', ')
        stmts.push(`CREATE ${unique}INDEX ${quoteIdent(idx.name, 'sqlite')} ON ${tbl} (${cols});`)
      }
    }
    return stmts
  }

  async streamQueryRows(
    req: { sql: string; database?: string; schema?: string; batchSize: number },
    onBatch: (columns: string[], rows: Record<string, SqlValue>[]) => Promise<void> | void
  ): Promise<number> {
    const db = this.ensureDb()
    const stmt = db.prepare(req.sql.replace(/;+$/, ''))
    const columns = stmt.columns().map((c) => c.name)
    let batch: Record<string, SqlValue>[] = []
    let total = 0

    for (const raw of stmt.iterate() as Iterable<Record<string, unknown>>) {
      const mapped: Record<string, SqlValue> = {}
      for (const k of columns) {
        mapped[k] = normalizeSqlValue(raw[k])
      }
      batch.push(mapped)
      total++
      if (batch.length >= req.batchSize) {
        await onBatch(columns, batch)
        batch = []
      }
    }
    if (batch.length > 0) {
      await onBatch(columns, batch)
    }
    return total
  }
}
