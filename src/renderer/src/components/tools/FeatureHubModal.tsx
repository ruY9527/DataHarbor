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
  ImportConflictStrategy,
  ImportPreviewResult,
  PluginManifest,
  ScheduledJob,
  ScriptProgressEvent,
  SqlValue,
  ThemePreset,
  WorkspaceSnapshot
} from '@shared/types'
import { useWorkbenchStore } from '../../stores/workbench'
import { TableSelect } from '../common/TableSelect'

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
    openDdlTab,
    openSqlTab,
    setTempWriteWindow,
    pushToast
  } = useWorkbenchStore()

  const [hubTab, setHubTab] = useState<HubTab>('search')

  // Search & Favorites (F026-F027 + O028 keyboard nav)
  const [searchQuery, setSearchQuery] = useState('')
  const [searchResults, setSearchResults] = useState<GlobalSearchItem[]>([])
  const [selectedSearchIdx, setSelectedSearchIdx] = useState(0)
  const [favorites, setFavorites] = useState<FavoriteObject[]>([])

  // Security & Audit (F011-F020 + O019 filter/expand + O020 merge strategy)
  const [uriInput, setUriInput] = useState('')
  const [sslHost, setSslHost] = useState('')
  const [sslPort, setSslPort] = useState(3306)
  const [sslInfo, setSslInfo] = useState('')
  const [bundlePass, setBundlePass] = useState('')
  const [bundleStrategy, setBundleStrategy] = useState<ImportConflictStrategy>('skip')
  const [masterPass, setMasterPass] = useState('')
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([])
  const [auditStatusFilter, setAuditStatusFilter] = useState<'all' | 'ok' | 'blocked' | 'error'>('all')
  const [auditKeyword, setAuditKeyword] = useState('')
  const [expandedAuditId, setExpandedAuditId] = useState<string | null>(null)

  // Pipeline (F051-F059 + O051-O057)
  const [importTable, setImportTable] = useState('')
  const [importPreview, setImportPreview] = useState<ImportPreviewResult | null>(null)
  const [importMapping, setImportMapping] = useState<Record<string, string>>({})
  const [importTrim, setImportTrim] = useState(true)
  const [importEmptyNull, setImportEmptyNull] = useState(true)
  const [scriptProgress, setScriptProgress] = useState<ScriptProgressEvent | null>(null)
  const [backupSchemaOnly, setBackupSchemaOnly] = useState(false)
  const [backupDataOnly, setBackupDataOnly] = useState(false)
  const [backupGzip, setBackupGzip] = useState(false)
  const [syncSrcConn, setSyncSrcConn] = useState('')
  const [syncSrcTable, setSyncSrcTable] = useState('')
  const [syncDstConn, setSyncDstConn] = useState('')
  const [syncDstTable, setSyncDstTable] = useState('')
  const [syncMode, setSyncMode] = useState<'overwrite' | 'upsert' | 'incremental'>('upsert')
  const [mockTable, setMockTable] = useState('')
  const [mockCount, setMockCount] = useState(100)
  const [mockPreviewRows, setMockPreviewRows] = useState<Record<string, SqlValue>[] | null>(null)
  const [jobs, setJobs] = useState<ScheduledJob[]>([])
  const [newJobName, setNewJobName] = useState('Daily Backup')
  const [newJobCron, setNewJobCron] = useState('0 2 * * *')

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
    const unsubProg = window.api.onScriptProgress?.((ev) => setScriptProgress(ev))
    return () => {
      unsubProg?.()
    }
  }, [modal, settings.sqlWorkspaceDir])

  if (modal !== 'featureHub') return null

  const activeConn = connections.find((c) => c.id === activeConnectionId)

  const runGlobalSearch = async (): Promise<void> => {
    if (!searchQuery.trim()) return
    const items = await window.api.metadata.globalSearch(searchQuery)
    setSearchResults(items)
    setSelectedSearchIdx(0)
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
                  onKeyDown={(e) => {
                    if (e.key === 'ArrowDown' && searchResults.length > 0) {
                      e.preventDefault()
                      setSelectedSearchIdx((i) => Math.min(searchResults.length - 1, i + 1))
                    } else if (e.key === 'ArrowUp' && searchResults.length > 0) {
                      e.preventDefault()
                      setSelectedSearchIdx((i) => Math.max(0, i - 1))
                    } else if (e.key === 'Enter' && searchResults.length > 0 && selectedSearchIdx < searchResults.length) {
                      e.preventDefault()
                      const item = searchResults[selectedSearchIdx]
                      const ref = { database: item.database, schema: item.schema, table: item.objectName }
                      if (e.shiftKey) void openDdlTab(item.connectionId, ref)
                      else void openTableTab(item.connectionId, ref)
                      setModal(null)
                    } else if (e.key === 'Enter') {
                      void runGlobalSearch()
                    }
                  }}
                  placeholder="Global fuzzy search (↑/↓ select · Enter data · Shift+Enter DDL)..."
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
                      className={`p-2 rounded border flex items-center justify-between cursor-pointer ${
                        idx === selectedSearchIdx ? 'border-blue-500 bg-blue-500/15' : 'dh-border hover:bg-slate-500/10'
                      }`}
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
                    <select
                      value={bundleStrategy}
                      onChange={(e) => setBundleStrategy(e.target.value as ImportConflictStrategy)}
                      className="px-1.5 py-1 rounded border dh-border dh-editor text-[11px]"
                      title="Conflict resolution strategy (O020)"
                    >
                      <option value="skip">Skip Duplicates</option>
                      <option value="overwrite">Overwrite Same Name</option>
                      <option value="keep_both">Keep Both</option>
                    </select>
                    <button
                      onClick={async () => {
                        try {
                          const res = await window.api.connections.importEncryptedBundle(bundlePass, bundleStrategy)
                          await refreshConnections()
                          pushToast({
                            level: 'success',
                            text: `Imported ${res.imported} connections (${res.skipped ?? 0} skipped).`
                          })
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
                          setTempWriteWindow(activeConn.id, st.unlockedUntil ?? 0)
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
                {/* O019: Multi-dimensional audit filter & click-to-expand detail */}
                <div className="flex items-center gap-2">
                  <select
                    value={auditStatusFilter}
                    onChange={(e) => setAuditStatusFilter(e.target.value as 'all' | 'ok' | 'blocked' | 'error')}
                    className="h-7 px-2 rounded border dh-border dh-editor text-[11px]"
                  >
                    <option value="all">All Statuses</option>
                    <option value="ok">OK</option>
                    <option value="blocked">Blocked</option>
                    <option value="error">Error</option>
                  </select>
                  <input
                    value={auditKeyword}
                    onChange={(e) => setAuditKeyword(e.target.value)}
                    placeholder="Filter audit action / SQL..."
                    className="flex-1 h-7 px-2 rounded border dh-border dh-editor text-[11px]"
                  />
                </div>
                <div className="max-h-44 overflow-auto space-y-1">
                  {auditLogs
                    .filter((l) => auditStatusFilter === 'all' || l.status === auditStatusFilter)
                    .filter(
                      (l) =>
                        !auditKeyword.trim() ||
                        `${l.action} ${l.detail} ${l.connectionName}`
                          .toLowerCase()
                          .includes(auditKeyword.trim().toLowerCase())
                    )
                    .map((l) => (
                      <div
                        key={l.id}
                        onClick={() => setExpandedAuditId(expandedAuditId === l.id ? null : l.id)}
                        className="text-[11px] border-b dh-border pb-1 cursor-pointer hover:bg-slate-500/8 px-1 rounded"
                      >
                        <div className="flex items-center justify-between">
                          <span className="truncate max-w-[540px]">
                            <span
                              className={
                                l.status === 'blocked'
                                  ? 'text-rose-400 font-semibold'
                                  : l.status === 'error'
                                    ? 'text-amber-400'
                                    : 'text-emerald-400'
                              }
                            >
                              [{l.status}]
                            </span>{' '}
                            <strong>{l.action}</strong> — {l.detail}
                          </span>
                          <span className="dh-muted">{new Date(l.createdAt).toLocaleTimeString()}</span>
                        </div>
                        {expandedAuditId === l.id && (
                          <pre className="mt-1 p-2 rounded bg-black/25 font-mono text-[10.5px] whitespace-pre-wrap">
                            {`Connection: ${l.connectionName} | Duration: ${l.durationMs}ms\nDetail: ${l.detail}\nTimestamp: ${new Date(l.createdAt).toISOString()}`}
                          </pre>
                        )}
                      </div>
                    ))}
                </div>
              </div>
            </div>
          )}

          {hubTab === 'pipeline' && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                {/* F051 + O051: Interactive Streaming Import with Column Mapping & Cleaning */}
                <div className="p-3 rounded-lg border dh-border space-y-2">
                  <div className="font-semibold">F051/O051: Interactive CSV/JSON Import</div>
                  <div className="flex gap-2">
                    <TableSelect
                      value={importTable}
                      onChange={setImportTable}
                      placeholder="Target table name"
                      className="flex-1 h-7 px-2 rounded border dh-border dh-editor text-xs"
                    />
                    <button
                      onClick={async () => {
                        const fp = await window.api.export.pickImportFile()
                        if (!fp) return
                        const prev = await window.api.export.previewImport(fp)
                        setImportPreview(prev)
                        const m: Record<string, string> = {}
                        prev.columns.forEach((c) => (m[c] = c))
                        setImportMapping(m)
                      }}
                      className="px-2.5 py-1 rounded border dh-border hover:bg-slate-500/10 cursor-pointer"
                    >
                      1. Preview File
                    </button>
                  </div>
                  {importPreview && (
                    <div className="space-y-1.5 text-[11px] p-2 rounded bg-black/20 border dh-border">
                      <div className="dh-muted">
                        Format: {importPreview.format.toUpperCase()} · ~{importPreview.estimatedTotalRows} rows · {importPreview.columns.length} cols
                      </div>
                      <div className="max-h-24 overflow-auto space-y-1">
                        {importPreview.columns.map((col) => (
                          <div key={col} className="flex items-center gap-1.5">
                            <span className="w-24 truncate font-mono">{col}</span>
                            <span>→</span>
                            <input
                              value={importMapping[col] ?? ''}
                              onChange={(e) => setImportMapping((m) => ({ ...m, [col]: e.target.value }))}
                              className="flex-1 h-6 px-1.5 dh-input font-mono text-[11px]"
                            />
                          </div>
                        ))}
                      </div>
                      <div className="flex items-center gap-3">
                        <label className="inline-flex items-center gap-1">
                          <input type="checkbox" checked={importTrim} onChange={(e) => setImportTrim(e.target.checked)} />
                          Trim spaces
                        </label>
                        <label className="inline-flex items-center gap-1">
                          <input type="checkbox" checked={importEmptyNull} onChange={(e) => setImportEmptyNull(e.target.checked)} />
                          Empty → NULL
                        </label>
                      </div>
                      <button
                        onClick={async () => {
                          if (!activeConnectionId || !activeDatabase || !importTable.trim()) return
                          const res = await window.api.export.runImport({
                            connectionId: activeConnectionId,
                            target: { database: activeDatabase, table: importTable.trim() },
                            filePath: importPreview.filePath,
                            format: importPreview.format,
                            delimiter: importPreview.delimiter,
                            columnMapping: importMapping,
                            skipErrors: true,
                            transforms: { trim: importTrim, emptyToNull: importEmptyNull }
                          })
                          pushToast({
                            level: 'success',
                            text: `Imported ${res.rowsImported} rows (${res.rowsFailed} failed) in ${res.durationMs}ms.`
                          })
                        }}
                        className="px-3 py-1 rounded bg-blue-600 text-white cursor-pointer"
                      >
                        2. Run Stream Import
                      </button>
                    </div>
                  )}
                </div>

                {/* F052/O052 Large SQL Stream Progress + F055/O054 Backup Options */}
                <div className="p-3 rounded-lg border dh-border space-y-2">
                  <div className="font-semibold">F052/O052 SQL Stream &amp; F055/O054 Backup</div>
                  <div className="flex items-center gap-3 text-[11px]">
                    <label className="inline-flex items-center gap-1">
                      <input type="checkbox" checked={backupSchemaOnly} onChange={(e) => { setBackupSchemaOnly(e.target.checked); if (e.target.checked) setBackupDataOnly(false) }} />
                      Schema Only
                    </label>
                    <label className="inline-flex items-center gap-1">
                      <input type="checkbox" checked={backupDataOnly} onChange={(e) => { setBackupDataOnly(e.target.checked); if (e.target.checked) setBackupSchemaOnly(false) }} />
                      Data Only
                    </label>
                    <label className="inline-flex items-center gap-1">
                      <input type="checkbox" checked={backupGzip} onChange={(e) => setBackupGzip(e.target.checked)} />
                      Gzip (.gz)
                    </label>
                  </div>
                  <div className="flex gap-2 flex-wrap">
                    <button
                      onClick={async () => {
                        if (!activeConnectionId) return
                        const filePath = await window.api.export.pickImportFile()
                        if (!filePath) return
                        setScriptProgress(null)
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
                        const out = await window.api.export.pickSavePath(
                          `${activeDatabase}_backup${backupGzip ? '.sql.gz' : ''}`,
                          'sql'
                        )
                        if (!out) return
                        const res = await window.api.export.runBackup({
                          connectionId: activeConnectionId,
                          database: activeDatabase,
                          filePath: out,
                          schemaOnly: backupSchemaOnly,
                          dataOnly: backupDataOnly,
                          compressGzip: backupGzip
                        })
                        pushToast({ level: 'success', text: `Backup written (${res.bytesWritten}B) to ${res.filePath}` })
                      }}
                      className="px-3 py-1.5 rounded bg-indigo-600 text-white cursor-pointer"
                    >
                      Logical Backup
                    </button>
                  </div>
                  {scriptProgress && (
                    <div className="space-y-1 text-[11px]">
                      <div className="flex justify-between dh-muted">
                        <span>{scriptProgress.statementsExecuted} stmts ({scriptProgress.statementsFailed} failed)</span>
                        <span>{scriptProgress.percent}%</span>
                      </div>
                      <div className="w-full h-1.5 rounded bg-slate-700 overflow-hidden">
                        <div className="h-full bg-emerald-500 transition-all" style={{ width: `${scriptProgress.percent}%` }} />
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* O055: Cross-DB Data Sync Visual Form */}
              <div className="p-3 rounded-lg border dh-border space-y-2">
                <div className="font-semibold">F056/O055: Cross-DB Data Sync</div>
                <div className="grid grid-cols-5 gap-2">
                  <select value={syncSrcConn} onChange={(e) => setSyncSrcConn(e.target.value)} className="h-7 px-2 dh-input">
                    <option value="">Source Conn...</option>
                    {connections.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                  </select>
                  <input value={syncSrcTable} onChange={(e) => setSyncSrcTable(e.target.value)} placeholder="Source table" className="h-7 px-2 dh-input" />
                  <select value={syncDstConn} onChange={(e) => setSyncDstConn(e.target.value)} className="h-7 px-2 dh-input">
                    <option value="">Target Conn...</option>
                    {connections.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                  </select>
                  <input value={syncDstTable} onChange={(e) => setSyncDstTable(e.target.value)} placeholder="Target table" className="h-7 px-2 dh-input" />
                  <div className="flex gap-1">
                    <select value={syncMode} onChange={(e) => setSyncMode(e.target.value as 'overwrite' | 'upsert' | 'incremental')} className="flex-1 h-7 px-1 dh-input">
                      <option value="upsert">Upsert</option>
                      <option value="overwrite">Overwrite</option>
                      <option value="incremental">Incremental</option>
                    </select>
                    <button
                      onClick={async () => {
                        if (!syncSrcConn || !syncDstConn || !syncSrcTable || !syncDstTable) return
                        try {
                          const res = await window.api.export.runDataSync({
                            sourceConnectionId: syncSrcConn,
                            sourceTarget: { database: activeDatabase || 'main', table: syncSrcTable },
                            targetConnectionId: syncDstConn,
                            targetTarget: { database: activeDatabase || 'main', table: syncDstTable },
                            mode: syncMode
                          })
                          pushToast({ level: 'success', text: `Synced ${res.rowsSynced} rows (${res.mode}) in ${res.durationMs}ms.` })
                        } catch (err) {
                          pushToast({ level: 'error', text: err instanceof Error ? err.message : String(err) })
                        }
                      }}
                      className="px-2.5 h-7 rounded bg-blue-600 text-white cursor-pointer"
                    >
                      Sync
                    </button>
                  </div>
                </div>
              </div>

              {/* F057 + O056: Mock Data Generator with 5-Row Preview */}
              <div className="p-3 rounded-lg border dh-border space-y-2">
                <div className="font-semibold">F057/O056: Mock Data Generator</div>
                <div className="flex items-center gap-2">
                  <TableSelect
                    value={mockTable}
                    onChange={setMockTable}
                    placeholder="Target table name"
                    className="flex-1 h-7 px-2 rounded border dh-border dh-editor text-xs"
                  />
                  <input
                    type="number"
                    min={1}
                    max={50000}
                    value={mockCount}
                    onChange={(e) => setMockCount(Number(e.target.value))}
                    className="w-24 h-7 px-2 rounded border dh-border dh-editor"
                  />
                  <button
                    onClick={async () => {
                      if (!activeConnectionId || !activeDatabase || !mockTable.trim()) return
                      const res = await window.api.export.runMockData({
                        connectionId: activeConnectionId,
                        target: { database: activeDatabase, table: mockTable.trim() },
                        rowCount: 5,
                        previewOnly: true
                      })
                      setMockPreviewRows(res.previewRows ?? [])
                    }}
                    className="px-2.5 h-7 rounded border dh-border hover:bg-slate-500/10 cursor-pointer"
                  >
                    Preview 5 Rows
                  </button>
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
                    className="px-3 h-7 rounded bg-blue-600 text-white cursor-pointer"
                  >
                    Generate Rows
                  </button>
                </div>
                {mockPreviewRows && mockPreviewRows.length > 0 && (
                  <pre className="max-h-28 overflow-auto p-2 rounded bg-black/25 font-mono text-[10.5px]">
                    {JSON.stringify(mockPreviewRows, null, 2)}
                  </pre>
                )}
              </div>

              {/* F059 + O057: Scheduled Jobs with Visual Creation Form */}
              <div className="p-3 rounded-lg border dh-border space-y-2">
                <div className="font-semibold">F059/O057: Local Scheduled Jobs ({jobs.length})</div>
                <div className="flex items-center gap-2">
                  <input
                    value={newJobName}
                    onChange={(e) => setNewJobName(e.target.value)}
                    placeholder="Job name"
                    className="flex-1 h-7 px-2 dh-input"
                  />
                  <select value={newJobCron} onChange={(e) => setNewJobCron(e.target.value)} className="h-7 px-2 dh-input">
                    <option value="0 * * * *">Every Hour (0 * * * *)</option>
                    <option value="0 2 * * *">Daily 02:00 (0 2 * * *)</option>
                    <option value="0 3 * * 0">Weekly Sun 03:00 (0 3 * * 0)</option>
                  </select>
                  <button
                    onClick={async () => {
                      if (!activeConnectionId || !activeDatabase) {
                        pushToast({ level: 'warn', text: 'Select an active connection & database first.' })
                        return
                      }
                      const out = await window.api.export.pickSavePath(`${activeDatabase}_sched`, 'sql')
                      if (!out) return
                      const saved = await window.api.export.saveScheduledJob({
                        name: newJobName.trim() || 'Backup Job',
                        connectionId: activeConnectionId,
                        database: activeDatabase,
                        jobType: 'backup',
                        cronExpr: newJobCron,
                        targetPath: out,
                        retentionCount: 7,
                        enabled: true
                      })
                      setJobs((prev) => [...prev, saved])
                      pushToast({ level: 'success', text: `Scheduled job "${saved.name}" created.` })
                    }}
                    className="px-3 h-7 rounded bg-emerald-600 text-white cursor-pointer"
                  >
                    + Add Job
                  </button>
                </div>
                {jobs.length === 0 ? (
                  <div className="dh-muted">No scheduled backup/export jobs configured.</div>
                ) : (
                  jobs.map((j) => (
                    <div key={j.id} className="flex items-center justify-between border-b dh-border pb-1">
                      <span>
                        <strong>{j.name}</strong> ({j.cronExpr}) — {j.lastStatus || 'Pending'}
                      </span>
                      <div className="flex items-center gap-2">
                        <button
                          onClick={async () => {
                            const msg = await window.api.export.runScheduledJobNow(j.id)
                            pushToast({ level: 'success', text: msg })
                          }}
                          className="text-blue-400 hover:underline cursor-pointer"
                        >
                          Run Now
                        </button>
                        <button
                          onClick={async () => {
                            await window.api.export.deleteScheduledJob(j.id)
                            setJobs((prev) => prev.filter((x) => x.id !== j.id))
                          }}
                          className="text-rose-400 hover:underline cursor-pointer"
                        >
                          Delete
                        </button>
                      </div>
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
