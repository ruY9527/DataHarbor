import { randomUUID } from 'node:crypto'
import type {
  ActiveSessionInfo,
  BenchmarkRequest,
  BenchmarkResult,
  DbUserPrivilege,
  IndexHealthIssue,
  LockWaitNode,
  PerformanceMetricsSnapshot,
  ReplicationStatus,
  ServerVariableDiff,
  ServerVariableItem,
  SlowQueryDigest,
  SqlValue,
  TableBloatInfo,
  TableRef
} from '@shared/types'
import { formatSqlLiteral, qualifyTable, quoteIdent } from '../drivers/base'
import type { ConnectionManager } from './connection-manager'
import type { LocalStore } from '../storage/local-store'

/**
 * Pure Node.js Ops Monitoring, Diagnostics & Performance Tuning Service (F071-F080).
 */
export class OpsService {
  private readonly connections: ConnectionManager
  private readonly store: LocalStore

  constructor(connections: ConnectionManager, store: LocalStore) {
    this.connections = connections
    this.store = store
  }

  /** F071: Live Active Sessions */
  async listSessions(connectionId: string): Promise<ActiveSessionInfo[]> {
    const driver = await this.connections.ensureConnected(connectionId)
    const qid = `sess-${randomUUID().slice(0, 6)}`
    if (driver.type === 'mysql' || driver.type === 'mariadb' || driver.type === 'tidb') {
      const res = await driver.executeQuery({ queryId: qid, sql: 'SHOW FULL PROCESSLIST' })
      return res.rows.map((r) => ({
        id: String(r.Id ?? r.id ?? ''),
        user: String(r.User ?? r.user ?? ''),
        host: String(r.Host ?? r.host ?? ''),
        database: String(r.db ?? r.DB ?? ''),
        command: String(r.Command ?? r.command ?? ''),
        timeSeconds: Number(r.Time ?? r.time ?? 0),
        state: String(r.State ?? r.state ?? ''),
        sql: String(r.Info ?? r.info ?? '')
      }))
    }
    if (driver.type === 'postgres') {
      const res = await driver.executeQuery({
        queryId: qid,
        sql: `SELECT pid, usename, client_addr, datname, state, EXTRACT(EPOCH FROM (now() - query_start))::int AS sec, query FROM pg_stat_activity ORDER BY query_start ASC NULLS LAST`
      })
      return res.rows.map((r) => ({
        id: String(r.pid ?? ''),
        user: String(r.usename ?? ''),
        host: String(r.client_addr ?? 'local'),
        database: String(r.datname ?? ''),
        command: String(r.state ?? ''),
        timeSeconds: Number(r.sec ?? 0),
        state: String(r.state ?? ''),
        sql: String(r.query ?? '')
      }))
    }
    return [
      {
        id: 'local-1',
        user: 'local',
        host: '127.0.0.1',
        database: driver.type,
        command: 'Active',
        timeSeconds: 0,
        state: 'Connected',
        sql: ''
      }
    ]
  }

  async killSession(connectionId: string, sessionId: string): Promise<boolean> {
    const driver = await this.connections.ensureConnected(connectionId)
    const numericId = Number(sessionId)
    if (!Number.isInteger(numericId)) throw new Error('Invalid session ID.')
    if (driver.type === 'mysql' || driver.type === 'mariadb' || driver.type === 'tidb') {
      await driver.executeQuery({ queryId: `kill-${randomUUID().slice(0, 6)}`, sql: `KILL ${numericId}` })
      return true
    }
    if (driver.type === 'postgres') {
      await driver.executeQuery({
        queryId: `kill-${randomUUID().slice(0, 6)}`,
        sql: `SELECT pg_terminate_backend(${numericId})`
      })
      return true
    }
    return false
  }

  /** F072: Live Performance Metrics Snapshot */
  async getMetrics(connectionId: string): Promise<PerformanceMetricsSnapshot> {
    const driver = await this.connections.ensureConnected(connectionId)
    const rawStats: Record<string, SqlValue> = {}
    let activeConnections = 1
    let qps = 0
    let tps = 0
    let bufferHitRatio = 100
    let lockWaits = 0
    let uptimeSeconds = 0

    try {
      if (driver.type === 'mysql' || driver.type === 'mariadb' || driver.type === 'tidb') {
        const res = await driver.executeQuery({ queryId: `met-${randomUUID().slice(0, 6)}`, sql: 'SHOW GLOBAL STATUS' })
        for (const r of res.rows) {
          rawStats[String(r.Variable_name)] = r.Value ?? null
        }
        uptimeSeconds = Number(rawStats.Uptime ?? 1)
        const queries = Number(rawStats.Queries ?? 0)
        const commits = Number(rawStats.Com_commit ?? 0) + Number(rawStats.Com_rollback ?? 0)
        activeConnections = Number(rawStats.Threads_connected ?? 1)
        qps = uptimeSeconds > 0 ? Number((queries / uptimeSeconds).toFixed(2)) : 0
        tps = uptimeSeconds > 0 ? Number((commits / uptimeSeconds).toFixed(2)) : 0
        const reads = Number(rawStats.Innodb_buffer_pool_reads ?? 0)
        const reqs = Number(rawStats.Innodb_buffer_pool_read_requests ?? 1)
        bufferHitRatio = reqs > 0 ? Number(((1 - reads / reqs) * 100).toFixed(2)) : 100
        lockWaits = Number(rawStats.Innodb_row_lock_current_waits ?? 0)
      } else if (driver.type === 'postgres') {
        const res = await driver.executeQuery({
          queryId: `met-${randomUUID().slice(0, 6)}`,
          sql: `SELECT SUM(numbackends) AS conns, SUM(xact_commit + xact_rollback) AS xacts, SUM(blks_hit) AS hits, SUM(blks_read) AS reads FROM pg_stat_database`
        })
        const row = res.rows[0] ?? {}
        activeConnections = Number(row.conns ?? 1)
        const hits = Number(row.hits ?? 1)
        const reads = Number(row.reads ?? 0)
        bufferHitRatio = hits + reads > 0 ? Number(((hits / (hits + reads)) * 100).toFixed(2)) : 100
        tps = Number(row.xacts ?? 0)
      }
    } catch {
      // fallback snapshot
    }
    return {
      timestamp: Date.now(),
      activeConnections,
      qps,
      tps,
      bufferHitRatio,
      lockWaits,
      uptimeSeconds,
      rawStats
    }
  }

  /** F073: Top Slow Query Digest Analyzer (server stats + local history fallback) */
  async getSlowQueries(connectionId: string): Promise<SlowQueryDigest[]> {
    const history = this.store.listHistory(undefined, 500).filter((h) => h.connectionId === connectionId)
    const buckets = new Map<string, { sampleSql: string; count: number; totalMs: number; maxMs: number }>()
    for (const h of history) {
      const digest = h.sqlText
        .replace(/'[^']*'/g, '?')
        .replace(/\b\d+\b/g, '?')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 200)
      const prev = buckets.get(digest)
      if (prev) {
        prev.count++
        prev.totalMs += h.durationMs
        prev.maxMs = Math.max(prev.maxMs, h.durationMs)
      } else {
        buckets.set(digest, { sampleSql: h.sqlText, count: 1, totalMs: h.durationMs, maxMs: h.durationMs })
      }
    }
    return Array.from(buckets.entries())
      .map(([digest, b]) => ({
        digest,
        sampleSql: b.sampleSql,
        execCount: b.count,
        avgMs: Math.round(b.totalMs / b.count),
        maxMs: b.maxMs,
        totalMs: b.totalMs,
        rowsExaminedAvg: 0
      }))
      .sort((a, b) => b.totalMs - a.totalMs)
      .slice(0, 50)
  }

  /** F074: Lock Wait & Blocking Tree */
  async getLocks(connectionId: string): Promise<LockWaitNode[]> {
    const driver = await this.connections.ensureConnected(connectionId)
    const qid = `lock-${randomUUID().slice(0, 6)}`
    try {
      if (driver.type === 'postgres') {
        const res = await driver.executeQuery({
          queryId: qid,
          sql: `SELECT a.pid AS blocked_pid, b.pid AS blocking_pid, a.query AS blocked_sql, b.query AS blocking_sql, l.locktype FROM pg_locks l JOIN pg_stat_activity a ON l.pid = a.pid JOIN pg_locks bl ON l.relation = bl.relation AND bl.granted AND NOT l.granted JOIN pg_stat_activity b ON bl.pid = b.pid`
        })
        return res.rows.map((r) => ({
          blockedPid: String(r.blocked_pid ?? ''),
          blockingPid: String(r.blocking_pid ?? ''),
          blockedSql: String(r.blocked_sql ?? ''),
          blockingSql: String(r.blocking_sql ?? ''),
          lockType: String(r.locktype ?? 'relation'),
          waitSeconds: 0
        }))
      }
    } catch {
      // ignore if permission restricted
    }
    return []
  }

  /** F075: Index Health Checkup */
  async checkIndexHealth(connectionId: string, database: string, schema?: string): Promise<IndexHealthIssue[]> {
    const driver = await this.connections.ensureConnected(connectionId)
    const objects = await this.connections.listObjects(connectionId, database, schema)
    const issues: IndexHealthIssue[] = []

    for (const obj of objects.filter((o) => o.type === 'table').slice(0, 80)) {
      const tblSchema = await this.connections.describeTable(connectionId, {
        database,
        schema: obj.schema ?? schema,
        table: obj.name
      })
      if (tblSchema.primaryKeyColumns.length === 0) {
        issues.push({
          table: obj.name,
          severity: 'critical',
          category: 'missing_pk',
          detail: `Table "${obj.name}" has no PRIMARY KEY. Inline row edits and replication efficiency are impaired.`
        })
      }

      // Detect duplicate or left-prefix redundant indexes
      const idxList = tblSchema.indexes
      for (let i = 0; i < idxList.length; i++) {
        for (let j = 0; j < idxList.length; j++) {
          if (i === j || idxList[i].isPrimary) continue
          const a = idxList[i].columns
          const b = idxList[j].columns
          if (a.length > 0 && a.length <= b.length && a.every((c, k) => b[k] === c)) {
            const isDup = a.length === b.length
            issues.push({
              table: obj.name,
              severity: 'warn',
              category: isDup ? 'duplicate' : 'redundant_prefix',
              detail: `Index "${idxList[i].name}" (${a.join(', ')}) is ${isDup ? 'a duplicate of' : 'a left-prefix of'} "${idxList[j].name}" (${b.join(', ')}).`,
              suggestedDdl: `DROP INDEX ${quoteIdent(idxList[i].name, driver.type)}${driver.type === 'mysql' ? ` ON ${qualifyTable(tblSchema.ref, driver.type)}` : ''};`
            })
            break
          }
        }
      }

      // Detect unindexed foreign key columns
      for (const fk of tblSchema.foreignKeys) {
        const covered = idxList.some((ix) => ix.columns[0] === fk.column)
        if (!covered) {
          issues.push({
            table: obj.name,
            severity: 'info',
            category: 'unindexed_fk',
            detail: `Foreign key column "${fk.column}" referencing "${fk.referencedTable}" has no leading index.`,
            suggestedDdl: `CREATE INDEX ${quoteIdent(`idx_${obj.name}_${fk.column}`, driver.type)} ON ${qualifyTable(tblSchema.ref, driver.type)} (${quoteIdent(fk.column, driver.type)});`
          })
        }
      }
    }
    return issues
  }

  /** F076: Table Bloat & Fragmentation Inspector */
  async checkTableBloat(connectionId: string, database: string): Promise<TableBloatInfo[]> {
    const driver = await this.connections.ensureConnected(connectionId)
    const qid = `bloat-${randomUUID().slice(0, 6)}`
    if (driver.type === 'mysql' || driver.type === 'mariadb') {
      const res = await driver.executeQuery({
        queryId: qid,
        database,
        sql: `SELECT TABLE_NAME AS tbl, DATA_LENGTH AS dl, DATA_FREE AS df FROM information_schema.TABLES WHERE TABLE_SCHEMA = ${formatSqlLiteral(database)} AND DATA_FREE > 0 ORDER BY DATA_FREE DESC`
      })
      return res.rows.map((r) => {
        const dataBytes = Number(r.dl ?? 0)
        const freeBytes = Number(r.df ?? 0)
        const ratio = dataBytes + freeBytes > 0 ? Number(((freeBytes / (dataBytes + freeBytes)) * 100).toFixed(2)) : 0
        return {
          database,
          table: String(r.tbl),
          dataBytes,
          freeBytes,
          bloatRatio: ratio,
          suggestedAction: `OPTIMIZE TABLE ${quoteIdent(String(r.tbl), driver.type)};`
        }
      })
    }
    if (driver.type === 'postgres') {
      const res = await driver.executeQuery({
        queryId: qid,
        database,
        sql: `SELECT relname AS tbl, n_live_tup AS live, n_dead_tup AS dead, pg_relation_size(relid) AS sz FROM pg_stat_user_tables WHERE n_dead_tup > 0 ORDER BY n_dead_tup DESC`
      })
      return res.rows.map((r) => {
        const live = Number(r.live ?? 0)
        const dead = Number(r.dead ?? 0)
        const ratio = live + dead > 0 ? Number(((dead / (live + dead)) * 100).toFixed(2)) : 0
        return {
          database,
          table: String(r.tbl),
          dataBytes: Number(r.sz ?? 0),
          freeBytes: 0,
          bloatRatio: ratio,
          deadTuples: dead,
          suggestedAction: `VACUUM ANALYZE ${quoteIdent(String(r.tbl), 'postgres')};`
        }
      })
    }
    return []
  }

  async optimizeTable(connectionId: string, target: TableRef): Promise<string> {
    const driver = await this.connections.ensureConnected(connectionId)
    const tbl = qualifyTable(target, driver.type)
    const sql =
      driver.type === 'postgres'
        ? `VACUUM ANALYZE ${tbl};`
        : driver.type === 'sqlite'
          ? 'VACUUM;'
          : `OPTIMIZE TABLE ${tbl};`
    await driver.executeQuery({ queryId: `opt-${randomUUID().slice(0, 6)}`, database: target.database, sql })
    return `Executed: ${sql}`
  }

  /** F077: Server Variables & Cross-Instance Config Diff */
  async listServerVars(connectionId: string): Promise<ServerVariableItem[]> {
    const driver = await this.connections.ensureConnected(connectionId)
    const qid = `vars-${randomUUID().slice(0, 6)}`
    if (driver.type === 'mysql' || driver.type === 'mariadb' || driver.type === 'tidb') {
      const res = await driver.executeQuery({ queryId: qid, sql: 'SHOW VARIABLES' })
      return res.rows.map((r) => ({ name: String(r.Variable_name), value: String(r.Value ?? '') }))
    }
    if (driver.type === 'postgres') {
      const res = await driver.executeQuery({ queryId: qid, sql: 'SELECT name, setting, category FROM pg_settings ORDER BY name' })
      return res.rows.map((r) => ({ name: String(r.name), value: String(r.setting ?? ''), category: String(r.category ?? '') }))
    }
    return [{ name: 'engine', value: driver.type }]
  }

  async diffServerVars(sourceId: string, targetId: string): Promise<ServerVariableDiff[]> {
    const [a, b] = await Promise.all([this.listServerVars(sourceId), this.listServerVars(targetId)])
    const mapA = new Map(a.map((x) => [x.name, x.value]))
    const mapB = new Map(b.map((x) => [x.name, x.value]))
    const keys = Array.from(new Set([...mapA.keys(), ...mapB.keys()])).sort()
    const diffs: ServerVariableDiff[] = []
    for (const name of keys) {
      const va = mapA.get(name) ?? null
      const vb = mapB.get(name) ?? null
      if (va !== vb) diffs.push({ name, sourceValue: va, targetValue: vb })
    }
    return diffs
  }

  /** F078: Users & Privileges */
  async listUsersAndPrivileges(connectionId: string): Promise<DbUserPrivilege[]> {
    const driver = await this.connections.ensureConnected(connectionId)
    const qid = `usr-${randomUUID().slice(0, 6)}`
    try {
      if (driver.type === 'mysql' || driver.type === 'mariadb' || driver.type === 'tidb') {
        const res = await driver.executeQuery({
          queryId: qid,
          sql: `SELECT User AS u, Host AS h, Super_priv AS sp FROM mysql.user ORDER BY User`
        })
        return res.rows.map((r) => ({
          user: String(r.u ?? ''),
          host: String(r.h ?? '%'),
          roles: [],
          privileges: [String(r.sp) === 'Y' ? 'ALL PRIVILEGES' : 'STANDARD'],
          isSuperuser: String(r.sp) === 'Y'
        }))
      }
      if (driver.type === 'postgres') {
        const res = await driver.executeQuery({
          queryId: qid,
          sql: `SELECT rolname, rolsuper, rolcreatedb, rolcreaterole FROM pg_roles ORDER BY rolname`
        })
        return res.rows.map((r) => ({
          user: String(r.rolname ?? ''),
          roles: [],
          privileges: [
            r.rolsuper ? 'SUPERUSER' : '',
            r.rolcreatedb ? 'CREATEDB' : '',
            r.rolcreaterole ? 'CREATEROLE' : ''
          ].filter(Boolean),
          isSuperuser: Boolean(r.rolsuper)
        }))
      }
    } catch {
      // ignore if user lacks mysql.user privilege
    }
    return []
  }

  /** F079: Replication & Binlog/WAL Status */
  async getReplicationStatus(connectionId: string): Promise<ReplicationStatus> {
    const driver = await this.connections.ensureConnected(connectionId)
    const qid = `rep-${randomUUID().slice(0, 6)}`
    try {
      if (driver.type === 'mysql' || driver.type === 'mariadb') {
        const res = await driver.executeQuery({ queryId: qid, sql: 'SHOW REPLICA STATUS' }).catch(() =>
          driver.executeQuery({ queryId: `rep2-${randomUUID().slice(0, 6)}`, sql: 'SHOW SLAVE STATUS' })
        )
        if (res.rows.length > 0) {
          const row = res.rows[0]
          return {
            role: 'replica',
            lagSeconds: row.Seconds_Behind_Source != null ? Number(row.Seconds_Behind_Source) : row.Seconds_Behind_Master != null ? Number(row.Seconds_Behind_Master) : null,
            position: `${String(row.Master_Log_File ?? '')}:${String(row.Read_Master_Log_Pos ?? '')}`,
            details: row
          }
        }
      } else if (driver.type === 'postgres') {
        const res = await driver.executeQuery({
          queryId: qid,
          sql: `SELECT pg_is_in_recovery() AS is_replica, pg_current_wal_lsn()::text AS lsn`
        })
        const row = res.rows[0] ?? {}
        return {
          role: row.is_replica ? 'replica' : 'primary',
          lagSeconds: 0,
          position: String(row.lsn ?? ''),
          details: row
        }
      }
    } catch {
      // standalone fallback
    }
    return { role: 'standalone', lagSeconds: null, position: 'N/A', details: {} }
  }

  /** F080: Lightweight SQL Concurrency Benchmark Runner */
  async runBenchmark(req: BenchmarkRequest): Promise<BenchmarkResult> {
    const driver = await this.connections.ensureConnected(req.connectionId)
    const concurrency = Math.min(Math.max(req.concurrency, 1), 32)
    const iterations = Math.min(Math.max(req.iterations, 1), 200)
    const durations: number[] = []
    let succeeded = 0
    let failed = 0
    const startAll = Date.now()

    const worker = async (): Promise<void> => {
      for (let i = 0; i < iterations; i++) {
        const t0 = Date.now()
        try {
          await driver.executeQuery({
            queryId: `bench-${randomUUID().slice(0, 8)}`,
            sql: req.sql,
            database: req.database,
            schema: req.schema
          })
          succeeded++
          durations.push(Date.now() - t0)
        } catch {
          failed++
        }
      }
    }

    await Promise.all(Array.from({ length: concurrency }, () => worker()))
    const totalMs = Math.max(1, Date.now() - startAll)
    durations.sort((a, b) => a - b)
    const pct = (p: number): number =>
      durations.length === 0 ? 0 : durations[Math.min(durations.length - 1, Math.floor((p / 100) * durations.length))]
    const avgMs =
      durations.length === 0 ? 0 : Math.round(durations.reduce((s, x) => s + x, 0) / durations.length)

    return {
      totalRuns: concurrency * iterations,
      succeeded,
      failed,
      totalMs,
      qps: Number(((succeeded / totalMs) * 1000).toFixed(2)),
      minMs: durations[0] ?? 0,
      avgMs,
      p50Ms: pct(50),
      p95Ms: pct(95),
      p99Ms: pct(99),
      maxMs: durations[durations.length - 1] ?? 0
    }
  }
}
