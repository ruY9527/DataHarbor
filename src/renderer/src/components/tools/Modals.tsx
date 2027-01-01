import React, { useState } from 'react'
import { X, Sparkles, Loader2, Download, Server, ShieldCheck } from 'lucide-react'
import type { AiAssistMode, ExportFormat } from '@shared/types'
import { useWorkbenchStore } from '../../stores/workbench'

export const GlobalModals: React.FC = () => {
  const {
    modal,
    setModal,
    connections,
    activeConnectionId,
    activeDatabase,
    tabs,
    activeTabId,
    openSqlTab,
    openDiffTab,
    openErTab,
    openOpsTab,
    openAnalyticsTab,
    openProTab,
    openQueryBuilderTab,
    openLabTab,
    settings,
    updateSettings,
    aiConfig,
    refreshAiConfig,
    httpStatus,
    toggleHttpServer,
    exportContext,
    addMessage
  } = useWorkbenchStore()

  // Command palette
  const [cmdSearch, setCmdSearch] = useState('')

  // Export modal
  const [exportFormat, setExportFormat] = useState<ExportFormat>('csv')
  const [exporting, setExporting] = useState(false)

  // AI modal
  const [aiMode, setAiMode] = useState<AiAssistMode>('generate_sql')
  const [aiPrompt, setAiPrompt] = useState('')
  const [aiLoading, setAiLoading] = useState(false)
  const [aiReply, setAiReply] = useState<{ content: string; suggestedSql?: string } | null>(null)

  // Settings modal
  const [aiEnabled, setAiEnabled] = useState(aiConfig.enabled)
  const [aiBaseUrl, setAiBaseUrl] = useState(aiConfig.baseUrl)
  const [aiModel, setAiModel] = useState(aiConfig.model)
  const [aiApiKey, setAiApiKey] = useState('')
  const [limitVal, setLimitVal] = useState(settings.defaultLimit)
  const [httpPort, setHttpPort] = useState(httpStatus.port || 17890)

  if (!modal || modal === 'connection' || modal === 'featureHub') return null

  const activeConn = connections.find((c) => c.id === activeConnectionId)
  const activeTab = tabs.find((t) => t.id === activeTabId)

  if (modal === 'commandPalette') {
    const actions = [
      { label: 'New SQL Query Tab', hint: 'Ctrl+N', run: () => openSqlTab() },
      { label: 'New Database Connection', hint: '', run: () => setModal('connection', null) },
      { label: 'Open Feature Hub / Global Search', hint: 'Ctrl+P', run: () => setModal('featureHub') },
      { label: 'Open Ops Monitor & Diagnostics', hint: 'F071-F080', run: () => openOpsTab() },
      { label: 'Open Analytics, Charts & BI', hint: 'F061-F070', run: () => openAnalyticsTab() },
      { label: 'Open Pro Studio (Refactor / Search DB / Data Diff)', hint: 'F201-F299', run: () => openProTab() },
      { label: 'Open Visual Query Builder', hint: 'F300', run: () => openQueryBuilderTab() },
      { label: 'Open SQL Lab (Tests / Finance / Geo / DBML / Broadcast)', hint: 'F301-F400', run: () => openLabTab() },
      { label: 'Open Schema Diff & Sync', hint: 'Phase 3', run: () => openDiffTab() },
      {
        label: 'Open ER Diagram',
        hint: 'Phase 3',
        run: () => activeConnectionId && activeDatabase && openErTab(activeConnectionId, activeDatabase)
      },
      { label: 'Open AI SQL Assistant', hint: 'Phase 3', run: () => setModal('ai') },
      {
        label: 'Toggle Dark / Light Theme',
        hint: '',
        run: () => void updateSettings({ theme: settings.theme === 'dark' ? 'light' : 'dark' })
      },
      { label: 'Open Settings', hint: '', run: () => setModal('settings') }
    ].filter((a) => a.label.toLowerCase().includes(cmdSearch.toLowerCase()))

    return (
      <div
        className="fixed inset-0 z-50 flex items-start justify-center pt-24 bg-black/50"
        onClick={() => setModal(null)}
      >
        <div
          className="w-full max-w-lg rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden"
          onClick={(e) => e.stopPropagation()}
        >
          <input
            autoFocus
            value={cmdSearch}
            onChange={(e) => setCmdSearch(e.target.value)}
            placeholder="Type a command..."
            className="w-full h-11 px-4 text-sm bg-transparent border-b border-slate-200 dark:border-slate-800 outline-none"
          />
          <div className="max-h-72 overflow-auto p-1.5">
            {actions.map((a) => (
              <button
                key={a.label}
                onClick={() => {
                  a.run()
                  if (
                    a.label === 'New SQL Query Tab' ||
                    a.label.startsWith('Open Schema') ||
                    a.label.startsWith('Open ER') ||
                    a.label.startsWith('Open Ops') ||
                    a.label.startsWith('Open Analytics') ||
                    a.label.startsWith('Open Pro') ||
                    a.label.startsWith('Open Visual') ||
                    a.label.startsWith('Open SQL Lab') ||
                    a.label.startsWith('Toggle')
                  ) {
                    setModal(null)
                  }
                }}
                className="w-full px-3 py-2 text-left text-xs rounded flex items-center justify-between hover:bg-sky-500/15 cursor-pointer"
              >
                <span>{a.label}</span>
                {a.hint && <span className="text-[11px] text-slate-400">{a.hint}</span>}
              </button>
            ))}
          </div>
        </div>
      </div>
    )
  }

  if (modal === 'export' && exportContext) {
    const handleRunExport = async (): Promise<void> => {
      const filePath = await window.api.export.pickSavePath(
        exportContext.defaultName,
        exportFormat
      )
      if (!filePath) return
      setExporting(true)
      try {
        const res = await window.api.export.run({
          connectionId: exportContext.connectionId,
          target: exportContext.target,
          sql: exportContext.sql,
          database: exportContext.database,
          schema: exportContext.schema,
          format: exportFormat,
          filePath
        })
        addMessage({
          level: 'success',
          text: `Stream-exported ${res.rowsExported.toLocaleString()} row(s) (${Math.round(res.bytesWritten / 1024)} KB) to ${res.filePath}.`,
          durationMs: res.durationMs
        })
        setModal(null)
      } catch (err) {
        addMessage({ level: 'error', text: err instanceof Error ? err.message : String(err) })
      } finally {
        setExporting(false)
      }
    }

    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
        <div className="w-full max-w-md rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden">
          <div className="h-10 px-4 flex items-center justify-between border-b border-slate-200 dark:border-slate-800">
            <span className="text-sm font-semibold">Streaming Export</span>
            <button onClick={() => setModal(null)} className="text-slate-400 cursor-pointer">
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="p-4 space-y-3 text-xs">
            <p className="text-slate-500">
              Data streams directly from the Main Process to disk without loading full tables into UI memory.
            </p>
            <div className="grid grid-cols-3 gap-2">
              {(['csv', 'json', 'sql', 'xlsx', 'ndjson', 'parquet_json'] as ExportFormat[]).map((fmt) => (
                <button
                  key={fmt}
                  onClick={() => setExportFormat(fmt)}
                  className={`h-9 rounded border uppercase font-medium cursor-pointer ${
                    exportFormat === fmt
                      ? 'border-sky-500 bg-sky-500/10 text-sky-500'
                      : 'border-slate-300 dark:border-slate-700'
                  }`}
                >
                  {fmt === 'parquet_json' ? 'PARQUET/NDJSON' : fmt}
                </button>
              ))}
            </div>
          </div>
          <div className="h-12 px-4 flex items-center justify-end gap-2 border-t border-slate-200 dark:border-slate-800">
            <button onClick={() => setModal(null)} className="h-8 px-3 text-xs rounded hover:bg-slate-200 dark:hover:bg-slate-800 cursor-pointer">
              Cancel
            </button>
            <button
              disabled={exporting}
              onClick={() => void handleRunExport()}
              className="h-8 px-3 text-xs font-medium rounded bg-sky-600 hover:bg-sky-500 text-white inline-flex items-center gap-1.5 cursor-pointer"
            >
              {exporting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}
              Choose File & Export
            </button>
          </div>
        </div>
      </div>
    )
  }

  if (modal === 'ai') {
    const handleAsk = async (): Promise<void> => {
      if (!aiPrompt.trim()) return
      setAiLoading(true)
      try {
        const res = await window.api.tools.aiAssist({
          mode: aiMode,
          prompt: aiPrompt,
          dbType: activeConn?.dbType ?? 'sqlite',
          sql: activeTab?.tabType === 'sql' ? activeTab.sqlContent : undefined
        })
        setAiReply({ content: res.content, suggestedSql: res.suggestedSql })
      } catch (err) {
        setAiReply({ content: err instanceof Error ? err.message : String(err) })
      } finally {
        setAiLoading(false)
      }
    }

    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
        <div className="w-full max-w-xl rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden">
          <div className="h-10 px-4 flex items-center justify-between border-b border-slate-200 dark:border-slate-800">
            <span className="text-sm font-semibold inline-flex items-center gap-1.5">
              <Sparkles className="w-4 h-4 text-sky-500" /> AI SQL Assistant
            </span>
            <button onClick={() => setModal(null)} className="text-slate-400 cursor-pointer">
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="p-4 space-y-3 text-xs">
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  ['generate_sql', 'Generate SQL'],
                  ['diagnose_error', 'Diagnose Error'],
                  ['optimize_index', 'Index Advice']
                ] as [AiAssistMode, string][]
              ).map(([m, label]) => (
                <button
                  key={m}
                  onClick={() => setAiMode(m)}
                  className={`h-8 rounded border cursor-pointer ${
                    aiMode === m
                      ? 'border-sky-500 bg-sky-500/10 text-sky-500 font-medium'
                      : 'border-slate-300 dark:border-slate-700'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
            <textarea
              rows={3}
              value={aiPrompt}
              onChange={(e) => setAiPrompt(e.target.value)}
              placeholder="Describe the query, paste an error message, or ask for index optimization..."
              className="w-full p-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
            <div className="flex justify-between items-center">
              <button
                onClick={() => setModal('settings')}
                className="text-slate-500 hover:text-sky-500 underline cursor-pointer"
              >
                Configure AI Provider
              </button>
              <button
                disabled={aiLoading}
                onClick={() => void handleAsk()}
                className="h-8 px-4 rounded bg-sky-600 hover:bg-sky-500 text-white inline-flex items-center gap-1.5 font-medium cursor-pointer"
              >
                {aiLoading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                Ask Assistant
              </button>
            </div>
            {aiReply && (
              <div className="p-3 rounded border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 space-y-2 max-h-60 overflow-auto">
                <pre className="whitespace-pre-wrap font-sans text-xs">{aiReply.content}</pre>
                {aiReply.suggestedSql && (
                  <button
                    onClick={() => {
                      openSqlTab(activeConnectionId, activeDatabase, aiReply.suggestedSql!)
                      setModal(null)
                    }}
                    className="h-7 px-2.5 rounded bg-emerald-600 text-white hover:bg-emerald-500 cursor-pointer"
                  >
                    Open SQL in New Tab
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    )
  }

  // Settings Modal
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div className="w-full max-w-lg rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden">
        <div className="h-10 px-4 flex items-center justify-between border-b border-slate-200 dark:border-slate-800">
          <span className="text-sm font-semibold">Settings</span>
          <button onClick={() => setModal(null)} className="text-slate-400 cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="p-4 space-y-4 text-xs max-h-[72vh] overflow-auto">
          <div className="space-y-2">
            <div className="font-semibold text-slate-700 dark:text-slate-200">General</div>
            <label className="flex items-center justify-between">
              <span>Default Result Row Limit</span>
              <input
                type="number"
                value={limitVal}
                onChange={(e) => setLimitVal(Number(e.target.value))}
                className="w-28 h-7 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </label>
            <button
              onClick={async () => {
                const path = await window.api.connections.exportRedacted()
                if (path) {
                  addMessage({ level: 'success', text: `Exported redacted connections to ${path}` })
                }
              }}
              className="h-7 px-3 rounded border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 cursor-pointer"
            >
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-500" />
              Export Connections Config (Redacted)
            </button>
          </div>

          <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2">
            <div className="font-semibold text-slate-700 dark:text-slate-200">
              AI SQL Assistant (Encrypted via OS safeStorage)
            </div>
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={aiEnabled}
                onChange={(e) => setAiEnabled(e.target.checked)}
              />
              Enable AI Assistant
            </label>
            <div className="grid grid-cols-2 gap-2">
              <input
                value={aiBaseUrl}
                onChange={(e) => setAiBaseUrl(e.target.value)}
                placeholder="Base URL"
                className="h-7 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
              <input
                value={aiModel}
                onChange={(e) => setAiModel(e.target.value)}
                placeholder="Model"
                className="h-7 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
            <input
              type="password"
              value={aiApiKey}
              onChange={(e) => setAiApiKey(e.target.value)}
              placeholder={aiConfig.hasApiKey ? '•••••••• (saved in vault)' : 'API Key'}
              className="w-full h-7 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>

          <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2">
            <div className="font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5">
              <Server className="w-3.5 h-3.5 text-sky-500" />
              Standalone HTTP API Server (Intranet Web Mode)
            </div>
            <div className="flex items-center gap-2">
              <input
                type="number"
                value={httpPort}
                onChange={(e) => setHttpPort(Number(e.target.value))}
                className="w-24 h-7 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
              <button
                onClick={() => void toggleHttpServer(!httpStatus.running, httpPort)}
                className={`h-7 px-3 rounded text-white cursor-pointer ${
                  httpStatus.running ? 'bg-rose-600 hover:bg-rose-500' : 'bg-sky-600 hover:bg-sky-500'
                }`}
              >
                {httpStatus.running ? 'Stop Server' : 'Start Server'}
              </button>
              {httpStatus.running && (
                <span className="text-emerald-500 font-mono text-[11px]">{httpStatus.url}</span>
              )}
            </div>
          </div>
        </div>
        <div className="h-12 px-4 flex items-center justify-end gap-2 border-t border-slate-200 dark:border-slate-800">
          <button
            onClick={() => setModal(null)}
            className="h-8 px-3 text-xs rounded hover:bg-slate-200 dark:hover:bg-slate-800 cursor-pointer"
          >
            Close
          </button>
          <button
            onClick={async () => {
              await updateSettings({ defaultLimit: Math.max(10, limitVal) })
              await window.api.tools.aiSaveConfig({
                enabled: aiEnabled,
                baseUrl: aiBaseUrl,
                model: aiModel,
                apiKey: aiApiKey || undefined,
                keepExistingKey: true
              })
              await refreshAiConfig()
              setModal(null)
              addMessage({ level: 'success', text: 'Settings saved.' })
            }}
            className="h-8 px-3 text-xs font-medium rounded bg-sky-600 hover:bg-sky-500 text-white cursor-pointer"
          >
            Save Settings
          </button>
        </div>
      </div>
    </div>
  )
}
