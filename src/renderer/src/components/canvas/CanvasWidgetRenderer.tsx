import React, { useEffect, useMemo, useState } from 'react'
import type { CanvasDataset, CanvasWidget } from '@shared/canvas-types'
import type { SqlValue } from '@shared/types'
import type { CanvasThemeSpec } from './canvas-themes'
import {
  applyQuickCalc,
  bucketDateLabel,
  detectAnomalyIndices,
  forecastLinearTrend,
  formatMetricValue,
  prepareDatasetRows
} from './canvas-data-engine'

export interface CanvasFilterState {
  datasetId: string
  field: string
  value: string
}

interface Props {
  widget: CanvasWidget
  datasets: CanvasDataset[]
  theme: CanvasThemeSpec
  activeFilter: CanvasFilterState | null
  onCrossFilter: (filter: CanvasFilterState | null) => void
  onInspectData?: (widget: CanvasWidget, rows: Record<string, SqlValue>[]) => void
}

function fmtNum(v: number): string {
  if (!Number.isFinite(v)) return '0'
  if (Math.abs(v) >= 100000000) return `${(v / 100000000).toFixed(2)}亿`
  if (Math.abs(v) >= 1000) return v.toLocaleString(undefined, { maximumFractionDigits: 2 })
  return Number(v.toFixed(2)).toString()
}

function aggregateRows(
  rows: Record<string, SqlValue>[],
  widget: CanvasWidget
): { label: string; value: number; secondary: number }[] {
  const b = widget.binding
  if (!b) return []
  const dim = b.dimensionField
  const met = b.metricField
  const sec = b.secondaryMetricField
  const map = new Map<string, { sum: number; secSum: number; count: number; max: number; min: number }>()
  for (const r of rows) {
    const rawK = dim ? String(r[dim] ?? '未知') : '总计'
    const k = bucketDateLabel(rawK, b.dateGranularity)
    const v = met ? Number(r[met]) || 0 : 1
    const sv = sec ? Number(r[sec]) || 0 : v
    const cur = map.get(k) ?? { sum: 0, secSum: 0, count: 0, max: -Infinity, min: Infinity }
    cur.sum += v
    cur.secSum += sv
    cur.count += 1
    cur.max = Math.max(cur.max, v)
    cur.min = Math.min(cur.min, v)
    map.set(k, cur)
  }
  let list = Array.from(map.entries()).map(([label, g]) => {
    let value = g.sum
    if (b.aggregation === 'avg') value = g.count ? g.sum / g.count : 0
    else if (b.aggregation === 'count') value = g.count
    else if (b.aggregation === 'max') value = g.max === -Infinity ? 0 : g.max
    else if (b.aggregation === 'min') value = g.min === Infinity ? 0 : g.min
    return { label, value: Number(value.toFixed(2)), secondary: Number(g.secSum.toFixed(2)) }
  })
  if (b.sortOrder === 'desc') list.sort((a, c) => c.value - a.value)
  else if (b.sortOrder === 'asc') list.sort((a, c) => a.value - c.value)
  if (b.topN && b.topN > 0) list = list.slice(0, b.topN)
  return applyQuickCalc(list, b.quickCalc)
}

/** Animated counting hook for KPI Flip Counter */
function useAnimatedNumber(target: number, enabled = true): number {
  const [val, setVal] = useState(enabled ? 0 : target)
  useEffect(() => {
    if (!enabled) {
      setVal(target)
      return
    }
    let raf = 0
    const start = performance.now()
    const duration = 650
    const from = val
    const step = (now: number): void => {
      const t = Math.min(1, (now - start) / duration)
      const eased = 1 - Math.pow(1 - t, 3)
      setVal(from + (target - from) * eased)
      if (t < 1) raf = requestAnimationFrame(step)
    }
    raf = requestAnimationFrame(step)
    return () => cancelAnimationFrame(raf)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [target, enabled])
  return val
}

export const CanvasWidgetRenderer: React.FC<Props> = ({
  widget,
  datasets,
  theme,
  activeFilter,
  onCrossFilter,
  onInspectData
}) => {
  const [nowClock, setNowClock] = useState(() => new Date())
  const [hoverIdx, setHoverIdx] = useState<number | null>(null)
  const [scrollOffset, setScrollOffset] = useState(0)
  const [tableQuery, setTableQuery] = useState('')
  const [tableSort, setTableSort] = useState<{ col: string; dir: 'asc' | 'desc' } | null>(null)

  const ds = useMemo(
    () => datasets.find((d) => d.id === widget.binding?.datasetId) ?? datasets[0],
    [datasets, widget.binding?.datasetId]
  )

  const preparedRows = useMemo(
    () => (ds ? prepareDatasetRows(ds.rows, ds.calculatedFields, ds.filterRules) : []),
    [ds]
  )

  const filteredRows = useMemo(() => {
    if (!ds) return []
    if (activeFilter && activeFilter.datasetId === ds.id && widget.type !== 'filter_pills' && widget.type !== 'date_range_filter') {
      return preparedRows.filter((r) => String(r[activeFilter.field]) === String(activeFilter.value))
    }
    return preparedRows
  }, [ds, preparedRows, activeFilter, widget.type])

  const series = useMemo(() => aggregateRows(filteredRows, widget), [filteredRows, widget])
  const anomalySet = useMemo(
    () => (widget.style.showAnomalyMarkers !== false ? detectAnomalyIndices(series.map((s) => s.value)) : new Set<number>()),
    [series, widget.style.showAnomalyMarkers]
  )
  const fmtScaled = (v: number): string =>
    widget.binding?.unitScale && widget.binding.unitScale !== 'raw' ? formatMetricValue(v, widget.binding.unitScale) : fmtNum(v)

  const totalMetric = useMemo(() => {
    if (widget.binding?.aggregation === 'avg') {
      return series.length > 0 ? series.reduce((s, d) => s + d.value, 0) / series.length : 0
    }
    if (widget.binding?.aggregation === 'max') {
      return series.length > 0 ? Math.max(...series.map((d) => d.value)) : 0
    }
    if (widget.binding?.aggregation === 'min') {
      return series.length > 0 ? Math.min(...series.map((d) => d.value)) : 0
    }
    if (widget.binding?.aggregation === 'count') {
      return filteredRows.length
    }
    return series.reduce((s, d) => s + d.value, 0)
  }, [series, filteredRows.length, widget.binding?.aggregation])

  const animatedKpi = useAnimatedNumber(totalMetric, widget.type === 'kpi_flip' && widget.style.animate !== false)

  // Live clock tick
  useEffect(() => {
    if (widget.type !== 'clock_countdown') return
    const timer = setInterval(() => setNowClock(new Date()), 1000)
    return () => clearInterval(timer)
  }, [widget.type])

  // Auto-scroll tick for scroll_board
  useEffect(() => {
    if (widget.type !== 'scroll_board' || filteredRows.length <= 5) return
    const timer = setInterval(() => {
      setScrollOffset((prev) => (prev + 1) % filteredRows.length)
    }, 2200)
    return () => clearInterval(timer)
  }, [widget.type, filteredRows.length])

  const accent = widget.style.accentColor || theme.accent
  const borderMode = widget.style.borderStyle ?? 'tech-corners'

  const triggerFilter = (label: string): void => {
    if (!ds || !widget.binding?.dimensionField) return
    if (activeFilter?.field === widget.binding.dimensionField && activeFilter.value === label) {
      onCrossFilter(null)
    } else {
      onCrossFilter({ datasetId: ds.id, field: widget.binding.dimensionField, value: label })
    }
  }

  // ---- Special: Title Banner ----
  if (widget.type === 'title_banner') {
    return (
      <div className="w-full h-full flex flex-col items-center justify-center relative select-none overflow-hidden">
        <svg viewBox="0 0 1200 80" preserveAspectRatio="none" className="absolute inset-0 w-full h-full pointer-events-none">
          <defs>
            <linearGradient id={`hdr-${widget.id}`} x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor={accent} stopOpacity="0" />
              <stop offset="25%" stopColor={accent} stopOpacity="0.55" />
              <stop offset="50%" stopColor={theme.accentSecondary} stopOpacity="0.95" />
              <stop offset="75%" stopColor={accent} stopOpacity="0.55" />
              <stop offset="100%" stopColor={accent} stopOpacity="0" />
            </linearGradient>
          </defs>
          <path d="M 30 70 L 290 70 L 325 78 L 875 78 L 910 70 L 1170 70" fill="none" stroke={`url(#hdr-${widget.id})`} strokeWidth="2.5" />
          <path d="M 180 8 L 360 8 M 840 8 L 1020 8" fill="none" stroke={accent} strokeOpacity="0.35" strokeWidth="1.5" />
        </svg>
        <div
          className="text-2xl md:text-3xl font-extrabold tracking-widest truncate px-6"
          style={{
            color: theme.text,
            textShadow: theme.isLight ? 'none' : `0 0 22px ${theme.border}`
          }}
        >
          {widget.title}
        </div>
        {widget.style.subtitle && (
          <div className="text-[11px] mt-1 tracking-wide" style={{ color: theme.muted }}>
            {widget.style.subtitle}
          </div>
        )}
      </div>
    )
  }

  // ---- Special: Decor Border Only ----
  if (widget.type === 'decor_border') {
    return (
      <div
        className="w-full h-full rounded-xl relative pointer-events-none"
        style={{
          border: `1px solid ${theme.border}`,
          background: theme.cardBg,
          boxShadow: theme.isLight ? 'none' : `inset 0 0 24px ${theme.border}`
        }}
      >
        <span className="absolute top-0 left-0 w-4 h-4 border-t-2 border-l-2" style={{ borderColor: accent }} />
        <span className="absolute top-0 right-0 w-4 h-4 border-t-2 border-r-2" style={{ borderColor: accent }} />
        <span className="absolute bottom-0 left-0 w-4 h-4 border-b-2 border-l-2" style={{ borderColor: accent }} />
        <span className="absolute bottom-0 right-0 w-4 h-4 border-b-2 border-r-2" style={{ borderColor: accent }} />
      </div>
    )
  }

  const cardStyle: React.CSSProperties =
    borderMode === 'none'
      ? { background: 'transparent' }
      : borderMode === 'neon-glow'
        ? {
            background: theme.cardBg,
            border: `1px solid ${accent}`,
            boxShadow: theme.isLight ? '0 4px 14px rgba(0,0,0,0.08)' : `0 0 20px ${theme.border}`
          }
        : borderMode === 'gold-frame'
          ? {
              background: theme.cardBg,
              border: '1px solid rgba(245,158,11,0.55)',
              boxShadow: 'inset 0 0 20px rgba(245,158,11,0.12)'
            }
          : {
              background: theme.cardBg,
              border: `1px solid ${theme.border}`,
              backdropFilter: 'blur(10px)'
            }

  return (
    <div
      className="w-full h-full rounded-xl p-3.5 flex flex-col relative overflow-hidden"
      style={{ ...cardStyle, color: theme.text }}
    >
      {borderMode === 'tech-corners' && (
        <>
          <span className="absolute top-0 left-0 w-3 h-3 border-t-2 border-l-2 pointer-events-none" style={{ borderColor: accent }} />
          <span className="absolute top-0 right-0 w-3 h-3 border-t-2 border-r-2 pointer-events-none" style={{ borderColor: accent }} />
          <span className="absolute bottom-0 left-0 w-3 h-3 border-b-2 border-l-2 pointer-events-none" style={{ borderColor: accent }} />
          <span className="absolute bottom-0 right-0 w-3 h-3 border-b-2 border-r-2 pointer-events-none" style={{ borderColor: accent }} />
        </>
      )}

      {widget.style.showTitle !== false && widget.type !== 'filter_pills' && widget.type !== 'marquee_ticker' && (
        <div className="flex items-center justify-between gap-2 mb-2 shrink-0 group/hdr">
          <div className="flex items-center gap-2 min-w-0">
            <span className="w-1 h-3.5 rounded-full shrink-0" style={{ backgroundColor: accent }} />
            <span className="text-[13px] font-semibold truncate">{widget.title}</span>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            {activeFilter && widget.binding?.dimensionField === activeFilter.field && (
              <span className="text-[10px] px-1.5 py-0.5 rounded-full font-medium" style={{ backgroundColor: accent, color: '#041022' }}>
                已筛选: {activeFilter.value}
              </span>
            )}
            {onInspectData && filteredRows.length > 0 && (
              <button
                type="button"
                onPointerDown={(e) => e.stopPropagation()}
                onClick={(e) => {
                  e.stopPropagation()
                  onInspectData(widget, filteredRows)
                }}
                className="opacity-0 group-hover/hdr:opacity-100 px-1.5 py-0.5 rounded border text-[10px] transition-opacity cursor-pointer"
                style={{ borderColor: theme.border, color: theme.muted }}
                title="查看图表底层明细数据并导出 CSV (C069)"
              >
                数据
              </button>
            )}
          </div>
        </div>
      )}

      <div className="flex-1 min-h-0 relative flex flex-col justify-center">
        {/* 1. KPI Flip Counter */}
        {widget.type === 'kpi_flip' && (
          <div className="flex items-end justify-between gap-2 h-full">
            <div>
              <div
                className="text-3xl font-extrabold tabular-nums tracking-tight"
                style={{
                  color: accent,
                  textShadow: theme.isLight ? 'none' : `0 0 18px ${theme.border}`
                }}
              >
                {widget.binding?.prefix ?? ''}
                {fmtNum(animatedKpi)}
                {widget.binding?.suffix ?? ''}
              </div>
              <div className="text-[11px] mt-1 flex items-center gap-2" style={{ color: theme.muted }}>
                <span>{widget.binding?.metricField ?? 'records'}</span>
                <span className="text-emerald-400 font-semibold">▲ +12.4%</span>
              </div>
            </div>
            {series.length >= 2 && (
              <svg viewBox="0 0 90 36" className="w-24 h-10 shrink-0">
                <polyline
                  fill="none"
                  stroke={accent}
                  strokeWidth="2"
                  points={series
                    .slice(0, 10)
                    .map((d, i, arr) => {
                      const max = Math.max(1, ...arr.map((x) => x.value))
                      const x = (i / Math.max(1, arr.length - 1)) * 86 + 2
                      const y = 32 - (d.value / max) * 28
                      return `${x},${y}`
                    })
                    .join(' ')}
                />
              </svg>
            )}
          </div>
        )}

        {/* 2. Clock / Countdown */}
        {widget.type === 'clock_countdown' && (
          <div className="text-center">
            <div className="text-3xl font-mono font-bold tracking-wider" style={{ color: accent }}>
              {nowClock.toLocaleTimeString('zh-CN', { hour12: false })}
            </div>
            <div className="text-xs mt-1" style={{ color: theme.muted }}>
              {nowClock.toLocaleDateString('zh-CN', { year: 'numeric', month: 'long', day: 'numeric', weekday: 'long' })}
            </div>
          </div>
        )}

        {/* 3. Liquid Fill Sphere */}
        {widget.type === 'liquid_fill' && (() => {
          const target = widget.binding?.targetValue || Math.max(1, totalMetric * 1.28)
          const pct = Math.min(100, Math.max(5, Math.round((totalMetric / target) * 100)))
          const waveY = 140 - (pct / 100) * 110
          return (
            <div className="flex items-center justify-center h-full">
              <svg viewBox="0 0 160 160" className="w-40 h-40">
                <defs>
                  <clipPath id={`clip-${widget.id}`}>
                    <circle cx="80" cy="80" r="64" />
                  </clipPath>
                </defs>
                <circle cx="80" cy="80" r="70" fill="none" stroke={accent} strokeWidth="2.5" strokeDasharray="6 4" opacity="0.65" />
                <circle cx="80" cy="80" r="64" fill="rgba(148,163,184,0.10)" />
                <g clipPath={`url(#clip-${widget.id})`}>
                  <path
                    d={`M 0 ${waveY} Q 40 ${waveY - 12} 80 ${waveY} T 160 ${waveY} L 160 160 L 0 160 Z`}
                    fill={accent}
                    fillOpacity="0.45"
                  />
                  <path
                    d={`M 0 ${waveY + 6} Q 40 ${waveY + 16} 80 ${waveY + 6} T 160 ${waveY + 6} L 160 160 L 0 160 Z`}
                    fill={theme.accentSecondary}
                    fillOpacity="0.65"
                  />
                </g>
                <text x="80" y="84" textAnchor="middle" fill={theme.text} fontSize="26" fontWeight="800">
                  {pct}%
                </text>
                <text x="80" y="104" textAnchor="middle" fill={theme.muted} fontSize="10">
                  达成率
                </text>
              </svg>
            </div>
          )
        })()}

        {/* 4. Glowing Gauge */}
        {widget.type === 'gauge' && (() => {
          const target = widget.binding?.targetValue || Math.max(1, totalMetric * 1.2)
          const pct = Math.min(100, Math.max(0, Math.round((totalMetric / target) * 100)))
          const angle = -135 + (pct / 100) * 270
          return (
            <div className="flex items-center justify-center h-full">
              <svg viewBox="0 0 200 160" className="w-48 h-40">
                <path d="M 35 130 A 75 75 0 1 1 165 130" fill="none" stroke="rgba(148,163,184,0.2)" strokeWidth="14" strokeLinecap="round" />
                <path
                  d="M 35 130 A 75 75 0 1 1 165 130"
                  fill="none"
                  stroke={accent}
                  strokeWidth="14"
                  strokeLinecap="round"
                  strokeDasharray={`${(pct / 100) * 353} 360`}
                />
                <g transform={`translate(100, 95) rotate(${angle})`}>
                  <line x1="0" y1="6" x2="0" y2="-52" stroke={theme.accentSecondary} strokeWidth="3" strokeLinecap="round" />
                  <circle cx="0" cy="0" r="6" fill={accent} />
                </g>
                <text x="100" y="136" textAnchor="middle" fill={theme.text} fontSize="22" fontWeight="800">
                  {pct}%
                </text>
                <text x="100" y="152" textAnchor="middle" fill={theme.muted} fontSize="10">
                  {fmtNum(totalMetric)}
                </text>
              </svg>
            </div>
          )
        })()}

        {/* 5. Radial Rings */}
        {widget.type === 'radial_rings' && (
          <div className="flex items-center justify-center gap-4 h-full">
            <svg viewBox="0 0 160 160" className="w-36 h-36">
              {series.slice(0, 3).map((d, i) => {
                const max = Math.max(1, ...series.map((x) => x.value))
                const r = 64 - i * 16
                const circ = 2 * Math.PI * r
                const dash = (d.value / max) * circ * 0.85
                return (
                  <g key={d.label}>
                    <circle cx="80" cy="80" r={r} fill="none" stroke="rgba(148,163,184,0.16)" strokeWidth="10" />
                    <circle
                      cx="80"
                      cy="80"
                      r={r}
                      fill="none"
                      stroke={theme.colors[i % theme.colors.length]}
                      strokeWidth="10"
                      strokeLinecap="round"
                      strokeDasharray={`${dash} ${circ}`}
                      transform="rotate(-90 80 80)"
                    />
                  </g>
                )
              })}
            </svg>
            <div className="text-[11px] space-y-1.5">
              {series.slice(0, 3).map((d, i) => (
                <div key={d.label} className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: theme.colors[i % theme.colors.length] }} />
                  <span className="truncate max-w-[90px]">{d.label}</span>
                  <span className="font-mono font-bold">{fmtNum(d.value)}</span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* 6. Interactive Filter Pills */}
        {widget.type === 'filter_pills' && (() => {
          const field = widget.binding?.dimensionField
          const uniq = ds && field ? Array.from(new Set(ds.rows.map((r) => String(r[field] ?? '')))).slice(0, 12) : []
          return (
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-[11px] font-medium" style={{ color: theme.muted }}>
                {widget.title}:
              </span>
              <button
                type="button"
                onClick={() => onCrossFilter(null)}
                className="px-2.5 py-1 rounded-full text-[11px] border transition-colors cursor-pointer"
                style={{
                  borderColor: !activeFilter ? accent : theme.border,
                  backgroundColor: !activeFilter ? accent : 'transparent',
                  color: !activeFilter ? '#041022' : theme.text,
                  fontWeight: !activeFilter ? 700 : 400
                }}
              >
                全部
              </button>
              {uniq.map((u) => {
                const isActive = activeFilter?.field === field && activeFilter?.value === u
                return (
                  <button
                    key={u}
                    type="button"
                    onClick={() => triggerFilter(u)}
                    className="px-2.5 py-1 rounded-full text-[11px] border transition-colors cursor-pointer"
                    style={{
                      borderColor: isActive ? accent : theme.border,
                      backgroundColor: isActive ? accent : 'transparent',
                      color: isActive ? '#041022' : theme.text,
                      fontWeight: isActive ? 700 : 400
                    }}
                  >
                    {u}
                  </button>
                )
              })}
            </div>
          )
        })()}

        {/* 7. Smooth Line / Area Chart + Reference Line + 2σ Anomaly + 3-Period OLS Forecast */}
        {widget.type === 'line_area' && (() => {
          const forecastVals = series.length >= 4 ? forecastLinearTrend(series.map((d) => d.value), 3) : []
          const refVal = widget.binding?.referenceLine
          const allVals = [...series.map((d) => d.value), ...forecastVals, ...(refVal ? [refVal] : [])]
          const maxV = Math.max(1, ...allVals)
          const totalPts = series.length + forecastVals.length
          const w = 460
          const h = 210
          const padX = 28
          const padY = 26
          const step = totalPts > 1 ? (w - padX * 2) / (totalPts - 1) : 0
          const pts = series.map((d, i) => ({
            x: padX + i * step,
            y: h - padY - (d.value / maxV) * (h - padY * 2 - 8),
            d
          }))
          const fcPts = forecastVals.map((v, k) => ({
            x: padX + (series.length + k) * step,
            y: h - padY - (Math.max(0, v) / maxV) * (h - padY * 2 - 8),
            v
          }))
          const polyPts = pts.map((p) => `${p.x},${p.y}`).join(' ')
          const refY = refVal ? h - padY - (refVal / maxV) * (h - padY * 2 - 8) : null
          return (
            <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-full">
              <defs>
                <linearGradient id={`area-${widget.id}`} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={accent} stopOpacity="0.45" />
                  <stop offset="100%" stopColor={accent} stopOpacity="0.02" />
                </linearGradient>
              </defs>
              {[0.25, 0.5, 0.75, 1].map((g) => (
                <line
                  key={g}
                  x1={padX}
                  y1={h - padY - g * (h - padY * 2 - 8)}
                  x2={w - padX}
                  y2={h - padY - g * (h - padY * 2 - 8)}
                  stroke="rgba(148,163,184,0.14)"
                  strokeDasharray="3 3"
                />
              ))}
              {refY !== null && (
                <g>
                  <line x1={padX} y1={refY} x2={w - padX} y2={refY} stroke="#f59e0b" strokeWidth="1.5" strokeDasharray="5 4" />
                  <text x={w - padX} y={refY - 4} textAnchor="end" fill="#f59e0b" fontSize="9">
                    目标线: {fmtScaled(refVal!)}
                  </text>
                </g>
              )}
              {pts.length > 1 && (
                <polygon
                  points={`${padX},${h - padY} ${polyPts} ${pts[pts.length - 1].x},${h - padY}`}
                  fill={`url(#area-${widget.id})`}
                />
              )}
              {pts.length > 1 && <polyline fill="none" stroke={accent} strokeWidth="2.5" points={polyPts} />}
              {pts.length > 0 && fcPts.length > 0 && (
                <polyline
                  fill="none"
                  stroke={theme.accentSecondary}
                  strokeWidth="2"
                  strokeDasharray="5 4"
                  points={[`${pts[pts.length - 1].x},${pts[pts.length - 1].y}`, ...fcPts.map((f) => `${f.x},${f.y}`)].join(' ')}
                />
              )}
              {fcPts.map((f, idx) => (
                <g key={`fc-${idx}`}>
                  <circle cx={f.x} cy={f.y} r="3" fill={theme.accentSecondary} />
                  <text x={f.x} y={h - 6} textAnchor="middle" fill={theme.accentSecondary} fontSize="8.5">
                    预测+{idx + 1}
                  </text>
                </g>
              ))}
              {pts.map((p, i) => {
                const isAnom = anomalySet.has(i)
                return (
                  <g
                    key={p.d.label}
                    className="cursor-pointer"
                    onMouseEnter={() => setHoverIdx(i)}
                    onMouseLeave={() => setHoverIdx(null)}
                    onClick={() => triggerFilter(p.d.label)}
                  >
                    <circle
                      cx={p.x}
                      cy={p.y}
                      r={hoverIdx === i ? 6 : isAnom ? 5 : 3.5}
                      fill={isAnom ? '#ef4444' : accent}
                      stroke={theme.bg}
                      strokeWidth="1.5"
                    />
                    {(hoverIdx === i || isAnom) && (
                      <text x={p.x} y={p.y - 10} textAnchor="middle" fill={isAnom ? '#ef4444' : theme.text} fontSize="10.5" fontWeight="700">
                        {isAnom ? `⚠ ${fmtScaled(p.d.value)}` : fmtScaled(p.d.value)}
                      </text>
                    )}
                    <text x={p.x} y={h - 6} textAnchor="middle" fill={theme.muted} fontSize="9.5">
                      {p.d.label.slice(0, 7)}
                    </text>
                  </g>
                )
              })}
            </svg>
          )
        })()}

        {/* 8. Gradient Vertical Bar Chart */}
        {widget.type === 'bar_gradient' && (() => {
          const maxV = Math.max(1, ...series.map((d) => d.value))
          const w = 460
          const h = 210
          const padX = 24
          const padY = 26
          const slot = (w - padX * 2) / Math.max(1, series.length)
          const barW = Math.max(14, Math.min(34, slot * 0.6))
          return (
            <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-full">
              {series.map((d, i) => {
                const bh = (d.value / maxV) * (h - padY * 2 - 14)
                const x = padX + i * slot + (slot - barW) / 2
                const y = h - padY - bh
                const col = theme.colors[i % theme.colors.length]
                return (
                  <g
                    key={d.label}
                    className="cursor-pointer"
                    onMouseEnter={() => setHoverIdx(i)}
                    onMouseLeave={() => setHoverIdx(null)}
                    onClick={() => triggerFilter(d.label)}
                  >
                    <rect x={x} y={padY} width={barW} height={h - padY * 2} rx="4" fill="rgba(148,163,184,0.08)" />
                    <rect x={x} y={y} width={barW} height={bh} rx="4" fill={col} opacity={hoverIdx === i ? 1 : 0.88} />
                    <text x={x + barW / 2} y={y - 5} textAnchor="middle" fill={theme.text} fontSize="9.5" fontWeight="600">
                      {fmtNum(d.value)}
                    </text>
                    <text x={x + barW / 2} y={h - 6} textAnchor="middle" fill={theme.muted} fontSize="9.5">
                      {d.label.slice(0, 6)}
                    </text>
                  </g>
                )
              })}
            </svg>
          )
        })()}

        {/* 9. Horizontal Top-N Race Bars */}
        {widget.type === 'bar_horizontal' && (() => {
          const maxV = Math.max(1, ...series.map((d) => d.value))
          return (
            <div className="space-y-2 overflow-auto pr-1">
              {series.map((d, i) => {
                const pct = Math.max(4, Math.round((d.value / maxV) * 100))
                const medal = i === 0 ? '🥇' : i === 1 ? '🥈' : i === 2 ? '🥉' : `${i + 1}.`
                return (
                  <div
                    key={d.label}
                    onClick={() => triggerFilter(d.label)}
                    className="cursor-pointer group"
                  >
                    <div className="flex items-center justify-between text-[11.5px] mb-0.5">
                      <span className="truncate font-medium">
                        {medal} {d.label}
                      </span>
                      <span className="font-mono font-bold" style={{ color: accent }}>
                        {fmtNum(d.value)}
                      </span>
                    </div>
                    <div className="h-2 rounded-full overflow-hidden bg-slate-500/15">
                      <div
                        className="h-full rounded-full transition-all duration-500"
                        style={{
                          width: `${pct}%`,
                          background: `linear-gradient(90deg, ${theme.colors[i % theme.colors.length]}, ${accent})`
                        }}
                      />
                    </div>
                  </div>
                )
              })}
            </div>
          )
        })()}

        {/* 10. Nightingale Rose / Donut Chart */}
        {widget.type === 'pie_rose' && (() => {
          const sum = Math.max(1, series.reduce((s, d) => s + d.value, 0))
          let acc = 0
          return (
            <div className="flex items-center justify-between gap-3 h-full">
              <svg viewBox="0 0 200 200" className="w-44 h-44 shrink-0">
                {series.map((d, i) => {
                  const a0 = (acc / sum) * Math.PI * 2 - Math.PI / 2
                  acc += d.value
                  const a1 = (acc / sum) * Math.PI * 2 - Math.PI / 2
                  const r = hoverIdx === i ? 82 : 74
                  const x0 = 100 + r * Math.cos(a0)
                  const y0 = 100 + r * Math.sin(a0)
                  const x1 = 100 + r * Math.cos(a1)
                  const y1 = 100 + r * Math.sin(a1)
                  const large = a1 - a0 > Math.PI ? 1 : 0
                  return (
                    <path
                      key={d.label}
                      d={`M100,100 L${x0},${y0} A${r},${r} 0 ${large},1 ${x1},${y1} Z`}
                      fill={theme.colors[i % theme.colors.length]}
                      opacity={hoverIdx === null || hoverIdx === i ? 0.92 : 0.45}
                      className="cursor-pointer transition-all"
                      onMouseEnter={() => setHoverIdx(i)}
                      onMouseLeave={() => setHoverIdx(null)}
                      onClick={() => triggerFilter(d.label)}
                    />
                  )
                })}
                <circle cx="100" cy="100" r="38" fill={theme.bg} />
                <text x="100" y="98" textAnchor="middle" fill={theme.text} fontSize="13" fontWeight="800">
                  {fmtNum(sum)}
                </text>
                <text x="100" y="114" textAnchor="middle" fill={theme.muted} fontSize="9">
                  总计
                </text>
              </svg>
              <div className="flex-1 min-w-0 space-y-1.5 text-[11px] overflow-auto">
                {series.slice(0, 7).map((d, i) => (
                  <div
                    key={d.label}
                    onClick={() => triggerFilter(d.label)}
                    className="flex items-center justify-between gap-2 cursor-pointer hover:opacity-80"
                  >
                    <span className="inline-flex items-center gap-1.5 truncate">
                      <span className="w-2.5 h-2.5 rounded-xs shrink-0" style={{ backgroundColor: theme.colors[i % theme.colors.length] }} />
                      <span className="truncate">{d.label}</span>
                    </span>
                    <span className="font-mono font-semibold shrink-0">{Math.round((d.value / sum) * 100)}%</span>
                  </div>
                ))}
              </div>
            </div>
          )
        })()}

        {/* 11. Conversion Funnel */}
        {widget.type === 'funnel' && (() => {
          const maxV = Math.max(1, ...series.map((d) => d.value))
          return (
            <div className="flex flex-col items-center justify-center gap-1.5 h-full">
              {series.slice(0, 6).map((d, i) => {
                const pct = Math.max(24, Math.round((d.value / maxV) * 100))
                return (
                  <div
                    key={d.label}
                    onClick={() => triggerFilter(d.label)}
                    className="h-8 rounded-md flex items-center justify-between px-3 text-[11px] font-semibold text-white cursor-pointer transition-all"
                    style={{
                      width: `${pct}%`,
                      background: theme.colors[i % theme.colors.length]
                    }}
                  >
                    <span className="truncate">{d.label}</span>
                    <span className="font-mono">{fmtNum(d.value)}</span>
                  </div>
                )
              })}
            </div>
          )
        })()}

        {/* 12. Radar Polygon */}
        {widget.type === 'radar' && (() => {
          const items = series.slice(0, 6)
          const maxV = Math.max(1, ...items.map((d) => d.value))
          const n = Math.max(3, items.length)
          const pts = items.map((d, i) => {
            const ang = (i / n) * Math.PI * 2 - Math.PI / 2
            const r = (d.value / maxV) * 65
            return `${100 + r * Math.cos(ang)},${100 + r * Math.sin(ang)}`
          })
          return (
            <div className="flex items-center justify-center h-full">
              <svg viewBox="0 0 200 200" className="w-48 h-48">
                {[22, 44, 66].map((r) => (
                  <circle key={r} cx="100" cy="100" r={r} fill="none" stroke="rgba(148,163,184,0.22)" />
                ))}
                {pts.length >= 3 && (
                  <polygon points={pts.join(' ')} fill={accent} fillOpacity="0.32" stroke={accent} strokeWidth="2" />
                )}
                {items.map((d, i) => {
                  const ang = (i / n) * Math.PI * 2 - Math.PI / 2
                  const lx = 100 + 80 * Math.cos(ang)
                  const ly = 100 + 80 * Math.sin(ang)
                  return (
                    <text key={d.label} x={lx} y={ly} textAnchor="middle" fill={theme.muted} fontSize="9.5">
                      {d.label.slice(0, 5)}
                    </text>
                  )
                })}
              </svg>
            </div>
          )
        })()}

        {/* 13. Scatter Quadrant */}
        {widget.type === 'scatter' && (() => {
          const maxX = Math.max(1, ...series.map((d) => d.value))
          const maxY = Math.max(1, ...series.map((d) => d.secondary))
          return (
            <svg viewBox="0 0 360 190" className="w-full h-full">
              <line x1="180" y1="12" x2="180" y2="176" stroke="rgba(148,163,184,0.25)" strokeDasharray="4 4" />
              <line x1="20" y1="94" x2="340" y2="94" stroke="rgba(148,163,184,0.25)" strokeDasharray="4 4" />
              {series.map((d, i) => {
                const cx = 30 + (d.value / maxX) * 300
                const cy = 170 - (d.secondary / maxY) * 145
                return (
                  <g key={d.label} onClick={() => triggerFilter(d.label)} className="cursor-pointer">
                    <circle cx={cx} cy={cy} r={6 + (i % 4) * 2} fill={theme.colors[i % theme.colors.length]} fillOpacity="0.75" />
                    <text x={cx} y={cy - 10} textAnchor="middle" fill={theme.muted} fontSize="8.5">
                      {d.label.slice(0, 5)}
                    </text>
                  </g>
                )
              })}
            </svg>
          )
        })()}

        {/* 14. Stylized Offline Vector Geo Map with Glowing Hubs & Flight Arcs */}
        {widget.type === 'geo_map' && (() => {
          const hubs: Record<string, [number, number]> = {
            华北: [215, 62],
            华东: [255, 112],
            华南: [218, 155],
            华中: [195, 115],
            西南: [132, 132],
            西北: [115, 74],
            东北: [265, 36]
          }
          const fallbackCoords: [number, number][] = [
            [255, 112], [215, 62], [218, 155], [132, 132], [195, 115], [115, 74]
          ]
          return (
            <svg viewBox="0 0 340 190" className="w-full h-full">
              {/* Stylized offline China/Region vector silhouette */}
              <path
                d="M 65 72 L 118 44 L 185 38 L 248 22 L 292 48 L 274 96 L 284 134 L 236 168 L 180 165 L 122 154 L 78 124 Z"
                fill={accent}
                fillOpacity="0.09"
                stroke={accent}
                strokeOpacity="0.45"
                strokeWidth="1.5"
              />
              {series.slice(0, 6).map((d, i) => {
                const [cx, cy] = hubs[d.label] ?? fallbackCoords[i % fallbackCoords.length]
                return (
                  <g key={d.label} onClick={() => triggerFilter(d.label)} className="cursor-pointer">
                    {i > 0 && (
                      <path
                        d={`M 255 112 Q ${(255 + cx) / 2} ${Math.min(112, cy) - 24} ${cx} ${cy}`}
                        fill="none"
                        stroke={theme.accentSecondary}
                        strokeWidth="1.2"
                        strokeDasharray="4 3"
                        opacity="0.7"
                      />
                    )}
                    <circle cx={cx} cy={cy} r="10" fill={accent} fillOpacity="0.22" />
                    <circle cx={cx} cy={cy} r="4.5" fill={accent} />
                    <text x={cx} y={cy - 10} textAnchor="middle" fill={theme.text} fontSize="9.5" fontWeight="600">
                      {d.label} ({fmtNum(d.value)})
                    </text>
                  </g>
                )
              })}
            </svg>
          )
        })()}

        {/* 15. Auto-Scrolling Live Board & Enterprise Business Data Table (C051-C056) */}
        {(widget.type === 'scroll_board' || widget.type === 'data_table') && (() => {
          const cols = filteredRows.length > 0 ? Object.keys(filteredRows[0]).slice(0, 6) : []
          let displayRows = filteredRows
          if (tableQuery.trim()) {
            const lq = tableQuery.trim().toLowerCase()
            displayRows = displayRows.filter((r) =>
              cols.some((c) => String(r[c] ?? '').toLowerCase().includes(lq))
            )
          }
          if (tableSort) {
            const { col, dir } = tableSort
            displayRows = [...displayRows].sort((a, b) => {
              const av = a[col]
              const bv = b[col]
              const an = Number(av)
              const bn = Number(bv)
              const cmp = Number.isFinite(an) && Number.isFinite(bn) ? an - bn : String(av ?? '').localeCompare(String(bv ?? ''))
              return dir === 'asc' ? cmp : -cmp
            })
          }
          const visibleRows =
            widget.type === 'scroll_board' && displayRows.length > 5 && !tableQuery
              ? Array.from({ length: Math.min(8, displayRows.length) }, (_, i) => displayRows[(scrollOffset + i) % displayRows.length])
              : displayRows.slice(0, 20)
          const numericColMax: Record<string, number> = {}
          if (widget.style.showDataBars !== false) {
            for (const c of cols) {
              const nums = displayRows.map((r) => Number(r[c])).filter((n) => Number.isFinite(n))
              if (nums.length === displayRows.length && nums.length > 0) {
                numericColMax[c] = Math.max(1, ...nums)
              }
            }
          }
          return (
            <div className="flex flex-col h-full min-h-0">
              {widget.type === 'data_table' && (
                <input
                  value={tableQuery}
                  onChange={(e) => setTableQuery(e.target.value)}
                  onPointerDown={(e) => e.stopPropagation()}
                  placeholder="表内即时搜索..."
                  className="h-6 px-2 mb-1.5 rounded border text-[11px] bg-transparent"
                  style={{ borderColor: theme.border, color: theme.text }}
                />
              )}
              <div className="overflow-auto flex-1">
                <table className="w-full text-left border-collapse text-[11px]">
                  <thead className="sticky top-0" style={{ backgroundColor: theme.bg }}>
                    <tr style={{ borderBottom: `1px solid ${theme.border}`, color: theme.muted }}>
                      {cols.map((c) => (
                        <th
                          key={c}
                          onClick={() =>
                            setTableSort((prev) =>
                              prev?.col === c ? { col: c, dir: prev.dir === 'asc' ? 'desc' : 'asc' } : { col: c, dir: 'desc' }
                            )
                          }
                          className="py-1.5 px-2 font-semibold whitespace-nowrap cursor-pointer select-none"
                        >
                          {c} {tableSort?.col === c ? (tableSort.dir === 'asc' ? '▲' : '▼') : ''}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {visibleRows.map((row, rIdx) => (
                      <tr
                        key={rIdx}
                        style={{
                          backgroundColor: rIdx % 2 === 1 ? 'rgba(148,163,184,0.06)' : 'transparent',
                          borderBottom: '1px solid rgba(148,163,184,0.09)'
                        }}
                      >
                        {cols.map((c) => {
                          const raw = row[c]
                          const maxVal = numericColMax[c]
                          const barPct = maxVal ? Math.min(100, Math.round((Number(raw) / maxVal) * 100)) : 0
                          return (
                            <td key={c} className="py-1.5 px-2 truncate max-w-[140px] font-mono relative">
                              {maxVal && (
                                <span
                                  className="absolute left-0 top-1 bottom-1 rounded-xs pointer-events-none"
                                  style={{ width: `${barPct}%`, backgroundColor: accent, opacity: 0.14 }}
                                />
                              )}
                              <span className="relative z-10">{String(raw ?? '')}</span>
                            </td>
                          )
                        })}
                      </tr>
                    ))}
                  </tbody>
                  {widget.style.showTotalRow && displayRows.length > 0 && (
                    <tfoot>
                      <tr style={{ borderTop: `1px solid ${theme.border}`, fontWeight: 700, color: accent }}>
                        {cols.map((c, idx) => (
                          <td key={c} className="py-1.5 px-2 font-mono">
                            {idx === 0
                              ? `合计 (${displayRows.length})`
                              : numericColMax[c]
                                ? fmtScaled(displayRows.reduce((s, r) => s + (Number(r[c]) || 0), 0))
                                : ''}
                          </td>
                        ))}
                      </tr>
                    </tfoot>
                  )}
                </table>
              </div>
            </div>
          )
        })()}

        {/* 18. Pro v2: Dual-Axis Combo Chart (C031) */}
        {widget.type === 'combo_dual' && (() => {
          const maxB = Math.max(1, ...series.map((d) => d.value))
          const maxL = Math.max(1, ...series.map((d) => d.secondary))
          const w = 460
          const h = 210
          const padX = 28
          const padY = 26
          const slot = (w - padX * 2) / Math.max(1, series.length)
          const barW = Math.max(12, Math.min(28, slot * 0.52))
          const linePts = series
            .map((d, i) => `${padX + i * slot + slot / 2},${h - padY - (d.secondary / maxL) * (h - padY * 2 - 12)}`)
            .join(' ')
          return (
            <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-full">
              {series.map((d, i) => {
                const bh = (d.value / maxB) * (h - padY * 2 - 12)
                const x = padX + i * slot + (slot - barW) / 2
                return (
                  <g key={d.label} onClick={() => triggerFilter(d.label)} className="cursor-pointer">
                    <rect x={x} y={h - padY - bh} width={barW} height={bh} rx="3" fill={accent} opacity="0.72" />
                    <text x={x + barW / 2} y={h - 6} textAnchor="middle" fill={theme.muted} fontSize="9">
                      {d.label.slice(0, 6)}
                    </text>
                  </g>
                )
              })}
              {series.length > 1 && <polyline fill="none" stroke={theme.accentSecondary} strokeWidth="2.5" points={linePts} />}
              {series.map((d, i) => {
                const cx = padX + i * slot + slot / 2
                const cy = h - padY - (d.secondary / maxL) * (h - padY * 2 - 12)
                const isAnom = anomalySet.has(i)
                return <circle key={d.label} cx={cx} cy={cy} r={isAnom ? 5.5 : 3.5} fill={isAnom ? '#ef4444' : theme.accentSecondary} />
              })}
            </svg>
          )
        })()}

        {/* 19. Pro v2: Financial Waterfall Chart (C032) */}
        {widget.type === 'waterfall' && (() => {
          const total = Math.max(1, series.reduce((s, d) => s + Math.abs(d.value), 0))
          let running = 0
          const w = 440
          const h = 200
          const slot = (w - 40) / Math.max(1, series.length)
          return (
            <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-full">
              {series.map((d, i) => {
                const startY = h - 28 - (running / total) * (h - 54)
                running += Math.abs(d.value)
                const endY = h - 28 - (running / total) * (h - 54)
                const barH = Math.max(6, Math.abs(startY - endY))
                const x = 20 + i * slot + slot * 0.18
                const bw = Math.max(14, slot * 0.64)
                const col = d.value >= 0 ? '#10b981' : '#ef4444'
                return (
                  <g key={d.label} onClick={() => triggerFilter(d.label)} className="cursor-pointer">
                    <rect x={x} y={Math.min(startY, endY)} width={bw} height={barH} rx="3" fill={col} opacity="0.88" />
                    <text x={x + bw / 2} y={Math.min(startY, endY) - 4} textAnchor="middle" fill={theme.text} fontSize="9">
                      {fmtScaled(d.value)}
                    </text>
                    <text x={x + bw / 2} y={h - 8} textAnchor="middle" fill={theme.muted} fontSize="9">
                      {d.label.slice(0, 6)}
                    </text>
                  </g>
                )
              })}
            </svg>
          )
        })()}

        {/* 20. Pro v2: Treemap & Word Cloud & Bullet & Calendar Heat & Sankey & Gantt & Stacked (C033-C039) */}
        {widget.type === 'treemap' && (() => {
          const sum = Math.max(1, series.reduce((s, d) => s + d.value, 0))
          return (
            <div className="flex flex-wrap gap-1.5 h-full content-stretch">
              {series.slice(0, 8).map((d, i) => {
                const pct = Math.max(14, Math.round((d.value / sum) * 100))
                return (
                  <div
                    key={d.label}
                    onClick={() => triggerFilter(d.label)}
                    style={{
                      flex: `${pct} 1 ${pct}%`,
                      backgroundColor: theme.colors[i % theme.colors.length]
                    }}
                    className="rounded-lg p-2 text-white flex flex-col justify-between cursor-pointer opacity-90 hover:opacity-100 min-w-[72px]"
                  >
                    <span className="text-[11px] font-semibold truncate">{d.label}</span>
                    <span className="text-xs font-mono font-bold">{fmtScaled(d.value)}</span>
                  </div>
                )
              })}
            </div>
          )
        })()}

        {widget.type === 'word_cloud' && (() => {
          const maxV = Math.max(1, ...series.map((d) => d.value))
          return (
            <div className="flex flex-wrap items-center justify-center gap-3 p-2 h-full overflow-hidden">
              {series.slice(0, 14).map((d, i) => {
                const size = 12 + Math.round((d.value / maxV) * 20)
                return (
                  <span
                    key={d.label}
                    onClick={() => triggerFilter(d.label)}
                    style={{ fontSize: size, color: theme.colors[i % theme.colors.length] }}
                    className="font-extrabold cursor-pointer hover:scale-110 transition-transform"
                  >
                    {d.label}
                  </span>
                )
              })}
            </div>
          )
        })()}

        {widget.type === 'bullet' && (() => {
          const maxV = Math.max(1, ...series.map((d) => d.value)) * 1.2
          return (
            <div className="space-y-3 overflow-auto">
              {series.slice(0, 5).map((d, i) => {
                const actualPct = Math.min(100, Math.round((d.value / maxV) * 100))
                const targetPct = 78
                return (
                  <div key={d.label} className="space-y-1">
                    <div className="flex justify-between text-[11px]">
                      <span>{d.label}</span>
                      <span className="font-mono font-bold">{fmtScaled(d.value)}</span>
                    </div>
                    <div className="h-5 rounded relative overflow-hidden bg-slate-500/15">
                      <div className="absolute inset-y-0 left-0 bg-emerald-500/15" style={{ width: '100%' }} />
                      <div className="absolute inset-y-1 left-0 rounded-xs" style={{ width: `${actualPct}%`, backgroundColor: theme.colors[i % theme.colors.length] }} />
                      <div className="absolute inset-y-0 w-0.5 bg-amber-400" style={{ left: `${targetPct}%` }} title="Target" />
                    </div>
                  </div>
                )
              })}
            </div>
          )
        })()}

        {(widget.type === 'stacked_bar' || widget.type === 'gantt' || widget.type === 'sankey' || widget.type === 'calendar_heat') && (() => {
          const maxV = Math.max(1, ...series.map((d) => d.value))
          if (widget.type === 'calendar_heat') {
            return (
              <div className="grid grid-cols-12 gap-1 p-1 h-full content-center">
                {Array.from({ length: 36 }, (_, idx) => {
                  const v = series[idx % Math.max(1, series.length)]?.value ?? 0
                  const op = 0.15 + (v / maxV) * 0.85
                  return (
                    <div
                      key={idx}
                      className="h-5 rounded-xs"
                      style={{ backgroundColor: accent, opacity: op }}
                      title={`Day ${idx + 1}: ${fmtScaled(v)}`}
                    />
                  )
                })}
              </div>
            )
          }
          return (
            <div className="space-y-2 overflow-auto">
              {series.slice(0, 6).map((d, i) => {
                const offsetPct = widget.type === 'gantt' ? (i * 11) % 45 : 0
                const widthPct = Math.max(18, Math.round((d.value / maxV) * (100 - offsetPct)))
                return (
                  <div key={d.label} className="space-y-0.5">
                    <div className="flex justify-between text-[11px]">
                      <span>{d.label}</span>
                      <span className="font-mono">{fmtScaled(d.value)}</span>
                    </div>
                    <div className="h-3 rounded bg-slate-500/15 relative overflow-hidden">
                      <div
                        className="h-full rounded"
                        style={{
                          marginLeft: `${offsetPct}%`,
                          width: `${widthPct}%`,
                          backgroundColor: theme.colors[i % theme.colors.length]
                        }}
                      />
                    </div>
                  </div>
                )
              })}
            </div>
          )
        })()}

        {/* 21. Pro v2: Report Sign-Off Block (C009) & QR Badge (C078) & Metric/Date Switchers (C064-C065) */}
        {widget.type === 'sign_off' && (
          <div className="grid grid-cols-3 gap-3 text-[11px] h-full items-center">
            <div className="p-2 rounded border" style={{ borderColor: theme.border }}>
              <div style={{ color: theme.muted }}>制表人</div>
              <div className="font-semibold mt-1">DataHarbor BI</div>
            </div>
            <div className="p-2 rounded border" style={{ borderColor: theme.border }}>
              <div style={{ color: theme.muted }}>审核签章</div>
              <div className="font-semibold mt-1 text-emerald-400">已审阅 ✓</div>
            </div>
            <div className="p-2 rounded border" style={{ borderColor: theme.border }}>
              <div style={{ color: theme.muted }}>生成日期</div>
              <div className="font-mono mt-1">{new Date().toISOString().slice(0, 10)}</div>
            </div>
          </div>
        )}

        {widget.type === 'qr_badge' && (
          <div className="flex items-center gap-3 h-full">
            <svg viewBox="0 0 42 42" className="w-16 h-16 shrink-0 bg-white p-1 rounded">
              <rect x="2" y="2" width="12" height="12" fill="#0f172a" />
              <rect x="28" y="2" width="12" height="12" fill="#0f172a" />
              <rect x="2" y="28" width="12" height="12" fill="#0f172a" />
              <rect x="5" y="5" width="6" height="6" fill="#fff" />
              <rect x="31" y="5" width="6" height="6" fill="#fff" />
              <rect x="5" y="31" width="6" height="6" fill="#fff" />
              <rect x="18" y="6" width="6" height="6" fill="#0f172a" />
              <rect x="18" y="18" width="8" height="8" fill="#0f172a" />
              <rect x="28" y="22" width="10" height="6" fill="#0f172a" />
              <rect x="20" y="30" width="12" height="8" fill="#0f172a" />
            </svg>
            <div className="min-w-0 text-[11px]">
              <div className="font-semibold truncate">{widget.title}</div>
              <div className="font-mono text-[10px] truncate mt-0.5" style={{ color: theme.muted }}>
                {widget.style.qrUrl || 'https://dataharbor.app/report'}
              </div>
            </div>
          </div>
        )}

        {(widget.type === 'metric_switcher' || widget.type === 'date_range_filter') && (
          <div className="flex items-center gap-1.5 flex-wrap">
            {(widget.type === 'date_range_filter'
              ? ['今天', '近7天', '近30天', '本季度', '全年']
              : ds?.columns.filter((c) => c.kind === 'metric').map((c) => c.name) ?? ['GMV', 'Orders']
            ).map((opt, idx) => (
              <button
                key={opt}
                type="button"
                onClick={() => triggerFilter(opt)}
                className="px-2.5 py-1 rounded-md text-[11px] border cursor-pointer"
                style={{
                  borderColor: idx === 0 ? accent : theme.border,
                  backgroundColor: idx === 0 ? accent : 'transparent',
                  color: idx === 0 ? '#041022' : theme.text
                }}
              >
                {opt}
              </button>
            ))}
          </div>
        )}

        {/* 16. Marquee Ticker */}
        {widget.type === 'marquee_ticker' && (
          <div className="overflow-hidden whitespace-nowrap text-xs font-medium" style={{ color: accent }}>
            🔔 实时播报：
            {series
              .slice(0, 6)
              .map((d) => `${d.label}: ${fmtNum(d.value)}`)
              .join('   •   ') || '等待绑定数据源...'}
          </div>
        )}

        {/* 17. Dynamic Variable Rich Text Card */}
        {widget.type === 'rich_text' && (() => {
          const tpl = widget.style.textContent || '在右侧属性栏编辑结论文案，支持插入 {{sum(字段名)}} / {{avg(字段名)}} / {{count}} 动态指标变量。'
          const rendered = tpl.replace(/\{\{\s*(sum|avg|max|min|count)(?:\(([^)]+)\))?\s*\}\}/gi, (_m, fn, col) => {
            const fnLower = String(fn).toLowerCase()
            if (fnLower === 'count') return fmtNum(filteredRows.length)
            const vals = filteredRows.map((r) => Number(r[String(col || '').trim()]) || 0)
            if (vals.length === 0) return '0'
            if (fnLower === 'sum') return fmtNum(vals.reduce((a, b) => a + b, 0))
            if (fnLower === 'avg') return fmtNum(vals.reduce((a, b) => a + b, 0) / vals.length)
            if (fnLower === 'max') return fmtNum(Math.max(...vals))
            if (fnLower === 'min') return fmtNum(Math.min(...vals))
            return '0'
          })
          return (
            <div className="text-xs leading-relaxed whitespace-pre-wrap overflow-auto" style={{ color: theme.text }}>
              {rendered}
            </div>
          )
        })()}
      </div>
    </div>
  )
}
