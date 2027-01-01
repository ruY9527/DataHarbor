import React, { useState } from 'react'
import { Wrench, Search, Database, Code2, FileDiff, Sparkles } from 'lucide-react'
import type { AutoIncOverflowItem, DbDataSearchMatch, VirtualFkCandidate } from '@shared/types'
import { useWorkbenchStore } from '../../stores/workbench'
import { TableSelect } from '../common/TableSelect'
import {
  clipboardLinesToSqlIn,
  commaJoinToInnerJoin,
  devCodecTransform,
  diffSqlTexts,
  hydrateOrmLogSql,
  inferDdlFromJson,
  mergeMultiInserts,
  normalizeSqlCase,
  parseInsertsToRows,
  sqlToCodeString,
  toggleSubqueryCte,
  wrapSqlAs
} from '../../lib/sql-refactor'

type ProSection = 'refactor' | 'devtools' | 'dataops' | 'search_join'

/**
 * F201-F299: Pure Features Pro Studio (100% closed-loop interactive workbench).
 */
export const ProStudioTab: React.FC = () => {
  const { activeConnectionId, activeDatabase, openSqlTab, openTableTab, pushToast } = useWorkbenchStore()
  const [section, setSection] = useState<ProSection>('refactor')

  // Refactor & DevTools state
  const [sqlIn, setSqlIn] = useState('SELECT * FROM users a, orders b WHERE a.id = b.user_id;')
  const [sqlOut, setSqlOut] = useState('')
  const [pasteLines, setPasteLines] = useState('1001\n1002\n1003')
  const [ormLog, setOrmLog] = useState('Preparing: SELECT * FROM users WHERE id = ? AND status = ?\nParameters: 42(Integer), active(String)')
  const [jsonSample, setJsonSample] = useState('{"id": 1, "name": "Alice", "price": 19.99, "active": true}')
  const [codecInput, setCodecInput] = useState('Hello DataHarbor')
  const [codecOut, setCodecOut] = useState('')
  const [diffLeft, setDiffLeft] = useState('SELECT id, name FROM users;')
  const [diffRight, setDiffRight] = useState('SELECT id, name, email FROM users WHERE active = 1;')

  // Data Ops state
  const [targetTable, setTargetTable] = useState('')
  const [cloneName, setCloneName] = useState('')
  const [dupKeys, setDupKeys] = useState('email')
  const [pkCol, setPkCol] = useState('id')
  const [clipTableName, setClipTableName] = useState('pasted_table')
  const [clipRaw, setClipRaw] = useState('id,name,score\n1,Alice,95\n2,Bob,88')
  const [apiUrl, setApiUrl] = useState('https://jsonplaceholder.typicode.com/users')
  const [apiAuthHeader, setApiAuthHeader] = useState('')
  const [apiJsonPath, setApiJsonPath] = useState('')
  const [dataOpOut, setDataOpOut] = useState('')

  // Search DB / Shortest JOIN / Overflow / Snapshots
  const [searchKeyword, setSearchKeyword] = useState('')
  const [searchMatches, setSearchMatches] = useState<DbDataSearchMatch[]>([])
  const [virtualFks, setVirtualFks] = useState<VirtualFkCandidate[]>([])
  const [joinFrom, setJoinFrom] = useState('')
  const [joinTo, setJoinTo] = useState('')
  const [joinOut, setJoinOut] = useState('')
  const [overflows, setOverflows] = useState<AutoIncOverflowItem[]>([])
  const [snapId, setSnapId] = useState('')
  const [dailyReport, setDailyReport] = useState('')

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
          { id: 'refactor' as const, label: 'SQL Refactor (F201-F210)', icon: <Wrench className="w-3.5 h-3.5" /> },
          { id: 'devtools' as const, label: 'Dev & ORM Tools (F242/F271-F280)', icon: <Code2 className="w-3.5 h-3.5" /> },
          { id: 'dataops' as const, label: 'Clone / Dedup / Import (F221-F250)', icon: <Database className="w-3.5 h-3.5" /> },
          { id: 'search_join' as const, label: 'Search DB / JOIN Path / Report (F265-F299)', icon: <Search className="w-3.5 h-3.5" /> }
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
        {section === 'refactor' && (
          <div className="space-y-4 max-w-4xl">
            <div className="p-3 rounded-lg border dh-border dh-surface space-y-2">
              <div className="font-semibold">SQL Refactoring Engine</div>
              <textarea value={sqlIn} onChange={(e) => setSqlIn(e.target.value)} rows={4} className="w-full p-2 rounded border dh-border dh-editor font-mono" />
              <div className="flex gap-1.5 flex-wrap">
                <button onClick={() => setSqlOut(commaJoinToInnerJoin(sqlIn))} className="px-2.5 py-1 rounded bg-blue-600 text-white cursor-pointer">Comma → INNER JOIN (F205)</button>
                <button onClick={() => setSqlOut(toggleSubqueryCte(sqlIn))} className="px-2.5 py-1 rounded bg-indigo-600 text-white cursor-pointer">Subquery ↔ CTE (F203)</button>
                <button onClick={() => setSqlOut(normalizeSqlCase(sqlIn, 'upper'))} className="px-2.5 py-1 rounded border dh-border cursor-pointer">UPPER Keywords (F206)</button>
                <button onClick={() => setSqlOut(wrapSqlAs(sqlIn, 'view', 'v_result'))} className="px-2.5 py-1 rounded border dh-border cursor-pointer">Wrap VIEW (F209)</button>
                <button onClick={() => setSqlOut(wrapSqlAs(sqlIn, 'ctas', 't_result'))} className="px-2.5 py-1 rounded border dh-border cursor-pointer">Wrap CTAS (F209)</button>
                <button onClick={() => setSqlOut(mergeMultiInserts(sqlIn))} className="px-2.5 py-1 rounded border dh-border cursor-pointer">Merge INSERTs (F210)</button>
                <button onClick={() => setSqlOut(sqlToCodeString(sqlIn, 'typescript'))} className="px-2.5 py-1 rounded border dh-border cursor-pointer">To TS String (F271)</button>
                <button onClick={() => setSqlOut(sqlToCodeString(sqlIn, 'python'))} className="px-2.5 py-1 rounded border dh-border cursor-pointer">To Python (F271)</button>
              </div>
              {sqlOut && (
                <div className="space-y-1">
                  <pre className="p-2.5 rounded bg-black/25 font-mono text-[11px] whitespace-pre-wrap">{sqlOut}</pre>
                  <button
                    onClick={() => openSqlTab(activeConnectionId, activeDatabase, sqlOut, 'refactored.sql')}
                    className="text-blue-400 hover:underline cursor-pointer"
                  >
                    Open in SQL Tab →
                  </button>
                </div>
              )}
            </div>

            <div className="p-3 rounded-lg border dh-border dh-surface space-y-2">
              <div className="font-semibold">F202: Paste Lines → SQL IN (...)</div>
              <div className="flex gap-2">
                <textarea value={pasteLines} onChange={(e) => setPasteLines(e.target.value)} rows={3} className="flex-1 p-2 rounded border dh-border dh-editor font-mono" />
                <button
                  onClick={() => {
                    const out = clipboardLinesToSqlIn(pasteLines)
                    setSqlOut(`WHERE id IN ${out}`)
                    void navigator.clipboard.writeText(out)
                    pushToast({ level: 'success', text: `Copied IN list: ${out.slice(0, 60)}` })
                  }}
                  className="px-3 py-1.5 rounded bg-emerald-600 text-white self-start cursor-pointer"
                >
                  Convert &amp; Copy
                </button>
              </div>
            </div>
          </div>
        )}

        {section === 'devtools' && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* F272 ORM Log Hydrator */}
            <div className="p-3 rounded-lg border dh-border dh-surface space-y-2">
              <div className="font-semibold">F272: ORM Log (`?`) → Runnable SQL</div>
              <textarea value={ormLog} onChange={(e) => setOrmLog(e.target.value)} rows={3} className="w-full p-2 rounded border dh-border dh-editor font-mono" />
              <button
                onClick={() => {
                  const res = hydrateOrmLogSql(ormLog)
                  openSqlTab(activeConnectionId, activeDatabase, res, 'hydrated.sql')
                }}
                className="px-3 py-1 rounded bg-blue-600 text-white cursor-pointer"
              >
                Hydrate &amp; Open SQL
              </button>
            </div>

            {/* F273 JSON -> DDL */}
            <div className="p-3 rounded-lg border dh-border dh-surface space-y-2">
              <div className="font-semibold">F273: JSON Sample → CREATE TABLE DDL</div>
              <textarea value={jsonSample} onChange={(e) => setJsonSample(e.target.value)} rows={3} className="w-full p-2 rounded border dh-border dh-editor font-mono" />
              <div className="flex gap-1.5">
                {(['mysql', 'postgres', 'sqlite'] as const).map((d) => (
                  <button
                    key={d}
                    onClick={() => {
                      try {
                        const ddl = inferDdlFromJson(jsonSample, 'json_table', d)
                        openSqlTab(activeConnectionId, activeDatabase, ddl, `ddl_${d}.sql`)
                      } catch (err) {
                        pushToast({ level: 'error', text: err instanceof Error ? err.message : String(err) })
                      }
                    }}
                    className="px-2.5 py-1 rounded bg-emerald-600 text-white uppercase cursor-pointer"
                  >
                    {d} DDL
                  </button>
                ))}
              </div>
            </div>

            {/* F280 Codec Toolbox */}
            <div className="p-3 rounded-lg border dh-border dh-surface space-y-2">
              <div className="font-semibold">F280: Dev Codec Toolbox (Base64 / URL / JWT / UUID / Epoch)</div>
              <input value={codecInput} onChange={(e) => setCodecInput(e.target.value)} className="w-full px-2.5 py-1.5 rounded border dh-border dh-editor font-mono" />
              <div className="flex gap-1.5 flex-wrap">
                {([
                  ['b64_enc', 'Base64 Enc'],
                  ['b64_dec', 'Base64 Dec'],
                  ['url_enc', 'URL Enc'],
                  ['jwt_dec', 'Decode JWT'],
                  ['uuid_v4', 'New UUID v4'],
                  ['ts_to_iso', 'Epoch ↔ ISO']
                ] as const).map(([op, label]) => (
                  <button
                    key={op}
                    onClick={() => {
                      try {
                        setCodecOut(devCodecTransform(codecInput, op))
                      } catch (err) {
                        setCodecOut(err instanceof Error ? err.message : String(err))
                      }
                    }}
                    className="px-2 py-1 rounded border dh-border hover:bg-slate-500/10 cursor-pointer"
                  >
                    {label}
                  </button>
                ))}
              </div>
              {codecOut && <pre className="p-2 rounded bg-black/25 font-mono text-[11px] break-all">{codecOut}</pre>}
            </div>

            {/* F293 SQL Text Diff & F242 INSERT Parser */}
            <div className="p-3 rounded-lg border dh-border dh-surface space-y-2">
              <div className="font-semibold inline-flex items-center gap-1.5">
                <FileDiff className="w-3.5 h-3.5 text-amber-400" /> F293: SQL Diff &amp; F242 INSERT→JSON
              </div>
              <div className="grid grid-cols-2 gap-2">
                <textarea value={diffLeft} onChange={(e) => setDiffLeft(e.target.value)} rows={3} className="p-1.5 rounded border dh-border dh-editor font-mono" />
                <textarea value={diffRight} onChange={(e) => setDiffRight(e.target.value)} rows={3} className="p-1.5 rounded border dh-border dh-editor font-mono" />
              </div>
              <div className="flex gap-2">
                <button
                  onClick={() => {
                    const d = diffSqlTexts(diffLeft, diffRight)
                    setCodecOut(d.map((x) => `${x.status === 'changed' ? '*' : ' '} L${x.line}: ${x.left}  |  ${x.right}`).join('\n'))
                  }}
                  className="px-2.5 py-1 rounded bg-blue-600 text-white cursor-pointer"
                >
                  Diff SQL
                </button>
                <button
                  onClick={() => {
                    const parsed = parseInsertsToRows(diffLeft)
                    setCodecOut(JSON.stringify(parsed.rows, null, 2))
                  }}
                  className="px-2.5 py-1 rounded border dh-border cursor-pointer"
                >
                  Parse INSERT → JSON
                </button>
              </div>
            </div>
          </div>
        )}

        {section === 'dataops' && (
          <div className="space-y-4 max-w-4xl">
            <div className="p-3 rounded-lg border dh-border dh-surface space-y-2">
              <div className="font-semibold">F221 Clone, F222 Truncate, F229 Sample, F232 Dedup &amp; F234 Clean</div>
              <div className="flex gap-2 flex-wrap">
                <TableSelect value={targetTable} onChange={setTargetTable} placeholder="Table name" className="px-2 py-1 rounded border dh-border dh-editor w-40 text-xs" />
                <input value={cloneName} onChange={(e) => setCloneName(e.target.value)} placeholder="Clone target name" className="px-2 py-1 rounded border dh-border dh-editor w-36" />
                <input value={dupKeys} onChange={(e) => setDupKeys(e.target.value)} placeholder="Key cols (csv)" className="px-2 py-1 rounded border dh-border dh-editor w-32" />
                <input value={pkCol} onChange={(e) => setPkCol(e.target.value)} placeholder="PK col" className="px-2 py-1 rounded border dh-border dh-editor w-20" />
              </div>
              <div className="flex gap-1.5 flex-wrap">
                <button
                  onClick={async () => {
                    if (!requireDb() || !targetTable || !cloneName) return
                    const sql = await window.api.pro.cloneTable(activeConnectionId!, { database: activeDatabase, table: targetTable }, cloneName, true)
                    setDataOpOut(sql)
                    pushToast({ level: 'success', text: `Cloned ${targetTable} → ${cloneName}` })
                  }}
                  className="px-2.5 py-1 rounded bg-blue-600 text-white cursor-pointer"
                >
                  Clone Table (F221)
                </button>
                <button
                  onClick={async () => {
                    if (!requireDb() || !targetTable) return
                    const res = await window.api.pro.findDuplicates(activeConnectionId!, { database: activeDatabase, table: targetTable }, dupKeys.split(',').map((s) => s.trim()), pkCol)
                    setDataOpOut(`Duplicate groups: ${res.groups.length}\n${res.deleteSql.join('\n')}`)
                  }}
                  className="px-2.5 py-1 rounded bg-amber-600 text-white cursor-pointer"
                >
                  Find Duplicates (F232)
                </button>
                <button
                  onClick={async () => {
                    if (!requireDb() || !targetTable) return
                    const res = await window.api.pro.randomSample(activeConnectionId!, { database: activeDatabase, table: targetTable }, 20)
                    setDataOpOut(JSON.stringify(res.rows, null, 2))
                  }}
                  className="px-2.5 py-1 rounded border dh-border cursor-pointer"
                >
                  Random 20 Sample (F229)
                </button>
                <button
                  onClick={async () => {
                    if (!requireDb() || !targetTable) return
                    const sql = await window.api.pro.cleanWhitespaceSql(activeConnectionId!, { database: activeDatabase, table: targetTable }, dupKeys.split(',')[0].trim())
                    setDataOpOut(sql)
                  }}
                  className="px-2.5 py-1 rounded border dh-border cursor-pointer"
                >
                  Clean Whitespace SQL (F234)
                </button>
                <button
                  onClick={async () => {
                    if (!requireDb() || !targetTable) return
                    const res = await window.api.pro.exportSqlitePackage(activeConnectionId!, activeDatabase, [targetTable])
                    if (res) pushToast({ level: 'success', text: `Exported portable SQLite to ${res.filePath}` })
                  }}
                  className="px-2.5 py-1 rounded bg-emerald-600 text-white cursor-pointer"
                >
                  Export Portable .sqlite (F246)
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              {/* F241 Clipboard -> Table */}
              <div className="p-3 rounded-lg border dh-border dh-surface space-y-2">
                <div className="font-semibold">F241: Paste Table → Create &amp; Import</div>
                <input value={clipTableName} onChange={(e) => setClipTableName(e.target.value)} className="w-full px-2 py-1 rounded border dh-border dh-editor" />
                <textarea value={clipRaw} onChange={(e) => setClipRaw(e.target.value)} rows={3} className="w-full p-2 rounded border dh-border dh-editor font-mono" />
                <button
                  onClick={async () => {
                    if (!requireDb()) return
                    const res = await window.api.pro.clipboardCreateTable(activeConnectionId!, activeDatabase, clipTableName, clipRaw)
                    setDataOpOut(`${res.ddl}\n-- Inserted ${res.rowsInserted} rows`)
                    pushToast({ level: 'success', text: `Created "${clipTableName}" with ${res.rowsInserted} rows.` })
                  }}
                  className="px-3 py-1 rounded bg-blue-600 text-white cursor-pointer"
                >
                  Create &amp; Import
                </button>
              </div>

              {/* F247 + O059: HTTP JSON API -> Table with Custom Authorization Header & JSONPath */}
              <div className="p-3 rounded-lg border dh-border dh-surface space-y-2">
                <div className="font-semibold">F247/O059: HTTP JSON API → Table</div>
                <input value={apiUrl} onChange={(e) => setApiUrl(e.target.value)} placeholder="https://api.example.com/items" className="w-full px-2 py-1 rounded border dh-border dh-editor font-mono" />
                <div className="grid grid-cols-2 gap-2">
                  <input value={apiAuthHeader} onChange={(e) => setApiAuthHeader(e.target.value)} placeholder="Authorization: Bearer ... (opt)" className="px-2 py-1 rounded border dh-border dh-editor font-mono text-[11px]" />
                  <input value={apiJsonPath} onChange={(e) => setApiJsonPath(e.target.value)} placeholder="JSONPath e.g. data.items (opt)" className="px-2 py-1 rounded border dh-border dh-editor font-mono text-[11px]" />
                </div>
                <button
                  onClick={async () => {
                    if (!requireDb()) return
                    try {
                      const headers = apiAuthHeader.trim() ? { Authorization: apiAuthHeader.trim() } : undefined
                      const res = await window.api.pro.importHttpApi(
                        activeConnectionId!,
                        activeDatabase,
                        'api_import',
                        apiUrl,
                        { headers, jsonPath: apiJsonPath.trim() || undefined }
                      )
                      setDataOpOut(`${res.ddl}\n-- Imported ${res.rowsInserted} rows`)
                      pushToast({ level: 'success', text: `Imported ${res.rowsInserted} rows from API.` })
                    } catch (err) {
                      pushToast({ level: 'error', text: err instanceof Error ? err.message : String(err) })
                    }
                  }}
                  className="px-3 py-1 rounded bg-indigo-600 text-white cursor-pointer"
                >
                  Fetch API &amp; Create Table
                </button>
              </div>
            </div>
            {dataOpOut && <pre className="p-3 rounded bg-black/25 font-mono text-[11px] max-h-60 overflow-auto">{dataOpOut}</pre>}
          </div>
        )}

        {section === 'search_join' && (
          <div className="space-y-4 max-w-4xl">
            {/* F291 Full DB Data Search */}
            <div className="p-3 rounded-lg border dh-border dh-surface space-y-2">
              <div className="font-semibold">F291: Search Data Across Entire Database (Order ID / Phone / Text)</div>
              <div className="flex gap-2">
                <input value={searchKeyword} onChange={(e) => setSearchKeyword(e.target.value)} placeholder="Enter value to locate in any table..." className="flex-1 px-2.5 py-1.5 rounded border dh-border dh-editor" />
                <button
                  onClick={async () => {
                    if (!requireDb() || !searchKeyword.trim()) return
                    const res = await window.api.pro.searchDbData(activeConnectionId!, activeDatabase, searchKeyword)
                    setSearchMatches(res)
                    pushToast({ level: 'info', text: `Found matches in ${res.length} table.column locations.` })
                  }}
                  className="px-3 py-1.5 rounded bg-blue-600 text-white cursor-pointer"
                >
                  Search Entire DB
                </button>
              </div>
              {/* O099: Click match -> jump directly to table grid with pre-filled WHERE filter */}
              {searchMatches.map((m, i) => (
                <div
                  key={i}
                  onClick={() => {
                    const safeKw = searchKeyword.replace(/'/g, "''")
                    void openTableTab(
                      activeConnectionId!,
                      { database: activeDatabase, table: m.table },
                      `${m.column} LIKE '%${safeKw}%'`
                    )
                  }}
                  className="p-2 rounded border dh-border text-[11px] hover:bg-blue-500/10 hover:border-blue-500/40 cursor-pointer flex items-center justify-between gap-2"
                  title="Click to open table filtered to these matches (O099)"
                >
                  <span className="truncate">
                    <strong>{m.table}.{m.column}</strong> ({m.matchCount} matches) — <code>{JSON.stringify(m.sampleRows[0])}</code>
                  </span>
                  <span className="text-blue-400 shrink-0">Open Filtered →</span>
                </div>
              ))}
            </div>

            {/* F295 Virtual FKs & F298/O100 Shortest JOIN Path with TableSelect + 1-click Open SQL */}
            <div className="p-3 rounded-lg border dh-border dh-surface space-y-2">
              <div className="font-semibold inline-flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-emerald-400" /> F295 Virtual FKs &amp; F298/O100 Shortest JOIN Path Finder
              </div>
              <div className="flex gap-2 flex-wrap">
                <TableSelect value={joinFrom} onChange={setJoinFrom} placeholder="From table" className="px-2 py-1 rounded border dh-border dh-editor w-40 text-xs" />
                <TableSelect value={joinTo} onChange={setJoinTo} placeholder="To table" className="px-2 py-1 rounded border dh-border dh-editor w-40 text-xs" />
                <button
                  onClick={async () => {
                    if (!requireDb() || !joinFrom || !joinTo) return
                    try {
                      const res = await window.api.pro.findShortestJoinPath(activeConnectionId!, activeDatabase, joinFrom, joinTo)
                      setJoinOut(res.joinSql)
                    } catch (err) {
                      pushToast({ level: 'warn', text: err instanceof Error ? err.message : String(err) })
                    }
                  }}
                  className="px-3 py-1 rounded bg-emerald-600 text-white cursor-pointer"
                >
                  Find Shortest JOIN
                </button>
                <button
                  onClick={async () => {
                    if (!requireDb()) return
                    setVirtualFks(await window.api.pro.inferVirtualFks(activeConnectionId!, activeDatabase))
                  }}
                  className="px-3 py-1 rounded border dh-border cursor-pointer"
                >
                  Infer Virtual FKs
                </button>
              </div>
              {joinOut && (
                <div className="space-y-1">
                  <pre className="p-2 rounded bg-black/25 font-mono text-[11px]">{joinOut}</pre>
                  <button
                    onClick={() => openSqlTab(activeConnectionId, activeDatabase, joinOut, `join_${joinFrom}_${joinTo}.sql`)}
                    className="text-blue-400 hover:underline cursor-pointer"
                  >
                    Open JOIN in SQL Editor →
                  </button>
                </div>
              )}
              {virtualFks.length > 0 && (
                <div className="text-[11px] dh-muted">
                  Inferred {virtualFks.length} virtual FKs: {virtualFks.slice(0, 6).map((v) => `${v.sourceTable}.${v.sourceColumn}→${v.targetTable}`).join(', ')}
                </div>
              )}
            </div>

            {/* F266 Auto-Inc Overflow, F299 Snapshot, F289 Daily Report */}
            <div className="flex gap-2 flex-wrap">
              <button
                onClick={async () => {
                  if (!requireDb()) return
                  setOverflows(await window.api.pro.scanAutoIncOverflow(activeConnectionId!, activeDatabase))
                }}
                className="px-3 py-1.5 rounded bg-amber-600 text-white cursor-pointer"
              >
                Scan Auto-Inc Overflow (F266)
              </button>
              <button
                onClick={async () => {
                  if (!requireDb() || !targetTable) {
                    pushToast({ level: 'warn', text: 'Enter Table Name in Data Ops tab first.' })
                    return
                  }
                  const s = await window.api.pro.captureTableSnapshot(activeConnectionId!, { database: activeDatabase, table: targetTable })
                  setSnapId(s.snapshotId)
                  pushToast({ level: 'success', text: `Captured snapshot ${s.snapshotId} (${s.rowCount} rows).` })
                }}
                className="px-3 py-1.5 rounded border dh-border cursor-pointer"
              >
                Capture Config Snapshot (F299)
              </button>
              {snapId && (
                <button
                  onClick={async () => {
                    if (!requireDb() || !targetTable) return
                    const d = await window.api.pro.diffTableSnapshot(activeConnectionId!, { database: activeDatabase, table: targetTable }, snapId)
                    setDailyReport(`Snapshot Diff (+${d.addedRows} / -${d.removedRows}):\n${d.rollbackSql.join('\n')}`)
                  }}
                  className="px-3 py-1.5 rounded bg-rose-600 text-white cursor-pointer"
                >
                  Diff &amp; Rollback Snapshot
                </button>
              )}
              <button
                onClick={async () => setDailyReport(await window.api.pro.generateDailyReport())}
                className="px-3 py-1.5 rounded bg-blue-600 text-white cursor-pointer"
              >
                Generate Daily Markdown Report (F289)
              </button>
            </div>
            {/* O077: Color-coded Auto-Inc Overflow Progress Bars */}
            {overflows.length > 0 && (
              <div className="p-3 rounded border dh-border dh-surface text-[11px] space-y-2">
                <div className="font-semibold">Auto-Increment Capacity Warnings (O077)</div>
                {overflows.map((o) => {
                  const colorCls =
                    o.usedPct > 75 ? 'bg-rose-500' : o.usedPct >= 50 ? 'bg-amber-500' : 'bg-emerald-500'
                  return (
                    <div key={`${o.table}.${o.column}`} className="space-y-0.5">
                      <div className="flex justify-between">
                        <span><strong>{o.table}.{o.column}</strong> ({o.dataType})</span>
                        <span className="font-mono">{o.currentValue.toLocaleString()} / {o.maxValue.toLocaleString()} ({o.usedPct}%)</span>
                      </div>
                      <div className="w-full h-1.5 rounded bg-slate-800 overflow-hidden">
                        <div className={`h-full ${colorCls}`} style={{ width: `${Math.min(100, Math.max(2, o.usedPct))}%` }} />
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
            {dailyReport && <pre className="p-3 rounded border dh-border dh-surface font-mono text-[11px] whitespace-pre-wrap">{dailyReport}</pre>}
          </div>
        )}
      </div>
    </div>
  )
}
