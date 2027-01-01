import React, { useState } from 'react'
import {
  Cpu,
  Radio,
  HardDrive,
  BarChart3,
  Share2,
  Activity,
  Lock,
  DollarSign,
  Code2,
  GitBranch,
  Volume2,
  Mic,
  KeyRound
} from 'lucide-react'
import { useWorkbenchStore } from '../../stores/workbench'
import {
  calculateCloudDbTco,
  computeAbTestSignificance,
  computeAttribution,
  computeCohortRetention,
  computeFftDominantPeriods,
  computeFunnelConversion,
  computePageRank,
  computeRootCauseContribution,
  computeStateDurations,
  convertCypherToGremlin,
  detectBollingerAnomalies,
  detectDirectedCycles,
  detectGraphCommunities,
  downsampleLttb,
  estimateServerlessScanCost,
  findDijkstraShortestPath,
  generateDimDateSql,
  generateFsmGuardSql,
  generateFullStackContract,
  generateMultiTenantRlsSql,
  generateScdType2Sql,
  generateSemanticModelYaml,
  modelPoolQueueMmc,
  parseDbtModelDag,
  parseSqlPipelineStages,
  simulateAsofJoin,
  simulateConsistentHashRing,
  SQL_CHALLENGES,
  summarizeRowsForSpeech,
  testCrossDialectRegex
} from '../../lib/v5-engines'

type V5Domain =
  | 'vector'
  | 'stream'
  | 'lakehouse'
  | 'olap'
  | 'graph'
  | 'iot'
  | 'crypto'
  | 'finops'
  | 'contracts'
  | 'branch_ux'

/**
 * DataHarbor v5.0 Frontier Studio (N001–N100):
 * 10 brand-new frontier domains completely independent of F001-F400 / O001-O100.
 */
export const FrontierHubTab: React.FC = () => {
  const { activeConnectionId, activeDatabase, openSqlTab, pushToast } = useWorkbenchStore()
  const [domain, setDomain] = useState<V5Domain>('vector')
  const [out, setOut] = useState('')

  // N001-N010 Vector state
  const [vecDim, setVecDim] = useState(1536)
  const [vecCount, setVecCount] = useState(100000)
  const [chunkText, setChunkText] = useState('# Intro\nDataHarbor v5 adds vector search.\n\n# Architecture\nPure Node.js engines power local analytics.')
  const [pcaPoints, setPcaPoints] = useState<{ id: string; label?: string; x: number; y: number }[]>([])

  // N011-N020 Streaming/CDC state
  const [cdcDb, setCdcDb] = useState<'mysql' | 'postgres' | 'mongodb'>('postgres')
  const [cdcTables, setCdcTables] = useState('public.orders,public.payments')

  // N021-N030 Lakehouse state
  const [icebergJson, setIcebergJson] = useState(
    '{"format-version":2,"table-uuid":"tbl-001","current-snapshot-id":2,"snapshots":[{"snapshot-id":1,"timestamp-ms":1700000000000,"summary":{"operation":"append"}},{"snapshot-id":2,"timestamp-ms":1700086400000,"parent-snapshot-id":1,"summary":{"operation":"overwrite"}}],"partition-specs":[{"spec-id":0,"fields":[{"name":"created_at","transform":"day"}]}]}'
  )

  // N031-N040 Semantic/OLAP state
  const [abCtrlN, setAbCtrlN] = useState(1000)
  const [abCtrlC, setAbCtrlC] = useState(120)
  const [abVarN, setAbVarN] = useState(1000)
  const [abVarC, setAbVarC] = useState(158)

  // N041-N050 Graph state
  const [graphNodes] = useState(['Alice', 'Bob', 'Carol', 'Dave', 'Eve'])
  const [graphEdges] = useState([
    { source: 'Alice', target: 'Bob', weight: 2 },
    { source: 'Bob', target: 'Carol', weight: 3 },
    { source: 'Carol', target: 'Alice', weight: 1 },
    { source: 'Bob', target: 'Dave', weight: 4 },
    { source: 'Dave', target: 'Eve', weight: 2 }
  ])
  const [cypherIn, setCypherIn] = useState('MATCH (u:User)-[:PAID]->(m:Merchant) RETURN u, m')

  // N051-N060 IoT Time-Series state
  const [tsInput, setTsInput] = useState('20,21,20.5,22,21.2,48.5,20.8,21.1,20.9,21.5,19.8,21.0')
  const [bollingerPts, setBollingerPts] = useState<ReturnType<typeof detectBollingerAnomalies>>([])

  // N061-N070 Crypto/Privacy/Ledger state
  const [csfleInput, setCsfleInput] = useState('alice@secret.io')
  const [csfleKey, setCsfleKey] = useState('my-local-dek-2027')
  const [dpEps, setDpEps] = useState(1.0)

  // N071-N080 FinOps state
  const [tcoCpu, setTcoCpu] = useState(8)
  const [tcoRam, setTcoRam] = useState(32)
  const [tcoStorage, setTcoStorage] = useState(500)
  const [scanGb, setScanGb] = useState(250)

  // N081-N090 Contracts state
  const [contractTable, setContractTable] = useState('orders')
  const [contractCols, setContractCols] = useState('id,user_id,amount,status,created_at')

  // N091-N100 Branching & Immersive state
  const [branchName, setBranchName] = useState('feat_experiment')
  const [branches, setBranches] = useState<{ name: string; path: string; sizeBytes: number }[]>([])
  const [pipelineSql, setPipelineSql] = useState('SELECT u.id, COUNT(o.id) FROM users u JOIN orders o ON u.id = o.user_id WHERE o.amount > 100 GROUP BY u.id ORDER BY 2 DESC LIMIT 20;')
  const [regexPat, setRegexPat] = useState('^ORD-(\\d{4})$')
  const [challengeSql, setChallengeSql] = useState(SQL_CHALLENGES[0].starterSql)
  const [voiceTranscript, setVoiceTranscript] = useState('')

  const nav: { id: V5Domain; label: string; icon: React.ReactNode }[] = [
    { id: 'vector', label: '1. Vector/AI (N001-10)', icon: <Cpu className="w-3.5 h-3.5" /> },
    { id: 'stream', label: '2. Stream/CDC (N011-20)', icon: <Radio className="w-3.5 h-3.5" /> },
    { id: 'lakehouse', label: '3. Lakehouse (N021-30)', icon: <HardDrive className="w-3.5 h-3.5" /> },
    { id: 'olap', label: '4. Semantic/OLAP (N031-40)', icon: <BarChart3 className="w-3.5 h-3.5" /> },
    { id: 'graph', label: '5. Graph/KG (N041-50)', icon: <Share2 className="w-3.5 h-3.5" /> },
    { id: 'iot', label: '6. IoT Signal (N051-60)', icon: <Activity className="w-3.5 h-3.5" /> },
    { id: 'crypto', label: '7. Crypto/DP/Ledger (N061-70)', icon: <Lock className="w-3.5 h-3.5" /> },
    { id: 'finops', label: '8. FinOps/Scale (N071-80)', icon: <DollarSign className="w-3.5 h-3.5" /> },
    { id: 'contracts', label: '9. API Contracts (N081-90)', icon: <Code2 className="w-3.5 h-3.5" /> },
    { id: 'branch_ux', label: '10. Branch/UX (N091-100)', icon: <GitBranch className="w-3.5 h-3.5" /> }
  ]

  const sampleVectors = [
    { id: 'd1', label: 'db', text: 'PostgreSQL HNSW vector search', vector: [0.9, 0.1, 0.2, 0.8] },
    { id: 'd2', label: 'db', text: 'SQLite embedded storage engine', vector: [0.85, 0.2, 0.15, 0.7] },
    { id: 'd3', label: 'ai', text: 'Transformer attention embedding', vector: [0.1, 0.9, 0.85, 0.2] },
    { id: 'd4', label: 'ai', text: 'RAG hybrid retrieval RRF', vector: [0.25, 0.82, 0.9, 0.3] }
  ]

  return (
    <div className="flex-1 flex flex-col min-h-0 dh-editor text-xs">
      <div className="px-3 py-2 border-b dh-border dh-surface flex items-center gap-1 flex-wrap">
        {nav.map((n) => (
          <button
            key={n.id}
            onClick={() => setDomain(n.id)}
            className={`px-2 py-1 rounded inline-flex items-center gap-1 font-medium cursor-pointer text-[11px] ${
              domain === n.id ? 'bg-blue-600 text-white' : 'dh-muted hover:bg-slate-500/12'
            }`}
          >
            {n.icon}
            {n.label}
          </button>
        ))}
      </div>

      <div className="flex-1 overflow-auto p-4 space-y-4">
        {/* 1. Vector & Embedding Lab (N001-N010) */}
        {domain === 'vector' && (
          <div className="space-y-3 max-w-4xl">
            <div className="flex items-center gap-2 flex-wrap">
              <label className="flex items-center gap-1">Dim:<input type="number" value={vecDim} onChange={(e) => setVecDim(Number(e.target.value))} className="w-20 px-2 py-1 dh-input" /></label>
              <label className="flex items-center gap-1">Vectors:<input type="number" value={vecCount} onChange={(e) => setVecCount(Number(e.target.value))} className="w-28 px-2 py-1 dh-input" /></label>
              <button onClick={async () => setOut(JSON.stringify(await window.api.v5.tuneVectorIndex({ indexType: 'hnsw', dimensions: vecDim, vectorCount: vecCount }), null, 2))} className="px-2.5 py-1 rounded bg-blue-600 text-white cursor-pointer">Tune HNSW (N003)</button>
              <button onClick={async () => setOut(JSON.stringify(await window.api.v5.vectorSearch(sampleVectors, [0.88, 0.15, 0.2, 0.75], 'cosine', 4), null, 2))} className="px-2.5 py-1 rounded bg-emerald-600 text-white cursor-pointer">Cosine ANN Search (N002)</button>
              <button onClick={async () => { const pts = await window.api.v5.projectVectors2d(sampleVectors); setPcaPoints(pts); setOut(JSON.stringify(pts, null, 2)) }} className="px-2.5 py-1 rounded bg-indigo-600 text-white cursor-pointer">2D PCA Scatter (N004)</button>
              <button onClick={async () => setOut(JSON.stringify(await window.api.v5.hybridSearchRrf(['d1', 'd4', 'd2'], ['d4', 'd3', 'd1'], 60), null, 2))} className="px-2.5 py-1 rounded border dh-border cursor-pointer">Hybrid RRF (N006)</button>
              <button onClick={async () => setOut(JSON.stringify(await window.api.v5.simulateQuantization(sampleVectors.map((v) => v.vector), 'sq8'), null, 2))} className="px-2.5 py-1 rounded border dh-border cursor-pointer">SQ8 Quantize (N008)</button>
            </div>
            <div className="flex gap-2">
              <textarea value={chunkText} onChange={(e) => setChunkText(e.target.value)} rows={2} className="flex-1 p-2 dh-input font-mono" />
              <button onClick={async () => setOut(JSON.stringify(await window.api.v5.chunkDocument(chunkText, 'markdown', 120, 20), null, 2))} className="px-3 py-1 rounded border dh-border self-start cursor-pointer">Chunk Markdown (N005)</button>
            </div>
            {pcaPoints.length > 0 && (
              <svg width={360} height={150} className="bg-slate-900/70 rounded border dh-border">
                {pcaPoints.map((p) => (
                  <g key={p.id}>
                    <circle cx={180 + p.x * 110} cy={75 - p.y * 55} r={5} fill={p.label === 'ai' ? '#a855f7' : '#38bdf8'} />
                    <text x={188 + p.x * 110} y={78 - p.y * 55} fill="#e2e8f0" fontSize={10}>{p.id} ({p.label})</text>
                  </g>
                ))}
              </svg>
            )}
          </div>
        )}

        {/* 2. Streaming & CDC (N011-N020) */}
        {domain === 'stream' && (
          <div className="space-y-3 max-w-4xl">
            <div className="flex gap-2 flex-wrap">
              <select value={cdcDb} onChange={(e) => setCdcDb(e.target.value as 'mysql' | 'postgres' | 'mongodb')} className="px-2 py-1 dh-input">
                <option value="postgres">PostgreSQL WAL</option>
                <option value="mysql">MySQL Binlog</option>
                <option value="mongodb">MongoDB ChangeStream</option>
              </select>
              <input value={cdcTables} onChange={(e) => setCdcTables(e.target.value)} className="w-60 px-2 py-1 dh-input font-mono" />
              <button onClick={async () => setOut(await window.api.v5.generateDebeziumConfig({ dbType: cdcDb, name: 'dh-cdc', host: '127.0.0.1', port: 5432, database: activeDatabase || 'app', tables: cdcTables.split(','), topicPrefix: 'dh' }))} className="px-2.5 py-1 rounded bg-blue-600 text-white cursor-pointer">Debezium JSON (N013)</button>
              <button onClick={async () => setOut(JSON.stringify(await window.api.v5.simulateStreamWindows([{ ts: 1000, key: 'k1', value: 10 }, { ts: 25000, key: 'k1', value: 25 }, { ts: 95000, key: 'k1', value: 40 }], 'tumbling', 60), null, 2))} className="px-2.5 py-1 rounded bg-emerald-600 text-white cursor-pointer">Tumbling Window (N014)</button>
              <button onClick={async () => setOut(JSON.stringify(await window.api.v5.checkSchemaCompatibility([{ name: 'id', type: 'int', required: true }], [{ name: 'id', type: 'int', required: true }, { name: 'tier', type: 'string', required: true }], 'BACKWARD'), null, 2))} className="px-2.5 py-1 rounded border dh-border cursor-pointer">Schema Compat (N015)</button>
              <button onClick={async () => setOut(JSON.stringify(await window.api.v5.detectStreamIdempotency([{ id: 'e1', seq: 1 }, { id: 'e2', seq: 3 }, { id: 'e3', seq: 2 }, { id: 'e1', seq: 4 }]), null, 2))} className="px-2.5 py-1 rounded border dh-border cursor-pointer">Idempotency Check (N020)</button>
            </div>
          </div>
        )}

        {/* 3. Lakehouse & Columnar (N021-N030) */}
        {domain === 'lakehouse' && (
          <div className="space-y-3 max-w-4xl">
            <textarea value={icebergJson} onChange={(e) => setIcebergJson(e.target.value)} rows={3} className="w-full p-2 dh-input font-mono" />
            <div className="flex gap-2 flex-wrap">
              <button onClick={async () => setOut(JSON.stringify(await window.api.v5.parseIcebergMetadata(icebergJson), null, 2))} className="px-2.5 py-1 rounded bg-blue-600 text-white cursor-pointer">Parse Iceberg Snapshots (N022/N025)</button>
              <button onClick={async () => setOut(JSON.stringify(await window.api.v5.simulateLakehouseOps({ fileSizesMb: [2, 3, 5, 4, 120, 8, 1], targetSizeMb: 128, rowGroups: [{ id: 0, min: 1, max: 100 }, { id: 1, min: 101, max: 200 }, { id: 2, min: 201, max: 300 }], filterVal: 150, storageFiles: ['a.parquet', 'b.parquet', 'orphan.parquet'], manifestFiles: ['a.parquet', 'b.parquet'] }), null, 2))} className="px-2.5 py-1 rounded bg-emerald-600 text-white cursor-pointer">Compaction + Pushdown + Orphans (N026-N028)</button>
              <button onClick={async () => { const f = await window.api.export.pickImportFile(); if (f) setOut(JSON.stringify(await window.api.v5.inspectColumnarFile(f), null, 2)) }} className="px-2.5 py-1 rounded border dh-border cursor-pointer">Inspect Local Parquet/Arrow File (N021/N029)</button>
            </div>
          </div>
        )}

        {/* 4. Semantic Layer & OLAP (N031-N040) */}
        {domain === 'olap' && (
          <div className="space-y-3 max-w-4xl">
            <div className="flex gap-2 flex-wrap items-center">
              <label>Ctrl N:<input type="number" value={abCtrlN} onChange={(e) => setAbCtrlN(Number(e.target.value))} className="w-16 ml-1 px-1 py-0.5 dh-input" /></label>
              <label>Conv:<input type="number" value={abCtrlC} onChange={(e) => setAbCtrlC(Number(e.target.value))} className="w-16 ml-1 px-1 py-0.5 dh-input" /></label>
              <label>Var N:<input type="number" value={abVarN} onChange={(e) => setAbVarN(Number(e.target.value))} className="w-16 ml-1 px-1 py-0.5 dh-input" /></label>
              <label>Conv:<input type="number" value={abVarC} onChange={(e) => setAbVarC(Number(e.target.value))} className="w-16 ml-1 px-1 py-0.5 dh-input" /></label>
              <button onClick={() => setOut(JSON.stringify(computeAbTestSignificance(abCtrlN, abCtrlC, abVarN, abVarC), null, 2))} className="px-2.5 py-1 rounded bg-blue-600 text-white cursor-pointer">A/B Z-Test (N037)</button>
              <button onClick={() => setOut(JSON.stringify(parseDbtModelDag([{ name: 'mart_orders', sql: "SELECT * FROM {{ ref('stg_orders') }} JOIN {{ source('raw','users') }}" }]), null, 2))} className="px-2.5 py-1 rounded border dh-border cursor-pointer">dbt DAG (N031)</button>
              <button onClick={() => setOut(generateSemanticModelYaml('orders', ['id', 'user_id', 'amount', 'region'], 'metricflow'))} className="px-2.5 py-1 rounded border dh-border cursor-pointer">MetricFlow YAML (N032)</button>
              <button onClick={() => setOut(JSON.stringify(computeFunnelConversion([{ userId: 'u1', step: 'view', ts: 1 }, { userId: 'u1', step: 'cart', ts: 2 }, { userId: 'u1', step: 'pay', ts: 3 }, { userId: 'u2', step: 'view', ts: 1 }], ['view', 'cart', 'pay']), null, 2))} className="px-2.5 py-1 rounded border dh-border cursor-pointer">Funnel (N034)</button>
              <button onClick={() => setOut(JSON.stringify(computeCohortRetention([{ userId: 'u1', cohort: '2026-01', period: 0 }, { userId: 'u1', cohort: '2026-01', period: 1 }, { userId: 'u2', cohort: '2026-01', period: 0 }]), null, 2))} className="px-2.5 py-1 rounded border dh-border cursor-pointer">Cohort Matrix (N035)</button>
              <button onClick={() => setOut(JSON.stringify(computeAttribution([{ channels: ['SEO', 'Ads', 'Email'], revenue: 300 }], 'time_decay'), null, 2))} className="px-2.5 py-1 rounded border dh-border cursor-pointer">Attribution (N036)</button>
              <button onClick={() => setOut(generateScdType2Sql('customers', 'customer_id', ['tier', 'city']))} className="px-2.5 py-1 rounded border dh-border cursor-pointer">SCD Type 2 (N039)</button>
              <button onClick={() => setOut(JSON.stringify(computeRootCauseContribution([{ dim: 'North', before: 500, after: 480 }, { dim: 'South', before: 500, after: 310 }]), null, 2))} className="px-2.5 py-1 rounded border dh-border cursor-pointer">Root Cause (N040)</button>
            </div>
          </div>
        )}

        {/* 5. Graph Analytics & Knowledge Graph (N041-N050) */}
        {domain === 'graph' && (
          <div className="space-y-3 max-w-4xl">
            <div className="flex gap-2 flex-wrap">
              <button onClick={() => setOut(JSON.stringify(computePageRank(graphNodes, graphEdges), null, 2))} className="px-2.5 py-1 rounded bg-blue-600 text-white cursor-pointer">PageRank (N043)</button>
              <button onClick={() => setOut(JSON.stringify(detectGraphCommunities(graphNodes, graphEdges), null, 2))} className="px-2.5 py-1 rounded bg-emerald-600 text-white cursor-pointer">Communities (N044)</button>
              <button onClick={() => setOut(JSON.stringify(findDijkstraShortestPath(graphNodes, graphEdges, 'Alice', 'Eve'), null, 2))} className="px-2.5 py-1 rounded bg-indigo-600 text-white cursor-pointer">Dijkstra Alice→Eve (N045)</button>
              <button onClick={() => setOut(JSON.stringify(detectDirectedCycles(graphNodes, graphEdges), null, 2))} className="px-2.5 py-1 rounded bg-rose-600 text-white cursor-pointer">Detect Cycles (N046)</button>
            </div>
            <div className="flex gap-2">
              <input value={cypherIn} onChange={(e) => setCypherIn(e.target.value)} className="flex-1 px-2 py-1 dh-input font-mono" />
              <button onClick={() => setOut(convertCypherToGremlin(cypherIn))} className="px-2.5 py-1 rounded border dh-border cursor-pointer">Cypher → Gremlin (N047)</button>
            </div>
            <svg width={480} height={150} className="bg-slate-900/70 rounded border dh-border">
              {graphEdges.map((e, i) => {
                const s = graphNodes.indexOf(e.source)
                const t = graphNodes.indexOf(e.target)
                return <line key={i} x1={55 + s * 90} y1={75} x2={55 + t * 90} y2={75} stroke="#38bdf8" strokeWidth={1.5} />
              })}
              {graphNodes.map((n, i) => (
                <g key={n}>
                  <circle cx={55 + i * 90} cy={75} r={18} fill="#1e293b" stroke="#60a5fa" strokeWidth={2} />
                  <text x={55 + i * 90} y={79} textAnchor="middle" fill="#f8fafc" fontSize={10}>{n}</text>
                </g>
              ))}
            </svg>
          </div>
        )}

        {/* 6. IoT Time-Series & Signal Processing (N051-N060) */}
        {domain === 'iot' && (
          <div className="space-y-3 max-w-4xl">
            <input value={tsInput} onChange={(e) => setTsInput(e.target.value)} className="w-full px-2 py-1.5 dh-input font-mono" />
            <div className="flex gap-2 flex-wrap">
              <button onClick={() => { const vals = tsInput.split(/[\s,]+/).map(Number).filter(Number.isFinite); const b = detectBollingerAnomalies(vals, 4, 1.8); setBollingerPts(b); setOut(JSON.stringify(b, null, 2)) }} className="px-2.5 py-1 rounded bg-blue-600 text-white cursor-pointer">Bollinger Anomalies (N056)</button>
              <button onClick={() => { const vals = tsInput.split(/[\s,]+/).map(Number).filter(Number.isFinite); setOut(JSON.stringify(downsampleLttb(vals.map((y, x) => ({ x, y })), 6), null, 2)) }} className="px-2.5 py-1 rounded border dh-border cursor-pointer">LTTB Downsample (N051)</button>
              <button onClick={() => { const vals = tsInput.split(/[\s,]+/).map(Number).filter(Number.isFinite); setOut(JSON.stringify(computeFftDominantPeriods(vals), null, 2)) }} className="px-2.5 py-1 rounded border dh-border cursor-pointer">FFT Periods (N054)</button>
              <button onClick={() => setOut(JSON.stringify(computeStateDurations([{ ts: 0, state: 'UP' }, { ts: 30000, state: 'DOWN' }, { ts: 35000, state: 'UP' }, { ts: 60000, state: 'UP' }]), null, 2))} className="px-2.5 py-1 rounded border dh-border cursor-pointer">MTBF / SLA (N055)</button>
              <button onClick={() => setOut(JSON.stringify(simulateAsofJoin([{ ts: 105, val: 'trade1' }, { ts: 210, val: 'trade2' }], [{ ts: 100, val: 99.5 }, { ts: 200, val: 101.2 }]), null, 2))} className="px-2.5 py-1 rounded border dh-border cursor-pointer">ASOF JOIN (N060)</button>
            </div>
            {bollingerPts.length > 0 && (
              <svg width={480} height={130} className="bg-slate-900/70 rounded border dh-border">
                {bollingerPts.map((p, i) => (
                  <circle key={i} cx={24 + i * 38} cy={115 - Math.min(100, p.value * 2)} r={p.isAnomaly ? 6 : 3.5} fill={p.isAnomaly ? '#f43f5e' : '#38bdf8'}>
                    <title>{`v=${p.value} [${p.lower}..${p.upper}]`}</title>
                  </circle>
                ))}
              </svg>
            )}
          </div>
        )}

        {/* 7. Zero-Trust Crypto, Differential Privacy & Ledger (N061-N070) */}
        {domain === 'crypto' && (
          <div className="space-y-3 max-w-4xl">
            <div className="flex gap-2 flex-wrap">
              <input value={csfleInput} onChange={(e) => setCsfleInput(e.target.value)} className="w-48 px-2 py-1 dh-input font-mono" />
              <input value={csfleKey} onChange={(e) => setCsfleKey(e.target.value)} className="w-44 px-2 py-1 dh-input font-mono" />
              <button onClick={async () => { const enc = await window.api.v5.csfleTransform(csfleInput, csfleKey, 'encrypt'); const dec = await window.api.v5.csfleTransform(enc, csfleKey, 'decrypt'); setOut(`Encrypted:\n${enc}\n\nDecrypted:\n${dec}`) }} className="px-2.5 py-1 rounded bg-blue-600 text-white cursor-pointer">CSFLE AES-GCM (N061)</button>
              <button onClick={async () => setOut(JSON.stringify(await window.api.v5.generateBlindIndex(csfleInput, csfleKey, 'users', 'email'), null, 2))} className="px-2.5 py-1 rounded border dh-border cursor-pointer">Blind Index (N062)</button>
              <label className="flex items-center gap-1">ε:<input type="number" step="0.1" value={dpEps} onChange={(e) => setDpEps(Number(e.target.value))} className="w-16 px-1 py-0.5 dh-input" /></label>
              <button onClick={async () => setOut(JSON.stringify(await window.api.v5.simulateDifferentialPrivacy(1000, 1, dpEps, 'laplace'), null, 2))} className="px-2.5 py-1 rounded bg-emerald-600 text-white cursor-pointer">Diff Privacy (N063)</button>
              <button onClick={async () => setOut(JSON.stringify(await window.api.v5.auditKAnonymity([{ zip: '200001', age: 30, disease: 'A' }, { zip: '200001', age: 30, disease: 'B' }, { zip: '100001', age: 45, disease: 'C' }], ['zip', 'age'], 'disease'), null, 2))} className="px-2.5 py-1 rounded border dh-border cursor-pointer">K-Anonymity (N064)</button>
              <button onClick={async () => setOut(JSON.stringify(await window.api.v5.buildMerkleTree([{ id: 1, amt: 50 }, { id: 2, amt: 75 }, { id: 3, amt: 120 }]), null, 2))} className="px-2.5 py-1 rounded border dh-border cursor-pointer">Merkle Proof (N065)</button>
              <button onClick={async () => setOut(JSON.stringify(await window.api.v5.watermarkNumericRows([100, 250, 400, 520], 'partner-acme'), null, 2))} className="px-2.5 py-1 rounded border dh-border cursor-pointer">Watermark (N067)</button>
              <button onClick={async () => setOut(JSON.stringify(await window.api.v5.homomorphicSumDemo([120, 350, 530]), null, 2))} className="px-2.5 py-1 rounded bg-indigo-600 text-white cursor-pointer">Homomorphic Sum (N070)</button>
            </div>
          </div>
        )}

        {/* 8. FinOps & Distributed Capacity (N071-N080) */}
        {domain === 'finops' && (
          <div className="space-y-3 max-w-4xl">
            <div className="flex gap-2 flex-wrap items-center">
              <label>vCPU:<input type="number" value={tcoCpu} onChange={(e) => setTcoCpu(Number(e.target.value))} className="w-16 ml-1 px-1 py-0.5 dh-input" /></label>
              <label>RAM GB:<input type="number" value={tcoRam} onChange={(e) => setTcoRam(Number(e.target.value))} className="w-16 ml-1 px-1 py-0.5 dh-input" /></label>
              <label>Storage GB:<input type="number" value={tcoStorage} onChange={(e) => setTcoStorage(Number(e.target.value))} className="w-20 ml-1 px-1 py-0.5 dh-input" /></label>
              <button onClick={() => setOut(JSON.stringify(calculateCloudDbTco(tcoCpu, tcoRam, tcoStorage, 200), null, 2))} className="px-2.5 py-1 rounded bg-blue-600 text-white cursor-pointer">Cloud TCO (N071)</button>
              <label>Scan GB:<input type="number" value={scanGb} onChange={(e) => setScanGb(Number(e.target.value))} className="w-20 ml-1 px-1 py-0.5 dh-input" /></label>
              <button onClick={() => setOut(JSON.stringify(estimateServerlessScanCost(scanGb, 'bigquery'), null, 2))} className="px-2.5 py-1 rounded bg-emerald-600 text-white cursor-pointer">Scan Cost (N072)</button>
              <button onClick={() => setOut(JSON.stringify(simulateConsistentHashRing(['node-a', 'node-b', 'node-c'], 64, 1000), null, 2))} className="px-2.5 py-1 rounded border dh-border cursor-pointer">Hash Ring (N075)</button>
              <button onClick={() => setOut(JSON.stringify(modelPoolQueueMmc(800, 18, 20), null, 2))} className="px-2.5 py-1 rounded border dh-border cursor-pointer">M/M/c Pool Model (N076)</button>
            </div>
          </div>
        )}

        {/* 9. Full-Stack API Contracts & Scaffolds (N081-N090) */}
        {domain === 'contracts' && (
          <div className="space-y-3 max-w-4xl">
            <div className="flex gap-2 flex-wrap">
              <input value={contractTable} onChange={(e) => setContractTable(e.target.value)} className="w-36 px-2 py-1 dh-input" placeholder="Table" />
              <input value={contractCols} onChange={(e) => setContractCols(e.target.value)} className="flex-1 px-2 py-1 dh-input font-mono" placeholder="col1,col2,..." />
            </div>
            <div className="flex gap-1.5 flex-wrap">
              {(['graphql', 'fastapi', 'trpc', 'grpc', 'react_admin', 'asyncapi'] as const).map((k) => (
                <button
                  key={k}
                  onClick={() => setOut(generateFullStackContract(contractTable, contractCols.split(',').map((s) => s.trim()).filter(Boolean), k))}
                  className="px-2.5 py-1 rounded border dh-border hover:bg-blue-500/15 uppercase cursor-pointer"
                >
                  {k}
                </button>
              ))}
              <button onClick={() => setOut(generateFsmGuardSql(contractTable, 'status', [['draft', 'paid'], ['paid', 'shipped']]))} className="px-2.5 py-1 rounded bg-indigo-600 text-white cursor-pointer">FSM Guard Trigger (N086)</button>
              <button onClick={() => setOut(generateMultiTenantRlsSql(contractTable, 'tenant_id'))} className="px-2.5 py-1 rounded bg-emerald-600 text-white cursor-pointer">Multi-Tenant RLS (N087)</button>
            </div>
          </div>
        )}

        {/* 10. Database Git Branching & Immersive UX (N091-N100) */}
        {domain === 'branch_ux' && (
          <div className="space-y-3 max-w-4xl">
            <div className="p-3 rounded border dh-border dh-surface space-y-2">
              <div className="font-semibold">N091: Local SQLite Git-Style Branching</div>
              <div className="flex gap-2">
                <input value={branchName} onChange={(e) => setBranchName(e.target.value)} className="w-48 px-2 py-1 dh-input font-mono" />
                <button
                  onClick={async () => {
                    if (!activeConnectionId) return
                    try {
                      const b = await window.api.v5.createDbBranch(activeConnectionId, branchName)
                      setBranches(await window.api.v5.listDbBranches(activeConnectionId))
                      pushToast({ level: 'success', text: `Created DB branch "${b.branchName}".` })
                    } catch (err) {
                      pushToast({ level: 'error', text: err instanceof Error ? err.message : String(err) })
                    }
                  }}
                  className="px-2.5 py-1 rounded bg-blue-600 text-white cursor-pointer"
                >
                  Create Branch
                </button>
                <button
                  onClick={async () => {
                    if (activeConnectionId) setBranches(await window.api.v5.listDbBranches(activeConnectionId))
                  }}
                  className="px-2.5 py-1 rounded border dh-border cursor-pointer"
                >
                  List Branches ({branches.length})
                </button>
              </div>
              {branches.map((b) => (
                <div key={b.name} className="text-[11px] font-mono dh-muted">⎇ {b.name} ({Math.round(b.sizeBytes / 1024)} KB) — {b.path}</div>
              ))}
            </div>

            <div className="p-3 rounded border dh-border dh-surface space-y-2">
              <div className="font-semibold">N094 Animated Physical Operator Pipeline &amp; N093/N099 Voice/TTS &amp; N100 WebAuthn</div>
              <input value={pipelineSql} onChange={(e) => setPipelineSql(e.target.value)} className="w-full px-2 py-1 dh-input font-mono" />
              <div className="flex items-center gap-1.5 overflow-x-auto py-1">
                {parseSqlPipelineStages(pipelineSql).map((st, i, arr) => (
                  <React.Fragment key={st.stage}>
                    <div className="px-2.5 py-1.5 rounded bg-blue-600/20 border border-blue-500/40 shrink-0">
                      <div className="font-semibold text-blue-300">{st.stage}</div>
                      <div className="text-[10px] dh-muted">{st.detail} (~{st.estRows})</div>
                    </div>
                    {i < arr.length - 1 && <span className="text-emerald-400 animate-pulse">━━▶</span>}
                  </React.Fragment>
                ))}
              </div>
              <div className="flex gap-2 flex-wrap">
                <button
                  onClick={() => {
                    const msg = summarizeRowsForSpeech(['id', 'revenue'], [{ id: 1, revenue: 120 }, { id: 2, revenue: 380 }])
                    setOut(msg)
                    if ('speechSynthesis' in window) window.speechSynthesis.speak(new SpeechSynthesisUtterance(msg))
                  }}
                  className="px-2.5 py-1 rounded border dh-border inline-flex items-center gap-1 cursor-pointer"
                >
                  <Volume2 className="w-3.5 h-3.5" /> Speak Summary (N099)
                </button>
                <button
                  onClick={() => {
                    const SpeechRec = (window as unknown as { SpeechRecognition?: new () => { start: () => void; onresult: (ev: { results: { transcript: string }[][] }) => void }; webkitSpeechRecognition?: new () => { start: () => void; onresult: (ev: { results: { transcript: string }[][] }) => void } }).SpeechRecognition || (window as unknown as { webkitSpeechRecognition?: new () => { start: () => void; onresult: (ev: { results: { transcript: string }[][] }) => void } }).webkitSpeechRecognition
                    if (!SpeechRec) {
                      setVoiceTranscript('SpeechRecognition API ready (mock: "Show top 10 orders by amount")')
                      return
                    }
                    const rec = new SpeechRec()
                    rec.onresult = (ev) => setVoiceTranscript(ev.results[0]?.[0]?.transcript ?? '')
                    rec.start()
                  }}
                  className="px-2.5 py-1 rounded border dh-border inline-flex items-center gap-1 cursor-pointer"
                >
                  <Mic className="w-3.5 h-3.5" /> Voice Query (N093)
                </button>
                <button
                  onClick={() => setOut(generateDimDateSql(2027, 4))}
                  className="px-2.5 py-1 rounded border dh-border cursor-pointer"
                >
                  Generate dim_date (N097)
                </button>
                <button
                  onClick={() => setOut(JSON.stringify(testCrossDialectRegex(regexPat, ['ORD-1024', 'INV-99', 'ORD-2027']), null, 2))}
                  className="px-2.5 py-1 rounded border dh-border cursor-pointer"
                >
                  Cross-Dialect Regex (N096)
                </button>
                <button
                  onClick={() => pushToast({ level: 'info', text: `WebAuthn / FIDO2 Hardware Passkey available: ${Boolean(window.PublicKeyCredential)}` })}
                  className="px-2.5 py-1 rounded border dh-border inline-flex items-center gap-1 cursor-pointer"
                >
                  <KeyRound className="w-3.5 h-3.5" /> Check FIDO2 (N100)
                </button>
              </div>
              {voiceTranscript && <div className="text-emerald-400 font-mono text-[11px]">Voice: {voiceTranscript}</div>}
            </div>

            <div className="p-3 rounded border dh-border dh-surface space-y-2">
              <div className="font-semibold">N095: Interactive SQL Challenge Trainer — {SQL_CHALLENGES[0].title}</div>
              <div className="dh-muted">{SQL_CHALLENGES[0].prompt}</div>
              <div className="flex gap-2">
                <input value={challengeSql} onChange={(e) => setChallengeSql(e.target.value)} className="flex-1 px-2 py-1 dh-input font-mono" />
                <button
                  onClick={async () => {
                    if (!activeConnectionId) {
                      pushToast({ level: 'warn', text: 'Connect to any DB to run & grade challenge.' })
                      return
                    }
                    const res = await window.api.query.execute(activeConnectionId, {
                      queryId: `chal-${Date.now()}`,
                      sql: challengeSql,
                      database: activeDatabase || undefined
                    })
                    const firstVal = res.rows[0] ? Object.values(res.rows[0])[0] : null
                    const passed = Number(firstVal) === SQL_CHALLENGES[0].expectedFirstValue
                    pushToast({ level: passed ? 'success' : 'warn', text: passed ? 'Challenge PASSED! Score: 100/100' : `Expected 150, got ${String(firstVal)}` })
                  }}
                  className="px-3 py-1 rounded bg-emerald-600 text-white cursor-pointer"
                >
                  Submit &amp; Grade
                </button>
              </div>
              <input value={regexPat} onChange={(e) => setRegexPat(e.target.value)} className="w-56 px-2 py-0.5 dh-input font-mono text-[11px]" placeholder="Regex pattern" />
            </div>
          </div>
        )}

        {out && (
          <div className="space-y-1 max-w-4xl">
            <div className="flex justify-between items-center">
              <span className="font-semibold">Frontier Output</span>
              <button
                onClick={() => openSqlTab(activeConnectionId, activeDatabase, out, 'v5_frontier_output.sql')}
                className="text-blue-400 hover:underline cursor-pointer"
              >
                Open in SQL Tab →
              </button>
            </div>
            <pre className="p-3 rounded border dh-border dh-surface font-mono text-[11px] max-h-72 overflow-auto whitespace-pre-wrap">
              {out}
            </pre>
          </div>
        )}
      </div>
    </div>
  )
}
