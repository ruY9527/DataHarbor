import crypto from 'node:crypto'
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { basename, dirname, extname, join } from 'node:path'
import type { SqlValue } from '@shared/types'
import type { ConnectionManager } from './connection-manager'

export interface VectorRecord {
  id: string
  label?: string
  text?: string
  vector: number[]
}

/**
 * DataHarbor v5.0 Frontier Backend Service (Pure Node.js, ZERO Electron imports).
 * Powers Vector/Embedding Lab (N001-N010), Streaming/CDC (N011-N020),
 * Lakehouse/Columnar (N021-N030), Zero-Trust Crypto/DP/Ledger (N061-N070),
 * and Local Database Git Branching (N091).
 */
export class V5FrontierService {
  private readonly connections: ConnectionManager

  constructor(connections: ConnectionManager) {
    this.connections = connections
  }

  // ==================== N001–N010: AI Vector & Embedding Lab ====================

  /** N002: Multi-metric vector similarity search (Cosine / L2 / Inner Product) */
  vectorSearch(
    records: VectorRecord[],
    query: number[],
    metric: 'cosine' | 'l2' | 'ip' = 'cosine',
    topK = 10
  ): { id: string; label?: string; text?: string; score: number }[] {
    const qNorm = Math.sqrt(query.reduce((s, v) => s + v * v, 0)) || 1
    const scored = records.map((r) => {
      const len = Math.min(r.vector.length, query.length)
      let dot = 0
      let rSq = 0
      let l2Sq = 0
      for (let i = 0; i < len; i++) {
        const a = r.vector[i]
        const b = query[i]
        dot += a * b
        rSq += a * a
        l2Sq += (a - b) * (a - b)
      }
      const score =
        metric === 'cosine'
          ? dot / (qNorm * (Math.sqrt(rSq) || 1))
          : metric === 'ip'
            ? dot
            : -Math.sqrt(l2Sq)
      return { id: r.id, label: r.label, text: r.text, score: Number(score.toFixed(5)) }
    })
    scored.sort((a, b) => b.score - a.score)
    return scored.slice(0, topK)
  }

  /** N003: HNSW / IVFFlat index parameter & memory estimator */
  tuneVectorIndex(params: {
    indexType: 'hnsw' | 'ivfflat'
    dimensions: number
    vectorCount: number
    m?: number
    efConstruction?: number
    efSearch?: number
    nlist?: number
    nprobe?: number
  }): {
    estimatedRamMb: number
    estimatedRecallPct: number
    estimatedLatencyMs: number
    ddlPgVector: string
  } {
    const rawMb = (params.vectorCount * params.dimensions * 4) / (1024 * 1024)
    if (params.indexType === 'hnsw') {
      const m = params.m ?? 16
      const efC = params.efConstruction ?? 64
      const efS = params.efSearch ?? 40
      const graphMb = (params.vectorCount * m * 2 * 8) / (1024 * 1024)
      const recall = Math.min(99.8, Number((82 + Math.log2(Math.max(2, efS)) * 3.1 + m * 0.2).toFixed(1)))
      const latency = Number((0.4 + Math.log10(Math.max(10, params.vectorCount)) * (efS / 45)).toFixed(2))
      return {
        estimatedRamMb: Number((rawMb + graphMb).toFixed(2)),
        estimatedRecallPct: recall,
        estimatedLatencyMs: latency,
        ddlPgVector: `CREATE INDEX idx_vec_hnsw ON documents USING hnsw (embedding vector_cosine_ops) WITH (m = ${m}, ef_construction = ${efC});\nSET hnsw.ef_search = ${efS};`
      }
    }
    const nlist = params.nlist ?? Math.max(16, Math.round(Math.sqrt(params.vectorCount)))
    const nprobe = params.nprobe ?? Math.max(1, Math.round(Math.sqrt(nlist)))
    const recall = Math.min(99.5, Number((65 + (nprobe / Math.max(1, nlist)) * 34).toFixed(1)))
    const latency = Number((0.5 + (params.vectorCount / Math.max(1, nlist)) * nprobe * 0.0004).toFixed(2))
    return {
      estimatedRamMb: Number((rawMb * 1.12).toFixed(2)),
      estimatedRecallPct: recall,
      estimatedLatencyMs: latency,
      ddlPgVector: `CREATE INDEX idx_vec_ivf ON documents USING ivfflat (embedding vector_cosine_ops) WITH (lists = ${nlist});\nSET ivfflat.probes = ${nprobe};`
    }
  }

  /** N004: Deterministic 2D PCA projection for vector cluster visualization */
  projectVectors2d(records: VectorRecord[]): { id: string; label?: string; x: number; y: number }[] {
    if (records.length === 0) return []
    const dim = records[0].vector.length
    if (dim === 0) return []
    const mean = new Array<number>(dim).fill(0)
    for (const r of records) {
      for (let j = 0; j < dim; j++) mean[j] += r.vector[j] ?? 0
    }
    for (let j = 0; j < dim; j++) mean[j] /= records.length
    const centered = records.map((r) => r.vector.map((v, j) => (v ?? 0) - mean[j]))

    const powerVec = (data: number[][], seed: number): number[] => {
      let v = Array.from({ length: dim }, (_, i) => Math.sin((i + 1) * seed) + 0.5)
      for (let iter = 0; iter < 15; iter++) {
        const next = new Array<number>(dim).fill(0)
        for (const row of data) {
          let proj = 0
          for (let j = 0; j < dim; j++) proj += row[j] * v[j]
          for (let j = 0; j < dim; j++) next[j] += proj * row[j]
        }
        const norm = Math.sqrt(next.reduce((s, x) => s + x * x, 0)) || 1
        v = next.map((x) => x / norm)
      }
      return v
    }

    const pc1 = powerVec(centered, 1.7)
    const deflated = centered.map((row) => {
      const p = row.reduce((s, x, j) => s + x * pc1[j], 0)
      return row.map((x, j) => x - p * pc1[j])
    })
    const pc2 = powerVec(deflated, 3.1)

    return records.map((r, i) => ({
      id: r.id,
      label: r.label,
      x: Number(centered[i].reduce((s, v, j) => s + v * pc1[j], 0).toFixed(4)),
      y: Number(centered[i].reduce((s, v, j) => s + v * pc2[j], 0).toFixed(4))
    }))
  }

  /** N005: Document Chunking Strategy Lab */
  chunkDocument(
    text: string,
    strategy: 'fixed' | 'recursive' | 'markdown' | 'semantic',
    chunkSize = 200,
    overlap = 30
  ): { index: number; text: string; approxTokens: number }[] {
    const size = Math.max(40, chunkSize)
    const ov = Math.min(Math.max(0, overlap), Math.floor(size / 2))
    let parts: string[] = []
    if (strategy === 'markdown') {
      parts = text.split(/(?=^#{1,6}\s)/m).map((s) => s.trim()).filter(Boolean)
    } else if (strategy === 'recursive' || strategy === 'semantic') {
      const paras = text.split(/\n\s*\n/).map((s) => s.trim()).filter(Boolean)
      let cur = ''
      for (const p of paras) {
        if ((cur + '\n\n' + p).length > size && cur) {
          parts.push(cur.trim())
          cur = cur.slice(-ov) + '\n' + p
        } else {
          cur = cur ? `${cur}\n\n${p}` : p
        }
      }
      if (cur.trim()) parts.push(cur.trim())
    } else {
      for (let i = 0; i < text.length; i += Math.max(1, size - ov)) {
        parts.push(text.slice(i, i + size))
      }
    }
    return parts.map((p, index) => ({
      index,
      text: p,
      approxTokens: Math.max(1, Math.ceil(p.length / 4))
    }))
  }

  /** N006: Hybrid Search (BM25 + Vector) Reciprocal Rank Fusion */
  hybridSearchRrf(
    bm25Ids: string[],
    vectorIds: string[],
    k = 60
  ): { id: string; rrfScore: number; bm25Rank: number | null; vectorRank: number | null }[] {
    const allIds = Array.from(new Set([...bm25Ids, ...vectorIds]))
    const res = allIds.map((id) => {
      const bIdx = bm25Ids.indexOf(id)
      const vIdx = vectorIds.indexOf(id)
      const bScore = bIdx >= 0 ? 1 / (k + bIdx + 1) : 0
      const vScore = vIdx >= 0 ? 1 / (k + vIdx + 1) : 0
      return {
        id,
        rrfScore: Number((bScore + vScore).toFixed(6)),
        bm25Rank: bIdx >= 0 ? bIdx + 1 : null,
        vectorRank: vIdx >= 0 ? vIdx + 1 : null
      }
    })
    res.sort((a, b) => b.rrfScore - a.rrfScore)
    return res
  }

  /** N007 & N008: Vector Quantization Simulator (FP16 / SQ8 / Binary) & Recall/Cosine Error */
  simulateQuantization(
    vectors: number[][],
    mode: 'fp16' | 'sq8' | 'binary'
  ): { compressionRatio: number; avgCosinePreserved: number; ramSavedPct: number } {
    if (vectors.length === 0) return { compressionRatio: 1, avgCosinePreserved: 1, ramSavedPct: 0 }
    const ratio = mode === 'fp16' ? 2 : mode === 'sq8' ? 4 : 32
    let cosSum = 0
    for (const v of vectors) {
      const min = Math.min(...v)
      const max = Math.max(...v)
      const span = max - min || 1
      const q = v.map((x) => {
        if (mode === 'binary') return x >= 0 ? 1 : -1
        if (mode === 'sq8') return min + (Math.round(((x - min) / span) * 255) / 255) * span
        return Math.round(x * 1000) / 1000
      })
      const dot = v.reduce((s, x, i) => s + x * q[i], 0)
      const n1 = Math.sqrt(v.reduce((s, x) => s + x * x, 0)) || 1
      const n2 = Math.sqrt(q.reduce((s, x) => s + x * x, 0)) || 1
      cosSum += dot / (n1 * n2)
    }
    return {
      compressionRatio: ratio,
      avgCosinePreserved: Number((cosSum / vectors.length).toFixed(4)),
      ramSavedPct: Number(((1 - 1 / ratio) * 100).toFixed(1))
    }
  }

  // ==================== N011–N020: Streaming & CDC Workbench ====================

  /** N013: Debezium CDC Connector JSON Generator */
  generateDebeziumConfig(params: {
    dbType: 'mysql' | 'postgres' | 'mongodb'
    name: string
    host: string
    port: number
    database: string
    tables: string[]
    topicPrefix: string
  }): string {
    const connectorClass =
      params.dbType === 'postgres'
        ? 'io.debezium.connector.postgresql.PostgresConnector'
        : params.dbType === 'mongodb'
          ? 'io.debezium.connector.mongodb.MongoDbConnector'
          : 'io.debezium.connector.mysql.MySqlConnector'
    return JSON.stringify(
      {
        name: params.name || 'dataharbor-cdc-connector',
        config: {
          'connector.class': connectorClass,
          'database.hostname': params.host || '127.0.0.1',
          'database.port': String(params.port || 3306),
          'database.dbname': params.database,
          'table.include.list': params.tables.join(','),
          'topic.prefix': params.topicPrefix || 'dh_cdc',
          'snapshot.mode': 'initial',
          'tombstones.on.delete': 'false'
        }
      },
      null,
      2
    )
  }

  /** N014: Stream Window Aggregator Simulator (Tumbling / Sliding / Session) */
  simulateStreamWindows(
    events: { ts: number; key: string; value: number }[],
    windowType: 'tumbling' | 'sliding' | 'session',
    sizeSec = 60
  ): { windowStart: number; windowEnd: number; key: string; count: number; sum: number }[] {
    const sizeMs = Math.max(1, sizeSec) * 1000
    const sorted = [...events].sort((a, b) => a.ts - b.ts)
    if (windowType === 'session') {
      const out: { windowStart: number; windowEnd: number; key: string; count: number; sum: number }[] = []
      const byKey = new Map<string, typeof sorted>()
      for (const e of sorted) {
        const arr = byKey.get(e.key) ?? []
        arr.push(e)
        byKey.set(e.key, arr)
      }
      for (const [key, list] of byKey.entries()) {
        let cur = { windowStart: list[0].ts, windowEnd: list[0].ts + sizeMs, key, count: 1, sum: list[0].value }
        for (let i = 1; i < list.length; i++) {
          if (list[i].ts <= cur.windowEnd) {
            cur.windowEnd = list[i].ts + sizeMs
            cur.count++
            cur.sum += list[i].value
          } else {
            out.push(cur)
            cur = { windowStart: list[i].ts, windowEnd: list[i].ts + sizeMs, key, count: 1, sum: list[i].value }
          }
        }
        out.push(cur)
      }
      return out
    }
    const buckets = new Map<string, { windowStart: number; windowEnd: number; key: string; count: number; sum: number }>()
    const step = windowType === 'sliding' ? Math.max(1000, Math.floor(sizeMs / 2)) : sizeMs
    for (const e of sorted) {
      const ws = Math.floor(e.ts / step) * step
      const bk = `${e.key}::${ws}`
      const cur = buckets.get(bk) ?? { windowStart: ws, windowEnd: ws + sizeMs, key: e.key, count: 0, sum: 0 }
      cur.count++
      cur.sum = Number((cur.sum + e.value).toFixed(4))
      buckets.set(bk, cur)
    }
    return Array.from(buckets.values()).sort((a, b) => a.windowStart - b.windowStart)
  }

  /** N015: Schema Registry Compatibility Checker */
  checkSchemaCompatibility(
    oldFields: { name: string; type: string; required?: boolean }[],
    newFields: { name: string; type: string; required?: boolean }[],
    mode: 'BACKWARD' | 'FORWARD' | 'FULL'
  ): { compatible: boolean; issues: string[] } {
    const oldMap = new Map(oldFields.map((f) => [f.name, f]))
    const newMap = new Map(newFields.map((f) => [f.name, f]))
    const issues: string[] = []
    for (const nf of newFields) {
      const of = oldMap.get(nf.name)
      if (!of && nf.required && (mode === 'BACKWARD' || mode === 'FULL')) {
        issues.push(`Added required field "${nf.name}" without default breaks ${mode} compatibility.`)
      }
      if (of && of.type !== nf.type) {
        issues.push(`Field "${nf.name}" changed type from ${of.type} to ${nf.type}.`)
      }
    }
    for (const of of oldFields) {
      if (!newMap.has(of.name) && of.required && (mode === 'FORWARD' || mode === 'FULL')) {
        issues.push(`Removed required field "${of.name}" breaks ${mode} compatibility.`)
      }
    }
    return { compatible: issues.length === 0, issues }
  }

  /** N020: Idempotency Key Duplicate & Out-of-Order Detector */
  detectStreamIdempotency(events: { id: string; seq: number }[]): {
    duplicateIds: string[]
    outOfOrderSeqs: number[]
    dedupTableDdl: string
  } {
    const seen = new Set<string>()
    const dups = new Set<string>()
    const outOfOrder: number[] = []
    let maxSeq = -Infinity
    for (const e of events) {
      if (seen.has(e.id)) dups.add(e.id)
      seen.add(e.id)
      if (e.seq < maxSeq) outOfOrder.push(e.seq)
      else maxSeq = e.seq
    }
    return {
      duplicateIds: Array.from(dups),
      outOfOrderSeqs: outOfOrder,
      dedupTableDdl: `CREATE TABLE consumer_idempotency_keys (\n  event_id VARCHAR(128) PRIMARY KEY,\n  processed_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP\n);`
    }
  }

  // ==================== N021–N030: Lakehouse & Columnar Storage ====================

  /** N021/N029: Inspect local Parquet / Arrow / JSON / CSV file structure */
  inspectColumnarFile(filePath: string): {
    fileName: string
    format: string
    sizeBytes: number
    magicHeader: string
    footerLengthBytes?: number
    summary: string
  } {
    if (!existsSync(filePath)) throw new Error(`File not found: ${filePath}`)
    const stat = statSync(filePath)
    const buf = readFileSync(filePath)
    const magicStart = buf.subarray(0, 6).toString('ascii')
    const magicEnd = buf.subarray(Math.max(0, buf.length - 4)).toString('ascii')
    if (magicStart.startsWith('PAR1') && magicEnd === 'PAR1') {
      const footerLen = buf.length >= 8 ? buf.readUInt32LE(buf.length - 8) : 0
      return {
        fileName: basename(filePath),
        format: 'Apache Parquet',
        sizeBytes: stat.size,
        magicHeader: 'PAR1',
        footerLengthBytes: footerLen,
        summary: `Valid Parquet binary (${stat.size}B, Thrift Footer=${footerLen}B).`
      }
    }
    if (magicStart.startsWith('ARROW1')) {
      return {
        fileName: basename(filePath),
        format: 'Apache Arrow IPC / Feather',
        sizeBytes: stat.size,
        magicHeader: 'ARROW1',
        summary: `Valid Arrow IPC zero-copy columnar file (${stat.size}B).`
      }
    }
    return {
      fileName: basename(filePath),
      format: extname(filePath).toUpperCase().replace('.', '') || 'UNKNOWN',
      sizeBytes: stat.size,
      magicHeader: magicStart.replace(/[^\x20-\x7e]/g, '.'),
      summary: `Inspected local file (${stat.size} bytes).`
    }
  }

  /** N022/N025: Parse Apache Iceberg metadata.json for Time Travel & Partition Evolution */
  parseIcebergMetadata(jsonStr: string): {
    formatVersion: number
    tableUuid: string
    currentSnapshotId: string | null
    snapshots: { id: string; timestampMs: number; parentId?: string; operation?: string }[]
    partitionSpecs: { specId: number; fields: string[] }[]
  } {
    const meta = JSON.parse(jsonStr) as {
      'format-version'?: number
      'table-uuid'?: string
      'current-snapshot-id'?: string | number
      snapshots?: { 'snapshot-id': string | number; 'timestamp-ms': number; 'parent-snapshot-id'?: string | number; summary?: { operation?: string } }[]
      'partition-specs'?: { 'spec-id': number; fields: { name: string; transform: string }[] }[]
    }
    return {
      formatVersion: meta['format-version'] ?? 2,
      tableUuid: meta['table-uuid'] ?? 'unknown',
      currentSnapshotId: meta['current-snapshot-id'] !== undefined ? String(meta['current-snapshot-id']) : null,
      snapshots: (meta.snapshots ?? []).map((s) => ({
        id: String(s['snapshot-id']),
        timestampMs: s['timestamp-ms'],
        parentId: s['parent-snapshot-id'] !== undefined ? String(s['parent-snapshot-id']) : undefined,
        operation: s.summary?.operation
      })),
      partitionSpecs: (meta['partition-specs'] ?? []).map((p) => ({
        specId: p['spec-id'],
        fields: (p.fields ?? []).map((f) => `${f.transform}(${f.name})`)
      }))
    }
  }

  /** N026/N027/N028: Lakehouse Compaction, Parquet Predicate Pushdown & Orphan Scanner */
  simulateLakehouseOps(req: {
    fileSizesMb: number[]
    targetSizeMb: number
    rowGroups?: { id: number; min: number; max: number }[]
    filterVal?: number
    storageFiles?: string[]
    manifestFiles?: string[]
  }): {
    smallFilesCount: number
    smallFilesPct: number
    compactedFileCount: number
    estimatedSpeedup: number
    pushdownSkippedGroups: number
    pushdownSkipRatePct: number
    orphanFiles: string[]
  } {
    const small = req.fileSizesMb.filter((s) => s < req.targetSizeMb * 0.25)
    const totalMb = req.fileSizesMb.reduce((a, b) => a + b, 0)
    const compacted = Math.max(1, Math.ceil(totalMb / Math.max(1, req.targetSizeMb)))
    const speedup = Number(Math.max(1, req.fileSizesMb.length / compacted).toFixed(2))
    const rgs = req.rowGroups ?? []
    const skipped =
      req.filterVal !== undefined
        ? rgs.filter((g) => req.filterVal! < g.min || req.filterVal! > g.max).length
        : 0
    const manifestSet = new Set(req.manifestFiles ?? [])
    const orphans = (req.storageFiles ?? []).filter((f) => !manifestSet.has(f))
    return {
      smallFilesCount: small.length,
      smallFilesPct: req.fileSizesMb.length ? Number(((small.length / req.fileSizesMb.length) * 100).toFixed(1)) : 0,
      compactedFileCount: compacted,
      estimatedSpeedup: speedup,
      pushdownSkippedGroups: skipped,
      pushdownSkipRatePct: rgs.length ? Number(((skipped / rgs.length) * 100).toFixed(1)) : 0,
      orphanFiles: orphans
    }
  }

  // ==================== N061–N070: Zero-Trust Crypto, Differential Privacy & Ledger ====================

  /** N061: Client-Side Field-Level Envelope Encryption (AES-256-GCM) */
  csfleTransform(value: string, keySeed: string, mode: 'encrypt' | 'decrypt'): string {
    const key = crypto.createHash('sha256').update(keySeed || 'default-dek').digest()
    if (mode === 'encrypt') {
      const iv = crypto.randomBytes(12)
      const cipher = crypto.createCipheriv('aes-256-gcm', key, iv)
      const enc = Buffer.concat([cipher.update(value, 'utf8'), cipher.final()])
      const tag = cipher.getAuthTag()
      return `csfle:v1:${iv.toString('base64')}:${tag.toString('base64')}:${enc.toString('base64')}`
    }
    const parts = value.split(':')
    if (parts.length !== 5 || parts[0] !== 'csfle') throw new Error('Invalid CSFLE ciphertext format.')
    const decipher = crypto.createDecipheriv('aes-256-gcm', key, Buffer.from(parts[2], 'base64'))
    decipher.setAuthTag(Buffer.from(parts[3], 'base64'))
    return Buffer.concat([decipher.update(Buffer.from(parts[4], 'base64')), decipher.final()]).toString('utf8')
  }

  /** N062: Blind Index (Truncated HMAC-SHA256) for encrypted equality lookup */
  generateBlindIndex(value: string, hmacSecret: string, table = 'users', col = 'email'): {
    blindIndexHex: string
    lookupSql: string
  } {
    const hex = crypto
      .createHmac('sha256', hmacSecret || 'blind-key')
      .update(value.trim().toLowerCase())
      .digest('hex')
      .slice(0, 16)
    return {
      blindIndexHex: hex,
      lookupSql: `SELECT * FROM ${table} WHERE ${col}_bidx = '${hex}';`
    }
  }

  /** N063: Differential Privacy (Laplace / Gaussian) Simulator */
  simulateDifferentialPrivacy(
    trueValue: number,
    sensitivity: number,
    epsilon: number,
    mechanism: 'laplace' | 'gaussian' = 'laplace'
  ): { noisyValue: number; noiseDelta: number; scale: number } {
    const eps = Math.max(0.01, epsilon)
    const scale = sensitivity / eps
    let noise = 0
    if (mechanism === 'laplace') {
      const u = Math.random() - 0.5
      noise = -scale * Math.sign(u) * Math.log(1 - 2 * Math.abs(u))
    } else {
      const u1 = Math.max(1e-12, Math.random())
      const u2 = Math.random()
      const z = Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2)
      noise = z * scale
    }
    return {
      noisyValue: Number((trueValue + noise).toFixed(4)),
      noiseDelta: Number(noise.toFixed(4)),
      scale: Number(scale.toFixed(4))
    }
  }

  /** N064: K-Anonymity & L-Diversity Risk Auditor */
  auditKAnonymity(
    rows: Record<string, SqlValue>[],
    quasiIdentifiers: string[],
    sensitiveCol?: string
  ): { minK: number; minL: number; riskyGroups: { key: string; k: number; l: number }[] } {
    const groups = new Map<string, Record<string, SqlValue>[]>()
    for (const r of rows) {
      const key = quasiIdentifiers.map((q) => String(r[q] ?? 'NULL')).join('|')
      const arr = groups.get(key) ?? []
      arr.push(r)
      groups.set(key, arr)
    }
    let minK = Infinity
    let minL = Infinity
    const riskyGroups: { key: string; k: number; l: number }[] = []
    for (const [key, list] of groups.entries()) {
      const k = list.length
      const l = sensitiveCol ? new Set(list.map((r) => String(r[sensitiveCol] ?? 'NULL'))).size : k
      if (k < minK) minK = k
      if (l < minL) minL = l
      if (k < 3 || (sensitiveCol && l < 2)) riskyGroups.push({ key, k, l })
    }
    return {
      minK: groups.size ? minK : 0,
      minL: groups.size ? minL : 0,
      riskyGroups
    }
  }

  /** N065: Merkle Tree Root & Tamper-Proof Inclusion Proof */
  buildMerkleTree(rows: Record<string, SqlValue>[]): {
    root: string
    leafCount: number
    firstLeafHash: string
    firstLeafProof: string[]
  } {
    const sha = (s: string) => crypto.createHash('sha256').update(s).digest('hex')
    if (rows.length === 0) return { root: sha('EMPTY'), leafCount: 0, firstLeafHash: '', firstLeafProof: [] }
    let level = rows.map((r) => sha(JSON.stringify(r)))
    const firstLeafHash = level[0]
    const proof: string[] = []
    let idx = 0
    while (level.length > 1) {
      const siblingIdx = idx % 2 === 0 ? Math.min(idx + 1, level.length - 1) : idx - 1
      proof.push(level[siblingIdx])
      const next: string[] = []
      for (let i = 0; i < level.length; i += 2) {
        const left = level[i]
        const right = level[i + 1] ?? left
        next.push(sha(left + right))
      }
      idx = Math.floor(idx / 2)
      level = next
    }
    return { root: level[0], leafCount: rows.length, firstLeafHash, firstLeafProof: proof }
  }

  /** N066: Immutable Ledger Chain Verifier */
  verifyLedgerChain(entries: { id: string; payload: string; prevHash: string; rowHash: string }[]): {
    valid: boolean
    tamperedIds: string[]
  } {
    const sha = (s: string) => crypto.createHash('sha256').update(s).digest('hex')
    const tamperedIds: string[] = []
    let expectedPrev = 'GENESIS'
    for (const e of entries) {
      const expected = sha(`${expectedPrev}|${e.payload}`)
      if (e.prevHash !== expectedPrev || e.rowHash !== expected) tamperedIds.push(e.id)
      expectedPrev = e.rowHash
    }
    return { valid: tamperedIds.length === 0, tamperedIds }
  }

  /** N067: Numeric Dataset Watermark Embed & Extract */
  watermarkNumericRows(
    values: number[],
    recipientId: string
  ): { watermarked: number[]; fingerprintHex: string } {
    const fp = crypto.createHash('sha256').update(recipientId).digest('hex').slice(0, 8)
    const bits = parseInt(fp.slice(0, 4), 16)
    const watermarked = values.map((v, i) => {
      const bit = (bits >> (i % 16)) & 1
      return Number((v + (bit ? 0.0001 : 0.0002)).toFixed(4))
    })
    return { watermarked, fingerprintHex: fp }
  }

  /** N070: Additive Homomorphic Encrypted Sum Demo */
  homomorphicSumDemo(values: number[]): {
    plainSum: number
    ciphertexts: string[]
    encryptedProductMod: string
    decryptedSum: number
  } {
    // Simplified Paillier-like additive homomorphism in Z_{n^2} with n = 1000003, g = n + 1
    const n = 1000003n
    const n2 = n * n
    const g = n + 1n
    let acc = 1n
    const ciphertexts: string[] = []
    for (const v of values) {
      const m = BigInt(Math.max(0, Math.round(v)))
      // (1 + n)^m mod n^2 === (1 + m*n) mod n^2
      const c = (1n + ((m * n) % n2)) % n2
      ciphertexts.push(c.toString(16))
      acc = (acc * c) % n2
    }
    const decrypted = Number(((acc - 1n) / n) % n)
    const plainSum = values.reduce((a, b) => a + Math.max(0, Math.round(b)), 0)
    void g
    return { plainSum, ciphertexts, encryptedProductMod: acc.toString(16), decryptedSum: decrypted }
  }

  // ==================== N091: Local Database Git Branching ====================

  createDbBranch(connectionId: string, branchName: string): { branchName: string; branchPath: string } {
    const cfg = this.connections.getConfig(connectionId)
    if (cfg.dbType !== 'sqlite' || !cfg.filePath || !existsSync(cfg.filePath)) {
      throw new Error('Local DB branching currently supports file-backed SQLite databases.')
    }
    const safeName = branchName.trim().replace(/[^a-zA-Z0-9_-]/g, '_')
    if (!safeName) throw new Error('Invalid branch name.')
    const branchDir = join(dirname(cfg.filePath), '.dh_branches')
    mkdirSync(branchDir, { recursive: true })
    const branchPath = join(branchDir, `${safeName}.sqlite`)
    copyFileSync(cfg.filePath, branchPath)
    return { branchName: safeName, branchPath }
  }

  listDbBranches(connectionId: string): { name: string; path: string; sizeBytes: number; mtimeMs: number }[] {
    const cfg = this.connections.getConfig(connectionId)
    if (cfg.dbType !== 'sqlite' || !cfg.filePath) return []
    const branchDir = join(dirname(cfg.filePath), '.dh_branches')
    if (!existsSync(branchDir)) return []
    return readdirSync(branchDir)
      .filter((f) => f.endsWith('.sqlite'))
      .map((f) => {
        const p = join(branchDir, f)
        const st = statSync(p)
        return { name: f.replace(/\.sqlite$/, ''), path: p, sizeBytes: st.size, mtimeMs: st.mtimeMs }
      })
  }
}
