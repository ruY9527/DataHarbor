import React, { useEffect, useRef, useState } from 'react'
import {
  Search,
  Sun,
  Moon,
  Sparkles,
  GitCompare,
  Share2,
  Settings,
  Lock,
  Database,
  FileCode2,
  Download,
  Plug,
  ChevronDown,
  Table2,
  Activity,
  BarChart3,
  Boxes,
  ShieldCheck,
  BookOpen,
  Cloud,
  Wrench,
  Layers,
  FlaskConical,
  LayoutGrid,
  HelpCircle,
  EyeOff
} from 'lucide-react'
import { useWorkbenchStore } from '../../stores/workbench'
import { t } from '../../lib/i18n'

interface RibbonBtnProps {
  icon: React.ReactNode
  label: string
  onClick: () => void
  accent?: boolean
  title?: string
}

const RibbonBtn: React.FC<RibbonBtnProps> = ({ icon, label, onClick, accent, title }) => (
  <button
    type="button"
    onClick={onClick}
    title={title || label}
    className={`h-12 min-w-[54px] px-2 flex flex-col items-center justify-center gap-1 rounded-lg transition-colors cursor-pointer shrink-0 ${
      accent
        ? 'text-blue-500 hover:bg-blue-500/12'
        : 'dh-muted hover:text-current hover:bg-slate-500/10'
    }`}
  >
    <span className="shrink-0 pointer-events-none">{icon}</span>
    <span className="text-[10.5px] font-medium leading-none whitespace-nowrap pointer-events-none">
      {label}
    </span>
  </button>
)

/**
 * O001: Grouped Tools dropdown so the TopBar stays clean and never overflows on narrow screens.
 * O010: Shortcuts (?) button.
 * O018: Instant Lock Screen button (Ctrl+Shift+L).
 */
export const TopBar: React.FC = () => {
  const {
    connections,
    statuses,
    activeConnectionId,
    activeDatabase,
    databasesByConn,
    tabs,
    activeTabId,
    settings,
    setActiveContext,
    openSqlTab,
    openDiffTab,
    openErTab,
    openOpsTab,
    openAnalyticsTab,
    openGovernanceTab,
    openNotebookTab,
    openCloudTab,
    openProTab,
    openQueryBuilderTab,
    openLabTab,
    openFrontierTab,
    openCanvasTab,
    openDesignerTab,
    openExportModal,
    setModal,
    updateSettings,
    connect,
    pushToast,
    triggerLock
  } = useWorkbenchStore()

  const [toolsOpen, setToolsOpen] = useState(false)
  const toolsRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    const onDocClick = (e: MouseEvent): void => {
      if (toolsRef.current && !toolsRef.current.contains(e.target as Node)) {
        setToolsOpen(false)
      }
    }
    document.addEventListener('mousedown', onDocClick)
    return () => document.removeEventListener('mousedown', onDocClick)
  }, [])

  const activeConn = connections.find((c) => c.id === activeConnectionId)
  const activeTab = tabs.find((t) => t.id === activeTabId)
  const dbs = activeConnectionId ? databasesByConn[activeConnectionId] ?? [] : []
  const isConnected = activeConnectionId ? Boolean(statuses[activeConnectionId]?.connected) : false

  const handleConnChange = async (connId: string): Promise<void> => {
    setActiveContext(connId || null, '')
    if (connId && !statuses[connId]?.connected) {
      await connect(connId).catch(() => undefined)
    }
  }

  const runTool = (fn: () => void): void => {
    setToolsOpen(false)
    fn()
  }

  return (
    <header className="h-[58px] shrink-0 flex items-center justify-between gap-2 px-3 border-b dh-border dh-surface select-none">
      {/* Left: Brand + Core Ribbon + Grouped Tools Dropdown (O001) */}
      <div className="flex items-center gap-1 min-w-0">
        <div className="flex items-center gap-2 pr-3 mr-1 border-r dh-border h-9 shrink-0">
          <div className="w-7 h-7 rounded-lg bg-gradient-to-br from-blue-500 to-indigo-600 flex items-center justify-center text-white shadow-xs">
            <Database className="w-4 h-4" />
          </div>
          <div className="leading-tight">
            <div className="font-semibold text-[13px] tracking-[-0.015em]">DataHarbor</div>
            <div className="text-[9.5px] dh-subtle font-medium tracking-wide uppercase">Studio</div>
          </div>
        </div>

        <RibbonBtn
          icon={<Plug className="w-[18px] h-[18px] text-emerald-500" />}
          label="Connection"
          title="New Database Connection"
          onClick={() => setModal('connection', null)}
        />
        <RibbonBtn
          icon={<FileCode2 className="w-[18px] h-[18px] text-blue-400" />}
          label="New Query"
          title="New SQL Query Tab (Ctrl+N)"
          onClick={() => openSqlTab()}
        />
        <RibbonBtn
          icon={<Table2 className="w-[18px] h-[18px] text-teal-400" />}
          label="New Table"
          title="Create Table Designer"
          onClick={() => {
            if (!activeConnectionId || !activeDatabase) {
              pushToast({ level: 'warn', text: 'Create and connect to a database first to design a table.' })
              setModal('connection', null)
              return
            }
            openDesignerTab(activeConnectionId, { database: activeDatabase, table: '' }, true)
          }}
        />

        <div className="h-7 w-px mx-1 shrink-0" style={{ backgroundColor: 'var(--dh-border-strong)' }} />

        <RibbonBtn
          icon={<Share2 className="w-[18px] h-[18px] text-indigo-400" />}
          label="Model (ER)"
          title="ER Relationship Diagram"
          onClick={() => {
            if (!activeConnectionId || !activeDatabase) {
              pushToast({ level: 'warn', text: 'Create and connect to a database first to view the ER model.' })
              setModal('connection', null)
              return
            }
            openErTab(activeConnectionId, activeDatabase)
          }}
        />
        <RibbonBtn
          icon={<GitCompare className="w-[18px] h-[18px] text-amber-400" />}
          label="Data Sync"
          title="Schema Diff & Sync"
          onClick={() => openDiffTab()}
        />
        <RibbonBtn
          icon={<Download className="w-[18px] h-[18px]" />}
          label="Export"
          title="Streaming Export"
          onClick={() => {
            if (!activeConnectionId) {
              pushToast({ level: 'warn', text: 'Create and connect to a database first before exporting.' })
              setModal('connection', null)
              return
            }
            openExportModal({
              connectionId: activeConnectionId,
              database: activeDatabase,
              sql: activeTab?.tabType === 'sql' ? activeTab.sqlContent : undefined,
              defaultName: activeTab?.tableName || activeDatabase || 'export'
            })
          }}
        />

        {/* O001: Grouped Tools Dropdown */}
        <div className="relative" ref={toolsRef}>
          <button
            type="button"
            onClick={() => setToolsOpen((o) => !o)}
            className={`h-12 px-2.5 flex flex-col items-center justify-center gap-1 rounded-lg transition-colors cursor-pointer shrink-0 ${
              toolsOpen ? 'bg-blue-500/15 text-blue-400' : 'dh-muted hover:text-current hover:bg-slate-500/10'
            }`}
            title="All Studio Workbenches & Tools"
          >
            <LayoutGrid className="w-[18px] h-[18px] text-violet-400" />
            <span className="text-[10.5px] font-medium leading-none inline-flex items-center gap-0.5">
              Tools <ChevronDown className="w-2.5 h-2.5" />
            </span>
          </button>

          {toolsOpen && (
            <div className="absolute left-0 top-[52px] z-[70] w-[420px] rounded-xl border dh-border-strong dh-surface shadow-2xl p-3 grid grid-cols-2 gap-3 text-xs">
              <div className="space-y-1">
                <div className="text-[10px] font-semibold uppercase dh-subtle px-2 pb-1">
                  Monitor & Analytics
                </div>
                <button
                  onClick={() => runTool(() => openOpsTab())}
                  className="w-full flex items-center gap-2 px-2 py-1.5 rounded-md hover:bg-slate-500/10 text-left cursor-pointer"
                >
                  <Activity className="w-3.5 h-3.5 text-rose-400" />
                  <div>
                    <div className="font-medium">{t(settings.locale, 'opsMonitor')}</div>
                    <div className="text-[10px] dh-subtle">Sessions, QPS, Slow SQL, Bench</div>
                  </div>
                </button>
                <button
                  onClick={() => runTool(() => openAnalyticsTab())}
                  className="w-full flex items-center gap-2 px-2 py-1.5 rounded-md hover:bg-slate-500/10 text-left cursor-pointer"
                >
                  <BarChart3 className="w-3.5 h-3.5 text-cyan-400" />
                  <div>
                    <div className="font-medium">{t(settings.locale, 'analytics')}</div>
                    <div className="text-[10px] dh-subtle">Charts, Dashboards, Profiling</div>
                  </div>
                </button>
                <button
                  onClick={() => runTool(() => openQueryBuilderTab())}
                  className="w-full flex items-center gap-2 px-2 py-1.5 rounded-md hover:bg-slate-500/10 text-left cursor-pointer"
                >
                  <Layers className="w-3.5 h-3.5 text-pink-400" />
                  <div>
                    <div className="font-medium">Visual Query Builder</div>
                    <div className="text-[10px] dh-subtle">Multi-table JOIN & GROUP BY</div>
                  </div>
                </button>
                <button
                  onClick={() => runTool(() => openNotebookTab())}
                  className="w-full flex items-center gap-2 px-2 py-1.5 rounded-md hover:bg-slate-500/10 text-left cursor-pointer"
                >
                  <BookOpen className="w-3.5 h-3.5 text-emerald-400" />
                  <div>
                    <div className="font-medium">SQL Notebook & Runbook</div>
                    <div className="text-[10px] dh-subtle">Multi-cell & Incident SOP</div>
                  </div>
                </button>
              </div>

              <div className="space-y-1">
                <div className="text-[10px] font-semibold uppercase dh-subtle px-2 pb-1">
                  Engineering & Cloud
                </div>
                <button
                  onClick={() => runTool(() => openGovernanceTab())}
                  className="w-full flex items-center gap-2 px-2 py-1.5 rounded-md hover:bg-slate-500/10 text-left cursor-pointer"
                >
                  <ShieldCheck className="w-3.5 h-3.5 text-amber-400" />
                  <div>
                    <div className="font-medium">Governance & PII</div>
                    <div className="text-[10px] dh-subtle">DQ Rules, PII Scan, GDPR</div>
                  </div>
                </button>
                <button
                  onClick={() => runTool(() => openCloudTab())}
                  className="w-full flex items-center gap-2 px-2 py-1.5 rounded-md hover:bg-slate-500/10 text-left cursor-pointer"
                >
                  <Cloud className="w-3.5 h-3.5 text-sky-400" />
                  <div>
                    <div className="font-medium">Cloud, Docker & MCP</div>
                    <div className="text-[10px] dh-subtle">Containers, Mock API, MCP</div>
                  </div>
                </button>
                <button
                  onClick={() => runTool(() => openProTab())}
                  className="w-full flex items-center gap-2 px-2 py-1.5 rounded-md hover:bg-slate-500/10 text-left cursor-pointer"
                >
                  <Wrench className="w-3.5 h-3.5 text-violet-400" />
                  <div>
                    <div className="font-medium">Pro Studio</div>
                    <div className="text-[10px] dh-subtle">Refactor, Data Diff, Search DB</div>
                  </div>
                </button>
                <button
                  onClick={() => runTool(() => openLabTab())}
                  className="w-full flex items-center gap-2 px-2 py-1.5 rounded-md hover:bg-slate-500/10 text-left cursor-pointer"
                >
                  <FlaskConical className="w-3.5 h-3.5 text-emerald-400" />
                  <div>
                    <div className="font-medium">SQL Lab (v4)</div>
                    <div className="text-[10px] dh-subtle">Unit Tests, Sharding, Broadcast</div>
                  </div>
                </button>
                <button
                  onClick={() => runTool(() => openFrontierTab())}
                  className="w-full flex items-center gap-2 px-2 py-1.5 rounded-md hover:bg-blue-500/15 text-left cursor-pointer border border-blue-500/30 mt-1"
                >
                  <Sparkles className="w-3.5 h-3.5 text-cyan-400" />
                  <div>
                    <div className="font-medium text-cyan-400">v5 Frontier Studio (N001–N100)</div>
                    <div className="text-[10px] dh-subtle">Vector, CDC, Lakehouse, Graph, FinOps</div>
                  </div>
                </button>
                <button
                  onClick={() => runTool(() => setModal('v6Enterprise'))}
                  className="w-full flex items-center gap-2 px-2 py-1.5 rounded-md hover:bg-slate-500/10 text-left cursor-pointer"
                >
                  <Boxes className="w-3.5 h-3.5 text-emerald-400" />
                  <div>
                    <div className="font-medium text-emerald-400">v6 Enterprise Studio (V601–V700)</div>
                    <div className="text-[10px] dh-subtle">Xinchuang, Agent, Chaos, GIS, Proxy, CRDT</div>
                  </div>
                </button>
              </div>
            </div>
          )}
        </div>

        <RibbonBtn
          icon={<BarChart3 className="w-[18px] h-[18px] text-fuchsia-400" />}
          label="大屏/报表"
          title="DataHarbor Canvas Studio — 零代码拖拽大屏与精美报表设计器"
          onClick={() => openCanvasTab()}
        />
        <RibbonBtn
          icon={<Boxes className="w-[18px] h-[18px] text-violet-400" />}
          label={t(settings.locale, 'featureHub')}
          title="Feature Hub: Search, Security, Import/Backup, Codegen, Plugins (Ctrl+P)"
          onClick={() => setModal('featureHub')}
        />
        <RibbonBtn
          icon={<Sparkles className="w-[18px] h-[18px]" />}
          label={t(settings.locale, 'aiAssistant')}
          title="AI SQL Assistant"
          accent
          onClick={() => setModal('ai')}
        />
      </div>

      {/* Right: Active Context + Search + Lock + Shortcuts + Theme + Settings */}
      <div className="flex items-center gap-1.5 shrink-0">
        {settings.presentationMode && (
          <span
            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10.5px] font-medium bg-violet-500/15 text-violet-400 border border-violet-500/30"
            title="Presentation Privacy Mode Active (O007)"
          >
            <EyeOff className="w-3 h-3" /> Presentation
          </span>
        )}

        <div className="hidden lg:flex items-center gap-1.5 pr-2 border-r dh-border">
          <div className="relative flex items-center">
            <span
              className="w-1.5 h-1.5 rounded-full absolute left-2.5 pointer-events-none"
              style={{
                backgroundColor: activeConn
                  ? isConnected
                    ? activeConn.color
                    : 'var(--dh-text-subtle)'
                  : 'var(--dh-text-subtle)'
              }}
            />
            <select
              value={activeConnectionId ?? ''}
              onChange={(e) => void handleConnChange(e.target.value)}
              className="appearance-none h-7 pl-6 pr-6 text-[11.5px] font-medium dh-input max-w-[155px] cursor-pointer"
              title="Active Connection"
            >
              <option value="">No connection</option>
              {connections.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
            <ChevronDown className="w-3 h-3 dh-subtle absolute right-1.5 pointer-events-none" />
          </div>

          <div className="relative flex items-center">
            <select
              value={activeDatabase}
              onChange={(e) => setActiveContext(activeConnectionId, e.target.value)}
              disabled={!isConnected || dbs.length === 0}
              className="appearance-none h-7 pl-2.5 pr-6 text-[11.5px] dh-input max-w-[130px] disabled:opacity-45 cursor-pointer disabled:cursor-not-allowed"
              title="Active Database"
            >
              <option value="">{isConnected ? 'Database...' : 'No db'}</option>
              {dbs.map((db) => (
                <option key={db.name} value={db.name}>
                  {db.name}
                </option>
              ))}
            </select>
            <ChevronDown className="w-3 h-3 dh-subtle absolute right-1.5 pointer-events-none" />
          </div>

          {activeConn?.readOnly && (
            <span
              className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[10.5px] font-medium bg-amber-500/12 text-amber-500 border border-amber-500/20"
              title="Read-Only Connection"
            >
              <Lock className="w-2.5 h-2.5" />
            </span>
          )}
        </div>

        <button
          onClick={() => setModal('commandPalette')}
          className="h-7 px-2.5 inline-flex items-center gap-1.5 text-[11.5px] rounded-md border dh-border dh-elevated dh-muted hover:text-current transition-colors cursor-pointer"
          title="Command Palette (Ctrl+K)"
        >
          <Search className="w-3 h-3" />
          <kbd className="dh-kbd">Ctrl+K</kbd>
        </button>

        {/* O018: Instant Lock Screen Button */}
        <button
          onClick={() => void triggerLock()}
          className="h-7 w-7 dh-btn dh-muted hover:text-amber-400"
          title="Lock Workbench (Ctrl+Shift+L)"
        >
          <Lock className="w-3.5 h-3.5" />
        </button>

        {/* O010: Global Keyboard Shortcuts Card */}
        <button
          onClick={() => setModal('shortcuts')}
          className="h-7 w-7 dh-btn dh-muted hover:text-current"
          title="Keyboard Shortcuts (?)"
        >
          <HelpCircle className="w-3.5 h-3.5" />
        </button>

        <button
          onClick={() =>
            void updateSettings({ theme: settings.theme === 'dark' ? 'light' : 'dark' })
          }
          className="h-7 w-7 dh-btn dh-muted hover:text-current"
          title="Toggle Dark / Light Theme"
        >
          {settings.theme === 'dark' ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
        </button>

        <button
          onClick={() => setModal('settings')}
          className="h-7 w-7 dh-btn dh-muted hover:text-current"
          title="Settings"
        >
          <Settings className="w-3.5 h-3.5" />
        </button>
      </div>
    </header>
  )
}
