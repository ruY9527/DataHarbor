import React, { useEffect, useState } from 'react'
import { X, Search, Shield, Database, Upload, Code2, Boxes, RefreshCw } from 'lucide-react'
import type {
  AppLocale,
  AuditLogEntry,
  CodeGenLanguage,
  DbType,
  FavoriteObject,
  GitStatusResult,
  GlobalSearchItem,
  PluginManifest,
  ScheduledJob,
  ThemePreset,
  WorkspaceSnapshot
} from '@shared/types'
import { useWorkbenchStore } from '../../stores/workbench'

type HubTab = 'search' | 'security' | 'pipeline' | 'devtools' | 'ecosystem'

/**
 * Unified Feature Hub Modal exposing F009, F011-F030, F040, F051-F059, F092-F099 in a clean tabbed dialog.
 */
export const FeatureHubModal: React.FC = () => {
  const {
    modal,
    setModal,
    activeConnectionId,
    activeDatabase,
    connections,
    tabs,
    activeTabId,
    settings,
    updateSettings,
    refreshConnections,
    restoreWorkspace,
    openTableTab,
    openSqlTab,
    pushToast
  } = useWorkbenchStore()

  const [hubTab, setHubTab] = useState<HubTab>('search')

  // Search & Favorites (F026-F027)
  const [searchQuery, setSearchQuery] = useState('')
  const [searchResults, setSearchResults] = useState<GlobalSearchItem[]>([])
  const [favorites, setFavorites] = useState<FavoriteObject[]>([])

  // Security & Audit (F011-F020)
  const [uriInput, setUriInput] = useState('')
  const [sslHost, setSslHost] = useState('')
  const [sslPort, setSslPort] = useState(3306)
  const [sslInfo, setSslInfo] = useState('')
  const [bundlePass, setBundlePass] = useState('')
  const [masterPass, setMasterPass] = useState('')
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([])

  // Pipeline (F051-F059)
  const [importTable, setImportTable] = useState('')
  const [mockTable, setMockTable] = useState('')
  const [mockCount, setMockCount] = useState(100)
  const [jobs, setJobs] = useState<ScheduledJob[]>([])

  // DevTools (F009, F029, F040)
  const [codeTable, setCodeTable] = useState('')
  const [codeLang, setCodeLang] = useState<CodeGenLanguage>('typescript')
  const [codeOut, setCodeOut] = useState('')
  const [convertSql, setConvertSql] = useState('CREATE TABLE `users` (`id` INT AUTO_INCREMENT PRIMARY KEY);')
  const [convertFrom, setConvertFrom] = useState<DbType>('mysql')
  const [convertTo, setConvertTo] = useState<DbType>('postgres')
  const [convertOut, setConvertOut] = useState('')

  // Ecosystem (F092-F099)
  const [workspaces, setWorkspaces] = useState<WorkspaceSnapshot[]>([])
  const [wsName, setWsName] = useState('Default Workspace')
  const [plugins, setPlugins] = useState<PluginManifest[]>([])
  const [gitStatus, setGitStatus] = useState<GitStatusResult | null>(null)

  useEffect(() => {
    if (modal !== 'featureHub') return
    void window.api.metadata.listFavorites().then(setFavorites).catch(() => undefined)
    void window.api.security.listAuditLogs(undefined, 100).then(setAuditLogs).catch(() => undefined)
    void window.api.export.listScheduledJobs().then(setJobs).catch(() => undefined)
    void window.api.ecosystem.listWorkspaces().then(setWorkspaces).catch(() => undefined)
    void window.api.ecosystem.listPlugins().then(setPlugins).catch(() => undefined)
    if (settings.sqlWorkspaceDir) {
      void window.api.ecosystem.gitStatus(settings.sqlWorkspaceDir).then(setGitStatus).catch(() => undefined)
    }
  }, [modal, settings.sqlWorkspaceDir])

  if (modal !== 'featureHub') return null

  const activeConn = connections.find((c) => c.id === activeConnectionId)

  const runGlobalSearch = async (): Promise<void> => {
    if (!searchQuery.trim()) return
    const items = await window.api.metadata.globalSearch(searchQuery)
    setSearchResults(items)
  }

  return (
    <div className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="w-[880px] max-w-[96vw] h-[640px] max-h-[90vh] rounded-xl border dh-border-strong dh-surface shadow-2xl flex flex-col overflow-hidden text-xs">
        {/* Header */}
        <div className="px-4 py-3 border-b dh-border flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Boxes className="w-4 h-4 text-blue-400" />
            <span className="font-semibold text-sm">DataHarbor Feature Hub (F001–F100)</span>
          </div>
          <button onClick={() => setModal(null)} className="p-1 rounded hover:bg-slate-500/20 cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Section Tabs */}
        <div className="px-3 py-2 border-b dh-border flex items-center gap-1.5 dh-sidebar">
          {[
            { id: 'search' as const, label: 'Global Search & Favorites', icon: <Search className="w-3.5 h-3.5" /> },
            { id: 'security' as const, label: 'Security & Audit', icon: <Shield className="w-3.5 h-3.5" /> },
            { id: 'pipeline' as const, label: 'Import / Backup / Mock', icon: <Upload className="w-3.5 h-3.5" /> },
            { id: 'devtools' as const, label: 'Codegen / Dialect / SQLite', icon: <Code2 className="w-3.5 h-3.5" /> },
            { id: 'ecosystem' as const, label: 'Workspaces / Git / Plugins / Theme', icon: <Database className="w-3.5 h-3.5" /> }
          ].map((t) => (
            <button
              key={t.id}
              onClick={() => setHubTab(t.id)}
              className={`px-2.5 py-1.5 rounded inline-flex items-center gap-1.5 font-medium cursor-pointer ${
                hubTab === t.id ? 'bg-blue-600 text-white' : 'dh-muted hover:bg-slate-500/12'
              }`}
            >
              {t.icon}
              {t.label}
            </button>
          ))}
        </div>

        {/* Content */}
        <div className="flex-1 overflow-auto p-4 space-y-4">
          {hubTab === 'search' && (
            <div className="space-y-4">
              <div className="flex gap-2">
                <input
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && void runGlobalSearch()}
                  placeholder="Global fuzzy search across all active connections (tables, views, comments)..."
                  className="flex-1 px-3 py-2 rounded border dh-border dh-editor"
                  autoFocus
                />
                <button
                  onClick={() => void runGlobalSearch()}
                  className="px-4 py-2 rounded bg-blue-600 text-white font-medium cursor-pointer"
                >
                  Search
                </button>
              </div>
              {searchResults.length > 0 && (
                <div className="space-y-1">
                  <div className="dh-muted font-medium">Search Matches ({searchResults.length})</div>
                  {searchResults.map((item, idx) => (
                    <div
                      key={idx}
                      onClick={() => {
                        openTableTab(item.connectionId, {
                          database: item.database,
                          schema: item.schema,
                          table: item.objectName
                        })
                        setModal(null)
                      }}
                      className="p-2 rounded border dh-border hover:bg-slate-500/10 flex items-center justify-between cursor-pointer"
                    >
                      <div>
                        <strong>{item.objectName}</strong>{' '}
                        <span className="dh-muted">
                          ({item.objectType}) — {item.connectionName} / {item.database}
                        </span>
                      </div>
                      <span className="text-blue-400">Open →</span>
                    </div>
                  ))}
                </div>
              )}
              <div className="space-y-1.5">
                <div className="dh-muted font-medium">Pinned Favorites ({favorites.length})</div>
                {favorites.length === 0 ? (
                  <div className="dh-muted">No favorite objects pinned yet.</div>
                ) : (
                  favorites.map((f) => (
                    <div key={f.id} className="p-2 rounded border dh-border flex items-center justify-between">
                      <span>
                        ★ <strong>{f.objectName}</strong> ({f.database})
                      </span>
                      <button
                        onClick={() => {
                          openTableTab(f.connectionId, {
                            database: f.database,
                            schema: f.schema,
                            table: f.objectName
                          })
                          setModal(null)
                        }}
                        className="text-blue-400 hover:underline cursor-pointer"
                      >
                        Open
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {hubTab === 'security' && (
            <div className="space-y-4">
              {/* F011 URI Import */}
              <div className="p-3 rounded-lg border dh-border space-y-2">
                <div className="font-semibold">F011: Quick Connect from URI (mysql://, postgres://, redis://, sqlite://, clickhouse://)</div>
                <div className="flex gap-2">
                  <input
                    value={uriInput}
                    onChange={(e) => setUriInput(e.target.value)}
                    placeholder="postgres://user:pass@localhost:5432/mydb?sslmode=require"
                    className="flex-1 px-2.5 py-1.5 rounded border dh-border dh-editor font-mono"
                  />
                  <button
                    onClick={async () => {
                      try {
                        const parsed = await window.api.connections.parseUri(uriInput)
                        await window.api.connections.save({
                          name: parsed.name || 'Imported URI',
                          dbType: parsed.dbType || 'mysql',
                          host: parsed.host,
                          port: parsed.port,
                          username: parsed.username,
                          password: parsed.password,
                          defaultDb: parsed.defaultDb,
                          filePath: parsed.filePath,
                          sslConfig: parsed.sslConfig
                        })
                        await refreshConnections()
                        pushToast({ level: 'success', text: `Saved connection "${parsed.name}" from URI.` })
                        setUriInput('')
                      } catch (err) {
                        pushToast({ level: 'error', text: err instanceof Error ? err.message : String(err) })
                      }
                    }}
                    className="px-3 py-1.5 rounded bg-blue-600 text-white cursor-pointer"
                  >
                    Import URI
                  </button>
                </div>
              </div>

              {/* F014 SSL Cert Inspector & F012 SSH Config */}
              <div className="grid grid-cols-2 gap-3">
                <div className="p-3 rounded-lg border dh-border space-y-2">
                  <div className="font-semibold">F014: TLS/SSL Certificate Inspector</div>
                  <div className="flex gap-2">
                    <input
                      value={sslHost}
                      onChange={(e) => setSslHost(e.target.value)}
                      placeholder="db.example.com"
                      className="flex-1 px-2 py-1 rounded border dh-border dh-editor"
                    />
                    <input
                      type="number"
                      value={sslPort}
                      onChange={(e) => setSslPort(Number(e.target.value))}
                      className="w-20 px-2 py-1 rounded border dh-border dh-editor"
                    />
                    <button
                      onClick={async () => {
                        try {
                          const info = await window.api.connections.inspectSsl(sslHost, sslPort)
                          setSslInfo(`Subject: ${info.subject} | Expires: ${info.validTo} (${info.daysRemaining}d left)`)
                        } catch (err) {
                          setSslInfo(err instanceof Error ? err.message : String(err))
                        }
                      }}
                      className="px-2.5 py-1 rounded bg-slate-700 text-white cursor-pointer"
                    >
                      Inspect
                    </button>
                  </div>
                  {sslInfo && <div className="dh-muted text-[11px]">{sslInfo}</div>}
                </div>

                {/* F018 & F020 */}
                <div className="p-3 rounded-lg border dh-border space-y-2">
                  <div className="font-semibold">F018 App Lock & F020 Encrypted Bundle</div>
                  <div className="flex gap-2">
                    <input
                      type="password"
                      value={masterPass}
                      onChange={(e) => setMasterPass(e.target.value)}
                      placeholder="Set Master Password (blank to clear)"
                      className="flex-1 px-2 py-1 rounded border dh-border dh-editor"
                    />
                    <button
                      onClick={async () => {
                        await window.api.security.setMasterPassword(masterPass || null)
                        pushToast({
                          level: 'success',
                          text: masterPass ? 'Master password enabled.' : 'Master password cleared.'
                        })
                        setMasterPass('')
                      }}
                      className="px-2.5 py-1 rounded bg-amber-600 text-white cursor-pointer"
                    >
                      Save Lock
                    </button>
                  </div>
                  <div className="flex gap-2">
                    <input
                      type="password"
                      value={bundlePass}
                      onChange={(e) => setBundlePass(e.target.value)}
                      placeholder="Bundle Passphrase"
                      className="flex-1 px-2 py-1 rounded border dh-border dh-editor"
                    />
                    <button
                      onClick={async () => {
                        try {
                          const p = await window.api.connections.exportEncryptedBundle(bundlePass)
                          if (p) pushToast({ level: 'success', text: `Exported encrypted bundle to ${p}` })
                        } catch (err) {
                          pushToast({ level: 'error', text: err instanceof Error ? err.message : String(err) })
                        }
                      }}
                      className="px-2.5 py-1 rounded bg-blue-600 text-white cursor-pointer"
                    >
                      Export .dhbundle
                    </button>
                    <button
                      onClick={async () => {
                        try {
                          const res = await window.api.connections.importEncryptedBundle(bundlePass)
                          await refreshConnections()
                          pushToast({ level: 'success', text: `Imported ${res.imported} connections.` })
                        } catch (err) {
                          pushToast({ level: 'error', text: err instanceof Error ? err.message : String(err) })
                        }
                      }}
                      className="px-2.5 py-1 rounded border dh-border cursor-pointer"
                    >
                      Import
                    </button>
                  </div>
                </div>
              </div>

              {/* F019 & F119 Audit Logs + F113 Temp Write Window */}
              <div className="p-3 rounded-lg border dh-border space-y-2">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <span className="font-semibold">F019/F119: Local Audit Trail ({auditLogs.length})</span>
                  <div className="flex items-center gap-1.5">
                    {activeConn?.readOnly && (
                      <button
                        onClick={async () => {
                          const st = await window.api.v3.tempWriteWindow(activeConn.id, 5)
                          pushToast({
                            level: 'warn',
                            text: `Temporary write window unlocked for 5 min (${st.remainingSeconds}s remaining).`
                          })
                        }}
                        className="px-2.5 py-1 rounded bg-amber-600 text-white cursor-pointer"
                      >
                        5m Temp Write Unlock (F113)
                      </button>
                    )}
                    <button
                      onClick={async () => {
                        const res = await window.api.v3.verifyAuditChain()
                        pushToast({
                          level: res.valid ? 'success' : 'error',
                          text: res.valid
                            ? `Audit hash chain intact (${res.checkedCount} entries verified).`
                            : `Tampering detected in ${res.brokenIds.length} entries!`
                        })
                      }}
                      className="px-2.5 py-1 rounded border dh-border cursor-pointer"
                    >
                      Verify Hash Chain (F119)
                    </button>
                    <button
                      onClick={async () => {
                        const p = await window.api.security.exportAuditLogs()
                        if (p) pushToast({ level: 'success', text: `Audit CSV saved to ${p}` })
                      }}
                      className="px-2.5 py-1 rounded border dh-border cursor-pointer"
                    >
                      Export CSV
                    </button>
                  </div>
                </div>
                <div className="max-h-40 overflow-auto space-y-1">
                  {auditLogs.map((l) => (
                    <div key={l.id} className="text-[11px] flex items-center justify-between border-b dh-border pb-1">
                      <span className="truncate max-w-[540px]">
                        [{l.status}] <strong>{l.action}</strong> — {l.detail}
                      </span>
                      <span className="dh-muted">{new Date(l.createdAt).toLocaleTimeString()}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {hubTab === 'pipeline' && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                {/* F051 Streaming Import */}
                <div className="p-3 rounded-lg border dh-border space-y-2">
                  <div className="font-semibold">F051: Streaming CSV / JSON / NDJSON Import</div>
                  <input
                    value={importTable}
                    onChange={(e) => setImportTable(e.target.value)}
                    placeholder="Target table name"
                    className="w-full px-2.5 py-1.5 rounded border dh-border dh-editor"
                  />
                  <button
                    onClick={async () => {
                      if (!activeConnectionId || !activeDatabase || !importTable.trim()) {
                        pushToast({ level: 'warn', text: 'Connect to a database and enter a target table.' })
                        return
                      }
                      const filePath = await window.api.export.pickImportFile()
                      if (!filePath) return
                      const preview = await window.api.export.previewImport(filePath)
                      const mapping: Record<string, string> = {}
                      preview.columns.forEach((c) => (mapping[c] = c))
                      const res = await window.api.export.runImport({
                        connectionId: activeConnectionId,
                        target: { database: activeDatabase, table: importTable.trim() },
                        filePath,
                        format: preview.format,
                        delimiter: preview.delimiter,
                        columnMapping: mapping,
                        skipErrors: true
                      })
                      pushToast({
                        level: 'success',
                        text: `Imported ${res.rowsImported} rows (${res.rowsFailed} failed) in ${res.durationMs}ms.`
                      })
                    }}
                    className="px-3 py-1.5 rounded bg-blue-600 text-white cursor-pointer"
                  >
                    Pick File & Stream Import
                  </button>
                </div>

                {/* F052 Large SQL Script Stream + F055 Backup */}
                <div className="p-3 rounded-lg border dh-border space-y-2">
                  <div className="font-semibold">F052 Stream SQL Script & F055 Logical Backup</div>
                  <div className="flex gap-2 flex-wrap">
                    <button
                      onClick={async () => {
                        if (!activeConnectionId) return
                        const filePath = await window.api.export.pickImportFile()
                        if (!filePath) return
                        const res = await window.api.export.runScriptStream({
                          connectionId: activeConnectionId,
                          database: activeDatabase || undefined,
                          filePath,
                          skipErrors: true
                        })
                        pushToast({
                          level: 'success',
                          text: `Executed ${res.statementsExecuted} statements (${res.statementsFailed} failed) in ${res.durationMs}ms.`
                        })
                      }}
                      className="px-3 py-1.5 rounded bg-emerald-600 text-white cursor-pointer"
                    >
                      Run Large .sql Stream
                    </button>
                    <button
                      onClick={async () => {
                        if (!activeConnectionId || !activeDatabase) return
                        const out = await window.api.export.pickSavePath(`${activeDatabase}_backup`, 'sql')
                        if (!out) return
                        const res = await window.api.export.runBackup({
                          connectionId: activeConnectionId,
                          database: activeDatabase,
                          filePath: out
                        })
                        pushToast({ level: 'success', text: `Backup written (${res.bytesWritten}B) to ${res.filePath}` })
                      }}
                      className="px-3 py-1.5 rounded bg-indigo-600 text-white cursor-pointer"
                    >
                      Full Logical Backup
                    </button>
                  </div>
                </div>
              </div>

              {/* F057 Mock Data Generator */}
              <div className="p-3 rounded-lg border dh-border space-y-2">
                <div className="font-semibold">F057: Mock Data Generator</div>
                <div className="flex items-center gap-2">
                  <input
                    value={mockTable}
                    onChange={(e) => setMockTable(e.target.value)}
                    placeholder="Target table name"
                    className="flex-1 px-2.5 py-1.5 rounded border dh-border dh-editor"
                  />
                  <input
                    type="number"
                    min={1}
                    max={50000}
                    value={mockCount}
                    onChange={(e) => setMockCount(Number(e.target.value))}
                    className="w-24 px-2.5 py-1.5 rounded border dh-border dh-editor"
                  />
                  <button
                    onClick={async () => {
                      if (!activeConnectionId || !activeDatabase || !mockTable.trim()) return
                      const res = await window.api.export.runMockData({
                        connectionId: activeConnectionId,
                        target: { database: activeDatabase, table: mockTable.trim() },
                        rowCount: mockCount
                      })
                      pushToast({ level: 'success', text: `Inserted ${res.rowsInserted} mock rows in ${res.durationMs}ms.` })
                    }}
                    className="px-3 py-1.5 rounded bg-blue-600 text-white cursor-pointer"
                  >
                    Generate Rows
                  </button>
                </div>
              </div>

              {/* F059 Scheduled Jobs */}
              <div className="p-3 rounded-lg border dh-border space-y-2">
                <div className="font-semibold">F059: Local Scheduled Jobs ({jobs.length})</div>
                {jobs.length === 0 ? (
                  <div className="dh-muted">No scheduled backup/export jobs configured.</div>
                ) : (
                  jobs.map((j) => (
                    <div key={j.id} className="flex items-center justify-between border-b dh-border pb-1">
                      <span>
                        <strong>{j.name}</strong> ({j.cronExpr}) — {j.lastStatus || 'Pending'}
                      </span>
                      <button
                        onClick={async () => {
                          const msg = await window.api.export.runScheduledJobNow(j.id)
                          pushToast({ level: 'success', text: msg })
                        }}
                        className="text-blue-400 hover:underline cursor-pointer"
                      >
                        Run Now
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {hubTab === 'devtools' && (
            <div className="space-y-4">
              {/* F029 Code Generator */}
              <div className="p-3 rounded-lg border dh-border space-y-2">
                <div className="font-semibold">F029: ORM & CRUD Code Generator</div>
                <div className="flex items-center gap-2">
                  <input
                    value={codeTable}
                    onChange={(e) => setCodeTable(e.target.value)}
                    placeholder="Table name"
                    className="flex-1 px-2.5 py-1.5 rounded border dh-border dh-editor"
                  />
                  <select
                    value={codeLang}
                    onChange={(e) => setCodeLang(e.target.value as CodeGenLanguage)}
                    className="px-2 py-1.5 rounded border dh-border dh-editor"
                  >
                    <option value="typescript">TypeScript Interface</option>
                    <option value="prisma">Prisma Model</option>
                    <option value="drizzle">Drizzle Schema</option>
                    <option value="go">Go Struct</option>
                    <option value="java">Java Entity</option>
                    <option value="python_pydantic">Python Pydantic</option>
                    <option value="python_sqlalchemy">Python SQLAlchemy</option>
                    <option value="sql_select">SQL SELECT</option>
                    <option value="sql_insert">SQL INSERT</option>
                    <option value="sql_update">SQL UPDATE</option>
                  </select>
                  <button
                    onClick={async () => {
                      if (!activeConnectionId || !activeDatabase || !codeTable.trim()) return
                      const code = await window.api.metadata.generateCode(
                        activeConnectionId,
                        { database: activeDatabase, table: codeTable.trim() },
                        codeLang
                      )
                      setCodeOut(code)
                    }}
                    className="px-3 py-1.5 rounded bg-blue-600 text-white cursor-pointer"
                  >
                    Generate
                  </button>
                </div>
                {codeOut && (
                  <pre className="p-2.5 rounded bg-black/25 font-mono text-[11px] max-h-40 overflow-auto">{codeOut}</pre>
                )}
              </div>

              {/* F040 Cross-Dialect SQL Converter */}
              <div className="p-3 rounded-lg border dh-border space-y-2">
                <div className="font-semibold">F040: Cross-Dialect SQL Converter</div>
                <div className="flex items-center gap-2">
                  <select value={convertFrom} onChange={(e) => setConvertFrom(e.target.value as DbType)} className="px-2 py-1 rounded border dh-border dh-editor">
                    <option value="mysql">From MySQL</option>
                    <option value="postgres">From PostgreSQL</option>
                    <option value="sqlite">From SQLite</option>
                  </select>
                  <span>→</span>
                  <select value={convertTo} onChange={(e) => setConvertTo(e.target.value as DbType)} className="px-2 py-1 rounded border dh-border dh-editor">
                    <option value="postgres">To PostgreSQL</option>
                    <option value="mysql">To MySQL</option>
                    <option value="sqlite">To SQLite</option>
                  </select>
                  <button
                    onClick={async () => {
                      const res = await window.api.query.convertDialect(convertSql, convertFrom, convertTo)
                      setConvertOut(res)
                    }}
                    className="px-3 py-1 rounded bg-blue-600 text-white cursor-pointer"
                  >
                    Convert
                  </button>
                </div>
                <textarea
                  value={convertSql}
                  onChange={(e) => setConvertSql(e.target.value)}
                  rows={2}
                  className="w-full p-2 rounded border dh-border dh-editor font-mono"
                />
                {convertOut && (
                  <pre className="p-2 rounded bg-black/25 font-mono text-[11px] whitespace-pre-wrap">{convertOut}</pre>
                )}
              </div>

              {/* F009 SQLite Admin */}
              {activeConn?.dbType === 'sqlite' && (
                <div className="p-3 rounded-lg border dh-border space-y-2">
                  <div className="font-semibold">F009: SQLite Advanced Admin</div>
                  <div className="flex gap-2 flex-wrap">
                    {(['pragmas', 'vacuum', 'integrity_check', 'wal_checkpoint', 'fts5_list'] as const).map((act) => (
                      <button
                        key={act}
                        onClick={async () => {
                          const res = await window.api.metadata.sqliteAdmin(activeConn.id, act)
                          openSqlTab(
                            activeConn.id,
                            activeDatabase,
                            `-- SQLite ${act}\n${JSON.stringify(res.rows, null, 2)}`,
                            `sqlite_${act}.sql`
                          )
                          setModal(null)
                        }}
                        className="px-2.5 py-1 rounded border dh-border hover:bg-slate-500/10 cursor-pointer"
                      >
                        {act}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {hubTab === 'ecosystem' && (
            <div className="space-y-4">
              {/* F093, F094, F098 Theme / Locale / Density / Vim */}
              <div className="p-3 rounded-lg border dh-border space-y-2">
                <div className="font-semibold">F093 Theme, F094 Keymap & F098 Language</div>
                <div className="flex items-center gap-3 flex-wrap">
                  <select
                    value={settings.theme}
                    onChange={(e) => void updateSettings({ theme: e.target.value as ThemePreset })}
                    className="px-2 py-1 rounded border dh-border dh-editor"
                  >
                    <option value="dark">Dark (Default)</option>
                    <option value="light">Light</option>
                    <option value="nord">Nord</option>
                    <option value="tokyo-night">Tokyo Night</option>
                    <option value="github-light">GitHub Light</option>
                  </select>
                  <select
                    value={settings.locale}
                    onChange={(e) => void updateSettings({ locale: e.target.value as AppLocale })}
                    className="px-2 py-1 rounded border dh-border dh-editor"
                  >
                    <option value="zh-CN">简体中文</option>
                    <option value="en-US">English</option>
                    <option value="ja-JP">日本語</option>
                  </select>
                  <select
                    value={settings.density}
                    onChange={(e) => void updateSettings({ density: e.target.value as 'compact' | 'comfortable' })}
                    className="px-2 py-1 rounded border dh-border dh-editor"
                  >
                    <option value="comfortable">Comfortable Density</option>
                    <option value="compact">Compact High-Density</option>
                  </select>
                  <label className="inline-flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(settings.vimMode)}
                      onChange={(e) => void updateSettings({ vimMode: e.target.checked })}
                    />
                    Vim Mode
                  </label>
                </div>
              </div>

              {/* F092 Workspaces */}
              <div className="p-3 rounded-lg border dh-border space-y-2">
                <div className="font-semibold">F092: Workspace Layout Snapshots ({workspaces.length})</div>
                <div className="flex gap-2">
                  <input
                    value={wsName}
                    onChange={(e) => setWsName(e.target.value)}
                    className="flex-1 px-2.5 py-1 rounded border dh-border dh-editor"
                  />
                  <button
                    onClick={async () => {
                      const saved = await window.api.ecosystem.saveWorkspace({
                        name: wsName,
                        tabs,
                        activeTabId
                      })
                      setWorkspaces((prev) => [saved, ...prev.filter((w) => w.id !== saved.id)])
                      pushToast({ level: 'success', text: `Saved workspace "${saved.name}".` })
                    }}
                    className="px-3 py-1 rounded bg-blue-600 text-white cursor-pointer"
                  >
                    Snapshot Current Tabs
                  </button>
                </div>
                {workspaces.length > 0 && (
                  <div className="space-y-1 pt-1">
                    {workspaces.map((ws) => (
                      <div key={ws.id} className="flex items-center justify-between text-[11px] border-t dh-border pt-1">
                        <span>
                          <strong>{ws.name}</strong> ({ws.tabs.length} tabs)
                        </span>
                        <div className="flex items-center gap-2">
                          <button
                            onClick={() => {
                              restoreWorkspace(ws)
                              setModal(null)
                            }}
                            className="text-blue-400 hover:underline cursor-pointer"
                          >
                            Restore
                          </button>
                          <button
                            onClick={async () => {
                              await window.api.ecosystem.deleteWorkspace(ws.id)
                              setWorkspaces((prev) => prev.filter((x) => x.id !== ws.id))
                            }}
                            className="text-rose-400 hover:underline cursor-pointer"
                          >
                            Delete
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* F095 Git & F097 Plugins & F099 Diagnostics */}
              <div className="grid grid-cols-2 gap-3">
                <div className="p-3 rounded-lg border dh-border space-y-2">
                  <div className="font-semibold">F095: Git SQL Script Repo</div>
                  <div className="flex gap-2">
                    <button
                      onClick={async () => {
                        const dir = await window.api.files.mountFolder()
                        if (dir) {
                          const st = await window.api.ecosystem.gitStatus(dir)
                          setGitStatus(st)
                          pushToast({ level: 'success', text: `Mounted SQL folder: ${dir}` })
                        }
                      }}
                      className="px-2.5 py-1 rounded bg-slate-700 text-white cursor-pointer"
                    >
                      Mount Folder
                    </button>
                    {settings.sqlWorkspaceDir && gitStatus?.isRepo && (
                      <button
                        onClick={async () => {
                          const out = await window.api.ecosystem.gitAction(settings.sqlWorkspaceDir!, 'pull')
                          pushToast({ level: 'info', text: out || 'Git pull complete' })
                        }}
                        className="px-2.5 py-1 rounded border dh-border cursor-pointer"
                      >
                        Git Pull ({gitStatus.branch})
                      </button>
                    )}
                  </div>
                  <div className="dh-muted text-[11px] truncate">
                    {settings.sqlWorkspaceDir || 'No SQL folder mounted.'}
                  </div>
                </div>

                <div className="p-3 rounded-lg border dh-border space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold">F097 Plugins & F099 Diagnostics</span>
                    <button
                      onClick={async () => {
                        const res = await window.api.ecosystem.exportDiagnosticBundle()
                        if (res) pushToast({ level: 'success', text: `Exported diagnostics (${res.sizeBytes}B)` })
                      }}
                      className="px-2 py-0.5 rounded border dh-border cursor-pointer inline-flex items-center gap-1"
                    >
                      <RefreshCw className="w-3 h-3" /> Export Diagnostics
                    </button>
                  </div>
                  {plugins.map((p) => (
                    <div key={p.id} className="flex items-center justify-between text-[11px]">
                      <span>
                        <strong>{p.name}</strong> v{p.version} ({p.kind})
                      </span>
                      <input
                        type="checkbox"
                        checked={p.enabled}
                        onChange={async (e) => {
                          const updated = await window.api.ecosystem.togglePlugin(p.id, e.target.checked)
                          setPlugins(updated)
                        }}
                      />
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
