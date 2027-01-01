import React, { useState } from 'react'
import {
  Terminal,
  History,
  Bookmark,
  FileSearch,
  Trash2,
  Plus,
  X,
  Search,
  CheckCircle2,
  AlertCircle,
  Info,
  AlertTriangle
} from 'lucide-react'
import type { DbType, ExplainPlanNode } from '@shared/types'
import { useWorkbenchStore, type BottomTab } from '../../stores/workbench'
import { cn, formatTime } from '../../lib/utils'

const PlanNodeView: React.FC<{ node: ExplainPlanNode; depth?: number }> = ({ node, depth = 0 }) => (
  <div style={{ marginLeft: depth * 18 }} className="my-1">
    <div className="p-2 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 text-xs">
      <div className="flex items-center justify-between gap-2">
        <span className="font-semibold text-sky-600 dark:text-sky-400">{node.title}</span>
        <div className="flex items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400">
          {node.cost !== undefined && node.cost !== null && <span>cost: {node.cost}</span>}
          {node.rows !== undefined && node.rows !== null && <span>rows: {node.rows}</span>}
        </div>
      </div>
      <div className="mt-0.5 text-slate-600 dark:text-slate-300 font-mono text-[11px]">
        {node.detail}
      </div>
    </div>
    {node.children.map((child) => (
      <PlanNodeView key={child.id} node={child} depth={depth + 1} />
    ))}
  </div>
)

export const BottomDrawer: React.FC = () => {
  const {
    drawerOpen,
    drawerTab,
    messages,
    history,
    snippets,
    lastExplain,
    setDrawerOpen,
    setDrawerTab,
    clearMessages,
    refreshHistory,
    clearHistory,
    saveSnippet,
    deleteSnippet,
    openSqlTab,
    activeTabId,
    tabs,
    updateTabSql
  } = useWorkbenchStore()

  const [historySearch, setHistorySearch] = useState('')
  const [newSnippetName, setNewSnippetName] = useState('')
  const [newSnippetSql, setNewSnippetSql] = useState('')
  const [newSnippetDb, setNewSnippetDb] = useState<DbType | 'all'>('all')
  const [addingSnippet, setAddingSnippet] = useState(false)

  if (!drawerOpen) return null

  const tabItems: { id: BottomTab; label: string; icon: React.ReactNode }[] = [
    { id: 'messages', label: `Messages (${messages.length})`, icon: <Terminal className="w-3.5 h-3.5" /> },
    { id: 'history', label: `History (${history.length})`, icon: <History className="w-3.5 h-3.5" /> },
    { id: 'snippets', label: `Snippets (${snippets.length})`, icon: <Bookmark className="w-3.5 h-3.5" /> },
    { id: 'explain', label: 'Explain Plan', icon: <FileSearch className="w-3.5 h-3.5" /> }
  ]

  const insertSqlIntoActiveTab = (sql: string): void => {
    const active = tabs.find((t) => t.id === activeTabId)
    if (active && active.tabType === 'sql') {
      const next = active.sqlContent ? `${active.sqlContent}\n${sql}` : sql
      updateTabSql(active.id, next)
    } else {
      openSqlTab(undefined, undefined, sql)
    }
  }

  return (
    <div className="h-52 shrink-0 flex flex-col border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
      <div className="h-8 shrink-0 flex items-center justify-between px-2 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60">
        <div className="flex items-center gap-1">
          {tabItems.map((t) => (
            <button
              key={t.id}
              onClick={() => setDrawerTab(t.id)}
              className={cn(
                'h-6 px-2 inline-flex items-center gap-1.5 text-[11px] rounded cursor-pointer',
                drawerTab === t.id
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 font-medium shadow-xs'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
              )}
            >
              {t.icon}
              {t.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-1">
          {drawerTab === 'messages' && (
            <button
              onClick={clearMessages}
              className="h-6 px-1.5 text-[11px] inline-flex items-center gap-1 text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 cursor-pointer"
              title="Clear Messages"
            >
              <Trash2 className="w-3 h-3" /> Clear
            </button>
          )}
          {drawerTab === 'history' && (
            <button
              onClick={() => void clearHistory()}
              className="h-6 px-1.5 text-[11px] inline-flex items-center gap-1 text-slate-500 hover:text-rose-500 cursor-pointer"
              title="Clear History"
            >
              <Trash2 className="w-3 h-3" /> Clear
            </button>
          )}
          {drawerTab === 'snippets' && (
            <button
              onClick={() => setAddingSnippet(!addingSnippet)}
              className="h-6 px-1.5 text-[11px] inline-flex items-center gap-1 text-sky-600 dark:text-sky-400 cursor-pointer"
            >
              <Plus className="w-3 h-3" /> New
            </button>
          )}
          <button
            onClick={() => setDrawerOpen(false)}
            className="h-6 w-6 inline-flex items-center justify-center text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
            title="Close Drawer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-auto p-2 text-xs">
        {drawerTab === 'messages' && (
          <div className="space-y-1 font-mono">
            {messages.length === 0 ? (
              <div className="text-slate-400 p-2">No execution messages yet.</div>
            ) : (
              messages.map((m) => (
                <div
                  key={m.id}
                  className="flex items-start gap-2 px-2 py-1 rounded hover:bg-slate-50 dark:hover:bg-slate-800/60"
                >
                  {m.level === 'success' && <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0 mt-0.5" />}
                  {m.level === 'error' && <AlertCircle className="w-3.5 h-3.5 text-rose-500 shrink-0 mt-0.5" />}
                  {m.level === 'warn' && <AlertTriangle className="w-3.5 h-3.5 text-amber-500 shrink-0 mt-0.5" />}
                  {m.level === 'info' && <Info className="w-3.5 h-3.5 text-sky-500 shrink-0 mt-0.5" />}
                  <span className="text-slate-400 shrink-0">[{formatTime(m.timestamp)}]</span>
                  <span className="text-slate-800 dark:text-slate-200 break-all">{m.text}</span>
                  {m.durationMs !== undefined && (
                    <span className="text-slate-400 ml-auto shrink-0">{m.durationMs}ms</span>
                  )}
                </div>
              ))
            )}
          </div>
        )}

        {drawerTab === 'history' && (
          <div className="space-y-2">
            <div className="flex items-center gap-2">
              <div className="relative flex-1 max-w-sm">
                <Search className="w-3.5 h-3.5 absolute left-2 top-1.5 text-slate-400" />
                <input
                  value={historySearch}
                  onChange={(e) => {
                    setHistorySearch(e.target.value)
                    void refreshHistory(e.target.value)
                  }}
                  placeholder="Search SQL history..."
                  className="w-full h-7 pl-7 pr-2 text-xs rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
                />
              </div>
            </div>
            <div className="divide-y divide-slate-200 dark:divide-slate-800">
              {history.map((h) => (
                <div
                  key={h.id}
                  className="py-1.5 px-2 flex items-center justify-between gap-2 hover:bg-slate-50 dark:hover:bg-slate-800/50 rounded cursor-pointer"
                  onDoubleClick={() => insertSqlIntoActiveTab(h.sqlText)}
                  title="Double-click to insert into SQL tab"
                >
                  <div className="min-w-0 flex-1">
                    <div className="font-mono truncate text-slate-800 dark:text-slate-200">
                      {h.sqlText}
                    </div>
                    {h.errorMsg && (
                      <div className="text-[11px] text-rose-500 truncate">{h.errorMsg}</div>
                    )}
                  </div>
                  <div className="flex items-center gap-2 shrink-0 text-[11px] text-slate-400">
                    <span
                      className={cn(
                        'px-1.5 py-0.5 rounded font-medium',
                        h.status === 'success'
                          ? 'bg-emerald-500/15 text-emerald-500'
                          : h.status === 'cancelled'
                            ? 'bg-amber-500/15 text-amber-500'
                            : 'bg-rose-500/15 text-rose-500'
                      )}
                    >
                      {h.status}
                    </span>
                    <span>{h.durationMs}ms</span>
                    <span>{formatTime(h.executedAt)}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {drawerTab === 'snippets' && (
          <div className="space-y-2">
            {addingSnippet && (
              <div className="p-2 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 space-y-2">
                <div className="flex gap-2">
                  <input
                    value={newSnippetName}
                    onChange={(e) => setNewSnippetName(e.target.value)}
                    placeholder="Snippet name"
                    className="flex-1 h-7 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                  />
                  <select
                    value={newSnippetDb}
                    onChange={(e) => setNewSnippetDb(e.target.value as DbType | 'all')}
                    className="h-7 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                  >
                    <option value="all">All</option>
                    <option value="sqlite">SQLite</option>
                    <option value="mysql">MySQL</option>
                    <option value="postgres">PostgreSQL</option>
                  </select>
                </div>
                <textarea
                  value={newSnippetSql}
                  onChange={(e) => setNewSnippetSql(e.target.value)}
                  placeholder="SQL content..."
                  rows={2}
                  className="w-full p-2 font-mono rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                />
                <div className="flex justify-end gap-2">
                  <button
                    onClick={() => setAddingSnippet(false)}
                    className="h-6 px-2 rounded text-slate-500 hover:bg-slate-200 dark:hover:bg-slate-700 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    onClick={() => {
                      if (!newSnippetName.trim() || !newSnippetSql.trim()) return
                      void saveSnippet({
                        name: newSnippetName,
                        dbType: newSnippetDb,
                        sqlText: newSnippetSql,
                        tags: ''
                      })
                      setNewSnippetName('')
                      setNewSnippetSql('')
                      setAddingSnippet(false)
                    }}
                    className="h-6 px-2.5 rounded bg-sky-600 text-white hover:bg-sky-500 cursor-pointer"
                  >
                    Save Snippet
                  </button>
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-1.5">
              {snippets.map((s) => (
                <div
                  key={s.id}
                  className="p-2 rounded border border-slate-200 dark:border-slate-800 hover:border-sky-500/50 bg-slate-50/70 dark:bg-slate-800/40 flex flex-col gap-1"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-medium text-slate-800 dark:text-slate-100">{s.name}</span>
                    <div className="flex items-center gap-1">
                      <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-200 dark:bg-slate-700 uppercase">
                        {s.dbType}
                      </span>
                      <button
                        onClick={() => insertSqlIntoActiveTab(s.sqlText)}
                        className="text-[10px] px-1.5 py-0.5 rounded bg-sky-600 text-white hover:bg-sky-500 cursor-pointer"
                      >
                        Insert
                      </button>
                      <button
                        onClick={() => void deleteSnippet(s.id)}
                        className="text-slate-400 hover:text-rose-500 cursor-pointer"
                        title="Delete snippet"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                  <pre className="font-mono text-[11px] text-slate-500 dark:text-slate-400 truncate">
                    {s.sqlText}
                  </pre>
                </div>
              ))}
            </div>
          </div>
        )}

        {drawerTab === 'explain' && (
          <div>
            {!lastExplain ? (
              <div className="text-slate-400 p-2">
                Click "Explain" in the toolbar on a SQL query to visualize its execution plan.
              </div>
            ) : (
              <div className="space-y-2">
                <div className="text-[11px] text-slate-500">
                  Dialect: <span className="uppercase font-medium">{lastExplain.dialect}</span> ·{' '}
                  {lastExplain.durationMs}ms
                </div>
                {lastExplain.nodes.length > 0 && (
                  <div>
                    {lastExplain.nodes.map((node) => (
                      <PlanNodeView key={node.id} node={node} />
                    ))}
                  </div>
                )}
                <details className="mt-2">
                  <summary className="cursor-pointer text-[11px] text-slate-500 hover:text-slate-300">
                    Raw Explain Output
                  </summary>
                  <pre className="mt-1 p-2 rounded bg-slate-100 dark:bg-slate-950 font-mono text-[11px] overflow-auto">
                    {lastExplain.rawText}
                  </pre>
                </details>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
