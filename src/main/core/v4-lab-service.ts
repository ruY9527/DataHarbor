import { randomUUID } from 'node:crypto'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import Database from 'better-sqlite3'
import type {
  BoundaryProbeItem,
  BroadcastQueryItem,
  SqlUnitTestCase,
  SqlUnitTestResult,
  SqlValue,
  TableRef
} from '@shared/types'
import { bindSqlParameters, formatSqlLiteral, qualifyTable, quoteIdent } from '../drivers/base'
import type { ConnectionManager } from './connection-manager'

/**
 * Pure Node.js v4 Lab Service (F301-F310, F341-F350, F371-F380, F390-F391, F398).
 * Zero `electron` imports.
 */
export class V4LabService {
  private readonly connections: ConnectionManager

  constructor(connections: ConnectionManager) {
    this.connections = connections
  }

  /** F301: SQL Unit Test Runner */
  async runUnitTests(
    connectionId: string,
    database: string,
    tests: SqlUnitTestCase[]
  ): Promise<SqlUnitTestResult[]> {
    const driver = await this.connections.ensureConnected(connectionId)
    const results: SqlUnitTestResult[] = []
    for (const tc of tests) {
      const start = Date.now()
      try {
        const res = await driver.executeQuery({
          queryId: `ut-${randomUUID().slice(0, 6)}`,
          database,
          sql: tc.sql
        })
        let passed = true
        const reasons: string[] = []
        if (tc.expectedMinRows !== undefined && res.rowCount < tc.expectedMinRows) {
          passed = false
          reasons.push(`rows ${res.rowCount} < min ${tc.expectedMinRows}`)
        }
        if (tc.expectedMaxRows !== undefined && res.rowCount > tc.expectedMaxRows) {
          passed = false
          reasons.push(`rows ${res.rowCount} > max ${tc.expectedMaxRows}`)
        }
        if (tc.expectedFirstCell !== undefined) {
          const firstCol = res.columns[0]?.name
          const actual = firstCol ? res.rows[0]?.[firstCol] : undefined
          if (String(actual ?? '') !== String(tc.expectedFirstCell ?? '')) {
            passed = false
            reasons.push(`firstCell "${String(actual)}" != "${String(tc.expectedFirstCell)}"`)
          }
        }
        results.push({
          id: tc.id,
          name: tc.name,
          passed,
          rowCount: res.rowCount,
          durationMs: Date.now() - start,
          detail: passed ? 'All assertions passed' : reasons.join('; ')
        })
      } catch (err) {
        results.push({
          id: tc.id,
          name: tc.name,
          passed: false,
          rowCount: 0,
          durationMs: Date.now() - start,
          detail: err instanceof Error ? err.message : String(err)
        })
      }
    }
    return results
  }

  /** F303: Query Idempotency & Pagination Order Stability Check */
  async checkIdempotency(
    connectionId: string,
    database: string,
    sql: string
  ): Promise<{ idempotent: boolean; detail: string }> {
    const driver = await this.connections.ensureConnected(connectionId)
    const r1 = await driver.executeQuery({ queryId: `idem1-${randomUUID().slice(0, 6)}`, database, sql, limit: 200 })
    const r2 = await driver.executeQuery({ queryId: `idem2-${randomUUID().slice(0, 6)}`, database, sql, limit: 200 })
    const same = JSON.stringify(r1.rows) === JSON.stringify(r2.rows)
    return {
      idempotent: same,
      detail: same
        ? `Identical across 2 runs (${r1.rowCount} rows).`
        : `Row drift detected between consecutive runs (r1=${r1.rowCount}, r2=${r2.rowCount}). Consider adding a deterministic ORDER BY.`
    }
  }

  /** F304: SQL Boundary Parameter Prober */
  async probeBoundaries(
    connectionId: string,
    database: string,
    sql: string,
    paramName: string
  ): Promise<BoundaryProbeItem[]> {
    const driver = await this.connections.ensureConnected(connectionId)
    const probes: { label: string; value: SqlValue }[] = [
      { label: 'NULL', value: null },
      { label: 'Empty String', value: '' },
      { label: 'Zero', value: 0 },
      { label: 'Negative (-1)', value: -1 },
      { label: 'Leap Date', value: '2024-02-29' },
      { label: 'Long String (256 chars)', value: 'x'.repeat(256) }
    ]
    const out: BoundaryProbeItem[] = []
    for (const p of probes) {
      try {
        const bound = bindSqlParameters(sql, { [paramName]: p.value })
        const res = await driver.executeQuery({
          queryId: `bnd-${randomUUID().slice(0, 6)}`,
          database,
          sql: bound,
          limit: 50
        })
        out.push({ label: p.label, value: p.value, ok: true, rowCount: res.rowCount })
      } catch (err) {
        out.push({
          label: p.label,
          value: p.value,
          ok: false,
          error: err instanceof Error ? err.message : String(err)
        })
      }
    }
    return out
  }

  /** F306: Preview Unique Constraint Conflicts before ADD UNIQUE INDEX */
  async uniqueConflicts(
    connectionId: string,
    target: TableRef,
    columns: string[]
  ): Promise<{ conflictGroups: number; sampleRows: Record<string, SqlValue>[] }> {
    const driver = await this.connections.ensureConnected(connectionId)
    const tbl = qualifyTable(target, driver.type)
    const colList = columns.map((c) => quoteIdent(c, driver.type)).join(', ')
    const res = await driver.executeQuery({
      queryId: `uniq-${randomUUID().slice(0, 6)}`,
      database: target.database,
      schema: target.schema,
      sql: `SELECT ${colList}, COUNT(*) AS conflict_cnt FROM ${tbl} GROUP BY ${colList} HAVING COUNT(*) > 1 LIMIT 50`
    })
    return { conflictGroups: res.rowCount, sampleRows: res.rows }
  }

  /** F307: Column Type Narrowing Safety Pre-Check */
  async narrowingCheck(
    connectionId: string,
    target: TableRef,
    column: string,
    maxLen: number
  ): Promise<{ violatingRows: number; maxObservedLen: number }> {
    const driver = await this.connections.ensureConnected(connectionId)
    const tbl = qualifyTable(target, driver.type)
    const col = quoteIdent(column, driver.type)
    const res = await driver.executeQuery({
      queryId: `nar-${randomUUID().slice(0, 6)}`,
      database: target.database,
      schema: target.schema,
      sql: `SELECT COUNT(*) AS cnt, MAX(LENGTH(${col})) AS mx FROM ${tbl} WHERE LENGTH(${col}) > ${Math.max(1, maxLen)}`
    })
    return {
      violatingRows: Number(res.rows[0]?.cnt ?? 0),
      maxObservedLen: Number(res.rows[0]?.mx ?? 0)
    }
  }

  /** F308: NOT NULL Pre-Check & Backfill SQL */
  async notNullCheck(
    connectionId: string,
    target: TableRef,
    column: string,
    defaultVal: string
  ): Promise<{ nullCount: number; backfillSql: string }> {
    const driver = await this.connections.ensureConnected(connectionId)
    const tbl = qualifyTable(target, driver.type)
    const col = quoteIdent(column, driver.type)
    const res = await driver.executeQuery({
      queryId: `nn-${randomUUID().slice(0, 6)}`,
      database: target.database,
      schema: target.schema,
      sql: `SELECT COUNT(*) AS cnt FROM ${tbl} WHERE ${col} IS NULL`
    })
    const nullCount = Number(res.rows[0]?.cnt ?? 0)
    return {
      nullCount,
      backfillSql: `BEGIN;\nUPDATE ${tbl} SET ${col} = ${formatSqlLiteral(defaultVal)} WHERE ${col} IS NULL;\n-- Then apply NOT NULL constraint via ALTER TABLE.\nCOMMIT;`
    }
  }

  /** F341: Wide Table Vertical Split DDL + Migration + Compat View */
  async verticalSplitDdl(connectionId: string, target: TableRef, coldColumns: string[]): Promise<string> {
    const driver = await this.connections.ensureConnected(connectionId)
    const schema = await this.connections.describeTable(connectionId, target)
    const pk = schema.primaryKeyColumns[0] || schema.columns[0]?.name || 'id'
    const extTable = `${target.table}_ext`
    const coldSet = new Set(coldColumns)
    const coldDefs = schema.columns.filter((c) => c.name === pk || coldSet.has(c.name))
    const q = (s: string) => quoteIdent(s, driver.type)
    const createExt = `CREATE TABLE ${q(extTable)} (\n  ${coldDefs.map((c) => `${q(c.name)} ${c.dataType}${c.name === pk ? ' PRIMARY KEY' : ''}`).join(',\n  ')}\n);`
    const copySql = `INSERT INTO ${q(extTable)} (${coldDefs.map((c) => q(c.name)).join(', ')})\nSELECT ${coldDefs.map((c) => q(c.name)).join(', ')} FROM ${q(target.table)};`
    const viewSql = `CREATE OR REPLACE VIEW ${q(`${target.table}_full_v`)} AS\nSELECT m.*, e.*\nFROM ${q(target.table)} m LEFT JOIN ${q(extTable)} e ON m.${q(pk)} = e.${q(pk)};`
    return [createExt, copySql, viewSql].join('\n\n')
  }

  /** F342: Horizontal Sharding Batch DDL Generator */
  async horizontalShardDdl(connectionId: string, target: TableRef, shardCount = 4): Promise<string> {
    const ddl = await this.connections.getTableDdl(connectionId, target)
    const count = Math.min(Math.max(shardCount, 2), 32)
    const out: string[] = []
    for (let i = 0; i < count; i++) {
      const suffix = String(i).padStart(2, '0')
      out.push(ddl.replace(new RegExp(`\\b${target.table}\\b`), `${target.table}_${suffix}`))
    }
    return out.join('\n\n')
  }

  /** F343: Soft Delete Migration DDL */
  async softDeleteDdl(connectionId: string, target: TableRef): Promise<string> {
    const driver = await this.connections.ensureConnected(connectionId)
    const tbl = qualifyTable(target, driver.type)
    const colType = driver.type === 'postgres' ? 'TIMESTAMPTZ' : 'DATETIME'
    return [
      `ALTER TABLE ${tbl} ADD COLUMN ${quoteIdent('deleted_at', driver.type)} ${colType} NULL;`,
      `CREATE OR REPLACE VIEW ${quoteIdent(`${target.table}_active_v`, driver.type)} AS SELECT * FROM ${tbl} WHERE deleted_at IS NULL;`
    ].join('\n')
  }

  /** F344: Scan Missing Standard Audit Columns */
  async scanMissingAuditCols(
    connectionId: string,
    database: string
  ): Promise<{ table: string; missing: string[]; alterSql: string }[]> {
    const driver = await this.connections.ensureConnected(connectionId)
    const objects = await this.connections.listObjects(connectionId, database)
    const required = ['created_at', 'updated_at']
    const out: { table: string; missing: string[]; alterSql: string }[] = []
    for (const o of objects.filter((x) => x.type === 'table').slice(0, 60)) {
      const desc = await this.connections.describeTable(connectionId, { database, table: o.name })
      const names = new Set(desc.columns.map((c) => c.name.toLowerCase()))
      const missing = required.filter((r) => !names.has(r))
      if (missing.length > 0) {
        const tbl = qualifyTable({ database, table: o.name }, driver.type)
        const sql = missing
          .map((m) => `ALTER TABLE ${tbl} ADD COLUMN ${quoteIdent(m, driver.type)} TIMESTAMP DEFAULT CURRENT_TIMESTAMP;`)
          .join('\n')
        out.push({ table: o.name, missing, alterSql: sql })
      }
    }
    return out
  }

  /** F347: Online Schema Change Command Generator (gh-ost / pt-osc) */
  onlineOscCmd(
    connectionId: string,
    target: TableRef,
    alterClause: string,
    tool: 'gh-ost' | 'pt-osc'
  ): string {
    const cfg = this.connections.getConfig(connectionId)
    const host = cfg.host || '127.0.0.1'
    const port = cfg.port || 3306
    const user = cfg.username || 'root'
    if (tool === 'gh-ost') {
      return `gh-ost --host="${host}" --port=${port} --user="${user}" --ask-pass --database="${target.database}" --table="${target.table}" --alter="${alterClause.replace(/"/g, '\\"')}" --execute`
    }
    return `pt-online-schema-change --alter "${alterClause.replace(/"/g, '\\"')}" D=${target.database},t=${target.table},h=${host},P=${port},u=${user} --ask-pass --execute`
  }

  /** F350: Zombie / Abandoned Table Radar */
  async scanZombieTables(
    connectionId: string,
    database: string
  ): Promise<{ table: string; rowCount: number; reason: string }[]> {
    const driver = await this.connections.ensureConnected(connectionId)
    const objects = await this.connections.listObjects(connectionId, database)
    const out: { table: string; rowCount: number; reason: string }[] = []
    for (const o of objects.filter((x) => x.type === 'table').slice(0, 50)) {
      try {
        const res = await driver.executeQuery({
          queryId: `zmb-${randomUUID().slice(0, 6)}`,
          database,
          sql: `SELECT COUNT(*) AS c FROM ${qualifyTable({ database, table: o.name }, driver.type)}`
        })
        const cnt = Number(res.rows[0]?.c ?? 0)
        if (cnt === 0 || /(bak|backup|old|tmp|temp|deprecated|_20\d\d)$/i.test(o.name)) {
          out.push({
            table: o.name,
            rowCount: cnt,
            reason: cnt === 0 ? 'Empty table (0 rows)' : 'Backup/temporary naming pattern'
          })
        }
      } catch {
        // ignore
      }
    }
    return out
  }

  /** F371: Weak / Wildcard DB Account Audit */
  async auditWeakAccounts(connectionId: string): Promise<{ account: string; risk: string }[]> {
    const driver = await this.connections.ensureConnected(connectionId)
    const findings: { account: string; risk: string }[] = []
    try {
      if (driver.type === 'mysql' || driver.type === 'mariadb') {
        const res = await driver.executeQuery({
          queryId: `wk-${randomUUID().slice(0, 6)}`,
          sql: `SELECT User AS u, Host AS h, authentication_string AS auth FROM mysql.user`
        })
        for (const r of res.rows) {
          const u = String(r.u ?? '')
          const h = String(r.h ?? '')
          if (!u) findings.push({ account: `''@${h}`, risk: 'Anonymous user account enabled' })
          if (!r.auth) findings.push({ account: `${u}@${h}`, risk: 'Empty password hash' })
          if (u === 'root' && h === '%') findings.push({ account: 'root@%', risk: 'Superuser root accessible from any host (%)' })
        }
      }
    } catch {
      // ignore if lacking privilege
    }
    return findings
  }

  /** F373: Broken Views Scanner */
  async scanBrokenViews(connectionId: string, database: string): Promise<{ view: string; error: string }[]> {
    const driver = await this.connections.ensureConnected(connectionId)
    const objects = await this.connections.listObjects(connectionId, database)
    const broken: { view: string; error: string }[] = []
    for (const v of objects.filter((o) => o.type === 'view').slice(0, 50)) {
      try {
        await driver.executeQuery({
          queryId: `bv-${randomUUID().slice(0, 6)}`,
          database,
          sql: `SELECT * FROM ${qualifyTable({ database, table: v.name }, driver.type)} LIMIT 1`
        })
      } catch (err) {
        broken.push({ view: v.name, error: err instanceof Error ? err.message : String(err) })
      }
    }
    return broken
  }

  /** F376: Idle Connection Leak Aggregator */
  async scanIdleLeaks(
    connectionId: string
  ): Promise<{ host: string; user: string; idleCount: number; maxSleepSec: number }[]> {
    const driver = await this.connections.ensureConnected(connectionId)
    const map = new Map<string, { host: string; user: string; idleCount: number; maxSleepSec: number }>()
    try {
      if (driver.type === 'mysql' || driver.type === 'mariadb') {
        const res = await driver.executeQuery({ queryId: `lk-${randomUUID().slice(0, 6)}`, sql: 'SHOW FULL PROCESSLIST' })
        for (const r of res.rows) {
          if (String(r.Command) !== 'Sleep') continue
          const host = String(r.Host ?? '').split(':')[0]
          const user = String(r.User ?? '')
          const key = `${user}@${host}`
          const cur = map.get(key) ?? { host, user, idleCount: 0, maxSleepSec: 0 }
          cur.idleCount++
          cur.maxSleepSec = Math.max(cur.maxSleepSec, Number(r.Time ?? 0))
          map.set(key, cur)
        }
      }
    } catch {
      // ignore
    }
    return Array.from(map.values()).sort((a, b) => b.idleCount - a.idleCount)
  }

  /** F377: Cross-Platform Table Name Case-Sensitivity Compatibility Check */
  async checkCaseSensitivity(
    connectionId: string,
    database: string
  ): Promise<{ table: string; issue: string }[]> {
    const objects = await this.connections.listObjects(connectionId, database)
    const seen = new Map<string, string>()
    const issues: { table: string; issue: string }[] = []
    for (const o of objects) {
      const lower = o.name.toLowerCase()
      if (seen.has(lower) && seen.get(lower) !== o.name) {
        issues.push({ table: o.name, issue: `Collides case-insensitively with "${seen.get(lower)}"` })
      } else if (/[A-Z]/.test(o.name)) {
        issues.push({ table: o.name, issue: 'Contains uppercase letters (risky on Linux lower_case_table_names=0)' })
      }
      seen.set(lower, o.name)
    }
    return issues
  }

  /** F378: PostgreSQL XID Wraparound Age Warning */
  async checkPgXid(connectionId: string): Promise<{ database: string; xidAge: number; pctOfLimit: number }[]> {
    const driver = await this.connections.ensureConnected(connectionId)
    if (driver.type !== 'postgres') return []
    const res = await driver.executeQuery({
      queryId: `xid-${randomUUID().slice(0, 6)}`,
      sql: 'SELECT datname, age(datfrozenxid) AS xid_age FROM pg_database ORDER BY xid_age DESC'
    })
    return res.rows.map((r) => {
      const age = Number(r.xid_age ?? 0)
      return {
        database: String(r.datname ?? ''),
        xidAge: age,
        pctOfLimit: Number(((age / 2000000000) * 100).toFixed(2))
      }
    })
  }

  /** F390: Multi-Connection Broadcast Query */
  async broadcastQuery(connectionIds: string[], sql: string): Promise<BroadcastQueryItem[]> {
    return Promise.all(
      connectionIds.map(async (id) => {
        const cfg = this.connections.getConfig(id)
        const start = Date.now()
        try {
          const driver = await this.connections.ensureConnected(id)
          const res = await driver.executeQuery({
            queryId: `bc-${randomUUID().slice(0, 6)}`,
            database: cfg.defaultDb || undefined,
            sql,
            limit: 100
          })
          return {
            connectionId: id,
            connectionName: cfg.name,
            ok: true,
            rowCount: res.rowCount,
            durationMs: Date.now() - start,
            sample: res.rows[0]
          }
        } catch (err) {
          return {
            connectionId: id,
            connectionName: cfg.name,
            ok: false,
            rowCount: 0,
            durationMs: Date.now() - start,
            error: err instanceof Error ? err.message : String(err)
          }
        }
      })
    )
  }

  /** F391: Merge Two SQLite Database Files */
  mergeSqliteFiles(fileA: string, fileB: string, outFile: string): { tablesMerged: number; rowsMerged: number } {
    const dbA = new Database(fileA, { readonly: true })
    const dbB = new Database(fileB, { readonly: true })
    const out = new Database(outFile)
    let tablesMerged = 0
    let rowsMerged = 0
    try {
      const tablesA = dbA
        .prepare("SELECT name, sql FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'")
        .all() as { name: string; sql: string }[]
      for (const t of tablesA) {
        out.exec(t.sql)
        const rowsA = dbA.prepare(`SELECT * FROM "${t.name}"`).all() as Record<string, SqlValue>[]
        let rowsB: Record<string, SqlValue>[] = []
        try {
          rowsB = dbB.prepare(`SELECT * FROM "${t.name}"`).all() as Record<string, SqlValue>[]
        } catch {
          // table only in A
        }
        const all = [...rowsA, ...rowsB]
        if (all.length > 0) {
          const cols = Object.keys(all[0])
          const ins = out.prepare(
            `INSERT OR IGNORE INTO "${t.name}" (${cols.map((c) => `"${c}"`).join(', ')}) VALUES (${cols.map(() => '?').join(', ')})`
          )
          const tx = out.transaction((items: Record<string, SqlValue>[]) => {
            for (const r of items) ins.run(...cols.map((c) => r[c] ?? null))
          })
          tx(all)
          rowsMerged += all.length
        }
        tablesMerged++
      }
    } finally {
      dbA.close()
      dbB.close()
      out.close()
    }
    return { tablesMerged, rowsMerged }
  }

  /** F398: Export Entire DB DDL as Git-Friendly Directory Tree */
  async exportDdlTree(
    connectionId: string,
    database: string,
    outDir: string
  ): Promise<{ dirPath: string; filesWritten: number }> {
    const tablesDir = join(outDir, 'tables')
    const viewsDir = join(outDir, 'views')
    mkdirSync(tablesDir, { recursive: true })
    mkdirSync(viewsDir, { recursive: true })
    const objects = await this.connections.listObjects(connectionId, database)
    let filesWritten = 0
    for (const o of objects) {
      try {
        const ddl = await this.connections.getTableDdl(connectionId, {
          database,
          schema: o.schema,
          table: o.name
        })
        const dir = o.type === 'view' ? viewsDir : tablesDir
        writeFileSync(join(dir, `${o.name}.sql`), `${ddl.trim()}\n`, 'utf8')
        filesWritten++
      } catch {
        // skip
      }
    }
    return { dirPath: outDir, filesWritten }
  }
}
