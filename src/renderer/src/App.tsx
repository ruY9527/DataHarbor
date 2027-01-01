import React, { useEffect } from 'react'
import {
  FileCode2,
  Table2,
  Wrench,
  Share2,
  GitCompare,
  X,
  Plus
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
  sql: <FileCode2 className="w-3.5 h-3.5 text-sky-500 shrink-0" />,
  table: <Table2 className="w-3.5 h-3.5 text-teal-500 shrink-0" />,
  ddl: <FileCode2 className="w-3.5 h-3.5 text-violet-500 shrink-0" />,
  designer: <Wrench className="w-3.5 h-3.5 text-amber-500 shrink-0" />,
  er: <Share2 className="w-3.5 h-3.5 text-emerald-500 shrink-0" />,
  diff: <GitCompare className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
}

export const App: React.FC = () => {
  const { init, tabs, activeTabId, setActiveTab, closeTab, openSqlTab, setModal } =
    useWorkbenchStore()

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
    <div className="h-screen w-screen flex flex-col overflow-hidden bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      <TopBar />

      <div className="flex-1 flex min-h-0 overflow-hidden">
        <ObjectExplorer />

        <main className="flex-1 flex flex-col min-w-0 min-h-0 overflow-hidden">
          {/* Tab bar */}
          <div className="h-9 shrink-0 flex items-center gap-0.5 px-1 border-b border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-900 overflow-x-auto">
            {tabs.map((tab) => {
              const active = tab.id === activeTabId
              return (
                <div
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id)}
                  className={cn(
                    'group h-7 px-2.5 flex items-center gap-1.5 text-xs rounded-t cursor-pointer shrink-0 max-w-[200px] border-t-2',
                    active
                      ? 'bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 border-sky-500 font-medium'
                      : 'border-transparent text-slate-500 dark:text-slate-400 hover:bg-slate-200/70 dark:hover:bg-slate-800/70'
                  )}
                >
                  {TAB_ICON[tab.tabType]}
                  <span className="truncate">{tab.title}</span>
                  <button
                    onClick={(e) => {
                      e.stopPropagation()
                      closeTab(tab.id)
                    }}
                    className="p-0.5 rounded hover:bg-slate-300/70 dark:hover:bg-slate-700 opacity-60 group-hover:opacity-100 cursor-pointer"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </div>
              )
            })}
            <button
              onClick={() => openSqlTab()}
              className="h-7 w-7 inline-flex items-center justify-center rounded hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-500 shrink-0 cursor-pointer"
              title="New SQL Tab"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Active workspace content */}
          <div className="flex-1 flex flex-col min-h-0 overflow-hidden">
            {!activeTab ? (
              <div className="flex-1 flex flex-col items-center justify-center gap-3 text-slate-400 text-xs">
                <p>No tabs open.</p>
                <button
                  onClick={() => openSqlTab()}
                  className="h-8 px-3 rounded bg-sky-600 hover:bg-sky-500 text-white cursor-pointer"
                >
                  New SQL Query
                </button>
              </div>
            ) : activeTab.tabType === 'sql' ? (
              <div className="flex-1 flex flex-col min-h-0">
                <div className="h-[44%] min-h-[140px] border-b border-slate-200 dark:border-slate-800">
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
    </div>
  )
}
