import React, { useEffect, useState } from 'react'
import { X, Sparkles, Loader2, Download, Server, ShieldCheck, Eye, CheckCircle2, Keyboard } from 'lucide-react'
import type { AiAssistMode, AiProviderType, ExportFormat, KeymapPreset } from '@shared/types'
import { useWorkbenchStore } from '../../stores/workbench'

const AI_PROVIDER_PRESETS: Record<AiProviderType, { label: string; baseUrl: string; model: string }> = {
  openai: { label: 'OpenAI', baseUrl: 'https://api.openai.com/v1', model: 'gpt-4o-mini' },
  gemini: {
    label: 'Google Gemini',
    baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai',
    model: 'gemini-2.5-flash'
  },
  claude: { label: 'Anthropic Claude', baseUrl: 'https://api.anthropic.com/v1', model: 'claude-3-5-sonnet-latest' },
  deepseek: { label: 'DeepSeek', baseUrl: 'https://api.deepseek.com/v1', model: 'deepseek-chat' },
  ollama: { label: 'Local Ollama', baseUrl: 'http://127.0.0.1:11434/v1', model: 'qwen2.5-coder:7b' },
  custom: { label: 'Custom OpenAI-Compatible', baseUrl: 'https://api.openai.com/v1', model: 'gpt-4o-mini' }
}

const ALL_AI_MODES: [AiAssistMode, string][] = [
  ['generate_sql', 'Generate SQL'],
  ['diagnose_error', 'Diagnose Error'],
  ['optimize_index', 'Index Advice'],
  ['ask_data', 'Ask Data'],
  ['generate_comments', 'Gen Comments'],
  ['review_change', 'Review Change'],
  ['generate_mock_sql', 'Mock SQL'],
  ['chat', 'DB Chat']
]

export const GlobalModals: React.FC = () => {
  const {
    modal,
    setModal,
    connections,
    activeConnectionId,
    activeDatabase,
    objectsByKey,
    tabs,
    activeTabId,
    openSqlTab,
    updateTabSql,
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
    aiPrefill,
    clearAiPrefill,
    addMessage,
    pushToast
  } = useWorkbenchStore()

  // Command palette
  const [cmdSearch, setCmdSearch] = useState('')

  // Export modal (O053 multi-sheet xlsx)
  const [exportFormat, setExportFormat] = useState<ExportFormat>('csv')
  const [extraSheets, setExtraSheets] = useState<string[]>([])
  const [exporting, setExporting] = useState(false)

  // AI modal (O082-O086)
  const [aiMode, setAiMode] = useState<AiAssistMode>('generate_sql')
  const [aiPrompt, setAiPrompt] = useState('')
  const [aiErrorCtx, setAiErrorCtx] = useState('')
  const [aiUseRag, setAiUseRag] = useState(true)
  const [aiMatchedTables, setAiMatchedTables] = useState<string[]>([])
  const [aiPromptPreview, setAiPromptPreview] = useState<string | null>(null)
  const [aiHistory, setAiHistory] = useState<{ role: 'user' | 'assistant'; content: string; suggestedSql?: string }[]>([])
  const [aiLoading, setAiLoading] = useState(false)

  // Settings modal (O081, O087)
  const [aiProvider, setAiProvider] = useState<AiProviderType>(aiConfig.provider || 'openai')
  const [aiEnabled, setAiEnabled] = useState(aiConfig.enabled)
  const [aiBaseUrl, setAiBaseUrl] = useState(aiConfig.baseUrl)
  const [aiModel, setAiModel] = useState(aiConfig.model)
  const [aiApiKey, setAiApiKey] = useState('')
  const [aiTestMsg, setAiTestMsg] = useState<string | null>(null)
  const [limitVal, setLimitVal] = useState(settings.defaultLimit)
  const [fontSizeVal, setFontSizeVal] = useState(settings.fontSize || 13)
  const [httpPort, setHttpPort] = useState(httpStatus.port || 17890)

  // O084: Apply AI prefill context when opened from error banner or slow query
  useEffect(() => {
    if (modal === 'ai' && aiPrefill) {
      if (aiPrefill.mode) setAiMode(aiPrefill.mode)
      if (aiPrefill.prompt) setAiPrompt(aiPrefill.prompt)
      if (aiPrefill.errorMessage) setAiErrorCtx(aiPrefill.errorMessage)
      clearAiPrefill()
    }
  }, [modal, aiPrefill, clearAiPrefill])

  useEffect(() => {
    if (modal === 'settings') {
      setAiProvider(aiConfig.provider || 'openai')
      setAiEnabled(aiConfig.enabled)
      setAiBaseUrl(aiConfig.baseUrl)
      setAiModel(aiConfig.model)
      setLimitVal(settings.defaultLimit)
      setFontSizeVal(settings.fontSize || 13)
      setAiTestMsg(null)
    }
  }, [modal, aiConfig, settings.defaultLimit, settings.fontSize])

  if (!modal || modal === 'connection' || modal === 'featureHub') return null

  const activeConn = connections.find((c) => c.id === activeConnectionId)
  const activeTab = tabs.find((t) => t.id === activeTabId)
  const dbTables =
    exportContext?.connectionId && exportContext?.database
      ? (objectsByKey[`${exportContext.connectionId}::${exportContext.database}::`] ?? [])
          .filter((o) => o.type === 'table')
          .map((o) => o.name)
      : []

  // O010: Global Keyboard Shortcuts Card with Keymap Preset Switcher
  if (modal === 'shortcuts') {
    const bindings: { key: string; desc: string }[] = [
      { key: 'Ctrl + K', desc: 'Open Command Palette' },
      { key: 'Ctrl + P', desc: 'Open Feature Hub / Global Search' },
      { key: 'Ctrl + N', desc: 'New SQL Query Tab' },
      { key: 'Ctrl + Enter', desc: 'Run Current SQL Statement under Cursor (O034)' },
      { key: 'F5', desc: 'Run All / Selected SQL Statements' },
      { key: 'Ctrl + S', desc: 'Save Local .sql File' },
      { key: 'Ctrl + Shift + L', desc: 'Lock Workbench Immediately (O018)' },
      { key: '?', desc: 'Open Keyboard Shortcuts Card' }
    ]
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4" onClick={() => setModal(null)}>
        <div
          className="w-full max-w-md rounded-xl border dh-border-strong dh-surface shadow-2xl overflow-hidden text-xs"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="h-10 px-4 border-b dh-border flex items-center justify-between">
            <span className="font-semibold inline-flex items-center gap-1.5">
              <Keyboard className="w-4 h-4 text-blue-400" /> Keyboard Shortcuts
            </span>
            <button onClick={() => setModal(null)} className="dh-muted cursor-pointer"><X className="w-4 h-4" /></button>
          </div>
          <div className="p-4 space-y-3">
            <div className="flex items-center justify-between">
              <span className="dh-muted">Keymap Preset</span>
              <div className="flex gap-1">
                {(['default', 'navicat', 'datagrip'] as KeymapPreset[]).map((kp) => (
                  <button
                    key={kp}
                    onClick={() => void updateSettings({ keymapPreset: kp })}
                    className={`px-2 py-1 rounded border capitalize cursor-pointer ${
                      settings.keymapPreset === kp ? 'bg-blue-600 text-white border-blue-500' : 'dh-border dh-muted'
                    }`}
                  >
                    {kp}
                  </button>
                ))}
              </div>
            </div>
            <div className="divide-y dh-border border dh-border rounded-lg">
              {bindings.map((b) => (
                <div key={b.key} className="px-3 py-2 flex items-center justify-between">
                  <span>{b.desc}</span>
                  <kbd className="dh-kbd font-mono">{b.key}</kbd>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    )
  }

  if (modal === 'commandPalette') {
    const actions = [
      { label: 'New SQL Query Tab', hint: 'Ctrl+N', run: () => openSqlTab() },
      { label: 'New Database Connection', hint: '', run: () => setModal('connection', null) },
      { label: 'Open Feature Hub / Global Search', hint: 'Ctrl+P', run: () => setModal('featureHub') },
      { label: 'Keyboard Shortcuts', hint: '?', run: () => setModal('shortcuts') },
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
      const filePath = await window.api.export.pickSavePath(exportContext.defaultName, exportFormat)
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
          filePath,
          extraTables: exportFormat === 'xlsx' && extraSheets.length > 0 ? extraSheets : undefined
        })
        addMessage({
          level: 'success',
          text: `Stream-exported ${res.rowsExported.toLocaleString()} row(s) (${Math.round(res.bytesWritten / 1024)} KB) to ${res.filePath}.`,
          durationMs: res.durationMs
        })
        pushToast({ level: 'success', text: `Exported ${res.rowsExported.toLocaleString()} rows.` })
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
            {/* O053: Multi-sheet .xlsx extra table selection */}
            {exportFormat === 'xlsx' && dbTables.length > 1 && (
              <div className="p-2.5 rounded border dh-border space-y-1.5">
                <div className="font-medium text-[11px]">Extra Tables as Additional Excel Sheets (O053):</div>
                <div className="max-h-28 overflow-auto flex flex-wrap gap-1.5">
                  {dbTables
                    .filter((t) => t !== exportContext.target?.table)
                    .map((t) => {
                      const checked = extraSheets.includes(t)
                      return (
                        <label key={t} className="inline-flex items-center gap-1 px-2 py-0.5 rounded border dh-border cursor-pointer">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={(e) =>
                              setExtraSheets((prev) =>
                                e.target.checked ? [...prev, t] : prev.filter((x) => x !== t)
                              )
                            }
                          />
                          <span>{t}</span>
                        </label>
                      )
                    })}
                </div>
              </div>
            )}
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
              Choose File &amp; Export
            </button>
          </div>
        </div>
      </div>
    )
  }

  if (modal === 'ai') {
    const runAi = async (previewOnly: boolean): Promise<void> => {
      if (!aiPrompt.trim()) return
      setAiLoading(true)
      setAiPromptPreview(null)
      try {
        let schemaContext: string | undefined
        if (aiUseRag && activeConnectionId && activeDatabase) {
          const rag = await window.api.tools.aiSchemaRag(activeConnectionId, activeDatabase, aiPrompt)
          schemaContext = rag.schemaContext
          setAiMatchedTables(rag.matchedTables)
        } else {
          setAiMatchedTables([])
        }
        const res = await window.api.tools.aiAssist({
          mode: aiMode,
          prompt: aiPrompt,
          dbType: activeConn?.dbType ?? 'sqlite',
          schemaContext,
          sql: activeTab?.tabType === 'sql' ? activeTab.sqlContent : undefined,
          errorMessage: aiErrorCtx || undefined,
          conversationHistory: aiHistory.map((m) => ({ role: m.role, content: m.content })),
          previewOnly
        })
        if (previewOnly) {
          setAiPromptPreview(res.redactedPromptPreview ?? res.content)
        } else {
          setAiHistory((prev) => [
            ...prev,
            { role: 'user', content: aiPrompt },
            { role: 'assistant', content: res.content, suggestedSql: res.suggestedSql }
          ])
          setAiPrompt('')
        }
      } catch (err) {
        setAiHistory((prev) => [
          ...prev,
          { role: 'assistant', content: err instanceof Error ? err.message : String(err) }
        ])
      } finally {
        setAiLoading(false)
      }
    }

    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4">
        <div className="w-full max-w-2xl rounded-xl border dh-border-strong dh-surface shadow-2xl overflow-hidden flex flex-col max-h-[85vh]">
          <div className="h-10 px-4 flex items-center justify-between border-b dh-border shrink-0">
            <span className="text-sm font-semibold inline-flex items-center gap-1.5">
              <Sparkles className="w-4 h-4 text-sky-500" /> AI SQL Assistant
            </span>
            <button onClick={() => setModal(null)} className="dh-muted cursor-pointer">
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="p-4 space-y-3 text-xs overflow-y-auto flex-1">
            {/* O086: All 8 Expert Modes */}
            <div className="grid grid-cols-4 gap-1.5">
              {ALL_AI_MODES.map(([m, label]) => (
                <button
                  key={m}
                  onClick={() => setAiMode(m)}
                  className={`h-7 rounded border cursor-pointer text-[11px] ${
                    aiMode === m
                      ? 'border-sky-500 bg-sky-500/15 text-sky-400 font-medium'
                      : 'dh-border dh-muted hover:text-current'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            {/* O082: Schema RAG toggle & injected tables badge */}
            <div className="flex items-center justify-between flex-wrap gap-2">
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input type="checkbox" checked={aiUseRag} onChange={(e) => setAiUseRag(e.target.checked)} />
                <span>Auto-inject Schema RAG (Top-K tables, no row data)</span>
              </label>
              {aiMatchedTables.length > 0 && (
                <span className="px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-400 text-[10.5px]">
                  Injected: {aiMatchedTables.join(', ')}
                </span>
              )}
            </div>

            {aiErrorCtx && (
              <div className="p-2 rounded bg-rose-500/10 border border-rose-500/30 text-rose-300 font-mono text-[11px] flex justify-between gap-2">
                <span className="truncate">Error context: {aiErrorCtx}</span>
                <button onClick={() => setAiErrorCtx('')} className="underline shrink-0 cursor-pointer">Clear</button>
              </div>
            )}

            {/* O085: Multi-turn conversation history */}
            {aiHistory.length > 0 && (
              <div className="space-y-2 max-h-56 overflow-y-auto p-2 rounded border dh-border dh-editor">
                {aiHistory.map((msg, i) => (
                  <div
                    key={i}
                    className={`p-2 rounded ${
                      msg.role === 'user' ? 'bg-blue-500/12 ml-8' : 'bg-slate-500/10 mr-4'
                    }`}
                  >
                    <div className="text-[10px] uppercase dh-subtle mb-0.5">{msg.role}</div>
                    <pre className="whitespace-pre-wrap font-sans text-xs">{msg.content}</pre>
                    {msg.suggestedSql && (
                      <div className="flex gap-1.5 mt-2">
                        {activeTab?.tabType === 'sql' && (
                          <button
                            onClick={() => {
                              updateTabSql(activeTab.id, msg.suggestedSql!)
                              setModal(null)
                            }}
                            className="h-6 px-2 rounded bg-blue-600 text-white text-[11px] cursor-pointer"
                          >
                            Replace Editor
                          </button>
                        )}
                        {activeTab?.tabType === 'sql' && (
                          <button
                            onClick={() => {
                              updateTabSql(activeTab.id, `${activeTab.sqlContent}\n\n${msg.suggestedSql!}`)
                              setModal(null)
                            }}
                            className="h-6 px-2 rounded border dh-border text-[11px] cursor-pointer"
                          >
                            Append to Editor
                          </button>
                        )}
                        <button
                          onClick={() => {
                            openSqlTab(activeConnectionId, activeDatabase, msg.suggestedSql!)
                            setModal(null)
                          }}
                          className="h-6 px-2 rounded bg-emerald-600 text-white text-[11px] cursor-pointer"
                        >
                          Open in New Tab
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}

            <textarea
              rows={3}
              value={aiPrompt}
              onChange={(e) => setAiPrompt(e.target.value)}
              placeholder="Ask a follow-up, describe the query, or review a migration..."
              className="w-full p-2.5 rounded border dh-border dh-editor"
            />

            {/* O083: Prompt Audit Preview */}
            {aiPromptPreview && (
              <div className="p-2.5 rounded border border-amber-500/30 bg-amber-500/8 space-y-1">
                <div className="font-semibold text-amber-400">Redacted Prompt Preview (Not Sent Yet):</div>
                <pre className="max-h-32 overflow-auto text-[11px] font-mono whitespace-pre-wrap">{aiPromptPreview}</pre>
              </div>
            )}

            <div className="flex justify-between items-center gap-2">
              <div className="flex items-center gap-3">
                <button onClick={() => setModal('settings')} className="dh-muted hover:text-sky-400 underline cursor-pointer">
                  Configure Provider
                </button>
                {aiHistory.length > 0 && (
                  <button onClick={() => setAiHistory([])} className="dh-muted hover:text-rose-400 cursor-pointer">
                    Clear Chat
                  </button>
                )}
              </div>
              <div className="flex items-center gap-2">
                <button
                  disabled={aiLoading}
                  onClick={() => void runAi(true)}
                  className="h-8 px-3 rounded border dh-border dh-muted hover:text-current inline-flex items-center gap-1 cursor-pointer"
                  title="Audit exact redacted prompt before sending (O083)"
                >
                  <Eye className="w-3.5 h-3.5" /> Preview Prompt
                </button>
                <button
                  disabled={aiLoading}
                  onClick={() => void runAi(false)}
                  className="h-8 px-4 rounded bg-sky-600 hover:bg-sky-500 text-white inline-flex items-center gap-1.5 font-medium cursor-pointer"
                >
                  {aiLoading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  Ask Assistant
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    )
  }

  // Settings Modal (O081 Provider Presets + O087 Test Connectivity)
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
            <div className="font-semibold text-slate-700 dark:text-slate-200">General &amp; Editor</div>
            <label className="flex items-center justify-between">
              <span>Default Result Row Limit</span>
              <input
                type="number"
                value={limitVal}
                onChange={(e) => setLimitVal(Number(e.target.value))}
                className="w-28 h-7 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </label>
            <label className="flex items-center justify-between">
              <span>SQL Editor Font Size (px)</span>
              <input
                type="number"
                min={10}
                max={24}
                value={fontSizeVal}
                onChange={(e) => setFontSizeVal(Number(e.target.value))}
                className="w-28 h-7 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </label>
            <button
              onClick={async () => {
                const path = await window.api.connections.exportRedacted()
                if (path) addMessage({ level: 'success', text: `Exported redacted connections to ${path}` })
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
            <div className="flex items-center justify-between gap-2">
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input type="checkbox" checked={aiEnabled} onChange={(e) => setAiEnabled(e.target.checked)} />
                Enable AI Assistant
              </label>
              {/* O081: Provider Preset Dropdown */}
              <select
                value={aiProvider}
                onChange={(e) => {
                  const p = e.target.value as AiProviderType
                  setAiProvider(p)
                  setAiBaseUrl(AI_PROVIDER_PRESETS[p].baseUrl)
                  setAiModel(AI_PROVIDER_PRESETS[p].model)
                }}
                className="h-7 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              >
                {(Object.keys(AI_PROVIDER_PRESETS) as AiProviderType[]).map((k) => (
                  <option key={k} value={k}>
                    {AI_PROVIDER_PRESETS[k].label}
                  </option>
                ))}
              </select>
            </div>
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
            <div className="flex gap-2">
              <input
                type="password"
                value={aiApiKey}
                onChange={(e) => setAiApiKey(e.target.value)}
                placeholder={aiConfig.hasApiKey ? '•••••••• (saved in vault)' : 'API Key'}
                className="flex-1 h-7 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
              {/* O087: Test AI Connectivity Button */}
              <button
                onClick={async () => {
                  await window.api.tools.aiSaveConfig({
                    enabled: aiEnabled,
                    provider: aiProvider,
                    baseUrl: aiBaseUrl,
                    model: aiModel,
                    apiKey: aiApiKey || undefined,
                    keepExistingKey: true
                  })
                  await refreshAiConfig()
                  const res = await window.api.tools.aiTestConnection()
                  setAiTestMsg(
                    res.ok
                      ? `Connected to ${res.provider}:${res.model} in ${res.latencyMs}ms.`
                      : `Failed: ${res.error}`
                  )
                }}
                className="h-7 px-2.5 rounded border border-slate-300 dark:border-slate-700 hover:bg-slate-500/10 inline-flex items-center gap-1 cursor-pointer"
              >
                <CheckCircle2 className="w-3 h-3 text-emerald-500" /> Test
              </button>
            </div>
            {aiTestMsg && <div className="text-[11px] text-sky-400">{aiTestMsg}</div>}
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
              await updateSettings({ defaultLimit: Math.max(10, limitVal), fontSize: fontSizeVal })
              await window.api.tools.aiSaveConfig({
                enabled: aiEnabled,
                provider: aiProvider,
                baseUrl: aiBaseUrl,
                model: aiModel,
                apiKey: aiApiKey || undefined,
                keepExistingKey: true
              })
              await refreshAiConfig()
              setModal(null)
              pushToast({ level: 'success', text: 'Settings saved.' })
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
