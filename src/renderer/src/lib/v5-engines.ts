import type { SqlValue } from '@shared/types'

// ==================== N031–N040: Semantic Layer & OLAP ====================

/** N031: Parse dbt SQL models to extract ref() and source() DAG edges */
export function parseDbtModelDag(models: { name: string; sql: string }[]): {
  nodes: string[]
  edges: { from: string; to: string; kind: 'ref' | 'source' }[]
} {
  const nodes = new Set<string>(models.map((m) => m.name))
  const edges: { from: string; to: string; kind: 'ref' | 'source' }[] = []
  for (const m of models) {
    for (const match of m.sql.matchAll(/\{\{\s*ref\(\s*['"]([^'"]+)['"]\s*\)\s*\}\}/g)) {
      nodes.add(match[1])
      edges.push({ from: match[1], to: m.name, kind: 'ref' })
    }
    for (const match of m.sql.matchAll(/\{\{\s*source\(\s*['"]([^'"]+)['"]\s*,\s*['"]([^'"]+)['"]\s*\)\s*\}\}/g)) {
      const src = `${match[1]}.${match[2]}`
      nodes.add(src)
      edges.push({ from: src, to: m.name, kind: 'source' })
    }
  }
  return { nodes: Array.from(nodes), edges }
}

/** N032: Generate MetricFlow or Cube.js semantic layer YAML */
export function generateSemanticModelYaml(
  table: string,
  columns: string[],
  target: 'metricflow' | 'cubejs' = 'metricflow'
): string {
  const pk = columns[0] || 'id'
  const measure = columns.find((c) => /(amount|price|total|revenue|qty|score)/i.test(c)) || columns[columns.length - 1] || 'id'
  if (target === 'cubejs') {
    return `cubes:\n  - name: ${table}\n    sql_table: ${table}\n    measures:\n      - name: count\n        type: count\n      - name: total_${measure}\n        sql: ${measure}\n        type: sum\n    dimensions:\n${columns.map((c) => `      - name: ${c}\n        sql: ${c}\n        type: string`).join('\n')}\n`
  }
  return `semantic_models:\n  - name: ${table}_model\n    model: ref('${table}')\n    entities:\n      - name: ${pk}\n        type: primary\n    measures:\n      - name: total_${measure}\n        agg: sum\n        expr: ${measure}\n    dimensions:\n${columns.filter((c) => c !== pk).map((c) => `      - name: ${c}\n        type: categorical`).join('\n')}\n`
}

/** N034: Funnel Conversion Analysis */
export function computeFunnelConversion(
  events: { userId: string; step: string; ts: number }[],
  orderedSteps: string[]
): { step: string; users: number; conversionPct: number; stepDropPct: number }[] {
  const byUser = new Map<string, { step: string; ts: number }[]>()
  for (const e of events) {
    const arr = byUser.get(e.userId) ?? []
    arr.push({ step: e.step, ts: e.ts })
    byUser.set(e.userId, arr)
  }
  const counts = orderedSteps.map(() => 0)
  for (const list of byUser.values()) {
    list.sort((a, b) => a.ts - b.ts)
    let lastTs = -Infinity
    for (let i = 0; i < orderedSteps.length; i++) {
      const hit = list.find((e) => e.step === orderedSteps[i] && e.ts >= lastTs)
      if (!hit) break
      counts[i]++
      lastTs = hit.ts
    }
  }
  const top = Math.max(1, counts[0] ?? 1)
  return orderedSteps.map((step, i) => {
    const prev = i === 0 ? top : Math.max(1, counts[i - 1])
    return {
      step,
      users: counts[i],
      conversionPct: Number(((counts[i] / top) * 100).toFixed(1)),
      stepDropPct: i === 0 ? 0 : Number((((prev - counts[i]) / prev) * 100).toFixed(1))
    }
  })
}

/** N035: Cohort Retention Matrix */
export function computeCohortRetention(
  rows: { userId: string; cohort: string; period: number }[]
): { cohort: string; size: number; periods: Record<number, number> }[] {
  const cohortUsers = new Map<string, Map<number, Set<string>>>()
  for (const r of rows) {
    const pMap = cohortUsers.get(r.cohort) ?? new Map<number, Set<string>>()
    const uSet = pMap.get(r.period) ?? new Set<string>()
    uSet.add(r.userId)
    pMap.set(r.period, uSet)
    cohortUsers.set(r.cohort, pMap)
  }
  return Array.from(cohortUsers.entries()).map(([cohort, pMap]) => {
    const base = Math.max(1, pMap.get(0)?.size ?? 1)
    const periods: Record<number, number> = {}
    for (const [p, set] of pMap.entries()) {
      periods[p] = Number(((set.size / base) * 100).toFixed(1))
    }
    return { cohort, size: base, periods }
  })
}

/** N036: Multi-Touch Marketing Attribution */
export function computeAttribution(
  journeys: { channels: string[]; revenue: number }[],
  model: 'first_touch' | 'last_touch' | 'linear' | 'time_decay'
): Record<string, number> {
  const totals: Record<string, number> = {}
  const add = (ch: string, val: number) => {
    totals[ch] = Number(((totals[ch] ?? 0) + val).toFixed(2))
  }
  for (const j of journeys) {
    if (j.channels.length === 0) continue
    if (model === 'first_touch') add(j.channels[0], j.revenue)
    else if (model === 'last_touch') add(j.channels[j.channels.length - 1], j.revenue)
    else if (model === 'linear') {
      const share = j.revenue / j.channels.length
      j.channels.forEach((c) => add(c, share))
    } else {
      const weights = j.channels.map((_, idx) => Math.pow(2, idx))
      const wSum = weights.reduce((a, b) => a + b, 0)
      j.channels.forEach((c, idx) => add(c, (j.revenue * weights[idx]) / wSum))
    }
  }
  return totals
}

/** N037: A/B Test Two-Proportion Z-Test Significance Calculator */
export function computeAbTestSignificance(
  ctrlN: number,
  ctrlConv: number,
  varN: number,
  varConv: number
): {
  ctrlRatePct: number
  varRatePct: number
  upliftPct: number
  zScore: number
  pValue: number
  significant: boolean
} {
  const p1 = ctrlConv / Math.max(1, ctrlN)
  const p2 = varConv / Math.max(1, varN)
  const pPool = (ctrlConv + varConv) / Math.max(1, ctrlN + varN)
  const se = Math.sqrt(pPool * (1 - pPool) * (1 / Math.max(1, ctrlN) + 1 / Math.max(1, varN))) || 1e-9
  const z = (p2 - p1) / se
  // Abramowitz-Stegun normal CDF tail approximation
  const absZ = Math.abs(z)
  const t = 1 / (1 + 0.2316419 * absZ)
  const poly =
    t * (0.31938153 + t * (-0.356563782 + t * (1.781477937 + t * (-1.821255978 + t * 1.330274429))))
  const tail = (1 / Math.sqrt(2 * Math.PI)) * Math.exp(-0.5 * absZ * absZ) * poly
  const pValue = Math.min(1, Math.max(0, Number((2 * tail).toFixed(5))))
  return {
    ctrlRatePct: Number((p1 * 100).toFixed(2)),
    varRatePct: Number((p2 * 100).toFixed(2)),
    upliftPct: p1 > 0 ? Number((((p2 - p1) / p1) * 100).toFixed(2)) : 0,
    zScore: Number(z.toFixed(3)),
    pValue,
    significant: pValue < 0.05
  }
}

/** N039: Slowly Changing Dimension (SCD Type 2) SQL Generator */
export function generateScdType2Sql(table: string, pk: string, trackedCols: string[]): string {
  const cmp = trackedCols.map((c) => `t.${c} <> s.${c}`).join(' OR ')
  return `-- SCD Type 2 Close Changed Records\nUPDATE ${table}_dim t\nSET valid_to = CURRENT_TIMESTAMP, is_current = 0\nFROM ${table}_stage s\nWHERE t.${pk} = s.${pk} AND t.is_current = 1 AND (${cmp || '1=0'});\n\n-- Insert New Active Versions\nINSERT INTO ${table}_dim (${pk}, ${trackedCols.join(', ')}, valid_from, valid_to, is_current)\nSELECT s.${pk}, ${trackedCols.map((c) => `s.${c}`).join(', ')}, CURRENT_TIMESTAMP, NULL, 1\nFROM ${table}_stage s;`
}

/** N040: Adtributor Root-Cause Dimension Contribution Analysis */
export function computeRootCauseContribution(
  slices: { dim: string; before: number; after: number }[]
): { dim: string; delta: number; contributionPct: number }[] {
  const totalDelta = slices.reduce((s, x) => s + (x.after - x.before), 0) || 1
  return slices
    .map((x) => {
      const delta = Number((x.after - x.before).toFixed(2))
      return {
        dim: x.dim,
        delta,
        contributionPct: Number(((delta / totalDelta) * 100).toFixed(1))
      }
    })
    .sort((a, b) => Math.abs(b.contributionPct) - Math.abs(a.contributionPct))
}

// ==================== N041–N050: Graph Analytics & Knowledge Graph ====================

export interface GraphEdge {
  source: string
  target: string
  weight?: number
  label?: string
}

/** N043: PageRank Centrality */
export function computePageRank(nodes: string[], edges: GraphEdge[], damping = 0.85, iterations = 20): Record<string, number> {
  const n = Math.max(1, nodes.length)
  const rank: Record<string, number> = {}
  const outDeg: Record<string, number> = {}
  for (const id of nodes) {
    rank[id] = 1 / n
    outDeg[id] = 0
  }
  for (const e of edges) outDeg[e.source] = (outDeg[e.source] ?? 0) + 1
  for (let it = 0; it < iterations; it++) {
    const next: Record<string, number> = {}
    for (const id of nodes) next[id] = (1 - damping) / n
    for (const e of edges) {
      if (outDeg[e.source] > 0) {
        next[e.target] = (next[e.target] ?? 0) + (damping * (rank[e.source] ?? 0)) / outDeg[e.source]
      }
    }
    for (const id of nodes) rank[id] = Number((next[id] ?? 0).toFixed(4))
  }
  return rank
}

/** N044: Community Detection via Label Propagation */
export function detectGraphCommunities(nodes: string[], edges: GraphEdge[]): Record<string, string> {
  const adj = new Map<string, string[]>()
  for (const id of nodes) adj.set(id, [])
  for (const e of edges) {
    adj.get(e.source)?.push(e.target)
    adj.get(e.target)?.push(e.source)
  }
  const labels: Record<string, string> = {}
  nodes.forEach((n) => (labels[n] = n))
  for (let iter = 0; iter < 8; iter++) {
    for (const n of nodes) {
      const nbrs = adj.get(n) ?? []
      if (nbrs.length === 0) continue
      const freq = new Map<string, number>()
      for (const nb of nbrs) {
        const l = labels[nb]
        freq.set(l, (freq.get(l) ?? 0) + 1)
      }
      let best = labels[n]
      let bestCnt = -1
      for (const [l, c] of freq.entries()) {
        if (c > bestCnt || (c === bestCnt && l < best)) {
          best = l
          bestCnt = c
        }
      }
      labels[n] = best
    }
  }
  return labels
}

/** N045: Weighted Dijkstra Shortest Path */
export function findDijkstraShortestPath(
  nodes: string[],
  edges: GraphEdge[],
  start: string,
  end: string
): { path: string[]; totalWeight: number } | null {
  const dist: Record<string, number> = {}
  const prev: Record<string, string | null> = {}
  const unvisited = new Set(nodes)
  for (const n of nodes) {
    dist[n] = Infinity
    prev[n] = null
  }
  dist[start] = 0
  while (unvisited.size > 0) {
    let cur: string | null = null
    for (const u of unvisited) {
      if (cur === null || dist[u] < dist[cur]) cur = u
    }
    if (!cur || dist[cur] === Infinity) break
    unvisited.delete(cur)
    if (cur === end) break
    for (const e of edges.filter((x) => x.source === cur)) {
      const alt = dist[cur] + (e.weight ?? 1)
      if (alt < (dist[e.target] ?? Infinity)) {
        dist[e.target] = alt
        prev[e.target] = cur
      }
    }
  }
  if (!Number.isFinite(dist[end])) return null
  const path: string[] = []
  let curr: string | null = end
  while (curr) {
    path.unshift(curr)
    curr = prev[curr]
  }
  return { path, totalWeight: dist[end] }
}

/** N046: Directed Cycle Detection (Circular Funding / Guarantee Loops) */
export function detectDirectedCycles(nodes: string[], edges: GraphEdge[]): string[][] {
  const adj = new Map<string, string[]>()
  for (const n of nodes) adj.set(n, [])
  for (const e of edges) adj.get(e.source)?.push(e.target)
  const cycles: string[][] = []
  const visited = new Set<string>()
  const stack: string[] = []
  const inStack = new Set<string>()

  const dfs = (u: string): void => {
    visited.add(u)
    stack.push(u)
    inStack.add(u)
    for (const v of adj.get(u) ?? []) {
      if (!visited.has(v)) {
        dfs(v)
      } else if (inStack.has(v)) {
        const idx = stack.indexOf(v)
        if (idx >= 0) cycles.push([...stack.slice(idx), v])
      }
    }
    stack.pop()
    inStack.delete(u)
  }
  for (const n of nodes) {
    if (!visited.has(n)) dfs(n)
  }
  return cycles
}

/** N047: Cypher ↔ Gremlin Query Converter */
export function convertCypherToGremlin(cypher: string): string {
  const m = cypher.match(/MATCH\s*\((\w+):(\w+)\)\s*-\[:(\w+)\]->\s*\((\w+):(\w+)\)/i)
  if (!m) return `g.V().limit(25) // Custom Cypher: ${cypher}`
  const [, , srcLabel, edgeLabel, , dstLabel] = m
  return `g.V().hasLabel('${srcLabel}').out('${edgeLabel}').hasLabel('${dstLabel}').path()`
}

// ==================== N051–N060: IoT Time-Series & Signal Processing ====================

/** N051: Largest-Triangle-Three-Buckets (LTTB) Time-Series Downsampling */
export function downsampleLttb(points: { x: number; y: number }[], threshold: number): { x: number; y: number }[] {
  if (threshold >= points.length || threshold <= 2) return points
  const sampled: { x: number; y: number }[] = [points[0]]
  const bucketSize = (points.length - 2) / (threshold - 2)
  let a = 0
  for (let i = 0; i < threshold - 2; i++) {
    const avgRangeStart = Math.floor((i + 1) * bucketSize) + 1
    const avgRangeEnd = Math.min(points.length, Math.floor((i + 2) * bucketSize) + 1)
    let avgX = 0
    let avgY = 0
    const avgLen = Math.max(1, avgRangeEnd - avgRangeStart)
    for (let j = avgRangeStart; j < avgRangeEnd; j++) {
      avgX += points[j].x
      avgY += points[j].y
    }
    avgX /= avgLen
    avgY /= avgLen

    const rangeOffs = Math.floor(i * bucketSize) + 1
    const rangeTo = Math.floor((i + 1) * bucketSize) + 1
    let maxArea = -1
    let nextA = rangeOffs
    for (let j = rangeOffs; j < rangeTo; j++) {
      const area =
        Math.abs((points[a].x - avgX) * (points[j].y - points[a].y) - (points[a].x - points[j].x) * (avgY - points[a].y)) * 0.5
      if (area > maxArea) {
        maxArea = area
        nextA = j
      }
    }
    sampled.push(points[nextA])
    a = nextA
  }
  sampled.push(points[points.length - 1])
  return sampled
}

/** N054: Discrete Fourier Transform (DFT) Dominant Period Detector */
export function computeFftDominantPeriods(values: number[]): { bin: number; periodSamples: number; magnitude: number }[] {
  const N = values.length
  if (N < 4) return []
  const mean = values.reduce((a, b) => a + b, 0) / N
  const centered = values.map((v) => v - mean)
  const out: { bin: number; periodSamples: number; magnitude: number }[] = []
  for (let k = 1; k <= Math.floor(N / 2); k++) {
    let re = 0
    let im = 0
    for (let n = 0; n < N; n++) {
      const angle = (2 * Math.PI * k * n) / N
      re += centered[n] * Math.cos(angle)
      im -= centered[n] * Math.sin(angle)
    }
    const mag = Math.sqrt(re * re + im * im) / N
    out.push({ bin: k, periodSamples: Number((N / k).toFixed(2)), magnitude: Number(mag.toFixed(4)) })
  }
  out.sort((a, b) => b.magnitude - a.magnitude)
  return out.slice(0, 5)
}

/** N055: Device State Duration & SLA Calculator */
export function computeStateDurations(events: { ts: number; state: string }[]): {
  durationsMs: Record<string, number>
  downtimeCount: number
  availabilityPct: number
} {
  const sorted = [...events].sort((a, b) => a.ts - b.ts)
  const durationsMs: Record<string, number> = {}
  let downtimeCount = 0
  let totalMs = 0
  let downMs = 0
  for (let i = 0; i < sorted.length - 1; i++) {
    const dt = Math.max(0, sorted[i + 1].ts - sorted[i].ts)
    const st = sorted[i].state
    durationsMs[st] = (durationsMs[st] ?? 0) + dt
    totalMs += dt
    if (/down|err|off|fault/i.test(st)) {
      downtimeCount++
      downMs += dt
    }
  }
  return {
    durationsMs,
    downtimeCount,
    availabilityPct: totalMs > 0 ? Number((((totalMs - downMs) / totalMs) * 100).toFixed(2)) : 100
  }
}

/** N056: Bollinger Bands / k-Sigma Anomaly Detector */
export function detectBollingerAnomalies(
  values: number[],
  window = 5,
  kSigma = 2
): { index: number; value: number; mean: number; upper: number; lower: number; isAnomaly: boolean }[] {
  return values.map((v, i) => {
    const start = Math.max(0, i - window + 1)
    const slice = values.slice(start, i + 1)
    const mean = slice.reduce((a, b) => a + b, 0) / slice.length
    const variance = slice.reduce((a, b) => a + (b - mean) ** 2, 0) / slice.length
    const std = Math.sqrt(variance)
    const upper = mean + kSigma * std
    const lower = mean - kSigma * std
    return {
      index: i,
      value: v,
      mean: Number(mean.toFixed(2)),
      upper: Number(upper.toFixed(2)),
      lower: Number(lower.toFixed(2)),
      isAnomaly: slice.length >= 3 && (v > upper || v < lower)
    }
  })
}

/** N060: ASOF JOIN Simulator (Nearest Prior Timestamp Match) */
export function simulateAsofJoin(
  left: { ts: number; val: SqlValue }[],
  right: { ts: number; val: SqlValue }[]
): { ts: number; leftVal: SqlValue; rightTs: number | null; rightVal: SqlValue }[] {
  const rSorted = [...right].sort((a, b) => a.ts - b.ts)
  return left.map((l) => {
    let best: { ts: number; val: SqlValue } | null = null
    for (const r of rSorted) {
      if (r.ts <= l.ts) best = r
      else break
    }
    return { ts: l.ts, leftVal: l.val, rightTs: best?.ts ?? null, rightVal: best?.val ?? null }
  })
}

// ==================== N071–N080: Cloud FinOps & Distributed Capacity ====================

/** N071: Multi-Cloud DB TCO Monthly Cost Estimator */
export function calculateCloudDbTco(
  vcpu: number,
  ramGb: number,
  storageGb: number,
  egressGb: number
): { provider: string; computeUsd: number; storageUsd: number; egressUsd: number; totalUsd: number }[] {
  const specs = [
    { provider: 'AWS RDS (Single-AZ)', cpuRate: 34, ramRate: 4.2, stoRate: 0.115, egRate: 0.09 },
    { provider: 'AWS Aurora Serverless', cpuRate: 44, ramRate: 5.0, stoRate: 0.10, egRate: 0.09 },
    { provider: 'GCP Cloud SQL', cpuRate: 31, ramRate: 4.0, stoRate: 0.17, egRate: 0.08 },
    { provider: 'TiDB Cloud Dedicated', cpuRate: 38, ramRate: 4.5, stoRate: 0.12, egRate: 0.08 },
    { provider: 'Self-Hosted Bare Metal', cpuRate: 14, ramRate: 1.8, stoRate: 0.05, egRate: 0.02 }
  ]
  return specs.map((s) => {
    const computeUsd = Number((vcpu * s.cpuRate + ramGb * s.ramRate).toFixed(2))
    const storageUsd = Number((storageGb * s.stoRate).toFixed(2))
    const egressUsd = Number((egressGb * s.egRate).toFixed(2))
    return {
      provider: s.provider,
      computeUsd,
      storageUsd,
      egressUsd,
      totalUsd: Number((computeUsd + storageUsd + egressUsd).toFixed(2))
    }
  })
}

/** N072: Serverless SQL Scan Cost Estimator */
export function estimateServerlessScanCost(
  scannedGb: number,
  engine: 'bigquery' | 'snowflake' | 'athena'
): { scannedGb: number; estimatedUsd: number; note: string } {
  const perTb = engine === 'bigquery' ? 6.25 : engine === 'athena' ? 5.0 : 4.0
  const usd = Number(((Math.max(0.01, scannedGb) / 1024) * perTb).toFixed(5))
  return {
    scannedGb,
    estimatedUsd: usd,
    note: `Estimated at $${perTb}/TB (${engine}). Prune partitions & avoid SELECT * to reduce scan cost.`
  }
}

/** N075: Consistent Hashing Ring Simulator */
export function simulateConsistentHashRing(
  nodes: string[],
  vnodesPerNode: number,
  sampleKeyCount = 1000
): { distribution: Record<string, number>; migrationPctOnAddNode: number } {
  const hash32 = (s: string): number => {
    let h = 2166136261
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i)
      h = Math.imul(h, 16777619)
    }
    return h >>> 0
  }
  const buildRing = (nodeList: string[]) => {
    const ring: { pos: number; node: string }[] = []
    for (const n of nodeList) {
      for (let v = 0; v < vnodesPerNode; v++) ring.push({ pos: hash32(`${n}#${v}`), node: n })
    }
    ring.sort((a, b) => a.pos - b.pos)
    return ring
  }
  const lookup = (ring: { pos: number; node: string }[], key: string): string => {
    if (ring.length === 0) return ''
    const h = hash32(key)
    const found = ring.find((r) => r.pos >= h)
    return (found ?? ring[0]).node
  }
  const ring1 = buildRing(nodes)
  const ring2 = buildRing([...nodes, `node_new_${nodes.length + 1}`])
  const dist: Record<string, number> = {}
  let moved = 0
  for (let i = 0; i < sampleKeyCount; i++) {
    const k = `key_${i}`
    const n1 = lookup(ring1, k)
    const n2 = lookup(ring2, k)
    dist[n1] = (dist[n1] ?? 0) + 1
    if (n1 !== n2) moved++
  }
  return {
    distribution: dist,
    migrationPctOnAddNode: Number(((moved / Math.max(1, sampleKeyCount)) * 100).toFixed(1))
  }
}

/** N076: Connection Pool Queueing Theory (M/M/c) Modeler */
export function modelPoolQueueMmc(
  qps: number,
  avgQueryMs: number,
  poolSize: number
): { utilizationPct: number; saturated: boolean; recommendedPoolSize: number } {
  const serviceRatePerConn = 1000 / Math.max(0.5, avgQueryMs)
  const rho = qps / Math.max(1, poolSize * serviceRatePerConn)
  const recommended = Math.max(4, Math.ceil((qps / serviceRatePerConn) * 1.45))
  return {
    utilizationPct: Number((rho * 100).toFixed(1)),
    saturated: rho >= 0.85,
    recommendedPoolSize: recommended
  }
}

// ==================== N081–N090: Full-Stack API Contracts & Scaffolds ====================

/** N081/N082/N084/N085: Multi-target Full-Stack Contract Generator */
export function generateFullStackContract(
  table: string,
  columns: string[],
  kind: 'graphql' | 'fastapi' | 'trpc' | 'grpc' | 'react_admin' | 'asyncapi'
): string {
  const cls = table.replace(/(^|_)(\w)/g, (_, __, c: string) => c.toUpperCase())
  if (kind === 'graphql') {
    return `type ${cls} {\n${columns.map((c) => `  ${c}: String`).join('\n')}\n}\n\ntype Query {\n  list${cls}(limit: Int = 50, offset: Int = 0): [${cls}!]!\n  get${cls}(id: ID!): ${cls}\n}\n`
  }
  if (kind === 'grpc') {
    return `syntax = "proto3";\npackage dataharbor;\n\nmessage ${cls} {\n${columns.map((c, i) => `  string ${c} = ${i + 1};`).join('\n')}\n}\nmessage ${cls}Id { string id = 1; }\nmessage ${cls}List { repeated ${cls} items = 1; }\n\nservice ${cls}Service {\n  rpc Get${cls}(${cls}Id) returns (${cls});\n  rpc List${cls}(${cls}Id) returns (${cls}List);\n}\n`
  }
  if (kind === 'fastapi') {
    return `from fastapi import APIRouter\nfrom pydantic import BaseModel\n\nrouter = APIRouter(prefix="/${table}")\n\nclass ${cls}Dto(BaseModel):\n${columns.map((c) => `    ${c}: str | None = None`).join('\n')}\n\n@router.get("/")\ndef list_${table}(limit: int = 50):\n    return {"table": "${table}", "limit": limit}\n`
  }
  if (kind === 'trpc') {
    return `import { z } from 'zod';\nimport { router, publicProcedure } from './trpc';\n\nexport const ${table}Router = router({\n  list: publicProcedure.input(z.object({ limit: z.number().default(50) })).query(({ input }) => ({\n    table: '${table}', limit: input.limit\n  }))\n});\n`
  }
  if (kind === 'asyncapi') {
    return `asyncapi: '3.0.0'\ninfo:\n  title: ${cls} CDC Events\n  version: '1.0.0'\nchannels:\n  ${table}.changed:\n    address: cdc.${table}\n    messages:\n      ${cls}Event:\n        payload:\n          type: object\n          properties:\n${columns.map((c) => `            ${c}: { type: string }`).join('\n')}\n`
  }
  return `export function ${cls}AdminPage({ rows }: { rows: Record<string, unknown>[] }) {\n  return (\n    <table>\n      <thead><tr>${columns.map((c) => `<th>${c}</th>`).join('')}</tr></thead>\n      <tbody>{rows.map((r, i) => <tr key={i}>${columns.map((c) => `<td>{String(r.${c} ?? '')}</td>`).join('')}</tr>)}</tbody>\n    </table>\n  );\n}\n`
}

/** N086: Database-Driven Finite State Machine (FSM) SQL Guard */
export function generateFsmGuardSql(table: string, stateCol: string, transitions: [string, string][]): string {
  const allowed = transitions.map(([from, to]) => `(OLD.${stateCol} = '${from}' AND NEW.${stateCol} = '${to}')`).join(' OR ')
  return `CREATE TRIGGER trg_${table}_fsm_guard\nBEFORE UPDATE ON ${table}\nFOR EACH ROW\nWHEN OLD.${stateCol} <> NEW.${stateCol} AND NOT (${allowed || '1=0'})\nBEGIN\n  SELECT RAISE(ABORT, 'Illegal FSM state transition');\nEND;`
}

/** N087: Multi-Tenant PostgreSQL Row-Level Security (RLS) Generator */
export function generateMultiTenantRlsSql(table: string, tenantCol = 'tenant_id'): string {
  return `ALTER TABLE ${table} ENABLE ROW LEVEL SECURITY;\nCREATE POLICY ${table}_tenant_isolation ON ${table}\n  USING (${tenantCol} = current_setting('app.current_tenant_id', true));\nCREATE INDEX idx_${table}_${tenantCol} ON ${table} (${tenantCol});`
}

// ==================== N094–N099: Immersive & Interactive Utilities ====================

/** N094: Parse SQL into physical operator pipeline stages for animated flow visualization */
export function parseSqlPipelineStages(sql: string): { stage: string; detail: string; estRows: number }[] {
  const stages: { stage: string; detail: string; estRows: number }[] = []
  const fromM = sql.match(/\bFROM\s+([a-zA-Z0-9_.]+)/i)
  stages.push({ stage: 'Table Scan', detail: fromM?.[1] || 'source_table', estRows: 10000 })
  if (/\bJOIN\b/i.test(sql)) stages.push({ stage: 'Hash Join', detail: 'Build & Probe Hash Table', estRows: 12000 })
  if (/\bWHERE\b/i.test(sql)) stages.push({ stage: 'Filter', detail: 'Predicate Evaluation', estRows: 1800 })
  if (/\bGROUP\s+BY\b/i.test(sql)) stages.push({ stage: 'Hash Aggregate', detail: 'Group & Accumulate', estRows: 240 })
  if (/\bORDER\s+BY\b/i.test(sql)) stages.push({ stage: 'Sort', detail: 'Top-N Quicksort', estRows: 240 })
  if (/\bLIMIT\b/i.test(sql)) stages.push({ stage: 'Limit', detail: 'Output Truncation', estRows: 50 })
  stages.push({ stage: 'Project & Emit', detail: 'Result Grid Stream', estRows: 50 })
  return stages
}

/** N095: Built-in Interactive SQL Training Challenges */
export const SQL_CHALLENGES = [
  {
    id: 'ch1',
    title: 'Level 1: Active Revenue Sum',
    prompt: 'Write a SELECT returning a single column `total` equal to 150.',
    starterSql: 'SELECT 100 + 50 AS total;',
    expectedFirstValue: 150
  },
  {
    id: 'ch2',
    title: 'Level 2: Top-N Ranking',
    prompt: 'Write a SELECT returning at least 2 rows sorted descending.',
    starterSql: 'SELECT 2 AS n UNION ALL SELECT 1 AS n ORDER BY n DESC;',
    expectedMinRows: 2
  }
]

/** N096: Cross-Dialect Regex Tester */
export function testCrossDialectRegex(pattern: string, samples: string[]): { sample: string; matched: boolean; groups: string[] }[] {
  const re = new RegExp(pattern)
  return samples.map((s) => {
    const m = s.match(re)
    return { sample: s, matched: Boolean(m), groups: m ? Array.from(m).slice(1) : [] }
  })
}

/** N097: Business Calendar Dimension Table (dim_date) Generator */
export function generateDimDateSql(year: number, fiscalStartMonth = 1): string {
  const rows: string[] = []
  const start = new Date(Date.UTC(year, 0, 1))
  for (let d = 0; d < 14; d++) {
    const cur = new Date(start.getTime() + d * 86400000)
    const iso = cur.toISOString().slice(0, 10)
    const dow = cur.getUTCDay()
    const isWeekend = dow === 0 || dow === 6 ? 1 : 0
    const month = cur.getUTCMonth() + 1
    const fiscalQ = Math.floor(((month - fiscalStartMonth + 12) % 12) / 3) + 1
    rows.push(`('${iso}', ${year}, ${month}, ${Math.ceil(month / 3)}, 'FY${year}Q${fiscalQ}', ${isWeekend})`)
  }
  return `CREATE TABLE IF NOT EXISTS dim_date (\n  date_key DATE PRIMARY KEY,\n  year_num INT,\n  month_num INT,\n  quarter_num INT,\n  fiscal_quarter VARCHAR(10),\n  is_weekend TINYINT\n);\nINSERT INTO dim_date VALUES\n  ${rows.join(',\n  ')};`
}

/** N099: Accessibility Natural-Language Summary for TTS */
export function summarizeRowsForSpeech(columns: string[], rows: Record<string, SqlValue>[]): string {
  if (rows.length === 0) return 'The query returned zero rows.'
  const firstCol = columns[0]
  const numCol = columns.find((c) => typeof rows[0][c] === 'number')
  if (numCol) {
    const vals = rows.map((r) => Number(r[numCol])).filter(Number.isFinite)
    const sum = vals.reduce((a, b) => a + b, 0)
    const max = Math.max(...vals)
    const min = Math.min(...vals)
    return `Returned ${rows.length} rows across ${columns.length} columns. Column ${numCol} ranges from ${min} to ${max}, with a total of ${sum.toFixed(2)}.`
  }
  return `Returned ${rows.length} rows across ${columns.length} columns. First column is ${firstCol}.`
}
