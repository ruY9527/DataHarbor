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
  ServerVariableDiff,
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
  const { activeConnectionId, activeDatabase, connections, openSqlTab, openAiWithContext, pushToast } = useWorkbenchStore()
  const [section, setSection] = useState<OpsSection>('sessions')
  const [loading, setLoading] = useState(false)

  const [sessions, setSessions] = useState<ActiveSessionInfo[]>([])
  const [metrics, setMetrics] = useState<PerformanceMetricsSnapshot | null>(null)
  const [metricsHistory, setMetricsHistory] = useState<PerformanceMetricsSnapshot[]>([])
  const [liveSample, setLiveSample] = useState(false)
  const [slows, setSlows] = useState<SlowQueryDigest[]>([])
  const [locks, setLocks] = useState<LockWaitNode[]>([])
  const [indexIssues, setIndexIssues] = useState<IndexHealthIssue[]>([])
  const [bloatList, setBloatList] = useState<TableBloatInfo[]>([])
  const [vars, setVars] = useState<ServerVariableItem[]>([])
  const [varDiffs, setVarDiffs] = useState<ServerVariableDiff[]>([])
  const [varSearch, setVarSearch] = useState('')
  const [diffTargetConnId, setDiffTargetConnId] = useState('')
  const [alignSql, setAlignSql] = useState('')
  const [users, setUsers] = useState<DbUserPrivilege[]>([])
  const [grantUser, setGrantUser] = useState('')
  const [grantAction, setGrantAction] = useState<'GRANT' | 'REVOKE'>('GRANT')
  const [grantPrivs, setGrantPrivs] = useState<string[]>(['SELECT'])
  const [grantTarget, setGrantTarget] = useState('*.*')
  const [replication, setReplication] = useState<ReplicationStatus | null>(null)

  // F080 + O075 Benchmark state + A/B Baseline
  const [benchSql, setBenchSql] = useState('SELECT 1;')
  const [benchConcurrency, setBenchConcurrency] = useState(4)
  const [benchIterations, setBenchIterations] = useState(10)
  const [benchResult, setBenchResult] = useState<BenchmarkResult | null>(null)
  const [benchBaseline, setBenchBaseline] = useState<BenchmarkResult | null>(null)

  const activeConn = connections.find((c) => c.id === activeConnectionId)

  const loadSection = async (): Promise<void> => {
    if (!activeConnectionId) return
    setLoading(true)
    try {
      if (section === 'sessions') setSessions(await window.api.ops.listSessions(activeConnectionId))
      else if (section === 'metrics') {
        const m = await window.api.ops.metrics(activeConnectionId)
        setMetrics(m)
        setMetricsHistory((prev) => [...prev.slice(-29), m])
      }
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
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [section, activeConnectionId, activeDatabase])

  // O071: 3s auto-sampling live trend chart
  useEffect(() => {
    if (!liveSample || section !== 'metrics' || !activeConnectionId) return
    const timer = setInterval(() => void loadSection(), 3000)
    return () => clearInterval(timer)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [liveSample, section, activeConnectionId])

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
                  <tr
                    key={s.id}
                    className={`border-b dh-border hover:bg-slate-500/5 ${
                      s.timeSeconds > 5 ? 'bg-rose-500/15 text-rose-300' : ''
                    }`}
                  >
                    <td className="py-1.5 px-2 font-mono">{s.id}</td>
                    <td className="py-1.5 px-2">{s.user}</td>
                    <td className="py-1.5 px-2">{s.database}</td>
                    <td className={`py-1.5 px-2 font-mono ${s.timeSeconds > 5 ? 'text-rose-400 font-bold' : ''}`}>
                      {s.timeSeconds}s
                    </td>
                    <td className="py-1.5 px-2">{s.state}</td>
                    <td className="py-1.5 px-2 font-mono max-w-[340px] truncate">{s.sql}</td>
                    <td className="py-1.5 px-2 flex items-center gap-2">
                      {s.sql && (
                        <button
                          onClick={() => openSqlTab(activeConnectionId, s.database || activeDatabase, `EXPLAIN ${s.sql}`, `Explain PID ${s.id}`)}
                          className="text-blue-400 hover:underline cursor-pointer"
                          title="Open EXPLAIN in SQL tab (O072)"
                        >
                          EXPLAIN
                        </button>
                      )}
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

          {/* O071: Live 3s Auto-Sampling Rolling Trend Sparkline */}
          {section === 'metrics' && metrics && (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="dh-muted">Samples collected: {metricsHistory.length}/30</span>
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input type="checkbox" checked={liveSample} onChange={(e) => setLiveSample(e.target.checked)} />
                  <span>Live 3s Auto-Sampling (O071)</span>
                </label>
              </div>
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
              {metricsHistory.length >= 2 && (() => {
                const maxQps = Math.max(1, ...metricsHistory.map((m) => m.qps))
                const maxConn = Math.max(1, ...metricsHistory.map((m) => m.activeConnections))
                const w = 520
                const h = 110
                const pts = (fn: (m: PerformanceMetricsSnapshot) => number, maxV: number) =>
                  metricsHistory
                    .map((m, i) => `${(i / Math.max(1, metricsHistory.length - 1)) * w},${h - 10 - (fn(m) / maxV) * (h - 20)}`)
                    .join(' ')
                return (
                  <div className="p-3 rounded-lg border dh-border dh-surface">
                    <div className="text-[11px] dh-muted mb-1 flex gap-4">
                      <span className="text-blue-400">━ QPS (max {maxQps})</span>
                      <span className="text-emerald-400">━ Active Connections (max {maxConn})</span>
                    </div>
                    <svg width={w} height={h} className="block max-w-full">
                      <polyline fill="none" stroke="#3b82f6" strokeWidth={2} points={pts((m) => m.qps, maxQps)} />
                      <polyline fill="none" stroke="#10b981" strokeWidth={2} points={pts((m) => m.activeConnections, maxConn)} />
                    </svg>
                  </div>
                )
              })()}
            </div>
          )}

          {/* O073: Slow SQL -> 1-Click Open in SQL Editor or AI Optimize */}
          {section === 'slow' && (
            <div className="space-y-2">
              {slows.length === 0 ? (
                <div className="dh-muted">No slow query digests recorded yet.</div>
              ) : (
                slows.map((q, idx) => (
                  <div key={idx} className="p-2.5 rounded border dh-border dh-surface space-y-1.5">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <span className="font-medium">Runs: {q.execCount}</span>
                      <span className="dh-muted">
                        Avg: {q.avgMs}ms | Max: {q.maxMs}ms | Total: {q.totalMs}ms
                      </span>
                      <div className="flex gap-1.5">
                        <button
                          onClick={() => openSqlTab(activeConnectionId, activeDatabase, q.digest, `slow_${idx + 1}.sql`)}
                          className="px-2 py-0.5 rounded border dh-border hover:bg-slate-500/10 cursor-pointer"
                        >
                          Open in SQL
                        </button>
                        <button
                          onClick={() =>
                            openAiWithContext({
                              mode: 'optimize_index',
                              sql: q.digest,
                              prompt: `Optimize this slow query (avg ${q.avgMs}ms, max ${q.maxMs}ms) and recommend indexes.`
                            })
                          }
                          className="px-2 py-0.5 rounded bg-blue-600 text-white cursor-pointer"
                        >
                          AI Optimize
                        </button>
                      </div>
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
                      <div className="space-y-1">
                        <pre className="p-2 rounded bg-black/20 font-mono text-[11px] overflow-x-auto">{iss.suggestedDdl}</pre>
                        <button
                          onClick={() => openSqlTab(activeConnectionId, activeDatabase, iss.suggestedDdl!, `idx_${iss.table}.sql`)}
                          className="px-2 py-0.5 rounded bg-emerald-600 text-white text-[11px] cursor-pointer"
                        >
                          Open DDL in Editor (O074)
                        </button>
                      </div>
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
                    const [diffs, sql] = await Promise.all([
                      window.api.ops.serverVarsDiff(activeConnectionId, diffTargetConnId),
                      window.api.v3.generateVarAlignSql(activeConnectionId, diffTargetConnId)
                    ])
                    setVarDiffs(diffs)
                    setAlignSql(sql)
                    pushToast({ level: 'success', text: `Compared ${diffs.length} differing variables (O080).` })
                  }}
                  className="px-2.5 py-1.5 rounded bg-blue-600 text-white cursor-pointer disabled:opacity-40"
                >
                  Compare &amp; Align Vars (O080)
                </button>
              </div>
              {varDiffs.length > 0 && (
                <div className="max-h-48 overflow-auto border dh-border rounded">
                  <table className="w-full border-collapse text-left text-[11px]">
                    <thead className="dh-surface sticky top-0">
                      <tr className="border-b dh-border">
                        <th className="py-1 px-2">Variable</th>
                        <th className="py-1 px-2 text-emerald-400">Source Value</th>
                        <th className="py-1 px-2 text-rose-400">Target Value</th>
                      </tr>
                    </thead>
                    <tbody>
                      {varDiffs.map((d) => (
                        <tr key={d.name} className="border-b dh-border bg-amber-500/8">
                          <td className="py-1 px-2 font-mono">{d.name}</td>
                          <td className="py-1 px-2 font-mono text-emerald-300">{d.sourceValue ?? 'N/A'}</td>
                          <td className="py-1 px-2 font-mono text-rose-300">{d.targetValue ?? 'N/A'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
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

          {/* O079: Users & Visual GRANT / REVOKE Generator */}
          {section === 'users' && (
            <div className="space-y-3">
              <div className="p-3 rounded-lg border dh-border dh-surface space-y-2">
                <div className="font-semibold">Visual GRANT / REVOKE Builder (O079)</div>
                <div className="flex items-center gap-2 flex-wrap">
                  <select value={grantAction} onChange={(e) => setGrantAction(e.target.value as 'GRANT' | 'REVOKE')} className="px-2 py-1 rounded border dh-border dh-editor">
                    <option value="GRANT">GRANT</option>
                    <option value="REVOKE">REVOKE</option>
                  </select>
                  {['SELECT', 'INSERT', 'UPDATE', 'DELETE', 'CREATE', 'ALL PRIVILEGES'].map((pr) => (
                    <label key={pr} className="inline-flex items-center gap-1 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={grantPrivs.includes(pr)}
                        onChange={(e) =>
                          setGrantPrivs((prev) => (e.target.checked ? [...prev, pr] : prev.filter((x) => x !== pr)))
                        }
                      />
                      <span>{pr}</span>
                    </label>
                  ))}
                  <input value={grantTarget} onChange={(e) => setGrantTarget(e.target.value)} placeholder="db.*" className="w-28 px-2 py-1 rounded border dh-border dh-editor font-mono" />
                  <input value={grantUser} onChange={(e) => setGrantUser(e.target.value)} placeholder="'app'@'%' or role" className="w-36 px-2 py-1 rounded border dh-border dh-editor font-mono" />
                  <button
                    onClick={() => {
                      const sql = `${grantAction} ${grantPrivs.join(', ') || 'SELECT'} ON ${grantTarget} ${grantAction === 'GRANT' ? 'TO' : 'FROM'} ${grantUser || "'user'@'localhost'"};`
                      openSqlTab(activeConnectionId, activeDatabase, sql, 'privilege.sql')
                    }}
                    className="px-2.5 py-1 rounded bg-blue-600 text-white cursor-pointer"
                  >
                    Open in SQL
                  </button>
                </div>
              </div>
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
            </div>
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
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <button
                      onClick={() => {
                        setBenchBaseline(benchResult)
                        pushToast({ level: 'info', text: 'Pinned current benchmark as A/B Baseline.' })
                      }}
                      className="px-2.5 py-1 rounded border dh-border hover:bg-slate-500/10 cursor-pointer"
                    >
                      Pin as Baseline (O075)
                    </button>
                    {benchBaseline && (
                      <div className="flex items-center gap-3 font-mono text-[11px]">
                        <span>
                          QPS Δ:{' '}
                          <b className={benchResult.qps >= benchBaseline.qps ? 'text-emerald-400' : 'text-rose-400'}>
                            {benchResult.qps >= benchBaseline.qps ? '+' : ''}
                            {(((benchResult.qps - benchBaseline.qps) / Math.max(1, benchBaseline.qps)) * 100).toFixed(1)}%
                          </b>
                        </span>
                        <span>
                          P95 Δ:{' '}
                          <b className={benchResult.p95Ms <= benchBaseline.p95Ms ? 'text-emerald-400' : 'text-rose-400'}>
                            {benchResult.p95Ms >= benchBaseline.p95Ms ? '+' : ''}
                            {(((benchResult.p95Ms - benchBaseline.p95Ms) / Math.max(0.1, benchBaseline.p95Ms)) * 100).toFixed(1)}%
                          </b>
                        </span>
                      </div>
                    )}
                  </div>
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
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  )
}
