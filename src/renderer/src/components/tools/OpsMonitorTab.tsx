import React, { useEffect, useState } from 'react'
import { Activity, RefreshCw, ShieldAlert, Play, Trash2, Gauge, Lock, Database, Users, GitBranch } from 'lucide-react'
import type {
  ActiveSessionInfo,
  BenchmarkResult,
  DbUserPrivilege,
  IndexHealthIssue,
  LockWaitNode,
  PerformanceMetricsSnapshot,
  ReplicationStatus,
  ServerVariableItem,
  SlowQueryDigest,
  TableBloatInfo
} from '@shared/types'
import { useWorkbenchStore } from '../../stores/workbench'

type OpsSection =
  | 'sessions'
  | 'metrics'
  | 'slow'
  | 'locks'
  | 'indexes'
  | 'bloat'
  | 'vars'
  | 'users'
  | 'replication'
  | 'benchmark'

/**
 * F071-F080: Complete Ops Monitoring, Diagnostics & Performance Tuning Tab.
 */
export const OpsMonitorTab: React.FC = () => {
  const { activeConnectionId, activeDatabase, connections, pushToast } = useWorkbenchStore()
  const [section, setSection] = useState<OpsSection>('sessions')
  const [loading, setLoading] = useState(false)

  const [sessions, setSessions] = useState<ActiveSessionInfo[]>([])
  const [metrics, setMetrics] = useState<PerformanceMetricsSnapshot | null>(null)
  const [slows, setSlows] = useState<SlowQueryDigest[]>([])
  const [locks, setLocks] = useState<LockWaitNode[]>([])
  const [indexIssues, setIndexIssues] = useState<IndexHealthIssue[]>([])
  const [bloatList, setBloatList] = useState<TableBloatInfo[]>([])
  const [vars, setVars] = useState<ServerVariableItem[]>([])
  const [varSearch, setVarSearch] = useState('')
  const [diffTargetConnId, setDiffTargetConnId] = useState('')
  const [alignSql, setAlignSql] = useState('')
  const [users, setUsers] = useState<DbUserPrivilege[]>([])
  const [replication, setReplication] = useState<ReplicationStatus | null>(null)

  // F080 Benchmark state
  const [benchSql, setBenchSql] = useState('SELECT 1;')
  const [benchConcurrency, setBenchConcurrency] = useState(4)
  const [benchIterations, setBenchIterations] = useState(10)
  const [benchResult, setBenchResult] = useState<BenchmarkResult | null>(null)

  const activeConn = connections.find((c) => c.id === activeConnectionId)

  const loadSection = async (): Promise<void> => {
    if (!activeConnectionId) return
    setLoading(true)
    try {
      if (section === 'sessions') setSessions(await window.api.ops.listSessions(activeConnectionId))
      else if (section === 'metrics') setMetrics(await window.api.ops.metrics(activeConnectionId))
      else if (section === 'slow') setSlows(await window.api.ops.slowQueries(activeConnectionId))
      else if (section === 'locks') setLocks(await window.api.ops.locks(activeConnectionId))
      else if (section === 'indexes' && activeDatabase)
        setIndexIssues(await window.api.ops.indexHealth(activeConnectionId, activeDatabase))
      else if (section === 'bloat' && activeDatabase)
        setBloatList(await window.api.ops.tableBloat(activeConnectionId, activeDatabase))
      else if (section === 'vars') setVars(await window.api.ops.serverVars(activeConnectionId))
      else if (section === 'users') setUsers(await window.api.ops.usersPrivileges(activeConnectionId))
      else if (section === 'replication')
        setReplication(await window.api.ops.replication(activeConnectionId))
    } catch (err) {
      pushToast({ level: 'error', text: err instanceof Error ? err.message : String(err) })
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    if (section !== 'benchmark') void loadSection()
  }, [section, activeConnectionId, activeDatabase])

  const runBench = async (): Promise<void> => {
    if (!activeConnectionId) return
    setLoading(true)
    try {
      const res = await window.api.ops.benchmark({
        connectionId: activeConnectionId,
        sql: benchSql,
        database: activeDatabase || undefined,
        concurrency: benchConcurrency,
        iterations: benchIterations
      })
      setBenchResult(res)
      pushToast({ level: 'success', text: `Benchmark finished: ${res.qps} QPS (P95: ${res.p95Ms}ms)` })
    } catch (err) {
      pushToast({ level: 'error', text: err instanceof Error ? err.message : String(err) })
    } finally {
      setLoading(false)
    }
  }

  const navItems: { id: OpsSection; label: string; icon: React.ReactNode }[] = [
    { id: 'sessions', label: 'Sessions (F071)', icon: <Activity className="w-3.5 h-3.5" /> },
    { id: 'metrics', label: 'Metrics (F072)', icon: <Gauge className="w-3.5 h-3.5" /> },
    { id: 'slow', label: 'Slow SQL (F073)', icon: <ShieldAlert className="w-3.5 h-3.5" /> },
    { id: 'locks', label: 'Locks (F074)', icon: <Lock className="w-3.5 h-3.5" /> },
    { id: 'indexes', label: 'Index Health (F075)', icon: <Database className="w-3.5 h-3.5" /> },
    { id: 'bloat', label: 'Bloat (F076)', icon: <Database className="w-3.5 h-3.5" /> },
    { id: 'vars', label: 'Variables (F077)', icon: <Activity className="w-3.5 h-3.5" /> },
    { id: 'users', label: 'Users (F078)', icon: <Users className="w-3.5 h-3.5" /> },
    { id: 'replication', label: 'Replication (F079)', icon: <GitBranch className="w-3.5 h-3.5" /> },
    { id: 'benchmark', label: 'Benchmark (F080)', icon: <Play className="w-3.5 h-3.5" /> }
  ]

  return (
    <div className="flex-1 flex flex-col min-h-0 dh-editor">
      <div className="px-3 py-2 border-b dh-border dh-surface flex items-center justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-1 flex-wrap">
          {navItems.map((n) => (
            <button
              key={n.id}
              onClick={() => setSection(n.id)}
              className={`px-2.5 py-1 rounded text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer ${
                section === n.id ? 'bg-blue-600 text-white' : 'dh-muted hover:bg-slate-500/12'
              }`}
            >
              {n.icon}
              {n.label}
            </button>
          ))}
        </div>
        <button
          onClick={() => void loadSection()}
          disabled={loading || !activeConnectionId}
          className="px-2.5 py-1 rounded border dh-border text-xs inline-flex items-center gap-1.5 hover:bg-slate-500/10 cursor-pointer disabled:opacity-50"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>

      {!activeConnectionId ? (
        <div className="flex-1 flex items-center justify-center text-xs dh-muted">
          Connect to a database first to inspect live ops metrics and diagnostics.
        </div>
      ) : (
        <div className="flex-1 overflow-auto p-4 space-y-3 text-xs">
          <div className="dh-muted">
            Target: <strong className="text-current">{activeConn?.name}</strong> ({activeConn?.dbType})
            {activeDatabase ? ` / ${activeDatabase}` : ''}
          </div>

          {section === 'sessions' && (
            <table className="w-full border-collapse text-left">
              <thead>
                <tr className="border-b dh-border dh-muted">
                  <th className="py-1.5 px-2">ID</th>
                  <th className="py-1.5 px-2">User</th>
                  <th className="py-1.5 px-2">DB</th>
                  <th className="py-1.5 px-2">Time(s)</th>
                  <th className="py-1.5 px-2">State</th>
                  <th className="py-1.5 px-2">SQL</th>
                  <th className="py-1.5 px-2">Action</th>
                </tr>
              </thead>
              <tbody>
                {sessions.map((s) => (
                  <tr key={s.id} className="border-b dh-border hover:bg-slate-500/5">
                    <td className="py-1.5 px-2 font-mono">{s.id}</td>
                    <td className="py-1.5 px-2">{s.user}</td>
                    <td className="py-1.5 px-2">{s.database}</td>
                    <td className="py-1.5 px-2">{s.timeSeconds}</td>
                    <td className="py-1.5 px-2">{s.state}</td>
                    <td className="py-1.5 px-2 font-mono max-w-[360px] truncate">{s.sql}</td>
                    <td className="py-1.5 px-2">
                      <button
                        onClick={async () => {
                          await window.api.ops.killSession(activeConnectionId, s.id)
                          pushToast({ level: 'success', text: `Terminated session ${s.id}` })
                          void loadSection()
                        }}
                        className="text-rose-400 hover:underline inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" /> Kill
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {section === 'metrics' && metrics && (
            <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
              {[
                { label: 'Active Connections', val: metrics.activeConnections },
                { label: 'QPS', val: metrics.qps },
                { label: 'TPS', val: metrics.tps },
                { label: 'Buffer Hit Ratio', val: `${metrics.bufferHitRatio}%` },
                { label: 'Lock Waits', val: metrics.lockWaits },
                { label: 'Uptime (s)', val: metrics.uptimeSeconds }
              ].map((card) => (
                <div key={card.label} className="p-3 rounded-lg border dh-border dh-surface">
                  <div className="dh-muted text-[11px]">{card.label}</div>
                  <div className="text-xl font-semibold mt-1">{card.val}</div>
                </div>
              ))}
            </div>
          )}

          {section === 'slow' && (
            <div className="space-y-2">
              {slows.length === 0 ? (
                <div className="dh-muted">No slow query digests recorded yet.</div>
              ) : (
                slows.map((q, idx) => (
                  <div key={idx} className="p-2.5 rounded border dh-border dh-surface">
                    <div className="flex items-center justify-between mb-1">
                      <span className="font-medium">Runs: {q.execCount}</span>
                      <span className="dh-muted">
                        Avg: {q.avgMs}ms | Max: {q.maxMs}ms | Total: {q.totalMs}ms
                      </span>
                    </div>
                    <pre className="font-mono text-[11px] whitespace-pre-wrap break-all dh-muted">{q.digest}</pre>
                  </div>
                ))
              )}
            </div>
          )}

          {section === 'locks' && (
            <div className="space-y-2">
              {locks.length === 0 ? (
                <div className="dh-muted">No active lock waits or deadlocks detected.</div>
              ) : (
                locks.map((l, i) => (
                  <div key={i} className="p-2.5 rounded border border-amber-500/40 dh-surface">
                    <div>
                      PID <strong>{l.blockingPid}</strong> is blocking PID <strong>{l.blockedPid}</strong> ({l.lockType})
                    </div>
                    <div className="font-mono text-[11px] mt-1 dh-muted">Blocked SQL: {l.blockedSql}</div>
                  </div>
                ))
              )}
            </div>
          )}

          {section === 'indexes' && (
            <div className="space-y-2">
              {indexIssues.length === 0 ? (
                <div className="text-emerald-400">All scanned tables passed index health checkups!</div>
              ) : (
                indexIssues.map((iss, i) => (
                  <div key={i} className="p-2.5 rounded border dh-border dh-surface space-y-1">
                    <div className="flex items-center gap-2">
                      <span
                        className={`px-1.5 py-0.5 rounded text-[10px] uppercase font-semibold ${
                          iss.severity === 'critical'
                            ? 'bg-rose-500/20 text-rose-400'
                            : iss.severity === 'warn'
                              ? 'bg-amber-500/20 text-amber-400'
                              : 'bg-blue-500/20 text-blue-400'
                        }`}
                      >
                        {iss.category}
                      </span>
                      <strong>{iss.table}</strong>
                    </div>
                    <div className="dh-muted">{iss.detail}</div>
                    {iss.suggestedDdl && (
                      <pre className="p-2 rounded bg-black/20 font-mono text-[11px] overflow-x-auto">{iss.suggestedDdl}</pre>
                    )}
                  </div>
                ))
              )}
            </div>
          )}

          {section === 'bloat' && (
            <div className="space-y-2">
              {bloatList.length === 0 ? (
                <div className="dh-muted">No fragmented or bloated tables detected.</div>
              ) : (
                bloatList.map((b) => (
                  <div key={b.table} className="p-2.5 rounded border dh-border dh-surface flex items-center justify-between">
                    <div>
                      <strong>{b.table}</strong> — Bloat: {b.bloatRatio}% (Free: {b.freeBytes}B)
                      <div className="font-mono text-[11px] dh-muted">{b.suggestedAction}</div>
                    </div>
                    <button
                      onClick={async () => {
                        const msg = await window.api.ops.optimizeTable(activeConnectionId, {
                          database: b.database,
                          table: b.table
                        })
                        pushToast({ level: 'success', text: msg })
                        void loadSection()
                      }}
                      className="px-2.5 py-1 rounded bg-blue-600 text-white cursor-pointer"
                    >
                      Optimize
                    </button>
                  </div>
                ))
              )}
            </div>
          )}

          {section === 'vars' && (
            <div className="space-y-2">
              <div className="flex items-center gap-2 flex-wrap">
                <input
                  value={varSearch}
                  onChange={(e) => setVarSearch(e.target.value)}
                  placeholder="Filter server variables..."
                  className="w-60 px-2.5 py-1.5 rounded border dh-border dh-surface text-xs"
                />
                <select
                  value={diffTargetConnId}
                  onChange={(e) => setDiffTargetConnId(e.target.value)}
                  className="px-2 py-1.5 rounded border dh-border dh-surface text-xs"
                >
                  <option value="">Compare against instance...</option>
                  {connections
                    .filter((c) => c.id !== activeConnectionId)
                    .map((c) => (
                      <option key={c.id} value={c.id}>{c.name}</option>
                    ))}
                </select>
                <button
                  disabled={!diffTargetConnId}
                  onClick={async () => {
                    const sql = await window.api.v3.generateVarAlignSql(activeConnectionId, diffTargetConnId)
                    setAlignSql(sql)
                    pushToast({ level: 'success', text: 'Generated variable alignment SQL (F140).' })
                  }}
                  className="px-2.5 py-1.5 rounded bg-blue-600 text-white cursor-pointer disabled:opacity-40"
                >
                  Generate Align SQL (F140)
                </button>
              </div>
              {alignSql && (
                <pre className="p-2.5 rounded bg-black/25 font-mono text-[11px] max-h-40 overflow-auto">{alignSql}</pre>
              )}
              <table className="w-full border-collapse text-left">
                <thead>
                  <tr className="border-b dh-border dh-muted">
                    <th className="py-1 px-2">Variable</th>
                    <th className="py-1 px-2">Value</th>
                  </tr>
                </thead>
                <tbody>
                  {vars
                    .filter((v) => !varSearch || v.name.toLowerCase().includes(varSearch.toLowerCase()))
                    .slice(0, 200)
                    .map((v) => (
                      <tr key={v.name} className="border-b dh-border">
                        <td className="py-1 px-2 font-mono">{v.name}</td>
                        <td className="py-1 px-2 font-mono dh-muted break-all">{v.value}</td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          )}

          {section === 'users' && (
            <table className="w-full border-collapse text-left">
              <thead>
                <tr className="border-b dh-border dh-muted">
                  <th className="py-1.5 px-2">User / Role</th>
                  <th className="py-1.5 px-2">Host</th>
                  <th className="py-1.5 px-2">Privileges</th>
                </tr>
              </thead>
              <tbody>
                {users.map((u, i) => (
                  <tr key={i} className="border-b dh-border">
                    <td className="py-1.5 px-2 font-medium">{u.user}</td>
                    <td className="py-1.5 px-2">{u.host || '-'}</td>
                    <td className="py-1.5 px-2">{u.privileges.join(', ') || 'STANDARD'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {section === 'replication' && replication && (
            <div className="p-3 rounded-lg border dh-border dh-surface space-y-2">
              <div>
                Role: <strong className="uppercase">{replication.role}</strong> | Lag:{' '}
                <strong>{replication.lagSeconds ?? 'N/A'}s</strong> | Position:{' '}
                <code className="font-mono">{replication.position}</code>
              </div>
              <pre className="p-2 rounded bg-black/20 font-mono text-[11px] overflow-auto max-h-80">
                {JSON.stringify(replication.details, null, 2)}
              </pre>
            </div>
          )}

          {section === 'benchmark' && (
            <div className="space-y-3 max-w-2xl">
              <textarea
                value={benchSql}
                onChange={(e) => setBenchSql(e.target.value)}
                rows={4}
                className="w-full p-2.5 rounded border dh-border dh-surface font-mono text-xs"
              />
              <div className="flex items-center gap-3">
                <label className="flex items-center gap-1.5">
                  Concurrency:
                  <input
                    type="number"
                    min={1}
                    max={32}
                    value={benchConcurrency}
                    onChange={(e) => setBenchConcurrency(Number(e.target.value))}
                    className="w-16 px-2 py-1 rounded border dh-border dh-surface"
                  />
                </label>
                <label className="flex items-center gap-1.5">
                  Iterations / worker:
                  <input
                    type="number"
                    min={1}
                    max={200}
                    value={benchIterations}
                    onChange={(e) => setBenchIterations(Number(e.target.value))}
                    className="w-16 px-2 py-1 rounded border dh-border dh-surface"
                  />
                </label>
                <button
                  onClick={() => void runBench()}
                  disabled={loading}
                  className="px-3 py-1.5 rounded bg-blue-600 hover:bg-blue-500 text-white font-medium cursor-pointer"
                >
                  Run Benchmark
                </button>
              </div>
              {benchResult && (
                <div className="grid grid-cols-4 gap-2">
                  {[
                    ['QPS', benchResult.qps],
                    ['Succeeded', `${benchResult.succeeded}/${benchResult.totalRuns}`],
                    ['Avg (ms)', benchResult.avgMs],
                    ['P50 (ms)', benchResult.p50Ms],
                    ['P95 (ms)', benchResult.p95Ms],
                    ['P99 (ms)', benchResult.p99Ms],
                    ['Min (ms)', benchResult.minMs],
                    ['Max (ms)', benchResult.maxMs]
                  ].map(([k, v]) => (
                    <div key={String(k)} className="p-2.5 rounded border dh-border dh-surface">
                      <div className="dh-muted text-[11px]">{k}</div>
                      <div className="text-base font-semibold">{v}</div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  )
}
