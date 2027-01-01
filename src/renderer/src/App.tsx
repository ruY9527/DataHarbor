import React, { useEffect } from 'react'
import {
  FileCode2,
  Table2,
  Wrench,
  Share2,
  GitCompare,
  X,
  Plus,
  CheckCircle2,
  AlertCircle,
  AlertTriangle,
  Info
} from 'lucide-react'
import type { TabType } from '@shared/types'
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
import { GlobalModals } from './components/tools/Modals'
import { cn } from './lib/utils'

const TAB_ICON: Record<TabType, React.ReactNode> = {
  sql: <FileCode2 className="w-3.5 h-3.5 text-blue-400 shrink-0" />,
  table: <Table2 className="w-3.5 h-3.5 text-teal-400 shrink-0" />,
  ddl: <FileCode2 className="w-3.5 h-3.5 text-violet-400 shrink-0" />,
  designer: <Wrench className="w-3.5 h-3.5 text-amber-400 shrink-0" />,
  er: <Share2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />,
  diff: <GitCompare className="w-3.5 h-3.5 text-indigo-400 shrink-0" />
}

export const App: React.FC = () => {
  const {
    init,
    tabs,
    activeTabId,
    setActiveTab,
    closeTab,
    openSqlTab,
    setModal,
    toasts,
    dismissToast
  } = useWorkbenchStore()

  useEffect(() => {
    void init()
  }, [init])

  // Global keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent): void => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setModal('commandPalette')
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'n') {
        e.preventDefault()
        openSqlTab()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [setModal, openSqlTab])

  const activeTab = tabs.find((t) => t.id === activeTabId)

  return (
    <div className="h-screen w-screen flex flex-col overflow-hidden dh-app">
      <TopBar />

      <div className="flex-1 flex min-h-0 overflow-hidden">
        <ObjectExplorer />

        <main className="flex-1 flex flex-col min-w-0 min-h-0 overflow-hidden">
          {/* Flush IDE Tab Bar */}
          <div className="h-9 shrink-0 flex items-center border-b dh-border dh-sidebar overflow-x-auto">
            {tabs.map((tab) => {
              const active = tab.id === activeTabId
              return (
                <div
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id)}
                  className={cn(
                    'group h-full px-3 flex items-center gap-2 text-[12px] cursor-pointer shrink-0 max-w-[200px] border-r dh-border border-b-2 transition-colors',
                    active
                      ? 'dh-surface border-b-blue-500 font-medium'
                      : 'border-b-transparent dh-muted hover:bg-slate-500/6'
                  )}
                >
                  {TAB_ICON[tab.tabType]}
                  <span className="truncate">{tab.title}</span>
                  <button
                    onClick={(e) => {
                      e.stopPropagation()
                      closeTab(tab.id)
                    }}
                    className="p-0.5 rounded hover:bg-slate-500/20 opacity-40 group-hover:opacity-100 cursor-pointer"
                  >
                    <X className="w-3 h-3" />
                  </button>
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
          <div className="flex-1 flex flex-col min-h-0 overflow-hidden">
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
                <div className="h-[44%] min-h-[150px] border-b dh-border">
                  <SqlEditorPane tab={activeTab} />
                </div>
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

      {/* Floating Toast Notifications — top-center so toolbar feedback is impossible to miss */}
      {toasts.length > 0 && (
        <div className="fixed top-[66px] left-1/2 -translate-x-1/2 z-[60] flex flex-col items-center gap-2 pointer-events-none">
          {toasts.map((t) => (
            <div
              key={t.id}
              className={cn(
                'pointer-events-auto flex items-center gap-2 px-3.5 py-2 rounded-lg border shadow-xl text-xs font-medium dh-surface min-w-[260px] max-w-[460px]',
                t.level === 'warn' && 'border-amber-500/40',
                t.level === 'error' && 'border-rose-500/40',
                t.level === 'success' && 'border-emerald-500/40',
                t.level === 'info' && 'dh-border-strong'
              )}
            >
              {t.level === 'success' && <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />}
              {t.level === 'error' && <AlertCircle className="w-4 h-4 text-rose-500 shrink-0" />}
              {t.level === 'warn' && <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0" />}
              {t.level === 'info' && <Info className="w-4 h-4 text-blue-500 shrink-0" />}
              <span className="flex-1">{t.text}</span>
              <button
                onClick={() => dismissToast(t.id)}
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
