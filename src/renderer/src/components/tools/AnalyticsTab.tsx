import React, { useEffect, useRef, useState } from 'react'
import { BarChart3, FileText, MapPin, Table2, TrendingUp, Play, Plus, Download, RefreshCw } from 'lucide-react'
import type { ColumnProfile, DashboardConfig, QueryResult, SqlValue } from '@shared/types'
import { useWorkbenchStore } from '../../stores/workbench'
import { buildPivotTable, computeTimeSeriesTrend } from '../../lib/data-helpers'
import { TableSelect } from '../common/TableSelect'

type AnalyticsMode = 'chart' | 'dashboard' | 'profile' | 'pivot' | 'gis' | 'timeseries' | 'docs'

/**
 * F061-F070: Visual Analytics, SVG Charts, SQL Dashboards, Data Profiling, Pivot Table, GIS Map & Schema Docs.
 */
export const AnalyticsTab: React.FC = () => {
  const {
    activeConnectionId,
    activeDatabase,
    pendingAnalyticsSubtab,
    pendingToolTable,
    clearPendingToolTable,
    pushToast
  } = useWorkbenchStore()
  const [mode, setMode] = useState<AnalyticsMode>('chart')
  const [sql, setSql] = useState('SELECT 1 AS label, 42 AS value;')
  const [rows, setRows] = useState<Record<string, SqlValue>[]>([])
  const [columns, setColumns] = useState<string[]>([])
  const [chartType, setChartType] = useState<'bar' | 'line' | 'pie'>('bar')
  const [xCol, setXCol] = useState('')
  const [yCol, setYCol] = useState('')
  const [drillFilter, setDrillFilter] = useState<string | null>(null)
  const [hoveredGis, setHoveredGis] = useState<Record<string, SqlValue> | null>(null)
  const svgRef = useRef<SVGSVGElement | null>(null)

  // F066 + O064 Profiling
  const [profileTable, setProfileTable] = useState('')
  const [profiles, setProfiles] = useState<ColumnProfile[]>([])

  // F068 + O065 Pivot
  const [pivotRow, setPivotRow] = useState('')
  const [pivotCol, setPivotCol] = useState('')
  const [pivotVal, setPivotVal] = useState('')
  const [pivotAgg, setPivotAgg] = useState<'sum' | 'count' | 'avg'>('sum')

  // F065 + O066 Docs
  const [docFormat, setDocFormat] = useState<'markdown' | 'html'>('markdown')
  const [generatedDoc, setGeneratedDoc] = useState('')

  // F062 + O063 Dashboards
  const [dashboards, setDashboards] = useState<DashboardConfig[]>([])
  const [dashName, setDashName] = useState('Overview Dashboard')
  const [cardResults, setCardResults] = useState<Record<string, QueryResult>>({})
  const [dashAutoRefresh, setDashAutoRefresh] = useState(false)

  // O030: Auto-jump to Data Profiling with table from Explorer right-click
  useEffect(() => {
    if (pendingAnalyticsSubtab === 'profile' && pendingToolTable) {
      const tbl = pendingToolTable
      setMode('profile')
      setProfileTable(tbl)
      clearPendingToolTable()
      if (activeConnectionId && activeDatabase) {
        void window.api.analytics
          .profileTable(activeConnectionId, { database: activeDatabase, table: tbl })
          .then(setProfiles)
          .catch(() => undefined)
      }
    }
  }, [pendingAnalyticsSubtab, pendingToolTable, activeConnectionId, activeDatabase, clearPendingToolTable])

  const executeDashboardCards = async (dash: DashboardConfig): Promise<void> => {
    for (const card of dash.cards) {
      try {
        const res = await window.api.query.execute(card.connectionId, {
          queryId: `dash-${card.id}-${Date.now()}`,
          sql: card.sql,
          database: card.database || undefined,
          limit: 50
        })
        setCardResults((m) => ({ ...m, [card.id]: res }))
      } catch {
        // ignore individual card failure
      }
    }
  }

  useEffect(() => {
    if (!dashAutoRefresh || mode !== 'dashboard' || dashboards.length === 0) return
    const timer = setInterval(() => {
      for (const d of dashboards) void executeDashboardCards(d)
    }, 30000)
    return () => clearInterval(timer)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dashAutoRefresh, mode, dashboards])

  const runAnalyticsQuery = async (): Promise<void> => {
    if (!activeConnectionId) {
      pushToast({ level: 'warn', text: 'Connect to a database first.' })
      return
    }
    try {
      const res = await window.api.query.execute(activeConnectionId, {
        queryId: `ana-${Date.now()}`,
        sql,
        database: activeDatabase || undefined,
        limit: 500
      })
      const cols = res.columns.map((c) => c.name)
      setColumns(cols)
      setRows(res.rows)
      if (cols.length >= 1) {
        setXCol(cols[0])
        setPivotRow(cols[0])
      }
      if (cols.length >= 2) {
        setYCol(cols[1])
        setPivotCol(cols[1])
        setPivotVal(cols[cols.length - 1])
      }
    } catch (err) {
      pushToast({ level: 'error', text: err instanceof Error ? err.message : String(err) })
    }
  }

  const runProfile = async (): Promise<void> => {
    if (!activeConnectionId || !activeDatabase || !profileTable.trim()) return
    try {
      const res = await window.api.analytics.profileTable(activeConnectionId, {
        database: activeDatabase,
        table: profileTable.trim()
      })
      setProfiles(res)
    } catch (err) {
      pushToast({ level: 'error', text: err instanceof Error ? err.message : String(err) })
    }
  }

  const runDocs = async (): Promise<void> => {
    if (!activeConnectionId || !activeDatabase) return
    try {
      const content = await window.api.analytics.generateDocs(activeConnectionId, activeDatabase, docFormat)
      setGeneratedDoc(content)
      pushToast({ level: 'success', text: `Generated ${docFormat.toUpperCase()} schema documentation.` })
    } catch (err) {
      pushToast({ level: 'error', text: err instanceof Error ? err.message : String(err) })
    }
  }

  const chartPoints = rows.slice(0, 30).map((r) => ({
    label: String(r[xCol] ?? ''),
    value: Number(r[yCol] ?? 0) || 0
  }))
  const maxVal = Math.max(1, ...chartPoints.map((p) => Math.abs(p.value)))

  return (
    <div className="flex-1 flex flex-col min-h-0 dh-editor">
      <div className="px-3 py-2 border-b dh-border dh-surface flex items-center gap-1.5 flex-wrap">
        {[
          { id: 'chart' as const, label: 'Charts (F061)', icon: <BarChart3 className="w-3.5 h-3.5" /> },
          { id: 'dashboard' as const, label: 'Dashboard (F062)', icon: <Plus className="w-3.5 h-3.5" /> },
          { id: 'profile' as const, label: 'Data Profiling (F066)', icon: <Table2 className="w-3.5 h-3.5" /> },
          { id: 'pivot' as const, label: 'Pivot Table (F068)', icon: <Table2 className="w-3.5 h-3.5" /> },
          { id: 'gis' as const, label: 'GIS Map (F067)', icon: <MapPin className="w-3.5 h-3.5" /> },
          { id: 'timeseries' as const, label: 'Time Series (F070)', icon: <TrendingUp className="w-3.5 h-3.5" /> },
          { id: 'docs' as const, label: 'Schema Docs (F065)', icon: <FileText className="w-3.5 h-3.5" /> }
        ].map((item) => (
          <button
            key={item.id}
            onClick={async () => {
              setMode(item.id)
              if (item.id === 'dashboard') {
                setDashboards(await window.api.analytics.listDashboards())
              }
            }}
            className={`px-2.5 py-1 rounded text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer ${
              mode === item.id ? 'bg-blue-600 text-white' : 'dh-muted hover:bg-slate-500/12'
            }`}
          >
            {item.icon}
            {item.label}
          </button>
        ))}
      </div>

      <div className="flex-1 overflow-auto p-4 space-y-4 text-xs">
        {(mode === 'chart' || mode === 'pivot' || mode === 'gis' || mode === 'timeseries') && (
          <div className="space-y-2">
            <div className="flex items-center gap-2">
              <textarea
                value={sql}
                onChange={(e) => setSql(e.target.value)}
                rows={2}
                className="flex-1 p-2 rounded border dh-border dh-surface font-mono text-xs"
              />
              <button
                onClick={() => void runAnalyticsQuery()}
                className="px-3 py-2 rounded bg-blue-600 hover:bg-blue-500 text-white font-medium inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Play className="w-3.5 h-3.5" /> Run
              </button>
            </div>
            {columns.length > 0 && (
              <div className="flex items-center gap-3 flex-wrap">
                <label className="flex items-center gap-1">
                  X / Key:
                  <select value={xCol} onChange={(e) => setXCol(e.target.value)} className="px-2 py-1 rounded border dh-border dh-surface">
                    {columns.map((c) => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>
                </label>
                <label className="flex items-center gap-1">
                  Y / Value:
                  <select value={yCol} onChange={(e) => setYCol(e.target.value)} className="px-2 py-1 rounded border dh-border dh-surface">
                    {columns.map((c) => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>
                </label>
                {mode === 'chart' && (
                  <select
                    value={chartType}
                    onChange={(e) => setChartType(e.target.value as 'bar' | 'line' | 'pie')}
                    className="px-2 py-1 rounded border dh-border dh-surface"
                  >
                    <option value="bar">Bar Chart</option>
                    <option value="line">Line Chart</option>
                    <option value="pie">Pie Chart</option>
                  </select>
                )}
              </div>
            )}
          </div>
        )}

        {mode === 'chart' && chartPoints.length > 0 && (
          <div className="p-4 rounded-lg border dh-border dh-surface overflow-x-auto space-y-3">
            {/* O061: Download SVG / Copy PNG */}
            <div className="flex items-center justify-between">
              <span className="dh-muted">Click any bar to drill down into matching rows (O062).</span>
              <div className="flex items-center gap-2">
                <button
                  onClick={async () => {
                    if (!svgRef.current) return
                    const svgStr = new XMLSerializer().serializeToString(svgRef.current)
                    const p = await window.api.files.saveText(svgStr, 'chart.svg', 'svg')
                    if (p) pushToast({ level: 'success', text: `Saved SVG chart to ${p}` })
                  }}
                  className="px-2.5 py-1 rounded border dh-border inline-flex items-center gap-1 cursor-pointer"
                >
                  <Download className="w-3 h-3" /> Download SVG
                </button>
                <button
                  onClick={() => {
                    if (!svgRef.current) return
                    const svgStr = new XMLSerializer().serializeToString(svgRef.current)
                    void navigator.clipboard.writeText(svgStr)
                    pushToast({ level: 'success', text: 'Copied chart SVG markup to clipboard.' })
                  }}
                  className="px-2.5 py-1 rounded border dh-border cursor-pointer"
                >
                  Copy SVG
                </button>
              </div>
            </div>
            <svg ref={svgRef} width={Math.max(520, chartPoints.length * 42)} height={260} className="block">
              {chartType === 'bar' &&
                chartPoints.map((p, i) => {
                  const h = Math.max(4, (Math.abs(p.value) / maxVal) * 190)
                  const x = 32 + i * 40
                  const y = 215 - h
                  return (
                    <g
                      key={i}
                      onClick={() => setDrillFilter(drillFilter === p.label ? null : p.label)}
                      className="cursor-pointer"
                    >
                      <title>{`${p.label}: ${p.value}`}</title>
                      <rect
                        x={x}
                        y={y}
                        width={26}
                        height={h}
                        rx={3}
                        fill={drillFilter === p.label ? '#f59e0b' : '#3b82f6'}
                      />
                      <text x={x + 13} y={232} textAnchor="middle" fill="currentColor" fontSize={10}>
                        {p.label.slice(0, 8)}
                      </text>
                      <text x={x + 13} y={y - 4} textAnchor="middle" fill="currentColor" fontSize={9}>
                        {p.value}
                      </text>
                    </g>
                  )
                })}
              {chartType === 'line' && (
                <>
                  <polyline
                    fill="none"
                    stroke="#10b981"
                    strokeWidth={2}
                    points={chartPoints
                      .map((p, i) => `${36 + i * 40},${215 - (Math.abs(p.value) / maxVal) * 185}`)
                      .join(' ')}
                  />
                  {chartPoints.map((p, i) => (
                    <circle
                      key={i}
                      cx={36 + i * 40}
                      cy={215 - (Math.abs(p.value) / maxVal) * 185}
                      r={3.5}
                      fill="#10b981"
                    />
                  ))}
                </>
              )}
              {chartType === 'pie' && (() => {
                const total = chartPoints.reduce((s, p) => s + Math.abs(p.value), 0) || 1
                const palette = ['#3b82f6', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6', '#ec4899', '#14b8a6']
                let acc = 0
                return chartPoints.slice(0, 10).map((p, i) => {
                  const frac = Math.abs(p.value) / total
                  const startAngle = acc * Math.PI * 2
                  acc += frac
                  const endAngle = acc * Math.PI * 2
                  const x1 = 150 + 90 * Math.cos(startAngle)
                  const y1 = 125 + 90 * Math.sin(startAngle)
                  const x2 = 150 + 90 * Math.cos(endAngle)
                  const y2 = 125 + 90 * Math.sin(endAngle)
                  const large = frac > 0.5 ? 1 : 0
                  return (
                    <g key={i}>
                      <path
                        d={`M150,125 L${x1},${y1} A90,90 0 ${large},1 ${x2},${y2} Z`}
                        fill={palette[i % palette.length]}
                      />
                      <text x={280} y={32 + i * 18} fill={palette[i % palette.length]} fontSize={11}>
                        ■ {p.label}: {p.value} ({(frac * 100).toFixed(1)}%)
                      </text>
                    </g>
                  )
                })
              })()}
            </svg>
            {/* O062: Click-to-drill-down detail rows */}
            {drillFilter !== null && (
              <div className="p-2.5 rounded border dh-border bg-black/20 space-y-1.5">
                <div className="flex justify-between items-center">
                  <span className="font-semibold text-amber-400">Drill-down: {xCol} = {drillFilter}</span>
                  <button onClick={() => setDrillFilter(null)} className="dh-muted underline cursor-pointer">Clear</button>
                </div>
                <pre className="max-h-36 overflow-auto font-mono text-[11px]">
                  {JSON.stringify(rows.filter((r) => String(r[xCol] ?? '') === drillFilter), null, 2)}
                </pre>
              </div>
            )}
          </div>
        )}

        {/* O063: Live Dashboard Card Execution & 30s Auto-Refresh */}
        {mode === 'dashboard' && (
          <div className="space-y-3">
            <div className="flex items-center gap-2 flex-wrap">
              <input
                value={dashName}
                onChange={(e) => setDashName(e.target.value)}
                className="px-2.5 py-1.5 rounded border dh-border dh-surface"
                placeholder="Dashboard Name"
              />
              <button
                onClick={async () => {
                  if (!activeConnectionId) return
                  const saved = await window.api.analytics.saveDashboard({
                    name: dashName,
                    cards: [
                      {
                        id: `card-${Date.now()}`,
                        title: 'Query Card',
                        connectionId: activeConnectionId,
                        database: activeDatabase,
                        sql,
                        chartType: 'bar'
                      }
                    ]
                  })
                  setDashboards((prev) => [saved, ...prev.filter((d) => d.id !== saved.id)])
                  pushToast({ level: 'success', text: `Saved dashboard "${saved.name}"` })
                }}
                className="px-3 py-1.5 rounded bg-blue-600 text-white cursor-pointer"
              >
                Save Current Query as Dashboard
              </button>
              <label className="inline-flex items-center gap-1.5 ml-auto cursor-pointer">
                <input type="checkbox" checked={dashAutoRefresh} onChange={(e) => setDashAutoRefresh(e.target.checked)} />
                <span>Auto-refresh (30s)</span>
              </label>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {dashboards.map((d) => (
                <div key={d.id} className="p-3 rounded-lg border dh-border dh-surface space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold">{d.name}</span>
                    <button
                      onClick={() => void executeDashboardCards(d)}
                      className="px-2 py-0.5 rounded border dh-border inline-flex items-center gap-1 cursor-pointer"
                    >
                      <RefreshCw className="w-3 h-3" /> Run Cards
                    </button>
                  </div>
                  {d.cards.map((c) => {
                    const cr = cardResults[c.id]
                    const firstVal = cr?.rows[0] ? Object.values(cr.rows[0])[0] : null
                    return (
                      <div key={c.id} className="p-2 rounded bg-black/20 border dh-border space-y-1">
                        <div className="font-medium text-[11px]">{c.title}</div>
                        {cr ? (
                          <div className="flex items-center justify-between">
                            <span className="text-lg font-bold text-emerald-400 font-mono">
                              {String(firstVal ?? cr.rowCount)}
                            </span>
                            <span className="dh-subtle">{cr.rowCount} rows · {cr.durationMs}ms</span>
                          </div>
                        ) : (
                          <div className="dh-subtle font-mono truncate">{c.sql}</div>
                        )}
                      </div>
                    )
                  })}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* O064: Data Profiling with TableSelect Dropdown & Mini Distribution Bars */}
        {mode === 'profile' && (
          <div className="space-y-3">
            <div className="flex items-center gap-2">
              <TableSelect
                value={profileTable}
                onChange={setProfileTable}
                placeholder="Select or type table to profile..."
                className="px-2.5 py-1.5 rounded border dh-border dh-surface w-64 text-xs"
              />
              <button
                onClick={() => void runProfile()}
                className="px-3 py-1.5 rounded bg-blue-600 text-white cursor-pointer"
              >
                Profile Table
              </button>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {profiles.map((p) => (
                <div key={p.columnName} className="p-3 rounded-lg border dh-border dh-surface space-y-1.5">
                  <div className="flex justify-between font-semibold">
                    <span>{p.columnName} <span className="dh-muted font-normal">({p.dataType})</span></span>
                    <span className="text-[11px] dh-muted">Distinct: {p.distinctCount}</span>
                  </div>
                  <div className="space-y-0.5">
                    <div className="flex justify-between text-[10.5px] dh-muted">
                      <span>Non-Null: {(100 - p.nullRate).toFixed(1)}%</span>
                      <span>Nulls: {p.nullCount} ({p.nullRate}%)</span>
                    </div>
                    <div className="w-full h-1.5 rounded bg-slate-700 overflow-hidden">
                      <div className="h-full bg-emerald-500" style={{ width: `${Math.max(0, 100 - p.nullRate)}%` }} />
                    </div>
                  </div>
                  <div className="dh-muted text-[11px]">
                    Min: {String(p.minValue ?? 'NULL')} | Max: {String(p.maxValue ?? 'NULL')}
                  </div>
                  {p.topValues.slice(0, 3).map((tv) => (
                    <div key={tv.value} className="flex items-center gap-2 text-[10.5px]">
                      <span className="w-24 truncate font-mono">{tv.value}</span>
                      <div className="flex-1 h-1.5 rounded bg-slate-800 overflow-hidden">
                        <div
                          className="h-full bg-blue-500"
                          style={{ width: `${Math.min(100, Math.round((tv.count / Math.max(1, p.totalCount)) * 100))}%` }}
                        />
                      </div>
                      <span className="w-8 text-right font-mono dh-subtle">{tv.count}</span>
                    </div>
                  ))}
                </div>
              ))}
            </div>
          </div>
        )}

        {mode === 'pivot' && rows.length > 0 && pivotRow && pivotCol && (
          <div className="space-y-2">
            <div className="flex items-center gap-2">
              <select value={pivotRow} onChange={(e) => setPivotRow(e.target.value)} className="px-2 py-1 rounded border dh-border dh-surface">
                {columns.map((c) => <option key={c} value={c}>Row: {c}</option>)}
              </select>
              <select value={pivotCol} onChange={(e) => setPivotCol(e.target.value)} className="px-2 py-1 rounded border dh-border dh-surface">
                {columns.map((c) => <option key={c} value={c}>Col: {c}</option>)}
              </select>
              <select value={pivotVal} onChange={(e) => setPivotVal(e.target.value)} className="px-2 py-1 rounded border dh-border dh-surface">
                {columns.map((c) => <option key={c} value={c}>Val: {c}</option>)}
              </select>
              <select value={pivotAgg} onChange={(e) => setPivotAgg(e.target.value as 'sum' | 'count' | 'avg')} className="px-2 py-1 rounded border dh-border dh-surface">
                <option value="sum">SUM</option>
                <option value="count">COUNT</option>
                <option value="avg">AVG</option>
              </select>
            </div>
            {(() => {
              const piv = buildPivotTable(rows, pivotRow, pivotCol, pivotVal, pivotAgg)
              const colTotals: Record<string, number> = {}
              for (const ck of piv.colKeys) {
                colTotals[ck] = Number(
                  piv.rowKeys.reduce((s, rk) => s + (Number(piv.matrix[rk][ck]) || 0), 0).toFixed(2)
                )
              }
              const grandTotal = Number(Object.values(colTotals).reduce((a, b) => a + b, 0).toFixed(2))
              return (
                <div className="space-y-2">
                  <button
                    onClick={() => {
                      const csv = [
                        [`${pivotRow}\\${pivotCol}`, ...piv.colKeys, 'Total'].join(','),
                        ...piv.rowKeys.map((rk) => {
                          const rt = piv.colKeys.reduce((s, ck) => s + (Number(piv.matrix[rk][ck]) || 0), 0)
                          return [rk, ...piv.colKeys.map((ck) => piv.matrix[rk][ck]), rt.toFixed(2)].join(',')
                        }),
                        ['Total', ...piv.colKeys.map((ck) => colTotals[ck]), grandTotal].join(',')
                      ].join('\n')
                      void navigator.clipboard.writeText(csv)
                      pushToast({ level: 'success', text: 'Copied Pivot Table with totals as CSV.' })
                    }}
                    className="px-2.5 py-1 rounded border dh-border cursor-pointer"
                  >
                    Copy Pivot CSV (O065)
                  </button>
                  <table className="w-full border-collapse text-left">
                    <thead>
                      <tr className="border-b dh-border">
                        <th className="py-1 px-2">{pivotRow} \ {pivotCol}</th>
                        {piv.colKeys.map((ck) => <th key={ck} className="py-1 px-2">{ck}</th>)}
                        <th className="py-1 px-2 text-blue-400">Row Total</th>
                      </tr>
                    </thead>
                    <tbody>
                      {piv.rowKeys.map((rk) => {
                        const rowTotal = Number(
                          piv.colKeys.reduce((s, ck) => s + (Number(piv.matrix[rk][ck]) || 0), 0).toFixed(2)
                        )
                        return (
                          <tr key={rk} className="border-b dh-border">
                            <td className="py-1 px-2 font-medium">{rk}</td>
                            {piv.colKeys.map((ck) => <td key={ck} className="py-1 px-2 font-mono">{piv.matrix[rk][ck]}</td>)}
                            <td className="py-1 px-2 font-mono font-semibold text-blue-400">{rowTotal}</td>
                          </tr>
                        )
                      })}
                      <tr className="border-t-2 dh-border font-semibold bg-slate-500/8">
                        <td className="py-1 px-2">Col Total</td>
                        {piv.colKeys.map((ck) => <td key={ck} className="py-1 px-2 font-mono">{colTotals[ck]}</td>)}
                        <td className="py-1 px-2 font-mono text-emerald-400">{grandTotal}</td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              )
            })()}
          </div>
        )}

        {/* O070: GIS Auto-Fit Lat/Lng Bounding Box & Hover Details */}
        {mode === 'gis' && (() => {
          const pts = rows
            .slice(0, 200)
            .map((r) => ({ lng: Number(r[xCol]), lat: Number(r[yCol]), row: r }))
            .filter((p) => Number.isFinite(p.lng) && Number.isFinite(p.lat))
          const minLng = pts.length ? Math.min(...pts.map((p) => p.lng)) : -180
          const maxLng = pts.length ? Math.max(...pts.map((p) => p.lng)) : 180
          const minLat = pts.length ? Math.min(...pts.map((p) => p.lat)) : -90
          const maxLat = pts.length ? Math.max(...pts.map((p) => p.lat)) : 90
          const spanLng = Math.max(0.01, maxLng - minLng)
          const spanLat = Math.max(0.01, maxLat - minLat)
          return (
            <div className="p-4 rounded-lg border dh-border dh-surface space-y-2">
              <div className="dh-muted">
                GIS Auto-Fit Bounding Box ({minLat.toFixed(3)}..{maxLat.toFixed(3)} lat, {minLng.toFixed(3)}..{maxLng.toFixed(3)} lng · {pts.length} points)
              </div>
              <svg width={560} height={260} className="bg-slate-900/60 rounded border dh-border">
                <line x1={0} y1={130} x2={560} y2={130} stroke="#334155" strokeDasharray="4" />
                <line x1={280} y1={0} x2={280} y2={260} stroke="#334155" strokeDasharray="4" />
                {pts.map((p, idx) => {
                  const px = 24 + ((p.lng - minLng) / spanLng) * 512
                  const py = 236 - ((p.lat - minLat) / spanLat) * 212
                  return (
                    <circle
                      key={idx}
                      cx={px}
                      cy={py}
                      r={4.5}
                      fill="#38bdf8"
                      className="cursor-pointer"
                      onMouseEnter={() => setHoveredGis(p.row)}
                    >
                      <title>{JSON.stringify(p.row)}</title>
                    </circle>
                  )
                })}
              </svg>
              {hoveredGis && (
                <div className="p-2 rounded bg-black/25 font-mono text-[11px] truncate">
                  Hovered Point: {JSON.stringify(hoveredGis)}
                </div>
              )}
            </div>
          )
        })()}

        {mode === 'timeseries' && rows.length > 0 && (
          <table className="w-full border-collapse text-left">
            <thead>
              <tr className="border-b dh-border dh-muted">
                <th className="py-1 px-2">Period</th>
                <th className="py-1 px-2">Value</th>
                <th className="py-1 px-2">Period-over-Period %</th>
                <th className="py-1 px-2">Anomaly</th>
              </tr>
            </thead>
            <tbody>
              {computeTimeSeriesTrend(rows, xCol, yCol).map((pt) => (
                <tr key={pt.period} className="border-b dh-border">
                  <td className="py-1 px-2 font-mono">{pt.period}</td>
                  <td className="py-1 px-2 font-mono">{pt.value}</td>
                  <td className="py-1 px-2">{pt.deltaPct !== null ? `${pt.deltaPct > 0 ? '+' : ''}${pt.deltaPct}%` : '-'}</td>
                  <td className="py-1 px-2">{pt.isSpike ? <span className="text-amber-400">SPIKE</span> : '-'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}

        {mode === 'docs' && (
          <div className="space-y-3">
            <div className="flex items-center gap-2">
              <select
                value={docFormat}
                onChange={(e) => setDocFormat(e.target.value as 'markdown' | 'html')}
                className="px-2 py-1.5 rounded border dh-border dh-surface"
              >
                <option value="markdown">Markdown (.md)</option>
                <option value="html">Standalone HTML (.html)</option>
              </select>
              <button onClick={() => void runDocs()} className="px-3 py-1.5 rounded bg-blue-600 text-white cursor-pointer">
                Generate Schema Dictionary
              </button>
              {generatedDoc && (
                <>
                  <button
                    onClick={() => {
                      void navigator.clipboard.writeText(generatedDoc)
                      pushToast({ level: 'success', text: 'Copied schema documentation to clipboard.' })
                    }}
                    className="px-3 py-1.5 rounded border dh-border cursor-pointer"
                  >
                    Copy
                  </button>
                  {/* O066: Save Schema Docs to local .md / .html file */}
                  <button
                    onClick={async () => {
                      const ext = docFormat === 'html' ? 'html' : 'md'
                      const p = await window.api.files.saveText(generatedDoc, `${activeDatabase || 'schema'}_docs.${ext}`, ext)
                      if (p) pushToast({ level: 'success', text: `Saved schema docs to ${p}` })
                    }}
                    className="px-3 py-1.5 rounded bg-emerald-600 text-white cursor-pointer"
                  >
                    Save to File (O066)
                  </button>
                </>
              )}
            </div>
            {generatedDoc && (
              <pre className="p-3 rounded border dh-border dh-surface font-mono text-[11px] max-h-[420px] overflow-auto whitespace-pre-wrap">
                {generatedDoc}
              </pre>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
