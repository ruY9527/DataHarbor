import type { DbType, SqlValue, TableSchema } from '@shared/types'

/** F311: Detect sequence gaps & duplicates in numeric order/invoice IDs */
export function detectSequenceGaps(values: number[]): { gaps: string[]; duplicates: number[] } {
  const sorted = values.filter((n) => Number.isInteger(n)).sort((a, b) => a - b)
  const gaps: string[] = []
  const dups = new Set<number>()
  for (let i = 1; i < sorted.length; i++) {
    const diff = sorted[i] - sorted[i - 1]
    if (diff === 0) dups.add(sorted[i])
    else if (diff === 2) gaps.push(String(sorted[i - 1] + 1))
    else if (diff > 2) gaps.push(`${sorted[i - 1] + 1}..${sorted[i] - 1}`)
  }
  return { gaps, duplicates: Array.from(dups) }
}

/** F312: Trial balance check (SUM(debit) === SUM(credit) per voucher) */
export function checkTrialBalance(
  rows: Record<string, SqlValue>[],
  voucherCol: string,
  debitCol: string,
  creditCol: string
): { voucher: string; debit: number; credit: number; diff: number }[] {
  const map = new Map<string, { d: number; c: number }>()
  for (const r of rows) {
    const v = String(r[voucherCol] ?? '')
    const cur = map.get(v) ?? { d: 0, c: 0 }
    cur.d += Number(r[debitCol] ?? 0) || 0
    cur.c += Number(r[creditCol] ?? 0) || 0
    map.set(v, cur)
  }
  return Array.from(map.entries())
    .map(([voucher, x]) => ({
      voucher,
      debit: Number(x.d.toFixed(2)),
      credit: Number(x.c.toFixed(2)),
      diff: Number((x.d - x.c).toFixed(2))
    }))
    .filter((x) => Math.abs(x.diff) >= 0.01)
}

/** F314: Accounts receivable/payable Aging Analysis buckets */
export function computeAgingBuckets(
  rows: Record<string, SqlValue>[],
  dueDateCol: string,
  amountCol: string,
  nowMs = Date.now()
): { bucket: string; count: number; total: number }[] {
  const buckets = [
    { bucket: 'Current (<=0d)', count: 0, total: 0 },
    { bucket: '1-30 Days', count: 0, total: 0 },
    { bucket: '31-60 Days', count: 0, total: 0 },
    { bucket: '61-90 Days', count: 0, total: 0 },
    { bucket: '90+ Days', count: 0, total: 0 }
  ]
  for (const r of rows) {
    const dt = Date.parse(String(r[dueDateCol] ?? ''))
    const amt = Number(r[amountCol] ?? 0) || 0
    if (!Number.isFinite(dt)) continue
    const days = Math.floor((nowMs - dt) / 86400000)
    const idx = days <= 0 ? 0 : days <= 30 ? 1 : days <= 60 ? 2 : days <= 90 ? 3 : 4
    buckets[idx].count++
    buckets[idx].total = Number((buckets[idx].total + amt).toFixed(2))
  }
  return buckets
}

/** F315: Running Total & Moving Average */
export function computeRunningAndMovingAvg(
  values: number[],
  windowSize = 3
): { value: number; runningTotal: number; movingAvg: number }[] {
  let acc = 0
  return values.map((v, i) => {
    acc += v
    const start = Math.max(0, i - windowSize + 1)
    const slice = values.slice(start, i + 1)
    const avg = slice.reduce((s, x) => s + x, 0) / slice.length
    return { value: v, runningTotal: Number(acc.toFixed(2)), movingAvg: Number(avg.toFixed(2)) }
  })
}

/** F316: Pareto ABC Classification (80/15/5 rule) */
export function computeParetoAbc(
  rows: Record<string, SqlValue>[],
  labelCol: string,
  valueCol: string
): { label: string; value: number; cumPct: number; grade: 'A' | 'B' | 'C' }[] {
  const items = rows
    .map((r) => ({ label: String(r[labelCol] ?? ''), value: Math.max(0, Number(r[valueCol] ?? 0) || 0) }))
    .sort((a, b) => b.value - a.value)
  const total = items.reduce((s, x) => s + x.value, 0) || 1
  let cum = 0
  return items.map((x) => {
    cum += x.value
    const cumPct = Number(((cum / total) * 100).toFixed(1))
    const grade: 'A' | 'B' | 'C' = cumPct <= 80 ? 'A' : cumPct <= 95 ? 'B' : 'C'
    return { ...x, cumPct, grade }
  })
}

/** F318: RFM Customer Segmentation */
export function computeRfmSegments(
  rows: Record<string, SqlValue>[],
  userCol: string,
  recencyDaysCol: string,
  freqCol: string,
  monetaryCol: string
): { user: string; r: number; f: number; m: number; segment: string }[] {
  return rows.map((row) => {
    const rVal = Number(row[recencyDaysCol] ?? 999)
    const fVal = Number(row[freqCol] ?? 0)
    const mVal = Number(row[monetaryCol] ?? 0)
    const r = rVal <= 7 ? 5 : rVal <= 30 ? 4 : rVal <= 90 ? 3 : rVal <= 180 ? 2 : 1
    const f = fVal >= 20 ? 5 : fVal >= 10 ? 4 : fVal >= 5 ? 3 : fVal >= 2 ? 2 : 1
    const m = mVal >= 10000 ? 5 : mVal >= 3000 ? 4 : mVal >= 1000 ? 3 : mVal >= 200 ? 2 : 1
    const score = r + f + m
    const segment = score >= 13 ? 'Champions' : score >= 9 ? 'Loyal' : r <= 2 && f >= 3 ? 'At Risk' : 'Hibernating'
    return { user: String(row[userCol] ?? ''), r, f, m, segment }
  })
}

/** F319: Benford's Law leading digit anomaly audit */
export function computeBenfordDistribution(
  values: number[]
): { digit: number; observedPct: number; expectedPct: number; deltaPct: number }[] {
  const counts = Array<number>(10).fill(0)
  let total = 0
  for (const v of values) {
    const m = String(Math.abs(v)).match(/[1-9]/)
    if (m) {
      counts[Number(m[0])]++
      total++
    }
  }
  const out: { digit: number; observedPct: number; expectedPct: number; deltaPct: number }[] = []
  for (let d = 1; d <= 9; d++) {
    const obs = total > 0 ? Number(((counts[d] / total) * 100).toFixed(2)) : 0
    const exp = Number((Math.log10(1 + 1 / d) * 100).toFixed(2))
    out.push({ digit: d, observedPct: obs, expectedPct: exp, deltaPct: Number((obs - exp).toFixed(2)) })
  }
  return out
}

/** F321 & F322: Infer JSON Schema & detect drift across JSON column samples */
export function inferJsonSchemaFromRows(jsonStrings: string[]): {
  fields: { path: string; types: string[]; coveragePct: number }[]
  driftIndices: number[]
} {
  const fieldTypes = new Map<string, Set<string>>()
  const fieldCount = new Map<string, number>()
  const parsedList: (Record<string, unknown> | null)[] = []

  for (const raw of jsonStrings) {
    try {
      const obj = JSON.parse(raw) as unknown
      if (obj && typeof obj === 'object' && !Array.isArray(obj)) {
        const rec = obj as Record<string, unknown>
        parsedList.push(rec)
        for (const [k, v] of Object.entries(rec)) {
          const t = v === null ? 'null' : Array.isArray(v) ? 'array' : typeof v
          if (!fieldTypes.has(k)) fieldTypes.set(k, new Set())
          fieldTypes.get(k)!.add(t)
          fieldCount.set(k, (fieldCount.get(k) ?? 0) + 1)
        }
      } else {
        parsedList.push(null)
      }
    } catch {
      parsedList.push(null)
    }
  }
  const validCount = parsedList.filter(Boolean).length || 1
  const fields = Array.from(fieldTypes.entries()).map(([path, types]) => ({
    path,
    types: Array.from(types),
    coveragePct: Number((((fieldCount.get(path) ?? 0) / validCount) * 100).toFixed(1))
  }))
  const coreKeys = fields.filter((f) => f.coveragePct >= 80).map((f) => f.path)
  const driftIndices: number[] = []
  parsedList.forEach((rec, idx) => {
    if (!rec || coreKeys.some((k) => !(k in rec))) driftIndices.push(idx)
  })
  return { fields, driftIndices }
}

/** F326: Check missing i18n keys in JSON localization objects */
export function checkMissingI18nKeys(jsonStrings: string[], requiredLangs: string[]): { rowIndex: number; missing: string[] }[] {
  const out: { rowIndex: number; missing: string[] }[] = []
  jsonStrings.forEach((raw, idx) => {
    try {
      const obj = JSON.parse(raw) as Record<string, unknown>
      const missing = requiredLangs.filter((lang) => !obj[lang])
      if (missing.length > 0) out.push({ rowIndex: idx, missing })
    } catch {
      out.push({ rowIndex: idx, missing: requiredLangs })
    }
  })
  return out
}

/** F327: Levenshtein edit distance & fuzzy duplicate finder */
export function levenshteinDistance(a: string, b: string): number {
  const m = a.length
  const n = b.length
  const dp = Array.from({ length: m + 1 }, () => Array<number>(n + 1).fill(0))
  for (let i = 0; i <= m; i++) dp[i][0] = i
  for (let j = 0; j <= n; j++) dp[0][j] = j
  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      dp[i][j] = Math.min(
        dp[i - 1][j] + 1,
        dp[i][j - 1] + 1,
        dp[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)
      )
    }
  }
  return dp[m][n]
}

export function findFuzzyTextDuplicates(values: string[], maxDistance = 2): { a: string; b: string; distance: number }[] {
  const unique = Array.from(new Set(values.map((v) => v.trim()).filter(Boolean))).slice(0, 200)
  const pairs: { a: string; b: string; distance: number }[] = []
  for (let i = 0; i < unique.length; i++) {
    for (let j = i + 1; j < unique.length; j++) {
      const d = levenshteinDistance(unique[i].toLowerCase(), unique[j].toLowerCase())
      if (d > 0 && d <= maxDistance) pairs.push({ a: unique[i], b: unique[j], distance: d })
    }
  }
  return pairs
}

/** F332: Detect overlapping time intervals per resource */
export function detectTimeIntervalOverlaps(
  rows: Record<string, SqlValue>[],
  resourceCol: string,
  startCol: string,
  endCol: string
): { resource: string; first: string; second: string }[] {
  const byRes = new Map<string, { start: number; end: number; label: string }[]>()
  for (const r of rows) {
    const res = String(r[resourceCol] ?? '')
    const s = Date.parse(String(r[startCol] ?? ''))
    const e = Date.parse(String(r[endCol] ?? ''))
    if (!Number.isFinite(s) || !Number.isFinite(e)) continue
    const list = byRes.get(res) ?? []
    list.push({ start: s, end: e, label: `${String(r[startCol])}..${String(r[endCol])}` })
    byRes.set(res, list)
  }
  const overlaps: { resource: string; first: string; second: string }[] = []
  for (const [resource, list] of byRes.entries()) {
    list.sort((a, b) => a.start - b.start)
    for (let i = 1; i < list.length; i++) {
      if (list[i].start < list[i - 1].end) {
        overlaps.push({ resource, first: list[i - 1].label, second: list[i].label })
      }
    }
  }
  return overlaps
}

/** F335: Haversine spherical distance in km */
export function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371
  const rad = (d: number) => (d * Math.PI) / 180
  const dLat = rad(lat2 - lat1)
  const dLng = rad(lng2 - lng1)
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(dLng / 2) ** 2
  return Number((2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))).toFixed(3))
}

/** F336: Ray-casting point-in-polygon geofence check */
export function pointInPolygon(lat: number, lng: number, polygon: [number, number][]): boolean {
  let inside = false
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const [yi, xi] = polygon[i]
    const [yj, xj] = polygon[j]
    const intersect = yi > lat !== yj > lat && lng < ((xj - xi) * (lat - yi)) / (yj - yi || 1e-12) + xi
    if (intersect) inside = !inside
  }
  return inside
}

/** F338: Human-friendly unit formatting */
export function formatHumanUnit(val: number, unit: 'bytes' | 'duration_ms' | 'cents_cny'): string {
  if (unit === 'bytes') {
    if (val >= 1024 ** 3) return `${(val / 1024 ** 3).toFixed(2)} GB`
    if (val >= 1024 ** 2) return `${(val / 1024 ** 2).toFixed(2)} MB`
    if (val >= 1024) return `${(val / 1024).toFixed(1)} KB`
    return `${val} B`
  }
  if (unit === 'duration_ms') {
    if (val >= 60000) return `${Math.floor(val / 60000)}m ${((val % 60000) / 1000).toFixed(1)}s`
    if (val >= 1000) return `${(val / 1000).toFixed(2)}s`
    return `${val}ms`
  }
  return `¥${(val / 100).toFixed(2)}`
}

/** F339: Linear regression slope, intercept, R^2 & forecast */
export function linearRegressionForecast(
  ys: number[],
  futureSteps = 3
): { slope: number; intercept: number; r2: number; forecast: number[] } {
  const n = ys.length
  if (n < 2) return { slope: 0, intercept: ys[0] ?? 0, r2: 1, forecast: Array(futureSteps).fill(ys[0] ?? 0) }
  const xs = ys.map((_, i) => i)
  const meanX = xs.reduce((s, x) => s + x, 0) / n
  const meanY = ys.reduce((s, y) => s + y, 0) / n
  let num = 0
  let den = 0
  for (let i = 0; i < n; i++) {
    num += (xs[i] - meanX) * (ys[i] - meanY)
    den += (xs[i] - meanX) ** 2
  }
  const slope = den === 0 ? 0 : num / den
  const intercept = meanY - slope * meanX
  let ssTot = 0
  let ssRes = 0
  for (let i = 0; i < n; i++) {
    ssTot += (ys[i] - meanY) ** 2
    ssRes += (ys[i] - (slope * xs[i] + intercept)) ** 2
  }
  const r2 = ssTot === 0 ? 1 : Number((1 - ssRes / ssTot).toFixed(4))
  const forecast = Array.from({ length: futureSteps }, (_, k) =>
    Number((slope * (n + k) + intercept).toFixed(2))
  )
  return { slope: Number(slope.toFixed(4)), intercept: Number(intercept.toFixed(4)), r2, forecast }
}

/** F351-F360: Advanced SQL Generators */
export function buildCaseWhenSql(col: string, rules: { cond: string; label: string }[], elseLabel = 'Other'): string {
  const branches = rules.map((r) => `  WHEN ${col} ${r.cond} THEN '${r.label.replace(/'/g, "''")}'`).join('\n')
  return `CASE\n${branches}\n  ELSE '${elseLabel.replace(/'/g, "''")}'\nEND AS ${col}_bucket`
}

export function buildWindowFunctionSql(
  table: string,
  fn: 'ROW_NUMBER' | 'RANK' | 'LAG' | 'LEAD',
  targetCol: string,
  partitionCol: string,
  orderCol: string
): string {
  const expr = fn === 'LAG' || fn === 'LEAD' ? `${fn}(${targetCol})` : `${fn}()`
  return `SELECT\n  *,\n  ${expr} OVER (PARTITION BY ${partitionCol} ORDER BY ${orderCol} DESC) AS win_val\nFROM ${table};`
}

export function buildRecursiveTreeCte(table: string, idCol: string, parentCol: string, rootId: string): string {
  return `WITH RECURSIVE tree AS (\n  SELECT ${idCol}, ${parentCol}, 0 AS depth\n  FROM ${table}\n  WHERE ${idCol} = ${rootId}\n  UNION ALL\n  SELECT c.${idCol}, c.${parentCol}, t.depth + 1\n  FROM ${table} c\n  JOIN tree t ON c.${parentCol} = t.${idCol}\n)\nSELECT * FROM tree ORDER BY depth;`
}

export function rewriteOffsetToKeyset(sql: string, pkCol = 'id'): string {
  const m = sql.match(/LIMIT\s+(\d+)\s+OFFSET\s+\d+/i)
  const limit = m ? m[1] : '20'
  const stripped = sql.replace(/LIMIT\s+\d+\s+OFFSET\s+\d+/i, '').trim().replace(/;+$/, '')
  const joiner = /\bWHERE\b/i.test(stripped) ? ' AND ' : ' WHERE '
  return `${stripped}${joiner}${pkCol} > :last_${pkCol} ORDER BY ${pkCol} ASC LIMIT ${limit};`
}

export function buildBatchDeleteScript(table: string, whereClause: string, batchSize = 5000): string {
  return `-- Safe Batched Delete (run repeatedly until affected_rows = 0)\nDELETE FROM ${table}\nWHERE ${whereClause}\nLIMIT ${batchSize};`
}

/** F368: Decode integer bitmask permissions */
export function decodeBitmaskFlags(value: number, bitLabels: Record<number, string>): string[] {
  return Object.entries(bitLabels)
    .filter(([bit]) => (value & Number(bit)) !== 0)
    .map(([, label]) => label)
}

/** F393: DBML <-> DDL converter */
export function schemaToDbml(schemas: TableSchema[]): string {
  return schemas
    .map((s) => {
      const cols = s.columns
        .map((c) => `  ${c.name} ${c.dataType}${c.isPrimaryKey ? ' [pk]' : ''}${c.nullable ? '' : ' [not null]'}`)
        .join('\n')
      return `Table ${s.ref.table} {\n${cols}\n}`
    })
    .join('\n\n')
}

export function dbmlToDdl(dbml: string, dialect: DbType): string {
  const q = (id: string) => (dialect === 'mysql' ? `\`${id}\`` : `"${id}"`)
  const blocks = Array.from(dbml.matchAll(/Table\s+(\w+)\s*\{([\s\S]*?)\}/gi))
  return blocks
    .map(([, tbl, body]) => {
      const cols = body
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter((l) => l && !l.startsWith('//'))
        .map((line) => {
          const parts = line.split(/\s+/)
          const name = parts[0]
          const type = parts[1] || 'TEXT'
          const pk = /\[.*pk.*\]/i.test(line) ? ' PRIMARY KEY' : ''
          const nn = /not null/i.test(line) ? ' NOT NULL' : ''
          return `  ${q(name)} ${type}${pk}${nn}`
        })
      return `CREATE TABLE ${q(tbl)} (\n${cols.join(',\n')}\n);`
    })
    .join('\n\n')
}

/** F394 & F395: Export rows to LaTeX / AsciiDoc / Jira / RST tables */
export function rowsToLatexTable(cols: string[], rows: Record<string, SqlValue>[]): string {
  const esc = (s: string) => s.replace(/([_%&#$])/g, '\\$1')
  const spec = cols.map(() => 'l').join(' | ')
  const header = cols.map(esc).join(' & ') + ' \\\\ \\hline'
  const body = rows.map((r) => cols.map((c) => esc(String(r[c] ?? ''))).join(' & ') + ' \\\\').join('\n')
  return `\\begin{tabular}{${spec}}\n\\hline\n${header}\n${body}\n\\hline\n\\end{tabular}`
}

export function rowsToMarkupTable(
  cols: string[],
  rows: Record<string, SqlValue>[],
  format: 'asciidoc' | 'jira' | 'rst'
): string {
  if (format === 'jira') {
    const h = `|| ${cols.join(' || ')} ||`
    const b = rows.map((r) => `| ${cols.map((c) => String(r[c] ?? '')).join(' | ')} |`).join('\n')
    return `${h}\n${b}`
  }
  if (format === 'asciidoc') {
    const h = `| ${cols.join(' | ')}`
    const b = rows.map((r) => cols.map((c) => `| ${String(r[c] ?? '')}`).join(' ')).join('\n')
    return `[options="header"]\n|===\n${h}\n${b}\n|===`
  }
  const h = cols.join('  ')
  const sep = cols.map((c) => '='.repeat(Math.max(4, c.length))).join('  ')
  const b = rows.map((r) => cols.map((c) => String(r[c] ?? '')).join('  ')).join('\n')
  return `${sep}\n${h}\n${sep}\n${b}\n${sep}`
}

/** F399: Offline DDL text -> ER tables & FK edges parser */
export function parseDdlToErGraph(ddlText: string): {
  tables: { name: string; columns: string[] }[]
  edges: { from: string; to: string; column: string }[]
} {
  const tables: { name: string; columns: string[] }[] = []
  const edges: { from: string; to: string; column: string }[] = []
  const blocks = Array.from(ddlText.matchAll(/CREATE\s+TABLE\s+(?:IF\s+NOT\s+EXISTS\s+)?[`"]?(\w+)[`"]?\s*\(([\s\S]*?)\);/gi))
  for (const [, tblName, body] of blocks) {
    const cols: string[] = []
    for (const rawLine of body.split(/,\s*\r?\n/)) {
      const line = rawLine.trim()
      const fk = line.match(/FOREIGN\s+KEY\s*\([`"]?(\w+)[`"]?\)\s*REFERENCES\s+[`"]?(\w+)[`"]?/i)
      if (fk) {
        edges.push({ from: tblName, to: fk[2], column: fk[1] })
      } else if (line && !/^(PRIMARY|UNIQUE|KEY|INDEX|CONSTRAINT)\b/i.test(line)) {
        const colName = line.split(/\s+/)[0].replace(/[`"]/g, '')
        if (colName) cols.push(colName)
      }
    }
    tables.push({ name: tblName, columns: cols })
  }
  return { tables, edges }
}

/** O044: Export rows to LaTeX table alias */
export function exportRowsToLatex(columns: string[], rows: Record<string, SqlValue>[]): string {
  return rowsToLatexTable(columns, rows)
}

/** O044: Export rows to Jira markup table alias */
export function exportRowsToJira(columns: string[], rows: Record<string, SqlValue>[]): string {
  return rowsToMarkupTable(columns, rows, 'jira')
}

/** O068: Generate DBML from ER graph tables and foreign keys */
export function generateDbml(
  tables: {
    name: string
    columns: { name: string; dataType: string; isPk?: boolean }[]
    fks: { col: string; refTable: string; refCol: string }[]
  }[]
): string {
  const blocks: string[] = []
  const refs: string[] = []
  for (const t of tables) {
    const cols = t.columns
      .map((c) => `  ${c.name} ${c.dataType.replace(/\s+/g, '_')}${c.isPk ? ' [pk]' : ''}`)
      .join('\n')
    blocks.push(`Table ${t.name} {\n${cols}\n}`)
    for (const fk of t.fks) {
      refs.push(`Ref: ${t.name}.${fk.col} > ${fk.refTable}.${fk.refCol}`)
    }
  }
  return [...blocks, '', ...refs].join('\n\n')
}

/** F400: Generate runnable Python Pandas / Polars analysis scaffold */
export function generatePythonAnalysisScaffold(sql: string, lib: 'pandas' | 'polars'): string {
  const cleanSql = sql.trim()
  if (lib === 'polars') {
    return `import polars as pl\n\nURI = "postgresql://user:pass@localhost:5432/mydb"\nSQL = """\n${cleanSql}\n"""\ndf = pl.read_database_uri(SQL, URI)\nprint(df.describe())\nprint(df.head(10))\n`
  }
  return `import pandas as pd\nfrom sqlalchemy import create_engine\n\nengine = create_engine("postgresql://user:pass@localhost:5432/mydb")\nSQL = """\n${cleanSql}\n"""\ndf = pd.read_sql(SQL, engine)\nprint(df.describe(include='all'))\nprint(df.head(10))\n`
}
