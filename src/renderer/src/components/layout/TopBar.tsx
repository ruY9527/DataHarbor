import React from 'react'
import {
  Play,
  Square,
  Plus,
  Search,
  Sun,
  Moon,
  Sparkles,
  GitCompare,
  Share2,
  Settings,
  Lock,
  FileSearch,
  Database
} from 'lucide-react'
import { useWorkbenchStore } from '../../stores/workbench'

export const TopBar: React.FC = () => {
  const {
    connections,
    statuses,
    activeConnectionId,
    activeDatabase,
    databasesByConn,
    tabs,
    activeTabId,
    tabRuntime,
    settings,
    setActiveContext,
    openSqlTab,
    executeTabQuery,
    cancelTabQuery,
    explainTabQuery,
    openDiffTab,
    openErTab,
    setModal,
    updateSettings,
    connect
  } = useWorkbenchStore()

  const activeTab = tabs.find((t) => t.id === activeTabId)
  const runtime = activeTabId ? tabRuntime[activeTabId] : undefined
  const activeConn = connections.find((c) => c.id === activeConnectionId)
  const dbs = activeConnectionId ? databasesByConn[activeConnectionId] ?? [] : []
  const isConnected = activeConnectionId ? Boolean(statuses[activeConnectionId]?.connected) : false

  const handleConnChange = async (connId: string): Promise<void> => {
    setActiveContext(connId || null, '')
    if (connId && !statuses[connId]?.connected) {
      await connect(connId).catch(() => undefined)
    }
  }

  return (
    <header className="h-11 shrink-0 flex items-center justify-between gap-2 px-3 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 select-none">
      {/* Left: Brand & Context selectors */}
      <div className="flex items-center gap-2 min-w-0">
        <div className="flex items-center gap-1.5 pr-2 mr-1 border-r border-slate-200 dark:border-slate-800">
          <div className="w-6 h-6 rounded-md bg-sky-600 flex items-center justify-center text-white">
            <Database className="w-3.5 h-3.5" />
          </div>
          <span className="font-semibold text-sm tracking-tight text-slate-900 dark:text-slate-100">
            DataHarbor
          </span>
        </div>

        <select
          value={activeConnectionId ?? ''}
          onChange={(e) => void handleConnChange(e.target.value)}
          className="h-7 px-2 text-xs rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 max-w-[180px]"
          title="Active Connection"
        >
          <option value="">Select connection...</option>
          {connections.map((c) => (
            <option key={c.id} value={c.id}>
              {statuses[c.id]?.connected ? '● ' : '○ '}
              {c.name} ({c.dbType})
            </option>
          ))}
        </select>

        {activeConn && (
          <span
            className="w-2.5 h-2.5 rounded-full shrink-0"
            style={{ backgroundColor: activeConn.color }}
            title={`Environment: ${activeConn.envTag}`}
          />
        )}

        <select
          value={activeDatabase}
          onChange={(e) => setActiveContext(activeConnectionId, e.target.value)}
          disabled={!isConnected || dbs.length === 0}
          className="h-7 px-2 text-xs rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 max-w-[160px] disabled:opacity-50"
          title="Active Database"
        >
          <option value="">Database...</option>
          {dbs.map((db) => (
            <option key={db.name} value={db.name}>
              {db.name}
            </option>
          ))}
        </select>

        {activeConn?.readOnly && (
          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[11px] font-medium bg-amber-500/15 text-amber-600 dark:text-amber-400 border border-amber-500/30">
            <Lock className="w-3 h-3" />
            Read-Only
          </span>
        )}
      </div>

      {/* Center: Execution controls */}
      <div className="flex items-center gap-1.5">
        <button
          onClick={() => openSqlTab()}
          className="h-7 px-2 inline-flex items-center gap-1 text-xs rounded hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 cursor-pointer"
          title="New SQL Tab (Ctrl+N)"
        >
          <Plus className="w-3.5 h-3.5" />
          Query
        </button>

        <button
          onClick={() => activeTab && activeTab.tabType === 'sql' && void executeTabQuery(activeTab.id)}
          disabled={!activeTab || activeTab.tabType !== 'sql' || Boolean(runtime?.loading)}
          className="h-7 px-2.5 inline-flex items-center gap-1 text-xs font-medium rounded bg-emerald-600 hover:bg-emerald-500 text-white disabled:opacity-40 cursor-pointer"
          title="Execute SQL (F5 / Ctrl+Enter)"
        >
          <Play className="w-3.5 h-3.5 fill-current" />
          Run
        </button>

        <button
          onClick={() => activeTab && void cancelTabQuery(activeTab.id)}
          disabled={!runtime?.loading}
          className="h-7 px-2 inline-flex items-center gap-1 text-xs font-medium rounded bg-rose-600 hover:bg-rose-500 text-white disabled:opacity-35 cursor-pointer"
          title="Cancel Running Query"
        >
          <Square className="w-3 h-3 fill-current" />
          Stop
        </button>

        <button
          onClick={() => activeTab && activeTab.tabType === 'sql' && void explainTabQuery(activeTab.id)}
          disabled={!activeTab || activeTab.tabType !== 'sql'}
          className="h-7 px-2 inline-flex items-center gap-1 text-xs rounded hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 disabled:opacity-40 cursor-pointer"
          title="Explain Execution Plan"
        >
          <FileSearch className="w-3.5 h-3.5" />
          Explain
        </button>
      </div>

      {/* Right: Phase 3 tools & global controls */}
      <div className="flex items-center gap-1">
        <button
          onClick={() => openDiffTab()}
          className="h-7 px-2 inline-flex items-center gap-1 text-xs rounded hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 cursor-pointer"
          title="Schema Diff & Sync"
        >
          <GitCompare className="w-3.5 h-3.5" />
          <span className="hidden xl:inline">Diff</span>
        </button>

        <button
          onClick={() =>
            activeConnectionId &&
            activeDatabase &&
            openErTab(activeConnectionId, activeDatabase)
          }
          disabled={!activeConnectionId || !activeDatabase}
          className="h-7 px-2 inline-flex items-center gap-1 text-xs rounded hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 disabled:opacity-40 cursor-pointer"
          title="ER Diagram"
        >
          <Share2 className="w-3.5 h-3.5" />
          <span className="hidden xl:inline">ER</span>
        </button>

        <button
          onClick={() => setModal('ai')}
          className="h-7 px-2 inline-flex items-center gap-1 text-xs rounded hover:bg-sky-500/10 text-sky-600 dark:text-sky-400 cursor-pointer"
          title="AI SQL Assistant"
        >
          <Sparkles className="w-3.5 h-3.5" />
          <span className="hidden xl:inline">AI</span>
        </button>

        <button
          onClick={() => setModal('commandPalette')}
          className="h-7 px-2 inline-flex items-center gap-1 text-xs rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-500 dark:text-slate-400 cursor-pointer"
          title="Command Palette (Ctrl+K)"
        >
          <Search className="w-3 h-3" />
          <span className="hidden lg:inline">Ctrl+K</span>
        </button>

        <button
          onClick={() =>
            void updateSettings({ theme: settings.theme === 'dark' ? 'light' : 'dark' })
          }
          className="h-7 w-7 inline-flex items-center justify-center rounded hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 cursor-pointer"
          title="Toggle Theme"
        >
          {settings.theme === 'dark' ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
        </button>

        <button
          onClick={() => setModal('settings')}
          className="h-7 w-7 inline-flex items-center justify-center rounded hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 cursor-pointer"
          title="Settings"
        >
          <Settings className="w-3.5 h-3.5" />
        </button>
      </div>
    </header>
  )
}
