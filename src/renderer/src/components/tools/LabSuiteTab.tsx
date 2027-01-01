import React, { useState } from 'react'
import { FlaskConical, DollarSign, Braces, Wrench, Radio, FileOutput } from 'lucide-react'
import type { BoundaryProbeItem, BroadcastQueryItem, SqlUnitTestCase, SqlUnitTestResult } from '@shared/types'
import { useWorkbenchStore } from '../../stores/workbench'
import { TableSelect } from '../common/TableSelect'
import {
  buildBatchDeleteScript,
  buildCaseWhenSql,
  buildRecursiveTreeCte,
  buildWindowFunctionSql,
  computeBenfordDistribution,
  dbmlToDdl,
  decodeBitmaskFlags,
  detectSequenceGaps,
  findFuzzyTextDuplicates,
  generatePythonAnalysisScaffold,
  haversineKm,
  inferJsonSchemaFromRows,
  linearRegressionForecast,
  parseDdlToErGraph,
  rewriteOffsetToKeyset,
  rowsToLatexTable,
  rowsToMarkupTable
} from '../../lib/v4-engines'

type LabSection = 'testing' | 'finance' | 'json_geo' | 'sqlgen' | 'diag_broadcast' | 'interop'

/**
 * F301-F400: SQL Lab & Specialty Pure Features Suite (100% closed-loop interactive UI).
 */
export const LabSuiteTab: React.FC = () => {
  const { activeConnectionId, activeDatabase, connections, openSqlTab, pushToast } = useWorkbenchStore()
  const [section, setSection] = useState<LabSection>('testing')
  const [outText, setOutText] = useState('')

  // Testing & Pre-Checks (F301-F310 + O098 multi-case suite)
  const [unitTests, setUnitTests] = useState<SqlUnitTestCase[]>([
    { id: 't1', name: 'Smoke Check', sql: 'SELECT 1 AS ok;', expectedMinRows: 1 }
  ])
  const [testResults, setTestResults] = useState<SqlUnitTestResult[]>([])
  const [probeSql, setProbeSql] = useState('SELECT :val AS v;')
  const [probeResults, setProbeResults] = useState<BoundaryProbeItem[]>([])
  const [preTable, setPreTable] = useState('')
  const [preCol, setPreCol] = useState('')

  // O078: Selectable diagnostic batch items
  const [diagItems, setDiagItems] = useState<{ key: string; label: string; sql: string; selected: boolean }[]>([])

  // O069: Parsed offline DDL ER graph visual state
  const [offlineEr, setOfflineEr] = useState<ReturnType<typeof parseDdlToErGraph> | null>(null)

  // Finance & Analytics (F311-F320)
  const [seqInput, setSeqInput] = useState('101, 102, 104, 105, 105, 108')
  const [numInput, setNumInput] = useState('120, 240, 310, 480, 195, 810, 145, 290')

  // JSON / Text / Geo (F321-F340)
  const [jsonLines, setJsonLines] = useState('{"id":1,"name":"Alice","role":"admin"}\n{"id":2,"name":"Bob"}\n{"id":3,"name":"Cara","role":"user"}')
  const [fuzzyInput, setFuzzyInput] = useState('Apple Inc.\nApple Inc\nGoogle LLC\nGoogl LLC')
  const [bitmaskVal, setBitmaskVal] = useState(5)

  // SQL Generators & Refactor (F341-F360)
  const [genTable, setGenTable] = useState('orders')
  const [offsetSql, setOffsetSql] = useState('SELECT * FROM orders LIMIT 20 OFFSET 100000;')

  // Broadcast & Diagnostics (F371-F390)
  const [broadcastConns, setBroadcastConns] = useState<string[]>([])
  const [broadcastSql, setBroadcastSql] = useState('SELECT 1 AS alive;')
  const [broadcastRes, setBroadcastRes] = useState<BroadcastQueryItem[]>([])

  // Interop (F391-F400)
  const [dbmlText, setDbmlText] = useState('Table users {\n  id bigint [pk]\n  email varchar(255) [not null]\n}')
  const [ddlOffline, setDdlOffline] = useState('CREATE TABLE users (id INT PRIMARY KEY);\nCREATE TABLE orders (id INT PRIMARY KEY, user_id INT, FOREIGN KEY (user_id) REFERENCES users(id));')

  const requireDb = (): boolean => {
    if (!activeConnectionId || !activeDatabase) {
      pushToast({ level: 'warn', text: 'Connect to a database first.' })
      return false
    }
    return true
  }

  return (
    <div className="flex-1 flex flex-col min-h-0 dh-editor text-xs">
      <div className="px-3 py-2 border-b dh-border dh-surface flex items-center gap-1.5 flex-wrap">
        {[
          { id: 'testing' as const, label: 'SQL Tests & Pre-Check (F301-F310)', icon: <FlaskConical className="w-3.5 h-3.5" /> },
          { id: 'finance' as const, label: 'Finance & Benford (F311-F320)', icon: <DollarSign className="w-3.5 h-3.5" /> },
          { id: 'json_geo' as const, label: 'JSON / Text / Geo (F321-F340)', icon: <Braces className="w-3.5 h-3.5" /> },
          { id: 'sqlgen' as const, label: 'Refactor & SQL Gen (F341-F360)', icon: <Wrench className="w-3.5 h-3.5" /> },
          { id: 'diag_broadcast' as const, label: 'Diag & Broadcast (F371-F390)', icon: <Radio className="w-3.5 h-3.5" /> },
          { id: 'interop' as const, label: 'DBML / LaTeX / ER / Py (F391-F400)', icon: <FileOutput className="w-3.5 h-3.5" /> }
        ].map((item) => (
          <button
            key={item.id}
            onClick={() => setSection(item.id)}
            className={`px-2.5 py-1 rounded font-medium inline-flex items-center gap-1.5 cursor-pointer ${
              section === item.id ? 'bg-blue-600 text-white' : 'dh-muted hover:bg-slate-500/12'
            }`}
          >
            {item.icon}
            {item.label}
          </button>
        ))}
      </div>

      <div className="flex-1 overflow-auto p-4 space-y-4">
        {section === 'testing' && (
          <div className="space-y-4 max-w-4xl">
            {/* O098: Multi-Case SQL Unit Test Regression Suite */}
            <div className="p-3 rounded-lg border dh-border dh-surface space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-semibold">F301/O098: SQL Unit Test Regression Suite ({unitTests.length} cases)</span>
                <button
                  onClick={() =>
                    setUnitTests((prev) => [
                      ...prev,
                      { id: `t-${Date.now()}`, name: `Case #${prev.length + 1}`, sql: 'SELECT 1;', expectedMinRows: 1 }
                    ])
                  }
                  className="px-2 py-0.5 rounded border dh-border cursor-pointer"
                >
                  + Add Test Case
                </button>
              </div>
              <div className="space-y-1.5">
                {unitTests.map((tc, idx) => (
                  <div key={tc.id} className="flex items-center gap-2">
                    <input
                      value={tc.name}
                      onChange={(e) => setUnitTests((p) => p.map((x, i) => (i === idx ? { ...x, name: e.target.value } : x)))}
                      className="w-32 px-2 py-1 rounded border dh-border dh-editor"
                    />
                    <input
                      value={tc.sql}
                      onChange={(e) => setUnitTests((p) => p.map((x, i) => (i === idx ? { ...x, sql: e.target.value } : x)))}
                      className="flex-1 px-2 py-1 rounded border dh-border dh-editor font-mono"
                    />
                    <input
                      type="number"
                      value={tc.expectedMinRows ?? 1}
                      onChange={(e) =>
                        setUnitTests((p) => p.map((x, i) => (i === idx ? { ...x, expectedMinRows: Number(e.target.value) } : x)))
                      }
                      className="w-16 px-2 py-1 rounded border dh-border dh-editor"
                      title="Expected Min Rows"
                    />
                    <button
                      onClick={() => setUnitTests((p) => p.filter((_, i) => i !== idx))}
                      className="text-rose-400 cursor-pointer"
                    >
                      ×
                    </button>
                  </div>
                ))}
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={async () => {
                    if (!requireDb() || unitTests.length === 0) return
                    const res = await window.api.v4.runUnitTests(activeConnectionId!, activeDatabase, unitTests)
                    setTestResults(res)
                  }}
                  className="px-3 py-1 rounded bg-emerald-600 text-white cursor-pointer"
                >
                  Run Full Suite ({unitTests.length})
                </button>
                <button
                  onClick={async () => {
                    if (!requireDb() || !unitTests[0]) return
                    const r = await window.api.v4.checkIdempotency(activeConnectionId!, activeDatabase, unitTests[0].sql)
                    pushToast({ level: r.idempotent ? 'success' : 'warn', text: r.detail })
                  }}
                  className="px-3 py-1 rounded border dh-border cursor-pointer"
                >
                  Check Idempotency (F303)
                </button>
                {testResults.length > 0 && (
                  <span className="ml-auto font-mono text-[11px]">
                    Pass Rate:{' '}
                    <b className="text-emerald-400">
                      {testResults.filter((r) => r.passed).length}/{testResults.length} (
                      {Math.round((testResults.filter((r) => r.passed).length / testResults.length) * 100)}%)
                    </b>
                  </span>
                )}
              </div>
              {testResults.map((r) => (
                <div key={r.id} className="p-2 rounded border dh-border flex justify-between">
                  <span><strong>{r.name}</strong> — {r.detail} ({r.rowCount} rows, {r.durationMs}ms)</span>
                  <span className={r.passed ? 'text-emerald-400 font-semibold' : 'text-rose-400 font-semibold'}>{r.passed ? 'PASS' : 'FAIL'}</span>
                </div>
              ))}
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="p-3 rounded-lg border dh-border dh-surface space-y-2">
                <div className="font-semibold">F304: Boundary Parameter Prober (`:val`)</div>
                <input value={probeSql} onChange={(e) => setProbeSql(e.target.value)} className="w-full px-2 py-1 rounded border dh-border dh-editor font-mono" />
                <button
                  onClick={async () => {
                    if (!requireDb()) return
                    setProbeResults(await window.api.v4.probeBoundaries(activeConnectionId!, activeDatabase, probeSql, 'val'))
                  }}
                  className="px-3 py-1 rounded bg-blue-600 text-white cursor-pointer"
                >
                  Probe 6 Edge Values
                </button>
                {probeResults.map((p) => (
                  <div key={p.label} className="text-[11px] flex justify-between">
                    <span>{p.label}</span>
                    <span className={p.ok ? 'text-emerald-400' : 'text-rose-400'}>{p.ok ? `OK (${p.rowCount} rows)` : p.error}</span>
                  </div>
                ))}
              </div>

              <div className="p-3 rounded-lg border dh-border dh-surface space-y-2">
                <div className="font-semibold">F306-F308: Constraint &amp; Narrowing Pre-Checks</div>
                <div className="flex gap-2">
                  <TableSelect value={preTable} onChange={setPreTable} placeholder="Table" className="flex-1 px-2 py-1 rounded border dh-border dh-editor text-xs" />
                  <input value={preCol} onChange={(e) => setPreCol(e.target.value)} placeholder="Column" className="flex-1 px-2 py-1 rounded border dh-border dh-editor" />
                </div>
                <div className="flex gap-1.5 flex-wrap">
                  <button
                    onClick={async () => {
                      if (!requireDb() || !preTable || !preCol) return
                      const r = await window.api.v4.uniqueConflicts(activeConnectionId!, { database: activeDatabase, table: preTable }, [preCol])
                      setOutText(`Unique Conflict Groups: ${r.conflictGroups}\n${JSON.stringify(r.sampleRows, null, 2)}`)
                    }}
                    className="px-2 py-1 rounded border dh-border cursor-pointer"
                  >
                    Unique Conflicts (F306)
                  </button>
                  <button
                    onClick={async () => {
                      if (!requireDb() || !preTable || !preCol) return
                      const r = await window.api.v4.narrowingCheck(activeConnectionId!, { database: activeDatabase, table: preTable }, preCol, 64)
                      setOutText(`Rows exceeding VARCHAR(64): ${r.violatingRows} (max observed length: ${r.maxObservedLen})`)
                    }}
                    className="px-2 py-1 rounded border dh-border cursor-pointer"
                  >
                    Narrowing Check (F307)
                  </button>
                  <button
                    onClick={async () => {
                      if (!requireDb() || !preTable || !preCol) return
                      const r = await window.api.v4.notNullCheck(activeConnectionId!, { database: activeDatabase, table: preTable }, preCol, 'N/A')
                      setOutText(`NULL count: ${r.nullCount}\n\n${r.backfillSql}`)
                    }}
                    className="px-2 py-1 rounded border dh-border cursor-pointer"
                  >
                    NOT NULL Backfill (F308)
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {section === 'finance' && (
          <div className="grid grid-cols-2 gap-4 max-w-4xl">
            <div className="p-3 rounded-lg border dh-border dh-surface space-y-2">
              <div className="font-semibold">F311: Order / Invoice Sequence Gap Detector</div>
              <input value={seqInput} onChange={(e) => setSeqInput(e.target.value)} className="w-full px-2 py-1.5 rounded border dh-border dh-editor font-mono" />
              <button
                onClick={() => {
                  const nums = seqInput.split(/[\s,]+/).map(Number).filter(Number.isFinite)
                  setOutText(JSON.stringify(detectSequenceGaps(nums), null, 2))
                }}
                className="px-3 py-1 rounded bg-blue-600 text-white cursor-pointer"
              >
                Detect Gaps &amp; Duplicates
              </button>
            </div>
            <div className="p-3 rounded-lg border dh-border dh-surface space-y-2">
              <div className="font-semibold">F319 Benford&apos;s Law &amp; F339 Linear Forecast</div>
              <input value={numInput} onChange={(e) => setNumInput(e.target.value)} className="w-full px-2 py-1.5 rounded border dh-border dh-editor font-mono" />
              <div className="flex gap-2">
                <button
                  onClick={() => {
                    const nums = numInput.split(/[\s,]+/).map(Number).filter(Number.isFinite)
                    setOutText(JSON.stringify(computeBenfordDistribution(nums), null, 2))
                  }}
                  className="px-3 py-1 rounded bg-emerald-600 text-white cursor-pointer"
                >
                  Benford Audit
                </button>
                <button
                  onClick={() => {
                    const nums = numInput.split(/[\s,]+/).map(Number).filter(Number.isFinite)
                    setOutText(JSON.stringify(linearRegressionForecast(nums, 4), null, 2))
                  }}
                  className="px-3 py-1 rounded bg-indigo-600 text-white cursor-pointer"
                >
                  Linear Forecast
                </button>
              </div>
            </div>
          </div>
        )}

        {section === 'json_geo' && (
          <div className="grid grid-cols-2 gap-4 max-w-4xl">
            <div className="p-3 rounded-lg border dh-border dh-surface space-y-2">
              <div className="font-semibold">F321/F322: JSON Schema Inference &amp; Drift</div>
              <textarea value={jsonLines} onChange={(e) => setJsonLines(e.target.value)} rows={4} className="w-full p-2 rounded border dh-border dh-editor font-mono" />
              <button
                onClick={() => setOutText(JSON.stringify(inferJsonSchemaFromRows(jsonLines.split(/\r?\n/)), null, 2))}
                className="px-3 py-1 rounded bg-blue-600 text-white cursor-pointer"
              >
                Infer Schema &amp; Find Drift
              </button>
            </div>
            <div className="p-3 rounded-lg border dh-border dh-surface space-y-2">
              <div className="font-semibold">F327 Fuzzy Text Dupes, F335 Geo &amp; F368 Bitmask</div>
              <textarea value={fuzzyInput} onChange={(e) => setFuzzyInput(e.target.value)} rows={3} className="w-full p-2 rounded border dh-border dh-editor font-mono" />
              <div className="flex gap-2 flex-wrap items-center">
                <button
                  onClick={() => setOutText(JSON.stringify(findFuzzyTextDuplicates(fuzzyInput.split(/\r?\n/), 2), null, 2))}
                  className="px-2.5 py-1 rounded bg-blue-600 text-white cursor-pointer"
                >
                  Fuzzy Dupes
                </button>
                <button
                  onClick={() => setOutText(`Shanghai → Beijing Haversine: ${haversineKm(31.2304, 121.4737, 39.9042, 116.4074)} km`)}
                  className="px-2.5 py-1 rounded border dh-border cursor-pointer"
                >
                  Geo Distance (F335)
                </button>
                <input type="number" value={bitmaskVal} onChange={(e) => setBitmaskVal(Number(e.target.value))} className="w-16 px-2 py-1 rounded border dh-border dh-editor" />
                <button
                  onClick={() =>
                    setOutText(
                      `Bitmask ${bitmaskVal} flags: ${decodeBitmaskFlags(bitmaskVal, { 1: 'READ', 2: 'WRITE', 4: 'DELETE', 8: 'ADMIN' }).join(', ') || '(none)'}`
                    )
                  }
                  className="px-2.5 py-1 rounded border dh-border cursor-pointer"
                >
                  Decode Bitmask
                </button>
              </div>
            </div>
          </div>
        )}

        {section === 'sqlgen' && (
          <div className="space-y-3 max-w-4xl">
            <div className="flex gap-2 flex-wrap items-center">
              <TableSelect value={genTable} onChange={setGenTable} className="px-2.5 py-1 rounded border dh-border dh-surface w-40 text-xs" placeholder="Table name" />
              <button onClick={() => setOutText(buildCaseWhenSql('amount', [{ cond: '< 100', label: 'Small' }, { cond: '< 1000', label: 'Medium' }], 'Large'))} className="px-2.5 py-1 rounded border dh-border cursor-pointer">CASE WHEN (F351)</button>
              <button onClick={() => setOutText(buildWindowFunctionSql(genTable, 'ROW_NUMBER', 'amount', 'user_id', 'created_at'))} className="px-2.5 py-1 rounded border dh-border cursor-pointer">Window Fn (F352)</button>
              <button onClick={() => setOutText(buildRecursiveTreeCte(genTable, 'id', 'parent_id', '1'))} className="px-2.5 py-1 rounded border dh-border cursor-pointer">Recursive CTE (F353)</button>
              <button onClick={() => setOutText(rewriteOffsetToKeyset(offsetSql, 'id'))} className="px-2.5 py-1 rounded bg-emerald-600 text-white cursor-pointer">OFFSET → Keyset (F356)</button>
              <button onClick={() => setOutText(buildBatchDeleteScript(genTable, "created_at < '2025-01-01'", 5000))} className="px-2.5 py-1 rounded border dh-border cursor-pointer">Batch Delete (F358)</button>
              <button
                onClick={async () => {
                  if (!requireDb()) return
                  setOutText(await window.api.v4.softDeleteDdl(activeConnectionId!, { database: activeDatabase, table: genTable }))
                }}
                className="px-2.5 py-1 rounded bg-blue-600 text-white cursor-pointer"
              >
                Soft Delete DDL (F343)
              </button>
              <button
                onClick={async () => {
                  if (!requireDb()) return
                  setOutText(await window.api.v4.onlineOscCmd(activeConnectionId!, { database: activeDatabase, table: genTable }, 'ADD COLUMN ext VARCHAR(64)', 'gh-ost'))
                }}
                className="px-2.5 py-1 rounded border dh-border cursor-pointer"
              >
                gh-ost Command (F347)
              </button>
            </div>
            <input value={offsetSql} onChange={(e) => setOffsetSql(e.target.value)} className="w-full px-2.5 py-1.5 rounded border dh-border dh-surface font-mono" />
          </div>
        )}

        {section === 'diag_broadcast' && (
          <div className="space-y-4 max-w-4xl">
            <div className="flex gap-2 flex-wrap">
              <button
                onClick={async () => {
                  if (!requireDb()) return
                  const zombies = await window.api.v4.scanZombieTables(activeConnectionId!, activeDatabase)
                  setDiagItems(
                    zombies.map((z) => ({
                      key: `z-${z.table}`,
                      label: `${z.table} (${z.rowCount} rows · ${z.reason})`,
                      sql: `DROP TABLE IF EXISTS ${z.table};`,
                      selected: true
                    }))
                  )
                  setOutText(JSON.stringify(zombies, null, 2))
                }}
                className="px-2.5 py-1 rounded bg-amber-600 text-white cursor-pointer"
              >
                Scan Zombie Tables (F350)
              </button>
              <button
                onClick={async () => {
                  if (!requireDb()) return
                  const audits = await window.api.v4.scanMissingAuditCols(activeConnectionId!, activeDatabase)
                  setDiagItems(
                    audits.map((a) => ({
                      key: `a-${a.table}`,
                      label: `${a.table} (missing: ${a.missing.join(', ')})`,
                      sql: a.alterSql,
                      selected: true
                    }))
                  )
                  setOutText(JSON.stringify(audits, null, 2))
                }}
                className="px-2.5 py-1 rounded border dh-border cursor-pointer"
              >
                Missing Audit Cols (F344)
              </button>
              <button
                onClick={async () => {
                  if (!requireDb()) return
                  setOutText(JSON.stringify(await window.api.v4.scanBrokenViews(activeConnectionId!, activeDatabase), null, 2))
                }}
                className="px-2.5 py-1 rounded border dh-border cursor-pointer"
              >
                Broken Views (F373)
              </button>
              <button
                onClick={async () => {
                  if (!requireDb()) return
                  setOutText(JSON.stringify(await window.api.v4.checkCaseSensitivity(activeConnectionId!, activeDatabase), null, 2))
                }}
                className="px-2.5 py-1 rounded border dh-border cursor-pointer"
              >
                Case Sensitivity (F377)
              </button>
              <button
                onClick={async () => {
                  if (!activeConnectionId) return
                  setOutText(JSON.stringify(await window.api.v4.auditWeakAccounts(activeConnectionId), null, 2))
                }}
                className="px-2.5 py-1 rounded bg-rose-600 text-white cursor-pointer"
              >
                Weak Accounts (F371)
              </button>
            </div>

            {/* O078: Checkable batch SQL generator for Zombie Tables & Missing Audit Columns */}
            {diagItems.length > 0 && (
              <div className="p-3 rounded-lg border dh-border dh-surface space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-semibold">Batch Action Checklist ({diagItems.filter((x) => x.selected).length}/{diagItems.length} selected)</span>
                  <button
                    onClick={() => {
                      const combined = diagItems.filter((x) => x.selected).map((x) => x.sql).join('\n')
                      openSqlTab(activeConnectionId, activeDatabase, combined, 'batch_maintenance.sql')
                    }}
                    className="px-2.5 py-1 rounded bg-emerald-600 text-white cursor-pointer"
                  >
                    Generate Batch SQL (O078)
                  </button>
                </div>
                {diagItems.map((item, idx) => (
                  <label key={item.key} className="flex items-center gap-2 text-[11px] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={item.selected}
                      onChange={(e) =>
                        setDiagItems((prev) => prev.map((x, i) => (i === idx ? { ...x, selected: e.target.checked } : x)))
                      }
                    />
                    <span>{item.label}</span>
                  </label>
                ))}
              </div>
            )}

            {/* F390 Multi-Connection Broadcast Query */}
            <div className="p-3 rounded-lg border dh-border dh-surface space-y-2">
              <div className="font-semibold">F390: Multi-Connection Broadcast Query</div>
              <div className="flex gap-2 flex-wrap">
                {connections.map((c) => (
                  <label key={c.id} className="inline-flex items-center gap-1 px-2 py-0.5 rounded border dh-border cursor-pointer">
                    <input
                      type="checkbox"
                      checked={broadcastConns.includes(c.id)}
                      onChange={(e) =>
                        setBroadcastConns((prev) =>
                          e.target.checked ? [...prev, c.id] : prev.filter((x) => x !== c.id)
                        )
                      }
                    />
                    {c.name}
                  </label>
                ))}
              </div>
              <div className="flex gap-2">
                <input value={broadcastSql} onChange={(e) => setBroadcastSql(e.target.value)} className="flex-1 px-2.5 py-1 rounded border dh-border dh-editor font-mono" />
                <button
                  onClick={async () => {
                    if (broadcastConns.length === 0) {
                      pushToast({ level: 'warn', text: 'Select at least one connection.' })
                      return
                    }
                    setBroadcastRes(await window.api.v4.broadcastQuery(broadcastConns, broadcastSql))
                  }}
                  className="px-3 py-1 rounded bg-blue-600 text-white cursor-pointer"
                >
                  Broadcast Run
                </button>
              </div>
              {broadcastRes.map((r) => (
                <div key={r.connectionId} className="text-[11px] flex justify-between border-t dh-border pt-1">
                  <strong>{r.connectionName}</strong>
                  <span className={r.ok ? 'text-emerald-400' : 'text-rose-400'}>
                    {r.ok ? `${r.rowCount} rows (${r.durationMs}ms)` : r.error}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        {section === 'interop' && (
          <div className="grid grid-cols-2 gap-4 max-w-4xl">
            <div className="p-3 rounded-lg border dh-border dh-surface space-y-2">
              <div className="font-semibold">F393: DBML → SQL DDL &amp; F400 Python Scaffold</div>
              <textarea value={dbmlText} onChange={(e) => setDbmlText(e.target.value)} rows={4} className="w-full p-2 rounded border dh-border dh-editor font-mono" />
              <div className="flex gap-2 flex-wrap">
                <button onClick={() => setOutText(dbmlToDdl(dbmlText, 'postgres'))} className="px-2.5 py-1 rounded bg-blue-600 text-white cursor-pointer">DBML → PG DDL</button>
                <button onClick={() => setOutText(generatePythonAnalysisScaffold('SELECT * FROM users LIMIT 100;', 'pandas'))} className="px-2.5 py-1 rounded border dh-border cursor-pointer">Pandas Script (F400)</button>
                <button onClick={() => setOutText(generatePythonAnalysisScaffold('SELECT * FROM users LIMIT 100;', 'polars'))} className="px-2.5 py-1 rounded border dh-border cursor-pointer">Polars Script (F400)</button>
                <button
                  onClick={async () => {
                    if (!requireDb()) return
                    const res = await window.api.v4.exportDdlTree(activeConnectionId!, activeDatabase)
                    if (res) pushToast({ level: 'success', text: `Exported ${res.filesWritten} DDL files to ${res.dirPath}` })
                  }}
                  className="px-2.5 py-1 rounded bg-emerald-600 text-white cursor-pointer"
                >
                  Export Git DDL Tree (F398)
                </button>
              </div>
            </div>

            <div className="p-3 rounded-lg border dh-border dh-surface space-y-2">
              <div className="font-semibold">F399 Offline DDL→ER &amp; F394/F395 LaTeX/Jira</div>
              <textarea value={ddlOffline} onChange={(e) => setDdlOffline(e.target.value)} rows={4} className="w-full p-2 rounded border dh-border dh-editor font-mono" />
              <div className="flex gap-2 flex-wrap">
                <button
                  onClick={() => {
                    const parsed = parseDdlToErGraph(ddlOffline)
                    setOfflineEr(parsed)
                    setOutText(JSON.stringify(parsed, null, 2))
                  }}
                  className="px-2.5 py-1 rounded bg-indigo-600 text-white cursor-pointer"
                >
                  Parse DDL → Visual ER (O069)
                </button>
                <button onClick={() => setOutText(rowsToLatexTable(['id', 'name'], [{ id: 1, name: 'Alice' }]))} className="px-2.5 py-1 rounded border dh-border cursor-pointer">Sample LaTeX (F394)</button>
                <button onClick={() => setOutText(rowsToMarkupTable(['id', 'name'], [{ id: 1, name: 'Alice' }], 'jira'))} className="px-2.5 py-1 rounded border dh-border cursor-pointer">Sample Jira (F395)</button>
              </div>
              {/* O069: Interactive Visual Offline ER Canvas */}
              {offlineEr && offlineEr.tables.length > 0 && (
                <div className="p-2 rounded border dh-border bg-black/25 overflow-x-auto">
                  <svg width={Math.max(420, offlineEr.tables.length * 185)} height={180} className="block">
                    {offlineEr.edges.map((e, i) => {
                      const sIdx = offlineEr.tables.findIndex((t) => t.name === e.from)
                      const tIdx = offlineEr.tables.findIndex((t) => t.name === e.to)
                      if (sIdx < 0 || tIdx < 0) return null
                      return (
                        <line
                          key={i}
                          x1={sIdx * 180 + 85}
                          y1={90}
                          x2={tIdx * 180 + 85}
                          y2={90}
                          stroke="#38bdf8"
                          strokeWidth={2}
                          strokeDasharray="4 3"
                        />
                      )
                    })}
                    {offlineEr.tables.map((t, idx) => (
                      <g key={t.name} transform={`translate(${10 + idx * 180}, 16)`}>
                        <rect width={155} height={140} rx={6} fill="#0f172a" stroke="#334155" />
                        <rect width={155} height={24} rx={6} fill="#2563eb" />
                        <text x={8} y={16} fill="#fff" fontSize={11} fontWeight={600}>{t.name}</text>
                        {t.columns.slice(0, 6).map((c, ci) => (
                          <text key={c} x={8} y={40 + ci * 16} fill="#cbd5e1" fontSize={10} fontFamily="monospace">
                            • {c}
                          </text>
                        ))}
                      </g>
                    ))}
                  </svg>
                </div>
              )}
            </div>
          </div>
        )}

        {outText && (
          <div className="space-y-1 max-w-4xl">
            <div className="flex items-center justify-between">
              <span className="font-semibold">Output</span>
              <button
                onClick={() => openSqlTab(activeConnectionId, activeDatabase, outText, 'lab_output.sql')}
                className="text-blue-400 hover:underline cursor-pointer"
              >
                Open Output in SQL Tab →
              </button>
            </div>
            <pre className="p-3 rounded border dh-border dh-surface font-mono text-[11px] max-h-64 overflow-auto whitespace-pre-wrap">
              {outText}
            </pre>
          </div>
        )}
      </div>
    </div>
  )
}
