import React from 'react'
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
  FlaskConical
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
    className={`h-12 min-w-[56px] px-2.5 flex flex-col items-center justify-center gap-1 rounded-lg transition-colors cursor-pointer ${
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
    openDesignerTab,
    openExportModal,
    setModal,
    updateSettings,
    connect,
    pushToast
  } = useWorkbenchStore()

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

  return (
    <header className="h-[58px] shrink-0 flex items-center justify-between gap-3 px-3 border-b dh-border dh-surface select-none">
      {/* Left: Brand + Navicat-inspired Big-Icon Ribbon */}
      <div className="flex items-center gap-1 min-w-0">
        <div className="flex items-center gap-2 pr-3 mr-1 border-r dh-border h-9">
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

        <div className="h-7 w-px mx-1" style={{ backgroundColor: 'var(--dh-border-strong)' }} />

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
        <RibbonBtn
          icon={<Activity className="w-[18px] h-[18px] text-rose-400" />}
          label={t(settings.locale, 'opsMonitor')}
          title="Ops Monitoring & Diagnostics (F071-F080)"
          onClick={() => openOpsTab()}
        />
        <RibbonBtn
          icon={<BarChart3 className="w-[18px] h-[18px] text-cyan-400" />}
          label={t(settings.locale, 'analytics')}
          title="Charts, Dashboards, Profiling & Docs (F061-F070)"
          onClick={() => openAnalyticsTab()}
        />
        <RibbonBtn
          icon={<ShieldCheck className="w-[18px] h-[18px] text-amber-400" />}
          label="Governance"
          title="Data Quality, PII Scan, Masking Dump, Schema Bot & GDPR (F151-F160)"
          onClick={() => openGovernanceTab()}
        />
        <RibbonBtn
          icon={<BookOpen className="w-[18px] h-[18px] text-emerald-400" />}
          label="Notebook"
          title="Interactive SQL Notebook, HTML Snapshot & Explain Diff (F181-F194)"
          onClick={() => openNotebookTab()}
        />
        <RibbonBtn
          icon={<Cloud className="w-[18px] h-[18px] text-sky-400" />}
          label="Cloud/MCP"
          title="Docker, K8s, .env Scanner, Mock API & Built-in MCP Server (F161-F200)"
          onClick={() => openCloudTab()}
        />
        <RibbonBtn
          icon={<Wrench className="w-[18px] h-[18px] text-violet-400" />}
          label="Pro Studio"
          title="SQL Refactor, ORM Hydrator, Data Diff, Search DB & Shortest JOIN (F201-F299)"
          onClick={() => openProTab()}
        />
        <RibbonBtn
          icon={<Layers className="w-[18px] h-[18px] text-pink-400" />}
          label="Builder"
          title="Visual Query Builder (F300)"
          onClick={() => openQueryBuilderTab()}
        />
        <RibbonBtn
          icon={<FlaskConical className="w-[18px] h-[18px] text-emerald-400" />}
          label="SQL Lab"
          title="SQL Unit Tests, Finance/Benford, Geo, Broadcast & DBML/LaTeX (F301-F400)"
          onClick={() => openLabTab()}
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

      {/* Right: Active Context + Search + Theme + Settings */}
      <div className="flex items-center gap-2 shrink-0">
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
