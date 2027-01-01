import { randomUUID } from 'node:crypto'
import Database from 'better-sqlite3'
import type {
  AutoIncOverflowItem,
  DbDataSearchMatch,
  DuplicateGroupResult,
  NumericBinItem,
  OrphanRecordResult,
  QueryResult,
  ReconcileResult,
  ShortestJoinResult,
  SqlValue,
  TableDataDiffResult,
  TableRef,
  TableSnapshotDiffResult,
  VirtualFkCandidate
} from '@shared/types'
import { formatSqlLiteral, qualifyTable, quoteIdent } from '../drivers/base'
import type { ConnectionManager } from './connection-manager'
import type { LocalStore } from '../storage/local-store'

/**
 * Pure Node.js Pro Features Service (F221-F270, F289-F299).
 * Zero `electron` imports.
 */
export class ProToolsService {
  private readonly connections: ConnectionManager
  private readonly store: LocalStore
  private readonly snapshots = new Map<string, { target: TableRef; pkCol: string; rows: Record<string, SqlValue>[] }>()

  constructor(connections: ConnectionManager, store: LocalStore) {
    this.connections = connections
    this.store = store
  }

  /** F221: Clone table structure and optionally copy data */
  async cloneTable(
    connectionId: string,
    source: TableRef,
    newTableName: string,
    copyData: boolean
  ): Promise<string> {
    const cfg = this.connections.getConfig(connectionId)
    if (cfg.readOnly) throw new Error('Blocked: Connection is Read-Only.')
    const driver = await this.connections.ensureConnected(connectionId)
    const srcTbl = qualifyTable(source, driver.type)
    const dstTbl = qualifyTable({ ...source, table: newTableName }, driver.type)
    const stmts: string[] = []
    if (driver.type === 'mysql' || driver.type === 'mariadb') {
      stmts.push(`CREATE TABLE ${dstTbl} LIKE ${srcTbl};`)
      if (copyData) stmts.push(`INSERT INTO ${dstTbl} SELECT * FROM ${srcTbl};`)
    } else {
      stmts.push(`CREATE TABLE ${dstTbl} AS SELECT * FROM ${srcTbl}${copyData ? '' : ' WHERE 1=0'};`)
    }
    await driver.executeInTransaction(stmts, source.database, source.schema)
    return stmts.join('\n')
  }

  /** F222: Truncate table & optionally reset auto-increment */
  async truncateTable(connectionId: string, target: TableRef, resetAutoInc: boolean): Promise<string> {
    const cfg = this.connections.getConfig(connectionId)
    if (cfg.readOnly) throw new Error('Blocked: Connection is Read-Only.')
    const driver = await this.connections.ensureConnected(connectionId)
    const tbl = qualifyTable(target, driver.type)
    const stmts: string[] = []
    if (driver.type === 'sqlite' || driver.type === 'duckdb') {
      stmts.push(`DELETE FROM ${tbl};`)
      if (resetAutoInc) stmts.push(`DELETE FROM sqlite_sequence WHERE name = ${formatSqlLiteral(target.table)};`)
    } else if (driver.type === 'postgres') {
      stmts.push(`TRUNCATE TABLE ${tbl}${resetAutoInc ? ' RESTART IDENTITY' : ''};`)
    } else {
      stmts.push(`TRUNCATE TABLE ${tbl};`)
    }
    await driver.executeInTransaction(stmts, target.database, target.schema)
    return stmts.join('\n')
  }

  /** F229: Random sample rows from a table */
  async randomSample(connectionId: string, target: TableRef, sampleSize = 50): Promise<QueryResult> {
    const driver = await this.connections.ensureConnected(connectionId)
    const tbl = qualifyTable(target, driver.type)
    const fn = driver.type === 'mysql' || driver.type === 'mariadb' ? 'RAND()' : 'RANDOM()'
    const safeLimit = Math.min(Math.max(sampleSize, 1), 1000)
    return driver.executeQuery({
      queryId: `sample-${randomUUID().slice(0, 6)}`,
      database: target.database,
      schema: target.schema,
      sql: `SELECT * FROM ${tbl} ORDER BY ${fn} LIMIT ${safeLimit}`
    })
  }

  /** F231: Full table row-by-row Data Diff + Sync SQL */
  async diffTableData(
    sourceConnId: string,
    sourceRef: TableRef,
    targetConnId: string,
    targetRef: TableRef,
    pkColumn: string
  ): Promise<TableDataDiffResult> {
    const [srcDriver, dstDriver] = await Promise.all([
      this.connections.ensureConnected(sourceConnId),
      this.connections.ensureConnected(targetConnId)
    ])
    const [srcRes, dstRes] = await Promise.all([
      srcDriver.executeQuery({
        queryId: `dd-s-${randomUUID().slice(0, 6)}`,
        database: sourceRef.database,
        schema: sourceRef.schema,
        sql: `SELECT * FROM ${qualifyTable(sourceRef, srcDriver.type)} LIMIT 5000`
      }),
      dstDriver.executeQuery({
        queryId: `dd-t-${randomUUID().slice(0, 6)}`,
        database: targetRef.database,
        schema: targetRef.schema,
        sql: `SELECT * FROM ${qualifyTable(targetRef, dstDriver.type)} LIMIT 5000`
      })
    ])

    const srcMap = new Map(srcRes.rows.map((r) => [String(r[pkColumn] ?? ''), r]))
    const dstMap = new Map(dstRes.rows.map((r) => [String(r[pkColumn] ?? ''), r]))
    const dstTbl = qualifyTable(targetRef, dstDriver.type)
    const cols = srcRes.columns.map((c) => c.name)

    const onlyInSource: Record<string, SqlValue>[] = []
    const onlyInTarget: Record<string, SqlValue>[] = []
    const modified: TableDataDiffResult['modified'] = []
    const syncSql: string[] = []

    for (const [pk, sRow] of srcMap.entries()) {
      const tRow = dstMap.get(pk)
      if (!tRow) {
        onlyInSource.push(sRow)
        const colSql = cols.map((c) => quoteIdent(c, dstDriver.type)).join(', ')
        const valSql = cols.map((c) => formatSqlLiteral(sRow[c] ?? null)).join(', ')
        syncSql.push(`INSERT INTO ${dstTbl} (${colSql}) VALUES (${valSql});`)
      } else {
        const changedCols = cols.filter((c) => String(sRow[c] ?? '') !== String(tRow[c] ?? ''))
        if (changedCols.length > 0) {
          modified.push({ pk, source: sRow, target: tRow, changedCols })
          const setSql = changedCols
            .map((c) => `${quoteIdent(c, dstDriver.type)} = ${formatSqlLiteral(sRow[c] ?? null)}`)
            .join(', ')
          syncSql.push(
            `UPDATE ${dstTbl} SET ${setSql} WHERE ${quoteIdent(pkColumn, dstDriver.type)} = ${formatSqlLiteral(sRow[pkColumn] ?? null)};`
          )
        }
      }
    }
    for (const [pk, tRow] of dstMap.entries()) {
      if (!srcMap.has(pk)) {
        onlyInTarget.push(tRow)
        syncSql.push(
          `DELETE FROM ${dstTbl} WHERE ${quoteIdent(pkColumn, dstDriver.type)} = ${formatSqlLiteral(tRow[pkColumn] ?? null)};`
        )
      }
    }
    return { onlyInSource, onlyInTarget, modified, syncSql }
  }

  /** F232: Duplicate row detector & safe deduplication SQL */
  async findDuplicates(
    connectionId: string,
    target: TableRef,
    keyColumns: string[],
    pkColumn: string
  ): Promise<DuplicateGroupResult> {
    const driver = await this.connections.ensureConnected(connectionId)
    const tbl = qualifyTable(target, driver.type)
    const keySql = keyColumns.map((k) => quoteIdent(k, driver.type)).join(', ')
    const pkQ = quoteIdent(pkColumn, driver.type)
    const res = await driver.executeQuery({
      queryId: `dup-${randomUUID().slice(0, 6)}`,
      database: target.database,
      schema: target.schema,
      sql: `SELECT ${keySql}, COUNT(*) AS cnt, MIN(${pkQ}) AS keep_pk FROM ${tbl} GROUP BY ${keySql} HAVING COUNT(*) > 1 LIMIT 200`
    })
    const groups = res.rows.map((r) => ({
      keyValue: keyColumns.map((k) => String(r[k] ?? 'NULL')).join(' | '),
      count: Number(r.cnt ?? 0)
    }))
    const deleteSql = res.rows.map((r) => {
      const conds = keyColumns
        .map((k) => `${quoteIdent(k, driver.type)} = ${formatSqlLiteral(r[k] ?? null)}`)
        .join(' AND ')
      return `DELETE FROM ${tbl} WHERE ${conds} AND ${pkQ} <> ${formatSqlLiteral(r.keep_pk ?? null)};`
    })
    return { groups, deleteSql }
  }

  /** F233: Orphan record (broken FK) scanner */
  async findOrphans(
    connectionId: string,
    childTarget: TableRef,
    childFkCol: string,
    parentTable: string,
    parentPkCol: string
  ): Promise<OrphanRecordResult> {
    const driver = await this.connections.ensureConnected(connectionId)
    const childTbl = qualifyTable(childTarget, driver.type)
    const parentTbl = qualifyTable({ ...childTarget, table: parentTable }, driver.type)
    const fkQ = quoteIdent(childFkCol, driver.type)
    const pkQ = quoteIdent(parentPkCol, driver.type)
    const whereSql = `${fkQ} IS NOT NULL AND ${fkQ} NOT IN (SELECT ${pkQ} FROM ${parentTbl})`
    const res = await driver.executeQuery({
      queryId: `orph-${randomUUID().slice(0, 6)}`,
      database: childTarget.database,
      schema: childTarget.schema,
      sql: `SELECT * FROM ${childTbl} WHERE ${whereSql} LIMIT 100`
    })
    return {
      orphanCount: res.rowCount,
      sampleRows: res.rows,
      cleanupSql: `DELETE FROM ${childTbl} WHERE ${whereSql};`
    }
  }

  /** F234: Generate whitespace & empty-string cleanup UPDATE SQL */
  async cleanWhitespaceSql(connectionId: string, target: TableRef, column: string): Promise<string> {
    const driver = await this.connections.ensureConnected(connectionId)
    const tbl = qualifyTable(target, driver.type)
    const col = quoteIdent(column, driver.type)
    return `UPDATE ${tbl}\nSET ${col} = NULLIF(TRIM(${col}), '')\nWHERE ${col} IS NOT NULL AND (${col} <> TRIM(${col}) OR ${col} = '');`
  }

  /** F237: Two-table financial / amount reconciliation */
  async reconcileTables(
    connectionId: string,
    database: string,
    leftTable: string,
    rightTable: string,
    joinKey: string,
    leftAmountCol: string,
    rightAmountCol: string
  ): Promise<ReconcileResult> {
    const driver = await this.connections.ensureConnected(connectionId)
    const lTbl = qualifyTable({ database, table: leftTable }, driver.type)
    const rTbl = qualifyTable({ database, table: rightTable }, driver.type)
    const jk = quoteIdent(joinKey, driver.type)
    const la = quoteIdent(leftAmountCol, driver.type)
    const ra = quoteIdent(rightAmountCol, driver.type)
    const [lRes, rRes] = await Promise.all([
      driver.executeQuery({ queryId: `rec-l-${randomUUID().slice(0, 6)}`, database, sql: `SELECT ${jk} AS k, SUM(${la}) AS amt FROM ${lTbl} GROUP BY ${jk} LIMIT 5000` }),
      driver.executeQuery({ queryId: `rec-r-${randomUUID().slice(0, 6)}`, database, sql: `SELECT ${jk} AS k, SUM(${ra}) AS amt FROM ${rTbl} GROUP BY ${jk} LIMIT 5000` })
    ])
    const lMap = new Map(lRes.rows.map((r) => [String(r.k ?? ''), Number(r.amt ?? 0)]))
    const rMap = new Map(rRes.rows.map((r) => [String(r.k ?? ''), Number(r.amt ?? 0)]))
    const allKeys = Array.from(new Set([...lMap.keys(), ...rMap.keys()]))
    let matchedCount = 0
    const mismatched: ReconcileResult['mismatched'] = []
    for (const key of allKeys) {
      const lv = lMap.get(key) ?? 0
      const rv = rMap.get(key) ?? 0
      const diff = Number((lv - rv).toFixed(4))
      if (Math.abs(diff) < 0.0001) matchedCount++
      else mismatched.push({ key, leftAmount: lv, rightAmount: rv, diff })
    }
    return { matchedCount, mismatched }
  }

  /** F238: Numeric column histogram binning */
  async binColumn(connectionId: string, target: TableRef, column: string, bins = 5): Promise<NumericBinItem[]> {
    const driver = await this.connections.ensureConnected(connectionId)
    const tbl = qualifyTable(target, driver.type)
    const col = quoteIdent(column, driver.type)
    const res = await driver.executeQuery({
      queryId: `bin-${randomUUID().slice(0, 6)}`,
      database: target.database,
      schema: target.schema,
      sql: `SELECT ${col} AS v FROM ${tbl} WHERE ${col} IS NOT NULL LIMIT 10000`
    })
    const nums = res.rows.map((r) => Number(r.v)).filter((n) => Number.isFinite(n))
    if (nums.length === 0) return []
    const min = Math.min(...nums)
    const max = Math.max(...nums)
    const countBins = Math.min(Math.max(bins, 2), 20)
    const step = max > min ? (max - min) / countBins : 1
    const counts = Array<number>(countBins).fill(0)
    for (const n of nums) {
      const idx = Math.min(countBins - 1, Math.floor((n - min) / step))
      counts[idx]++
    }
    return counts.map((count, i) => ({
      bucket: `${(min + i * step).toFixed(1)} ~ ${(min + (i + 1) * step).toFixed(1)}`,
      count,
      ratioPct: Number(((count / nums.length) * 100).toFixed(1))
    }))
  }

  /** F241 + O058: Create table & insert from pasted TSV/CSV with automatic SQL column type inference */
  async clipboardCreateTable(
    connectionId: string,
    database: string,
    tableName: string,
    rawText: string
  ): Promise<{ rowsInserted: number; ddl: string }> {
    const cfg = this.connections.getConfig(connectionId)
    if (cfg.readOnly) throw new Error('Blocked: Connection is Read-Only.')
    const driver = await this.connections.ensureConnected(connectionId)
    const lines = rawText.split(/\r?\n/).filter((l) => l.trim())
    if (lines.length < 2) throw new Error('Clipboard must contain a header row and at least 1 data row.')
    const delim = lines[0].includes('\t') ? '\t' : ','
    const headers = lines[0].split(delim).map((h, i) => h.trim().replace(/[^a-zA-Z0-9_]/g, '_') || `col_${i + 1}`)
    const dataRows = lines.slice(1).map((l) => l.split(delim).map((c) => c.trim()))
    const inferColType = (colIdx: number): string => {
      const sample = dataRows
        .slice(0, 100)
        .map((r) => r[colIdx] ?? '')
        .filter((v) => v !== '' && v.toLowerCase() !== 'null')
      if (sample.length === 0) return 'VARCHAR(255)'
      if (sample.every((v) => /^(true|false)$/i.test(v))) return 'BOOLEAN'
      if (sample.every((v) => /^-?\d+$/.test(v))) return 'BIGINT'
      if (sample.every((v) => /^-?\d+(\.\d+)?$/.test(v))) return 'DECIMAL(18,4)'
      if (sample.every((v) => /^\d{4}-\d{2}-\d{2}([ T]\d{2}:\d{2}(:\d{2})?)?/.test(v))) return 'TIMESTAMP'
      return 'VARCHAR(255)'
    }
    const tbl = qualifyTable({ database, table: tableName }, driver.type)
    const colDefs = headers.map((h, i) => `${quoteIdent(h, driver.type)} ${inferColType(i)}`).join(', ')
    const ddl = `CREATE TABLE ${tbl} (${colDefs});`
    const colList = headers.map((h) => quoteIdent(h, driver.type)).join(', ')
    const stmts: string[] = [ddl]
    for (const cells of dataRows) {
      const vals = headers
        .map((_, idx) => {
          const raw = cells[idx]
          if (raw === undefined || raw === '' || raw.toLowerCase() === 'null') return 'NULL'
          if (/^-?\d+(\.\d+)?$/.test(raw)) return raw
          if (/^(true|false)$/i.test(raw)) return raw.toLowerCase() === 'true' ? '1' : '0'
          return formatSqlLiteral(raw)
        })
        .join(', ')
      stmts.push(`INSERT INTO ${tbl} (${colList}) VALUES (${vals});`)
    }
    await driver.executeInTransaction(stmts, database)
    return { rowsInserted: stmts.length - 1, ddl }
  }

  /** F246: Export remote tables into a standalone portable .sqlite file */
  async exportTablesToSqlite(
    connectionId: string,
    database: string,
    tables: string[],
    filePath: string
  ): Promise<{ filePath: string; tablesExported: number }> {
    const driver = await this.connections.ensureConnected(connectionId)
    const sqlite = new Database(filePath)
    let tablesExported = 0
    try {
      for (const tblName of tables) {
        const res = await driver.executeQuery({
          queryId: `sqpkg-${randomUUID().slice(0, 6)}`,
          database,
          sql: `SELECT * FROM ${qualifyTable({ database, table: tblName }, driver.type)} LIMIT 20000`
        })
        const cols = res.columns.map((c) => c.name)
        if (cols.length === 0) continue
        sqlite.exec(`CREATE TABLE IF NOT EXISTS "${tblName.replace(/"/g, '""')}" (${cols.map((c) => `"${c.replace(/"/g, '""')}"`).join(', ')});`)
        const ins = sqlite.prepare(`INSERT INTO "${tblName.replace(/"/g, '""')}" VALUES (${cols.map(() => '?').join(', ')})`)
        const tx = sqlite.transaction((rows: Record<string, SqlValue>[]) => {
          for (const r of rows) ins.run(...cols.map((c) => r[c] ?? null))
        })
        tx(res.rows)
        tablesExported++
      }
    } finally {
      sqlite.close()
    }
    return { filePath, tablesExported }
  }

  /** F247 + O059: Fetch HTTP JSON API array (with custom headers & dot JSONPath) and populate DB table */
  async importHttpApi(
    connectionId: string,
    database: string,
    tableName: string,
    url: string,
    options?: { headers?: Record<string, string>; jsonPath?: string }
  ): Promise<{ rowsInserted: number; ddl: string }> {
    const cfg = this.connections.getConfig(connectionId)
    if (cfg.readOnly) throw new Error('Blocked: Connection is Read-Only.')
    if (!/^https?:\/\//i.test(url)) throw new Error('URL must start with http:// or https://')
    const resp = await fetch(url, { headers: options?.headers })
    if (!resp.ok) throw new Error(`HTTP ${resp.status}`)
    let root: unknown = await resp.json()
    if (options?.jsonPath?.trim()) {
      for (const seg of options.jsonPath.trim().split('.').filter(Boolean)) {
        if (root && typeof root === 'object') {
          root = (root as Record<string, unknown>)[seg]
        } else {
          root = undefined
          break
        }
      }
    }
    const arr = (
      Array.isArray(root)
        ? root
        : root && typeof root === 'object' && Array.isArray((root as { data?: unknown }).data)
          ? (root as { data: unknown[] }).data
          : root !== undefined && root !== null
            ? [root]
            : []
    ) as Record<string, unknown>[]
    if (arr.length === 0) throw new Error('API returned empty array.')
    const cols = Array.from(new Set(arr.slice(0, 50).flatMap((r) => Object.keys(r))))
    const driver = await this.connections.ensureConnected(connectionId)
    const tbl = qualifyTable({ database, table: tableName }, driver.type)
    const ddl = `CREATE TABLE ${tbl} (${cols.map((c) => `${quoteIdent(c, driver.type)} TEXT`).join(', ')});`
    const colList = cols.map((c) => quoteIdent(c, driver.type)).join(', ')
    const stmts: string[] = [ddl]
    for (const r of arr.slice(0, 5000)) {
      const vals = cols
        .map((c) => {
          const v = r[c]
          if (v === null || v === undefined) return 'NULL'
          return formatSqlLiteral(typeof v === 'object' ? JSON.stringify(v) : (v as SqlValue))
        })
        .join(', ')
      stmts.push(`INSERT INTO ${tbl} (${colList}) VALUES (${vals});`)
    }
    await driver.executeInTransaction(stmts, database)
    return { rowsInserted: stmts.length - 1, ddl }
  }

  /** F266: Auto-Increment primary key overflow scanner */
  async scanAutoIncOverflow(connectionId: string, database: string): Promise<AutoIncOverflowItem[]> {
    const driver = await this.connections.ensureConnected(connectionId)
    const objects = await this.connections.listObjects(connectionId, database)
    const out: AutoIncOverflowItem[] = []
    for (const o of objects.filter((x) => x.type === 'table').slice(0, 60)) {
      const desc = await this.connections.describeTable(connectionId, { database, table: o.name })
      const aiCol = desc.columns.find((c) => c.isAutoIncrement || (c.isPrimaryKey && /int/i.test(c.dataType)))
      if (!aiCol) continue
      const t = aiCol.dataType.toLowerCase()
      const maxVal = t.includes('tinyint') ? 127 : t.includes('smallint') ? 32767 : t.includes('bigint') ? 9007199254740991 : 2147483647
      try {
        const res = await driver.executeQuery({
          queryId: `aio-${randomUUID().slice(0, 6)}`,
          database,
          sql: `SELECT MAX(${quoteIdent(aiCol.name, driver.type)}) AS mv FROM ${qualifyTable({ database, table: o.name }, driver.type)}`
        })
        const currentValue = Number(res.rows[0]?.mv ?? 0)
        out.push({
          table: o.name,
          column: aiCol.name,
          dataType: aiCol.dataType,
          currentValue,
          maxValue: maxVal,
          usedPct: Number(((currentValue / maxVal) * 100).toFixed(4))
        })
      } catch {
        // ignore
      }
    }
    return out.sort((a, b) => b.usedPct - a.usedPct)
  }

  /** F265: Generate batch utf8mb4 charset conversion SQL */
  async generateUtf8mb4Migration(connectionId: string, database: string): Promise<string> {
    const objects = await this.connections.listObjects(connectionId, database)
    const lines = [`ALTER DATABASE \`${database}\` CHARACTER SET = utf8mb4 COLLATE = utf8mb4_unicode_ci;`]
    for (const o of objects.filter((x) => x.type === 'table')) {
      lines.push(`ALTER TABLE \`${database}\`.\`${o.name}\` CONVERT TO CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;`)
    }
    return lines.join('\n')
  }

  /** F263: List PostgreSQL installed extensions */
  async listPgExtensions(connectionId: string, database: string): Promise<{ name: string; version: string; comment: string }[]> {
    const driver = await this.connections.ensureConnected(connectionId)
    if (driver.type !== 'postgres') return []
    const res = await driver.executeQuery({
      queryId: `pgext-${randomUUID().slice(0, 6)}`,
      database,
      sql: 'SELECT name, default_version, comment FROM pg_available_extensions ORDER BY name LIMIT 100'
    })
    return res.rows.map((r) => ({
      name: String(r.name ?? ''),
      version: String(r.default_version ?? ''),
      comment: String(r.comment ?? '')
    }))
  }

  /** F269: Redis prefix batch preview / delete / TTL */
  async redisPrefixBatch(
    connectionId: string,
    database: string,
    prefix: string,
    action: 'preview' | 'delete' | 'ttl',
    ttlSeconds = 3600
  ): Promise<{ matched: number; sampleKeys: string[] }> {
    const driver = await this.connections.ensureConnected(connectionId)
    const objs = await driver.listObjects(database)
    const matched = objs.map((o) => o.name).filter((k) => k.startsWith(prefix))
    if (action === 'delete') {
      for (const k of matched) {
        await driver.executeQuery({ queryId: `rdel-${randomUUID().slice(0, 6)}`, database, sql: `DEL "${k}"` })
      }
    } else if (action === 'ttl') {
      for (const k of matched) {
        await driver.executeQuery({ queryId: `rttl-${randomUUID().slice(0, 6)}`, database, sql: `EXPIRE "${k}" ${ttlSeconds}` })
      }
    }
    return { matched: matched.length, sampleKeys: matched.slice(0, 30) }
  }

  /** F270: Redis key type distribution */
  async redisKeyStats(connectionId: string, database: string): Promise<Record<string, number>> {
    const driver = await this.connections.ensureConnected(connectionId)
    const objs = await driver.listObjects(database)
    const dist: Record<string, number> = {}
    for (const o of objs) {
      const t = String(o.extra?.redisType ?? 'unknown')
      dist[t] = (dist[t] ?? 0) + 1
    }
    return dist
  }

  /** F291: Search any data value across EVERY table in a database */
  async searchDbData(connectionId: string, database: string, keyword: string): Promise<DbDataSearchMatch[]> {
    const needle = keyword.trim()
    if (!needle) return []
    const driver = await this.connections.ensureConnected(connectionId)
    const objects = await this.connections.listObjects(connectionId, database)
    const matches: DbDataSearchMatch[] = []

    for (const o of objects.filter((x) => x.type === 'table').slice(0, 40)) {
      const desc = await this.connections.describeTable(connectionId, { database, table: o.name })
      const tbl = qualifyTable({ database, table: o.name }, driver.type)
      for (const col of desc.columns.slice(0, 20)) {
        try {
          const qCol = quoteIdent(col.name, driver.type)
          const likeExpr =
            driver.type === 'postgres'
              ? `CAST(${qCol} AS TEXT) ILIKE ${formatSqlLiteral(`%${needle}%`)}`
              : `CAST(${qCol} AS CHAR) LIKE ${formatSqlLiteral(`%${needle}%`)}`
          const res = await driver.executeQuery({
            queryId: `srch-${randomUUID().slice(0, 6)}`,
            database,
            sql: `SELECT * FROM ${tbl} WHERE ${likeExpr} LIMIT 5`
          })
          if (res.rowCount > 0) {
            matches.push({
              table: o.name,
              column: col.name,
              matchCount: res.rowCount,
              sampleRows: res.rows
            })
          }
        } catch {
          // ignore non-castable column
        }
      }
    }
    return matches
  }

  /** F295: Infer virtual foreign keys from `*_id` naming convention */
  async inferVirtualFks(connectionId: string, database: string, schema?: string): Promise<VirtualFkCandidate[]> {
    const objects = await this.connections.listObjects(connectionId, database, schema)
    const tables = objects.filter((o) => o.type === 'table').map((o) => o.name)
    const tableSet = new Set(tables.map((t) => t.toLowerCase()))
    const candidates: VirtualFkCandidate[] = []

    for (const tbl of tables.slice(0, 80)) {
      const desc = await this.connections.describeTable(connectionId, { database, schema, table: tbl })
      for (const col of desc.columns) {
        const m = col.name.toLowerCase().match(/^([a-z0-9_]+)_id$/)
        if (!m) continue
        const base = m[1]
        const target =
          tables.find((t) => t.toLowerCase() === base || t.toLowerCase() === `${base}s` || t.toLowerCase() === `${base}es`)
        if (target && target !== tbl && tableSet.has(target.toLowerCase())) {
          candidates.push({
            sourceTable: tbl,
            sourceColumn: col.name,
            targetTable: target,
            targetColumn: 'id',
            confidence: 0.85
          })
        }
      }
    }
    return candidates
  }

  /** F298: BFS shortest JOIN path finder between any two tables */
  async findShortestJoinPath(
    connectionId: string,
    database: string,
    fromTable: string,
    toTable: string,
    schema?: string
  ): Promise<ShortestJoinResult> {
    const virtuals = await this.inferVirtualFks(connectionId, database, schema)
    const adj = new Map<string, { next: string; onClause: string }[]>()
    const addEdge = (a: string, b: string, onClause: string): void => {
      adj.set(a, [...(adj.get(a) ?? []), { next: b, onClause }])
      adj.set(b, [...(adj.get(b) ?? []), { next: a, onClause }])
    }

    const objects = await this.connections.listObjects(connectionId, database, schema)
    for (const o of objects.filter((x) => x.type === 'table').slice(0, 60)) {
      const desc = await this.connections.describeTable(connectionId, { database, schema, table: o.name })
      for (const fk of desc.foreignKeys) {
        addEdge(o.name, fk.referencedTable, `${o.name}.${fk.column} = ${fk.referencedTable}.${fk.referencedColumn}`)
      }
    }
    for (const v of virtuals) {
      addEdge(v.sourceTable, v.targetTable, `${v.sourceTable}.${v.sourceColumn} = ${v.targetTable}.${v.targetColumn}`)
    }

    const queue: { node: string; path: string[]; joins: string[] }[] = [{ node: fromTable, path: [fromTable], joins: [] }]
    const visited = new Set<string>([fromTable])
    while (queue.length > 0) {
      const cur = queue.shift()!
      if (cur.node === toTable) {
        const joinSql = `SELECT *\nFROM ${fromTable}\n${cur.joins.join('\n')};`
        return { pathTables: cur.path, joinSql }
      }
      for (const edge of adj.get(cur.node) ?? []) {
        if (!visited.has(edge.next)) {
          visited.add(edge.next)
          queue.push({
            node: edge.next,
            path: [...cur.path, edge.next],
            joins: [...cur.joins, `JOIN ${edge.next} ON ${edge.onClause}`]
          })
        }
      }
    }
    throw new Error(`No foreign-key or virtual-key path found between "${fromTable}" and "${toTable}".`)
  }

  /** F299: Capture config table data snapshot & diff/rollback */
  async captureTableSnapshot(connectionId: string, target: TableRef): Promise<{ snapshotId: string; rowCount: number }> {
    const driver = await this.connections.ensureConnected(connectionId)
    const desc = await this.connections.describeTable(connectionId, target)
    const pkCol = desc.primaryKeyColumns[0] || desc.columns[0]?.name || 'id'
    const res = await driver.executeQuery({
      queryId: `snap-${randomUUID().slice(0, 6)}`,
      database: target.database,
      schema: target.schema,
      sql: `SELECT * FROM ${qualifyTable(target, driver.type)} LIMIT 5000`
    })
    const snapshotId = `snap_${Date.now()}`
    this.snapshots.set(snapshotId, { target, pkCol, rows: res.rows })
    return { snapshotId, rowCount: res.rowCount }
  }

  async diffTableSnapshot(connectionId: string, target: TableRef, snapshotId: string): Promise<TableSnapshotDiffResult> {
    const snap = this.snapshots.get(snapshotId)
    if (!snap) throw new Error('Snapshot not found.')
    const driver = await this.connections.ensureConnected(connectionId)
    const cur = await driver.executeQuery({
      queryId: `sdiff-${randomUUID().slice(0, 6)}`,
      database: target.database,
      schema: target.schema,
      sql: `SELECT * FROM ${qualifyTable(target, driver.type)} LIMIT 5000`
    })
    const snapMap = new Map(snap.rows.map((r) => [String(r[snap.pkCol] ?? ''), r]))
    const curMap = new Map(cur.rows.map((r) => [String(r[snap.pkCol] ?? ''), r]))
    const tbl = qualifyTable(target, driver.type)
    const rollbackSql: string[] = []
    let addedRows = 0
    let removedRows = 0

    for (const [pk, r] of curMap.entries()) {
      if (!snapMap.has(pk)) {
        addedRows++
        rollbackSql.push(`DELETE FROM ${tbl} WHERE ${quoteIdent(snap.pkCol, driver.type)} = ${formatSqlLiteral(r[snap.pkCol] ?? null)};`)
      }
    }
    for (const [pk, r] of snapMap.entries()) {
      if (!curMap.has(pk)) {
        removedRows++
        const cols = Object.keys(r)
        rollbackSql.push(
          `INSERT INTO ${tbl} (${cols.map((c) => quoteIdent(c, driver.type)).join(', ')}) VALUES (${cols.map((c) => formatSqlLiteral(r[c] ?? null)).join(', ')});`
        )
      }
    }
    return { snapshotId, addedRows, removedRows, rollbackSql }
  }

  /** F289: Daily DB Activity Markdown Report */
  generateDailyReport(): string {
    const startOfDay = new Date()
    startOfDay.setHours(0, 0, 0, 0)
    const since = startOfDay.getTime()
    const history = this.store.listHistory(undefined, 500).filter((h) => h.executedAt >= since)
    const audits = this.store.listAuditLogs(undefined, 500).filter((a) => a.createdAt >= since)
    const lines = [
      `# DataHarbor Daily Activity Report (${startOfDay.toISOString().slice(0, 10)})`,
      `- Queries Executed Today: **${history.length}**`,
      `- Errors: **${history.filter((h) => h.status === 'error').length}**`,
      `- Audit Events: **${audits.length}**\n`,
      '## Recent Executed Queries',
      ...history.slice(0, 20).map((h) => `- [${h.status}] (${h.durationMs}ms) \`${h.sqlText.replace(/\s+/g, ' ').slice(0, 100)}\``)
    ]
    return lines.join('\n')
  }
}
