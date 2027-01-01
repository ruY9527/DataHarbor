import type { MaskingRule, SqlValue } from '@shared/types'

/** F017: Dynamic sensitive field masking */
export function maskCellValue(columnName: string, value: SqlValue, rules: MaskingRule[]): string | null {
  if (value === null || value === undefined) return null
  const str = String(value)
  for (const rule of rules) {
    if (!rule.enabled) continue
    try {
      const re = new RegExp(rule.columnPattern, 'i')
      if (!re.test(columnName)) continue
      if (rule.strategy === 'full') return '••••••••'
      if (rule.strategy === 'phone') {
        return str.length >= 7 ? `${str.slice(0, 3)}****${str.slice(-4)}` : '****'
      }
      if (rule.strategy === 'email') {
        const at = str.indexOf('@')
        if (at > 1) return `${str[0]}***${str.slice(at)}`
        return '***@***'
      }
      if (rule.strategy === 'partial') {
        return str.length > 4 ? `${str.slice(0, 2)}****${str.slice(-2)}` : '****'
      }
      if (rule.strategy === 'hash') {
        let h = 0
        for (let i = 0; i < str.length; i++) h = (Math.imul(31, h) + str.charCodeAt(i)) | 0
        return `#${(h >>> 0).toString(16).padStart(8, '0')}`
      }
    } catch {
      // ignore invalid regex
    }
  }
  return str
}

/** F047: Live aggregation stats for selected cells */
export interface SelectionStats {
  count: number
  nonNull: number
  distinct: number
  numericCount: number
  sum: number
  avg: number
  min: number | null
  max: number | null
}

export function computeSelectionStats(values: SqlValue[]): SelectionStats {
  const nonNullVals = values.filter((v) => v !== null && v !== undefined && v !== '')
  const distinct = new Set(nonNullVals.map((v) => String(v))).size
  const nums = nonNullVals
    .map((v) => (typeof v === 'number' ? v : Number(v)))
    .filter((n) => Number.isFinite(n))
  const sum = nums.reduce((a, b) => a + b, 0)
  return {
    count: values.length,
    nonNull: nonNullVals.length,
    distinct,
    numericCount: nums.length,
    sum: Number(sum.toFixed(4)),
    avg: nums.length > 0 ? Number((sum / nums.length).toFixed(4)) : 0,
    min: nums.length > 0 ? Math.min(...nums) : null,
    max: nums.length > 0 ? Math.max(...nums) : null
  }
}

/** F048: Cell-by-cell result grid diff */
export interface GridDiffRow {
  rowIndex: number
  status: 'same' | 'modified' | 'added' | 'removed'
  changedColumns: string[]
  left?: Record<string, SqlValue>
  right?: Record<string, SqlValue>
}

export function diffResultSets(
  leftRows: Record<string, SqlValue>[],
  rightRows: Record<string, SqlValue>[],
  columns: string[]
): GridDiffRow[] {
  const maxLen = Math.max(leftRows.length, rightRows.length)
  const out: GridDiffRow[] = []
  for (let i = 0; i < maxLen; i++) {
    const l = leftRows[i]
    const r = rightRows[i]
    if (l && !r) {
      out.push({ rowIndex: i, status: 'removed', changedColumns: columns, left: l })
    } else if (!l && r) {
      out.push({ rowIndex: i, status: 'added', changedColumns: columns, right: r })
    } else if (l && r) {
      const changed = columns.filter((c) => String(l[c] ?? '') !== String(r[c] ?? ''))
      out.push({
        rowIndex: i,
        status: changed.length > 0 ? 'modified' : 'same',
        changedColumns: changed,
        left: l,
        right: r
      })
    }
  }
  return out
}

/** F060: Multi-format clipboard copy */
export type ClipboardFormat = 'markdown' | 'insert_sql' | 'where_in' | 'json' | 'yaml' | 'html'

export function formatRowsForClipboard(
  columns: string[],
  rows: Record<string, SqlValue>[],
  format: ClipboardFormat,
  tableName = 'table_name'
): string {
  if (format === 'json') return JSON.stringify(rows, null, 2)
  if (format === 'markdown') {
    const header = `| ${columns.join(' | ')} |`
    const sep = `| ${columns.map(() => '---').join(' | ')} |`
    const body = rows.map((r) => `| ${columns.map((c) => String(r[c] ?? 'NULL').replace(/\|/g, '\\|')).join(' | ')} |`)
    return [header, sep, ...body].join('\n')
  }
  if (format === 'insert_sql') {
    const colList = columns.join(', ')
    return rows
      .map((r) => {
        const vals = columns
          .map((c) => {
            const v = r[c]
            if (v === null || v === undefined) return 'NULL'
            if (typeof v === 'number' || typeof v === 'boolean') return String(v)
            return `'${String(v).replace(/'/g, "''")}'`
          })
          .join(', ')
        return `INSERT INTO ${tableName} (${colList}) VALUES (${vals});`
      })
      .join('\n')
  }
  if (format === 'where_in') {
    const firstCol = columns[0] || 'id'
    const vals = rows
      .map((r) => r[firstCol])
      .filter((v) => v !== null && v !== undefined)
      .map((v) => (typeof v === 'number' ? String(v) : `'${String(v).replace(/'/g, "''")}'`))
    return `WHERE ${firstCol} IN (${vals.join(', ')})`
  }
  if (format === 'yaml') {
    return rows
      .map((r) => columns.map((c, idx) => `${idx === 0 ? '- ' : '  '}${c}: ${JSON.stringify(r[c] ?? null)}`).join('\n'))
      .join('\n')
  }
  // html
  const th = columns.map((c) => `<th>${c}</th>`).join('')
  const tr = rows
    .map((r) => `<tr>${columns.map((c) => `<td>${String(r[c] ?? '')}</td>`).join('')}</tr>`)
    .join('\n')
  return `<table>\n<thead><tr>${th}</tr></thead>\n<tbody>\n${tr}\n</tbody>\n</table>`
}

/** F068: Interactive Pivot Table aggregator */
export function buildPivotTable(
  rows: Record<string, SqlValue>[],
  rowField: string,
  colField: string,
  valueField: string,
  agg: 'sum' | 'count' | 'avg'
): { rowKeys: string[]; colKeys: string[]; matrix: Record<string, Record<string, number>> } {
  const rowKeysSet = new Set<string>()
  const colKeysSet = new Set<string>()
  const buckets = new Map<string, number[]>()

  for (const r of rows) {
    const rk = String(r[rowField] ?? '(null)')
    const ck = String(r[colField] ?? '(null)')
    rowKeysSet.add(rk)
    colKeysSet.add(ck)
    const key = `${rk}\0${ck}`
    const num = Number(r[valueField])
    const arr = buckets.get(key) ?? []
    arr.push(Number.isFinite(num) ? num : 1)
    buckets.set(key, arr)
  }

  const rowKeys = Array.from(rowKeysSet)
  const colKeys = Array.from(colKeysSet)
  const matrix: Record<string, Record<string, number>> = {}
  for (const rk of rowKeys) {
    matrix[rk] = {}
    for (const ck of colKeys) {
      const vals = buckets.get(`${rk}\0${ck}`) ?? []
      if (vals.length === 0) matrix[rk][ck] = 0
      else if (agg === 'count') matrix[rk][ck] = vals.length
      else if (agg === 'sum') matrix[rk][ck] = Number(vals.reduce((a, b) => a + b, 0).toFixed(2))
      else matrix[rk][ck] = Number((vals.reduce((a, b) => a + b, 0) / vals.length).toFixed(2))
    }
  }
  return { rowKeys, colKeys, matrix }
}

/** F070: Time-series period rollup & delta % */
export function computeTimeSeriesTrend(
  rows: Record<string, SqlValue>[],
  dateCol: string,
  valueCol: string
): { period: string; value: number; deltaPct: number | null; isSpike: boolean }[] {
  const map = new Map<string, number>()
  for (const r of rows) {
    const rawDate = String(r[dateCol] ?? '')
    const period = rawDate.slice(0, 10)
    if (!period) continue
    const val = Number(r[valueCol] ?? 0)
    map.set(period, (map.get(period) ?? 0) + (Number.isFinite(val) ? val : 0))
  }
  const sorted = Array.from(map.entries()).sort((a, b) => a[0].localeCompare(b[0]))
  const avg = sorted.length > 0 ? sorted.reduce((s, x) => s + x[1], 0) / sorted.length : 0
  return sorted.map(([period, value], i) => {
    const prev = i > 0 ? sorted[i - 1][1] : null
    const deltaPct = prev && prev !== 0 ? Number((((value - prev) / Math.abs(prev)) * 100).toFixed(1)) : null
    return { period, value: Number(value.toFixed(2)), deltaPct, isSpike: avg > 0 && value > avg * 1.8 }
  })
}
