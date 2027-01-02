import type {
  CanvasCalculatedField,
  CanvasDataset,
  CanvasDateGranularity,
  CanvasFilterRule,
  CanvasQuickCalc,
  CanvasUnitScale
} from '@shared/canvas-types'
import type { SqlValue } from '@shared/types'

/**
 * C021: Safe recursive-descent arithmetic evaluator for zero-code calculated fields
 * Supports +, -, *, /, parentheses, numeric literals, and column names (NO eval!).
 */
export function evaluateSafeFormula(formula: string, row: Record<string, SqlValue>): number {
  const tokens: string[] = []
  let i = 0
  while (i < formula.length) {
    const ch = formula[i]
    if (/\s/.test(ch)) {
      i++
      continue
    }
    if ('+-*/()'.includes(ch)) {
      tokens.push(ch)
      i++
      continue
    }
    if (/[0-9.]/.test(ch)) {
      let num = ''
      while (i < formula.length && /[0-9.]/.test(formula[i])) num += formula[i++]
      tokens.push(num)
      continue
    }
    if (/[a-zA-Z_\u4e00-\u9fa5]/.test(ch)) {
      let ident = ''
      while (i < formula.length && /[a-zA-Z0-9_\u4e00-\u9fa5]/.test(formula[i])) ident += formula[i++]
      tokens.push(ident)
      continue
    }
    i++
  }

  let pos = 0
  const parseExpr = (): number => {
    let left = parseTerm()
    while (tokens[pos] === '+' || tokens[pos] === '-') {
      const op = tokens[pos++]
      const right = parseTerm()
      left = op === '+' ? left + right : left - right
    }
    return left
  }
  const parseTerm = (): number => {
    let left = parseFactor()
    while (tokens[pos] === '*' || tokens[pos] === '/') {
      const op = tokens[pos++]
      const right = parseFactor()
      left = op === '*' ? left * right : right === 0 ? 0 : left / right
    }
    return left
  }
  const parseFactor = (): number => {
    if (tokens[pos] === '-') {
      pos++
      return -parseFactor()
    }
    if (tokens[pos] === '(') {
      pos++
      const val = parseExpr()
      if (tokens[pos] === ')') pos++
      return val
    }
    const tok = tokens[pos++]
    if (!tok) return 0
    if (/^[0-9.]+$/.test(tok)) return Number(tok)
    const raw = row[tok]
    const n = Number(raw)
    return Number.isFinite(n) ? n : 0
  }

  try {
    const res = parseExpr()
    return Number.isFinite(res) ? Number(res.toFixed(4)) : 0
  } catch {
    return 0
  }
}

/** C021 + C023: Apply calculated fields and visual filter rules to a dataset's rows */
export function prepareDatasetRows(
  rows: Record<string, SqlValue>[],
  calculatedFields?: CanvasCalculatedField[],
  filterRules?: CanvasFilterRule[]
): Record<string, SqlValue>[] {
  let out = rows
  if (calculatedFields && calculatedFields.length > 0) {
    out = out.map((r) => {
      const copy: Record<string, SqlValue> = { ...r }
      for (const cf of calculatedFields) {
        if (cf.name && cf.formula) {
          copy[cf.name] = evaluateSafeFormula(cf.formula, copy)
        }
      }
      return copy
    })
  }
  if (filterRules && filterRules.length > 0) {
    out = out.filter((r) =>
      filterRules.every((rule) => {
        const val = r[rule.field]
        if (rule.op === 'not_null') return val !== null && val !== undefined && val !== ''
        const strVal = String(val ?? '')
        const cmp = rule.value ?? ''
        if (rule.op === 'eq') return strVal === cmp
        if (rule.op === 'neq') return strVal !== cmp
        if (rule.op === 'contains') return strVal.toLowerCase().includes(cmp.toLowerCase())
        if (rule.op === 'gt') return Number(val) > Number(cmp)
        if (rule.op === 'lt') return Number(val) < Number(cmp)
        return true
      })
    )
  }
  return out
}

/** C024: Zero-code visual Left Join between two CanvasDatasets on a shared key */
export function visualLeftJoinDatasets(
  left: CanvasDataset,
  right: CanvasDataset,
  leftKey: string,
  rightKey: string
): CanvasDataset {
  const rightMap = new Map<string, Record<string, SqlValue>>()
  for (const r of right.rows) {
    rightMap.set(String(r[rightKey] ?? ''), r)
  }
  const mergedRows = left.rows.map((lr) => {
    const match = rightMap.get(String(lr[leftKey] ?? ''))
    if (!match) return { ...lr }
    const out: Record<string, SqlValue> = { ...lr }
    for (const [k, v] of Object.entries(match)) {
      if (k !== rightKey) {
        out[k in out ? `${right.name}_${k}` : k] = v
      }
    }
    return out
  })
  const colNames = mergedRows.length > 0 ? Object.keys(mergedRows[0]) : []
  const columns = colNames.map((name) => {
    const existing = left.columns.find((c) => c.name === name) ?? right.columns.find((c) => c.name === name)
    return existing ?? { name, kind: 'dimension' as const }
  })
  return {
    id: `ds-join-${Date.now().toString(36)}`,
    name: `${left.name} ⋈ ${right.name}`,
    columns,
    rows: mergedRows,
    updatedAt: Date.now()
  }
}

/** C026: Bucket date strings by selected granularity */
export function bucketDateLabel(raw: string, granularity?: CanvasDateGranularity): string {
  if (!granularity || granularity === 'raw') return raw
  const m = /^(\d{4})[-/](\d{1,2})(?:[-/](\d{1,2}))?/.exec(raw.trim())
  if (!m) return raw
  const y = m[1]
  const mo = Number(m[2])
  const d = m[3] ? m[3].padStart(2, '0') : '01'
  if (granularity === 'year') return `${y}年`
  if (granularity === 'quarter') return `${y}-Q${Math.ceil(mo / 3)}`
  if (granularity === 'month') return `${y}-${String(mo).padStart(2, '0')}`
  return `${y}-${String(mo).padStart(2, '0')}-${d}`
}

/** C022: Apply Quick Table Calculations (Running Total / % of Total / MoM %) */
export function applyQuickCalc(
  series: { label: string; value: number; secondary: number }[],
  quickCalc?: CanvasQuickCalc
): { label: string; value: number; secondary: number }[] {
  if (!quickCalc || quickCalc === 'none' || series.length === 0) return series
  if (quickCalc === 'running_total') {
    let acc = 0
    return series.map((d) => {
      acc += d.value
      return { ...d, value: Number(acc.toFixed(2)) }
    })
  }
  if (quickCalc === 'pct_total') {
    const sum = series.reduce((s, d) => s + d.value, 0) || 1
    return series.map((d) => ({ ...d, value: Number(((d.value / sum) * 100).toFixed(2)) }))
  }
  // mom_pct
  return series.map((d, i) => {
    if (i === 0) return { ...d, value: 0 }
    const prev = series[i - 1].value
    const pct = prev !== 0 ? ((d.value - prev) / Math.abs(prev)) * 100 : 0
    return { ...d, value: Number(pct.toFixed(2)) }
  })
}

/** C058: Format numbers with intelligent unit scaling (raw / auto / 万 / 亿) */
export function formatMetricValue(v: number, scale?: CanvasUnitScale): string {
  if (!Number.isFinite(v)) return '0'
  if (scale === 'yi' || (scale === 'auto' && Math.abs(v) >= 100000000)) {
    return `${(v / 100000000).toFixed(2)}亿`
  }
  if (scale === 'wan' || (scale === 'auto' && Math.abs(v) >= 10000)) {
    return `${(v / 10000).toFixed(2)}万`
  }
  if (Math.abs(v) >= 1000) return v.toLocaleString(undefined, { maximumFractionDigits: 2 })
  return Number(v.toFixed(2)).toString()
}

/** C094: Detect 2σ statistical anomaly indices in a metric series */
export function detectAnomalyIndices(values: number[]): Set<number> {
  const out = new Set<number>()
  if (values.length < 4) return out
  const mean = values.reduce((a, b) => a + b, 0) / values.length
  const variance = values.reduce((s, v) => s + (v - mean) ** 2, 0) / values.length
  const std = Math.sqrt(variance)
  if (std === 0) return out
  values.forEach((v, idx) => {
    if (Math.abs(v - mean) >= 1.8 * std) out.add(idx)
  })
  return out
}

/** Real OLS Linear Regression Forecast for next N periods */
export function forecastLinearTrend(values: number[], steps = 3): number[] {
  const n = values.length
  if (n < 2) return []
  let sumX = 0
  let sumY = 0
  let sumXY = 0
  let sumXX = 0
  for (let i = 0; i < n; i++) {
    sumX += i
    sumY += values[i]
    sumXY += i * values[i]
    sumXX += i * i
  }
  const denom = n * sumXX - sumX * sumX
  const slope = denom === 0 ? 0 : (n * sumXY - sumX * sumY) / denom
  const intercept = (sumY - slope * sumX) / n
  const out: number[] = []
  for (let k = 0; k < steps; k++) {
    out.push(Number((intercept + slope * (n + k)).toFixed(2)))
  }
  return out
}

export interface ColumnEdaSummary {
  name: string
  kind: 'dimension' | 'metric' | 'date'
  total: number
  nullRatePct: number
  distinctCount: number
  mean?: number
  median?: number
  p90?: number
  stdDev?: number
  min?: number
  max?: number
  topValue?: string
}

/** Automated Statistical EDA + Pearson Correlation Matrix for Business Reporting */
export function computeDatasetEda(dataset: CanvasDataset): {
  columns: ColumnEdaSummary[]
  correlations: { colA: string; colB: string; pearsonR: number }[]
} {
  const rows = prepareDatasetRows(dataset.rows, dataset.calculatedFields, dataset.filterRules)
  const total = rows.length
  const columns: ColumnEdaSummary[] = dataset.columns.map((col) => {
    const vals = rows.map((r) => r[col.name])
    const nonNull = vals.filter((v) => v !== null && v !== undefined && v !== '')
    const nullRatePct = total > 0 ? Number((((total - nonNull.length) / total) * 100).toFixed(1)) : 0
    const freq = new Map<string, number>()
    for (const v of nonNull) {
      const k = String(v)
      freq.set(k, (freq.get(k) ?? 0) + 1)
    }
    const topEntry = Array.from(freq.entries()).sort((a, b) => b[1] - a[1])[0]

    if (col.kind === 'metric' && nonNull.length > 0) {
      const nums = nonNull.map((v) => Number(v)).filter((n) => Number.isFinite(n)).sort((a, b) => a - b)
      if (nums.length > 0) {
        const mean = nums.reduce((a, b) => a + b, 0) / nums.length
        const mid = Math.floor(nums.length / 2)
        const median = nums.length % 2 === 1 ? nums[mid] : (nums[mid - 1] + nums[mid]) / 2
        const p90 = nums[Math.min(nums.length - 1, Math.floor(nums.length * 0.9))]
        const stdDev = Math.sqrt(nums.reduce((s, v) => s + (v - mean) ** 2, 0) / nums.length)
        return {
          name: col.name,
          kind: col.kind,
          total,
          nullRatePct,
          distinctCount: freq.size,
          mean: Number(mean.toFixed(2)),
          median: Number(median.toFixed(2)),
          p90: Number(p90.toFixed(2)),
          stdDev: Number(stdDev.toFixed(2)),
          min: nums[0],
          max: nums[nums.length - 1],
          topValue: topEntry?.[0]
        }
      }
    }
    return {
      name: col.name,
      kind: col.kind,
      total,
      nullRatePct,
      distinctCount: freq.size,
      topValue: topEntry ? `${topEntry[0]} (${topEntry[1]})` : undefined
    }
  })

  // Pearson r between numeric metric columns
  const metricCols = dataset.columns.filter((c) => c.kind === 'metric').map((c) => c.name)
  const correlations: { colA: string; colB: string; pearsonR: number }[] = []
  for (let i = 0; i < metricCols.length; i++) {
    for (let j = i + 1; j < metricCols.length; j++) {
      const a = rows.map((r) => Number(r[metricCols[i]]) || 0)
      const b = rows.map((r) => Number(r[metricCols[j]]) || 0)
      if (a.length < 3) continue
      const ma = a.reduce((s, v) => s + v, 0) / a.length
      const mb = b.reduce((s, v) => s + v, 0) / b.length
      let num = 0
      let da = 0
      let db = 0
      for (let k = 0; k < a.length; k++) {
        num += (a[k] - ma) * (b[k] - mb)
        da += (a[k] - ma) ** 2
        db += (b[k] - mb) ** 2
      }
      const r = da > 0 && db > 0 ? num / Math.sqrt(da * db) : 0
      correlations.push({ colA: metricCols[i], colB: metricCols[j], pearsonR: Number(r.toFixed(3)) })
    }
  }
  correlations.sort((x, y) => Math.abs(y.pearsonR) - Math.abs(x.pearsonR))
  return { columns, correlations }
}

/** 2D Cross-Tab Pivot Table Builder with Row/Col/Grand Totals */
export function buildCrossPivot(
  rows: Record<string, SqlValue>[],
  rowField: string,
  colField: string,
  metricField: string,
  agg: 'sum' | 'avg' | 'count' = 'sum'
): {
  rowKeys: string[]
  colKeys: string[]
  cells: Record<string, Record<string, number>>
  rowTotals: Record<string, number>
  colTotals: Record<string, number>
  grandTotal: number
} {
  const rSet = new Set<string>()
  const cSet = new Set<string>()
  const bucket = new Map<string, { sum: number; count: number }>()
  for (const r of rows) {
    const rk = String(r[rowField] ?? '未知')
    const ck = String(r[colField] ?? '未知')
    const val = Number(r[metricField]) || 0
    rSet.add(rk)
    cSet.add(ck)
    const key = `${rk}\0${ck}`
    const cur = bucket.get(key) ?? { sum: 0, count: 0 }
    cur.sum += val
    cur.count += 1
    bucket.set(key, cur)
  }
  const rowKeys = Array.from(rSet).slice(0, 20)
  const colKeys = Array.from(cSet).slice(0, 12)
  const cells: Record<string, Record<string, number>> = {}
  const rowTotals: Record<string, number> = {}
  const colTotals: Record<string, number> = {}
  let grandTotal = 0

  for (const rk of rowKeys) {
    cells[rk] = {}
    rowTotals[rk] = 0
    for (const ck of colKeys) {
      const b = bucket.get(`${rk}\0${ck}`)
      const v = !b ? 0 : agg === 'count' ? b.count : agg === 'avg' ? b.sum / b.count : b.sum
      const rounded = Number(v.toFixed(2))
      cells[rk][ck] = rounded
      rowTotals[rk] = Number((rowTotals[rk] + rounded).toFixed(2))
      colTotals[ck] = Number(((colTotals[ck] ?? 0) + rounded).toFixed(2))
      grandTotal = Number((grandTotal + rounded).toFixed(2))
    }
  }
  return { rowKeys, colKeys, cells, rowTotals, colTotals, grandTotal }
}
