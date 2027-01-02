import React, { useEffect, useRef, useState } from 'react'
import {
  FileCode2,
  Table2,
  Wrench,
  Share2,
  GitCompare,
  Activity,
  BarChart3,
  Database,
  Lock,
  X,
  Plus,
  CheckCircle2,
  AlertCircle,
  AlertTriangle,
  Info,
  Pin,
  ExternalLink,
  Upload
} from 'lucide-react'
import type { QueryParamPreset, SqlValue, TabRecord, TabType } from '@shared/types'
import { useWorkbenchStore } from './stores/workbench'
import { TopBar } from './components/layout/TopBar'
import { StatusBar } from './components/layout/StatusBar'
import { BottomDrawer } from './components/layout/BottomDrawer'
import { ObjectExplorer } from './components/explorer/ObjectExplorer'
import { ConnectionModal } from './components/explorer/ConnectionModal'
import { SqlEditorPane } from './components/editor/SqlEditorPane'
import { ResultGrid } from './components/grid/ResultGrid'
import { TableDesigner } from './components/designer/TableDesigner'
import { ErDiagramTab } from './components/tools/ErDiagramTab'
import { SchemaDiffTab } from './components/tools/SchemaDiffTab'
import { OpsMonitorTab } from './components/tools/OpsMonitorTab'
import { AnalyticsTab } from './components/tools/AnalyticsTab'
import { GovernanceTab } from './components/tools/GovernanceTab'
import { NotebookTab } from './components/tools/NotebookTab'
import { CloudNativeTab } from './components/tools/CloudNativeTab'
import { ProStudioTab } from './components/tools/ProStudioTab'
import { QueryBuilderTab } from './components/tools/QueryBuilderTab'
import { LabSuiteTab } from './components/tools/LabSuiteTab'
import { FrontierHubTab } from './components/tools/FrontierHubTab'
import { CanvasStudioTab } from './components/canvas/CanvasStudioTab'
import { FeatureHubModal } from './components/tools/FeatureHubModal'
import { V6EnterpriseModal } from './components/tools/V6EnterpriseModal'
import { GlobalModals } from './components/tools/Modals'
import { cn } from './lib/utils'

const TAB_ICON: Record<TabType, React.ReactNode> = {
  sql: <FileCode2 className="w-3.5 h-3.5 text-blue-400 shrink-0" />,
  table: <Table2 className="w-3.5 h-3.5 text-teal-400 shrink-0" />,
  ddl: <FileCode2 className="w-3.5 h-3.5 text-violet-400 shrink-0" />,
  designer: <Wrench className="w-3.5 h-3.5 text-amber-400 shrink-0" />,
  er: <Share2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />,
  diff: <GitCompare className="w-3.5 h-3.5 text-indigo-400 shrink-0" />,
  ops: <Activity className="w-3.5 h-3.5 text-rose-400 shrink-0" />,
  dashboard: <BarChart3 className="w-3.5 h-3.5 text-cyan-400 shrink-0" />,
  redis: <Database className="w-3.5 h-3.5 text-red-400 shrink-0" />,
  analytics: <BarChart3 className="w-3.5 h-3.5 text-cyan-400 shrink-0" />,
  governance: <Lock className="w-3.5 h-3.5 text-amber-400 shrink-0" />,
  notebook: <FileCode2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />,
  cloud: <Database className="w-3.5 h-3.5 text-sky-400 shrink-0" />,
  pro: <Wrench className="w-3.5 h-3.5 text-violet-400 shrink-0" />,
  qbuilder: <Table2 className="w-3.5 h-3.5 text-pink-400 shrink-0" />,
  lab: <Activity className="w-3.5 h-3.5 text-emerald-400 shrink-0" />,
  frontier: <Share2 className="w-3.5 h-3.5 text-cyan-400 shrink-0" />,
  canvas: <BarChart3 className="w-3.5 h-3.5 text-fuchsia-400 shrink-0" />
}

/** O017: Built-in high-contrast Dangerous SQL Confirmation Modal */
const DangerConfirmModal: React.FC = () => {
  const { pendingDangerConfirm } = useWorkbenchStore()
  const [typedTable, setTypedTable] = useState('')
  useEffect(() => {
    setTypedTable('')
  }, [pendingDangerConfirm])
  if (!pendingDangerConfirm) return null

  const { check, sql, resolve } = pendingDangerConfirm
  const expectedTable = check.requiresTableConfirmation ? check.affectedTables[0] ?? '' : ''
  const canConfirm = !expectedTable || typedTable.trim() === expectedTable

  return (
    <div className="fixed inset-0 z-[95] bg-black/70 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="w-full max-w-lg rounded-xl border border-rose-500/50 dh-surface shadow-2xl overflow-hidden">
        <div className="px-4 py-3 bg-rose-500/15 border-b border-rose-500/30 flex items-center gap-2 text-rose-400 font-semibold text-sm">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          DataHarbor Safety Guard — {check.riskLevel.toUpperCase()} RISK
        </div>
        <div className="p-4 space-y-3 text-xs">
          <ul className="list-disc pl-4 space-y-1 text-amber-300">
            {check.reasons.map((r, i) => (
              <li key={i}>{r}</li>
            ))}
          </ul>
          <pre className="p-2.5 rounded-md border dh-border bg-black/40 font-mono text-[11px] max-h-36 overflow-auto whitespace-pre-wrap text-rose-200">
            {sql}
          </pre>
          {expectedTable && (
            <div className="space-y-1">
              <div className="dh-muted">
                Type target table <span className="font-mono font-bold text-rose-400">{expectedTable}</span> to confirm:
              </div>
              <input
                autoFocus
                value={typedTable}
                onChange={(e) => setTypedTable(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && canConfirm) resolve(true)
                  if (e.key === 'Escape') resolve(false)
                }}
                placeholder={expectedTable}
                className="w-full h-8 px-2.5 dh-input font-mono text-xs"
              />
            </div>
          )}
        </div>
        <div className="px-4 py-3 border-t dh-border flex justify-end gap-2">
          <button
            onClick={() => resolve(false)}
            className="h-7 px-3 text-xs rounded border dh-border dh-muted hover:text-current cursor-pointer"
          >
            Cancel
          </button>
          <button
            disabled={!canConfirm}
            onClick={() => resolve(true)}
            className="h-7 px-3.5 text-xs font-medium rounded bg-rose-600 hover:bg-rose-500 text-white disabled:opacity-40 cursor-pointer"
          >
            Execute Anyway
          </button>
        </div>
      </div>
    </div>
  )
}

/** O031: Built-in multi-field Parameterized Query Modal with Presets */
const ParamPromptModal: React.FC = () => {
  const { pendingParamPrompt, pushToast } = useWorkbenchStore()
  const [values, setValues] = useState<Record<string, string>>({})
  const [presets, setPresets] = useState<QueryParamPreset[]>([])
  const [presetName, setPresetName] = useState('')

  useEffect(() => {
    if (!pendingParamPrompt) return
    const init: Record<string, string> = {}
    for (const p of pendingParamPrompt.paramNames) init[p] = ''
    setValues(init)
    setPresetName('')
    void window.api.v3.listParamPresets().then(setPresets).catch(() => undefined)
  }, [pendingParamPrompt])

  if (!pendingParamPrompt) return null

  const applyPreset = (p: QueryParamPreset): void => {
    setValues((prev) => {
      const next = { ...prev }
      for (const k of pendingParamPrompt.paramNames) {
        if (p.params[k] !== undefined && p.params[k] !== null) next[k] = String(p.params[k])
      }
      return next
    })
  }

  const buildParsed = (): Record<string, SqlValue> => {
    const out: Record<string, SqlValue> = {}
    for (const k of pendingParamPrompt.paramNames) {
      const raw = values[k] ?? ''
      out[k] = raw === '' ? null : /^-?\d+(\.\d+)?$/.test(raw) ? Number(raw) : raw
    }
    return out
  }

  const saveAsPreset = async (): Promise<void> => {
    if (!presetName.trim()) return
    const saved = await window.api.v3.saveParamPreset({ name: presetName.trim(), params: buildParsed() })
    setPresets((prev) => [saved, ...prev.filter((x) => x.id !== saved.id)])
    setPresetName('')
    pushToast({ level: 'success', text: `Saved parameter preset "${saved.name}".` })
  }

  return (
    <div className="fixed inset-0 z-[95] bg-black/65 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="w-full max-w-md rounded-xl border dh-border-strong dh-surface shadow-2xl overflow-hidden">
        <div className="px-4 py-3 border-b dh-border flex items-center justify-between">
          <span className="font-semibold text-xs">Bind Query Parameters ({pendingParamPrompt.paramNames.length})</span>
          <button onClick={() => pendingParamPrompt.resolve(null)} className="dh-muted hover:text-current cursor-pointer">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
        <div className="p-4 space-y-3 text-xs max-h-[65vh] overflow-y-auto">
          {presets.length > 0 && (
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="text-[11px] dh-subtle">Presets:</span>
              {presets.map((p) => (
                <button
                  key={p.id}
                  onClick={() => applyPreset(p)}
                  className="px-2 py-0.5 rounded-full border dh-border hover:bg-blue-500/15 hover:text-blue-400 text-[11px] cursor-pointer"
                >
                  {p.name}
                </button>
              ))}
            </div>
          )}
          {pendingParamPrompt.paramNames.map((pName, idx) => (
            <label key={pName} className="block space-y-1">
              <span className="font-mono text-[11px] text-blue-400">:{pName}</span>
              <input
                autoFocus={idx === 0}
                value={values[pName] ?? ''}
                onChange={(e) => setValues((v) => ({ ...v, [pName]: e.target.value }))}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') pendingParamPrompt.resolve(buildParsed())
                  if (e.key === 'Escape') pendingParamPrompt.resolve(null)
                }}
                placeholder="Leave empty for NULL"
                className="w-full h-8 px-2.5 dh-input font-mono text-xs"
              />
            </label>
          ))}
          <div className="pt-2 border-t dh-border flex items-center gap-1.5">
            <input
              value={presetName}
              onChange={(e) => setPresetName(e.target.value)}
              placeholder="Save values as preset name..."
              className="flex-1 h-7 px-2 dh-input text-[11px]"
            />
            <button
              onClick={() => void saveAsPreset()}
              className="h-7 px-2.5 rounded border dh-border text-[11px] hover:bg-slate-500/10 cursor-pointer"
            >
              Save Preset
            </button>
          </div>
        </div>
        <div className="px-4 py-2.5 border-t dh-border flex justify-end gap-2">
          <button
            onClick={() => pendingParamPrompt.resolve(null)}
            className="h-7 px-3 text-xs rounded border dh-border dh-muted cursor-pointer"
          >
            Cancel
          </button>
          <button
            onClick={() => pendingParamPrompt.resolve(buildParsed())}
            className="h-7 px-3.5 text-xs font-medium rounded bg-blue-600 hover:bg-blue-500 text-white cursor-pointer"
          >
            Run Query
          </button>
        </div>
      </div>
    </div>
  )
}

export const App: React.FC = () => {
  const {
    init,
    connections,
    tabs,
    activeTabId,
    setActiveTab,
    closeTab,
    closeOtherTabs,
    closeRightTabs,
    closeAllTabs,
    togglePinTab,
    reorderTabs,
    openSqlTab,
    setModal,
    setDrawerTab,
    settings,
    updateSettings,
    toasts,
    dismissToast,
    appLocked,
    setAppLocked,
    triggerLock,
    refreshConnections,
    connect,
    pushToast
  } = useWorkbenchStore()

  // F018: App Master Password Lock Overlay
  const [unlockInput, setUnlockInput] = useState('')
  const [unlockError, setUnlockError] = useState('')

  // O002: Persisted resizable layout state
  const [sidebarWidth, setSidebarWidth] = useState<number>(settings.sidebarWidth ?? 260)
  const [editorHeightPct, setEditorHeightPct] = useState<number>(settings.editorHeightPct ?? 44)
  const mainContainerRef = useRef<HTMLDivElement | null>(null)

  // O003 & O004: Tab context menu & drag-reorder
  const [tabMenu, setTabMenu] = useState<{ tab: TabRecord; x: number; y: number } | null>(null)
  const [dragTabId, setDragTabId] = useState<string | null>(null)

  // O097: Global drag-and-drop local file overlay
  const [fileDragOver, setFileDragOver] = useState(false)

  useEffect(() => {
    if (settings.sidebarWidth) setSidebarWidth(settings.sidebarWidth)
    if (settings.editorHeightPct) setEditorHeightPct(settings.editorHeightPct)
  }, [settings.sidebarWidth, settings.editorHeightPct])

  useEffect(() => {
    void init()
    void window.api.security.lockStatus().then((st) => {
      if (st.hasMasterPassword) setAppLocked(true)
    })
    // F118: Lock DataHarbor when OS screen locks or suspends
    const unsub = window.api.native.onSystemLock(() => {
      void window.api.security.lockStatus().then((st) => {
        if (st.hasMasterPassword) setAppLocked(true)
      })
    })
    return () => unsub()
  }, [init, setAppLocked])

  useEffect(() => {
    const closeMenu = (): void => setTabMenu(null)
    window.addEventListener('click', closeMenu)
    return () => window.removeEventListener('click', closeMenu)
  }, [])

  // Idle auto-lock timer
  useEffect(() => {
    const mins = settings.lockTimeoutMinutes || 0
    if (mins <= 0) return
    let timer: ReturnType<typeof setTimeout>
    const reset = (): void => {
      clearTimeout(timer)
      timer = setTimeout(() => {
        void window.api.security.lockStatus().then((st) => {
          if (st.hasMasterPassword) setAppLocked(true)
        })
      }, mins * 60 * 1000)
    }
    reset()
    window.addEventListener('mousemove', reset)
    window.addEventListener('keydown', reset)
    return () => {
      clearTimeout(timer)
      window.removeEventListener('mousemove', reset)
      window.removeEventListener('keydown', reset)
    }
  }, [settings.lockTimeoutMinutes, setAppLocked])

  // Global keyboard shortcuts (Ctrl+K, Ctrl+P, Ctrl+N, O018 Ctrl+Shift+L, O010 ?)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent): void => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setModal('commandPalette')
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'p') {
        e.preventDefault()
        setModal('featureHub')
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'n') {
        e.preventDefault()
        openSqlTab()
      } else if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'l') {
        e.preventDefault()
        void triggerLock()
      } else if (e.key === '?' && !e.ctrlKey && !e.metaKey && !e.altKey) {
        const tag = (e.target as HTMLElement | null)?.tagName?.toLowerCase()
        const isEditable =
          tag === 'input' ||
          tag === 'textarea' ||
          tag === 'select' ||
          Boolean((e.target as HTMLElement | null)?.closest('.cm-editor'))
        if (!isEditable) {
          e.preventDefault()
          setModal('shortcuts')
        }
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [setModal, openSqlTab, triggerLock])

  // O002: Drag handlers for sidebar & editor splitters
  const startSidebarDrag = (e: React.MouseEvent): void => {
    e.preventDefault()
    const startX = e.clientX
    const startW = sidebarWidth
    let latest = startW
    const onMove = (ev: MouseEvent): void => {
      latest = Math.max(190, Math.min(520, startW + (ev.clientX - startX)))
      setSidebarWidth(latest)
    }
    const onUp = (): void => {
      window.removeEventListener('mousemove', onMove)
      window.removeEventListener('mouseup', onUp)
      void updateSettings({ sidebarWidth: latest })
    }
    window.addEventListener('mousemove', onMove)
    window.addEventListener('mouseup', onUp)
  }

  const startEditorSplitDrag = (e: React.MouseEvent): void => {
    e.preventDefault()
    const rect = mainContainerRef.current?.getBoundingClientRect()
    if (!rect || rect.height <= 0) return
    let latest = editorHeightPct
    const onMove = (ev: MouseEvent): void => {
      const pct = Math.round(((ev.clientY - rect.top) / rect.height) * 100)
      latest = Math.max(20, Math.min(78, pct))
      setEditorHeightPct(latest)
    }
    const onUp = (): void => {
      window.removeEventListener('mousemove', onMove)
      window.removeEventListener('mouseup', onUp)
      void updateSettings({ editorHeightPct: latest })
    }
    window.addEventListener('mousemove', onMove)
    window.addEventListener('mouseup', onUp)
  }

  // O097: Global drag-and-drop file mounting
  const handleWindowDrop = async (e: React.DragEvent): Promise<void> => {
    e.preventDefault()
    setFileDragOver(false)
    const files = Array.from(e.dataTransfer.files)
    if (files.length === 0) return
    const file = files[0] as File & { path?: string }
    const filePath = file.path
    if (!filePath || !/\.(csv|tsv|json|ndjson|sqlite|sqlite3|db|db3|duckdb)$/i.test(filePath)) return
    try {
      const conn = await window.api.cloud.dragQueryFile(filePath)
      await refreshConnections()
      await connect(conn.id)
      pushToast({ level: 'success', text: `Mounted & connected "${conn.name}" from dropped file.` })
    } catch (err) {
      pushToast({ level: 'error', text: err instanceof Error ? err.message : String(err) })
    }
  }

  const activeTab = tabs.find((t) => t.id === activeTabId)
  const connColorMap = new Map(connections.map((c) => [c.id, c.color]))

  return (
    <div
      className="h-screen w-screen flex flex-col overflow-hidden dh-app relative"
      onDragOver={(e) => {
        if (e.dataTransfer.types.includes('Files')) {
          e.preventDefault()
          setFileDragOver(true)
        }
      }}
      onDragLeave={(e) => {
        if (e.currentTarget === e.target) setFileDragOver(false)
      }}
      onDrop={(e) => void handleWindowDrop(e)}
    >
      <TopBar />

      <div className="flex-1 flex min-h-0 overflow-hidden">
        <div style={{ width: sidebarWidth }} className="shrink-0 flex min-h-0 overflow-hidden">
          <ObjectExplorer />
        </div>

        {/* O002: Vertical Sidebar Splitter */}
        <div
          onMouseDown={startSidebarDrag}
          className="w-1 shrink-0 cursor-col-resize hover:bg-blue-500/40 active:bg-blue-500 transition-colors"
          title="Drag to resize Object Explorer"
        />

        <main className="flex-1 flex flex-col min-w-0 min-h-0 overflow-hidden">
          {/* Flush IDE Tab Bar with O003 context menu & O004 env color stripe + drag reorder */}
          <div className="h-9 shrink-0 flex items-center border-b dh-border dh-sidebar overflow-x-auto">
            {tabs.map((tab) => {
              const active = tab.id === activeTabId
              const envColor = tab.connectionId ? connColorMap.get(tab.connectionId) : undefined
              return (
                <div
                  key={tab.id}
                  draggable
                  onDragStart={() => setDragTabId(tab.id)}
                  onDragOver={(e) => {
                    if (dragTabId && dragTabId !== tab.id) e.preventDefault()
                  }}
                  onDrop={(e) => {
                    e.preventDefault()
                    if (dragTabId && dragTabId !== tab.id) reorderTabs(dragTabId, tab.id)
                    setDragTabId(null)
                  }}
                  onDragEnd={() => setDragTabId(null)}
                  onClick={() => setActiveTab(tab.id)}
                  onContextMenu={(e) => {
                    e.preventDefault()
                    setTabMenu({ tab, x: e.clientX, y: e.clientY })
                  }}
                  title={tab.filePath ? `${tab.title}\n${tab.filePath}` : tab.title}
                  style={{
                    borderTopColor: envColor || 'transparent',
                    borderTopWidth: '2px',
                    borderTopStyle: 'solid'
                  }}
                  className={cn(
                    'group h-full px-3 flex items-center gap-1.5 text-[12px] cursor-pointer shrink-0 max-w-[210px] border-r dh-border border-b-2 transition-colors',
                    active
                      ? 'dh-surface border-b-blue-500 font-medium'
                      : 'border-b-transparent dh-muted hover:bg-slate-500/6'
                  )}
                >
                  {tab.pinned && <Pin className="w-2.5 h-2.5 text-amber-400 shrink-0" />}
                  {TAB_ICON[tab.tabType]}
                  <span className="truncate">
                    {tab.title}
                    {tab.dirty ? ' *' : ''}
                  </span>
                  {!tab.pinned && (
                    <button
                      onClick={(e) => {
                        e.stopPropagation()
                        closeTab(tab.id)
                      }}
                      className="p-0.5 rounded hover:bg-slate-500/20 opacity-40 group-hover:opacity-100 cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  )}
                </div>
              )
            })}
            <button
              onClick={() => openSqlTab()}
              className="h-full w-9 inline-flex items-center justify-center dh-muted hover:text-current hover:bg-slate-500/8 shrink-0 cursor-pointer transition-colors"
              title="New SQL Tab (Ctrl+N)"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Active workspace content */}
          <div ref={mainContainerRef} className="flex-1 flex flex-col min-h-0 overflow-hidden">
            {!activeTab ? (
              <div className="flex-1 flex flex-col items-center justify-center gap-3 dh-editor">
                <p className="text-xs dh-muted">No active tabs open.</p>
                <button
                  onClick={() => openSqlTab()}
                  className="h-8 px-3.5 text-xs font-medium rounded-md bg-blue-600 hover:bg-blue-500 text-white cursor-pointer"
                >
                  New SQL Query
                </button>
              </div>
            ) : activeTab.tabType === 'sql' ? (
              <div className="flex-1 flex flex-col min-h-0">
                <div style={{ height: `${editorHeightPct}%` }} className="min-h-[120px] shrink-0">
                  <SqlEditorPane tab={activeTab} />
                </div>
                {/* O002: Horizontal Editor/Grid Splitter */}
                <div
                  onMouseDown={startEditorSplitDrag}
                  className="h-1 shrink-0 border-y dh-border cursor-row-resize hover:bg-blue-500/40 active:bg-blue-500 transition-colors"
                  title="Drag to resize SQL Editor / Result Grid"
                />
                <div className="flex-1 flex flex-col min-h-0">
                  <ResultGrid tab={activeTab} />
                </div>
              </div>
            ) : activeTab.tabType === 'table' ? (
              <ResultGrid tab={activeTab} />
            ) : activeTab.tabType === 'ddl' ? (
              <SqlEditorPane tab={activeTab} readOnly />
            ) : activeTab.tabType === 'designer' ? (
              <TableDesigner tab={activeTab} />
            ) : activeTab.tabType === 'er' ? (
              <ErDiagramTab tab={activeTab} />
            ) : activeTab.tabType === 'ops' ? (
              <OpsMonitorTab />
            ) : activeTab.tabType === 'analytics' || activeTab.tabType === 'dashboard' ? (
              <AnalyticsTab />
            ) : activeTab.tabType === 'governance' ? (
              <GovernanceTab />
            ) : activeTab.tabType === 'notebook' ? (
              <NotebookTab />
            ) : activeTab.tabType === 'cloud' ? (
              <CloudNativeTab />
            ) : activeTab.tabType === 'pro' ? (
              <ProStudioTab />
            ) : activeTab.tabType === 'qbuilder' ? (
              <QueryBuilderTab />
            ) : activeTab.tabType === 'lab' ? (
              <LabSuiteTab />
            ) : activeTab.tabType === 'frontier' ? (
              <FrontierHubTab />
            ) : activeTab.tabType === 'canvas' ? (
              <CanvasStudioTab />
            ) : (
              <SchemaDiffTab />
            )}
          </div>

          <BottomDrawer />
        </main>
      </div>

      <StatusBar />
      <ConnectionModal />
      <GlobalModals />
      <FeatureHubModal />
      <V6EnterpriseModal />
      <DangerConfirmModal />
      <ParamPromptModal />

      {/* O003: Tab Right-Click Context Menu */}
      {tabMenu && (
        <div
          style={{ left: tabMenu.x, top: tabMenu.y }}
          className="fixed z-[85] w-44 rounded-lg border dh-border-strong dh-surface shadow-2xl py-1 text-xs"
          onClick={(e) => e.stopPropagation()}
        >
          <button
            onClick={() => {
              togglePinTab(tabMenu.tab.id)
              setTabMenu(null)
            }}
            className="w-full px-3 py-1.5 text-left hover:bg-slate-500/10 flex items-center gap-2 cursor-pointer"
          >
            <Pin className="w-3 h-3 text-amber-400" />
            {tabMenu.tab.pinned ? 'Unpin Tab' : 'Pin Tab'}
          </button>
          <button
            onClick={() => {
              void window.api.native.detachWindow(tabMenu.tab.title)
              setTabMenu(null)
            }}
            className="w-full px-3 py-1.5 text-left hover:bg-slate-500/10 flex items-center gap-2 cursor-pointer"
          >
            <ExternalLink className="w-3 h-3 text-blue-400" />
            Pop Out Window
          </button>
          <div className="my-1 border-t dh-border" />
          <button
            onClick={() => {
              closeTab(tabMenu.tab.id)
              setTabMenu(null)
            }}
            className="w-full px-3 py-1.5 text-left hover:bg-slate-500/10 cursor-pointer"
          >
            Close
          </button>
          <button
            onClick={() => {
              closeOtherTabs(tabMenu.tab.id)
              setTabMenu(null)
            }}
            className="w-full px-3 py-1.5 text-left hover:bg-slate-500/10 cursor-pointer"
          >
            Close Others
          </button>
          <button
            onClick={() => {
              closeRightTabs(tabMenu.tab.id)
              setTabMenu(null)
            }}
            className="w-full px-3 py-1.5 text-left hover:bg-slate-500/10 cursor-pointer"
          >
            Close to the Right
          </button>
          <button
            onClick={() => {
              closeAllTabs()
              setTabMenu(null)
            }}
            className="w-full px-3 py-1.5 text-left hover:bg-rose-500/15 text-rose-400 cursor-pointer"
          >
            Close All
          </button>
        </div>
      )}

      {/* O097: Global File Drop Overlay */}
      {fileDragOver && (
        <div className="fixed inset-0 z-[90] bg-blue-950/70 backdrop-blur-xs border-2 border-dashed border-blue-400 m-3 rounded-2xl flex flex-col items-center justify-center gap-2 pointer-events-none">
          <Upload className="w-10 h-10 text-blue-400" />
          <div className="text-sm font-semibold text-white">Drop SQLite / CSV / TSV / JSON file to Query Instantly</div>
          <div className="text-xs text-blue-200">Auto-mounts as a local connection in DataHarbor</div>
        </div>
      )}

      {/* F018: Master Password App Lock Overlay */}
      {appLocked && (
        <div className="fixed inset-0 z-[100] bg-slate-950/95 backdrop-blur-md flex items-center justify-center p-4">
          <div className="w-80 rounded-xl border dh-border-strong dh-surface p-5 shadow-2xl space-y-3 text-center">
            <div className="w-10 h-10 mx-auto rounded-full bg-amber-500/15 text-amber-400 flex items-center justify-center">
              <Lock className="w-5 h-5" />
            </div>
            <div className="font-semibold text-sm">DataHarbor Locked</div>
            <input
              type="password"
              autoFocus
              value={unlockInput}
              onChange={(e) => {
                setUnlockInput(e.target.value)
                setUnlockError('')
              }}
              onKeyDown={async (e) => {
                if (e.key !== 'Enter') return
                const ok = await window.api.security.verifyMasterPassword(unlockInput)
                if (ok) {
                  setAppLocked(false)
                  setUnlockInput('')
                } else {
                  setUnlockError('Incorrect master password.')
                }
              }}
              placeholder="Enter Master Password"
              className="w-full px-3 py-2 rounded border dh-border dh-editor text-xs"
            />
            {unlockError && <div className="text-xs text-rose-400">{unlockError}</div>}
            <button
              onClick={async () => {
                const ok = await window.api.security.verifyMasterPassword(unlockInput)
                if (ok) {
                  setAppLocked(false)
                  setUnlockInput('')
                } else {
                  setUnlockError('Incorrect master password.')
                }
              }}
              className="w-full py-2 rounded bg-blue-600 hover:bg-blue-500 text-white text-xs font-medium cursor-pointer"
            >
              Unlock Workbench
            </button>
          </div>
        </div>
      )}

      {/* O009: Floating Toast Notifications with dedup count & click-to-expand error in Messages */}
      {toasts.length > 0 && (
        <div className="fixed top-[66px] left-1/2 -translate-x-1/2 z-[60] flex flex-col items-center gap-2 pointer-events-none">
          {toasts.map((t) => (
            <div
              key={t.id}
              onClick={() => {
                if (t.level === 'error') {
                  setDrawerTab('messages')
                  dismissToast(t.id)
                }
              }}
              title={t.level === 'error' ? 'Click to open Messages drawer for full details' : undefined}
              className={cn(
                'pointer-events-auto flex items-center gap-2 px-3.5 py-2 rounded-lg border shadow-xl text-xs font-medium dh-surface min-w-[260px] max-w-[480px]',
                t.level === 'warn' && 'border-amber-500/40',
                t.level === 'error' && 'border-rose-500/40 cursor-pointer hover:border-rose-400',
                t.level === 'success' && 'border-emerald-500/40',
                t.level === 'info' && 'dh-border-strong'
              )}
            >
              {t.level === 'success' && <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />}
              {t.level === 'error' && <AlertCircle className="w-4 h-4 text-rose-500 shrink-0" />}
              {t.level === 'warn' && <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0" />}
              {t.level === 'info' && <Info className="w-4 h-4 text-blue-500 shrink-0" />}
              <span className="flex-1 line-clamp-2">{t.text}</span>
              {(t.count ?? 1) > 1 && (
                <span className="px-1.5 py-0.5 rounded-full bg-slate-500/20 text-[10px] font-mono">
                  ×{t.count}
                </span>
              )}
              <button
                onClick={(e) => {
                  e.stopPropagation()
                  dismissToast(t.id)
                }}
                className="dh-subtle hover:text-current cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
