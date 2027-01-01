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
    <div className="p-2 rounded-md border dh-border dh-elevated text-xs">
      <div className="flex items-center justify-between gap-2">
        <span className="font-semibold text-blue-400">{node.title}</span>
        <div className="flex items-center gap-2 text-[11px] dh-muted">
          {node.cost !== undefined && node.cost !== null && <span>cost: {node.cost}</span>}
          {node.rows !== undefined && node.rows !== null && <span>rows: {node.rows}</span>}
        </div>
      </div>
      <div className="mt-0.5 dh-muted font-mono text-[11px]">{node.detail}</div>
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

  const tabItems: { id: BottomTab; label: string; count?: number; icon: React.ReactNode }[] = [
    { id: 'messages', label: 'Messages', count: messages.length, icon: <Terminal className="w-3.5 h-3.5" /> },
    { id: 'history', label: 'History', count: history.length, icon: <History className="w-3.5 h-3.5" /> },
    { id: 'snippets', label: 'Snippets', count: snippets.length, icon: <Bookmark className="w-3.5 h-3.5" /> },
    { id: 'explain', label: 'Explain', icon: <FileSearch className="w-3.5 h-3.5" /> }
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
    <div className="h-44 shrink-0 flex flex-col border-t dh-border dh-surface">
      <div className="h-8 shrink-0 flex items-center justify-between px-3 border-b dh-border">
        <div className="flex items-center gap-4 h-full">
          {tabItems.map((t) => {
            const active = drawerTab === t.id
            return (
              <button
                key={t.id}
                onClick={() => setDrawerTab(t.id)}
                className={cn(
                  'h-full px-0.5 inline-flex items-center gap-1.5 text-[11.5px] border-b-2 transition-colors cursor-pointer',
                  active
                    ? 'border-blue-500 font-medium'
                    : 'border-transparent dh-muted hover:text-current'
                )}
              >
                {t.icon}
                <span>{t.label}</span>
                {t.count !== undefined && (
                  <span className="text-[10px] dh-subtle tabular-nums">{t.count}</span>
                )}
              </button>
            )
          })}
        </div>

        <div className="flex items-center gap-1">
          {drawerTab === 'messages' && (
            <button onClick={clearMessages} className="h-6 px-2 dh-btn dh-muted text-[11px]">
              <Trash2 className="w-3 h-3" /> Clear
            </button>
          )}
          {drawerTab === 'history' && (
            <button
              onClick={() => void clearHistory()}
              className="h-6 px-2 dh-btn dh-muted hover:text-rose-500 text-[11px]"
            >
              <Trash2 className="w-3 h-3" /> Clear
            </button>
          )}
          {drawerTab === 'snippets' && (
            <button
              onClick={() => setAddingSnippet(!addingSnippet)}
              className="h-6 px-2 dh-btn text-blue-500 text-[11px]"
            >
              <Plus className="w-3 h-3" /> New
            </button>
          )}
          <button
            onClick={() => setDrawerOpen(false)}
            className="h-6 w-6 dh-btn dh-muted"
            title="Close Panel"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-auto px-3 py-2 text-xs dh-editor">
        {drawerTab === 'messages' && (
          <div className="space-y-0.5 font-mono text-[11.5px]">
            {messages.length === 0 ? (
              <div className="dh-subtle py-1">No execution messages yet.</div>
            ) : (
              messages.map((m) => (
                <div
                  key={m.id}
                  className="flex items-start gap-2 px-2 py-1 rounded hover:bg-slate-500/8"
                >
                  {m.level === 'success' && (
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0 mt-0.5" />
                  )}
                  {m.level === 'error' && (
                    <AlertCircle className="w-3.5 h-3.5 text-rose-500 shrink-0 mt-0.5" />
                  )}
                  {m.level === 'warn' && (
                    <AlertTriangle className="w-3.5 h-3.5 text-amber-500 shrink-0 mt-0.5" />
                  )}
                  {m.level === 'info' && (
                    <Info className="w-3.5 h-3.5 text-blue-400 shrink-0 mt-0.5" />
                  )}
                  <span className="dh-subtle shrink-0 tabular-nums">
                    {formatTime(m.timestamp)}
                  </span>
                  <span className="break-all">{m.text}</span>
                  {m.durationMs !== undefined && (
                    <span className="dh-subtle ml-auto shrink-0 tabular-nums">
                      {m.durationMs}ms
                    </span>
                  )}
                </div>
              ))
            )}
          </div>
        )}

        {drawerTab === 'history' && (
          <div className="space-y-2">
            <div className="relative max-w-xs">
              <Search className="w-3.5 h-3.5 absolute left-2 top-1.5 dh-subtle" />
              <input
                value={historySearch}
                onChange={(e) => {
                  setHistorySearch(e.target.value)
                  void refreshHistory(e.target.value)
                }}
                placeholder="Search SQL history..."
                className="w-full h-7 pl-7 pr-2 text-xs dh-input"
              />
            </div>
            <div className="divide-y dh-border">
              {history.map((h) => (
                <div
                  key={h.id}
                  className="py-1.5 px-2 flex items-center justify-between gap-2 hover:bg-slate-500/8 rounded cursor-pointer"
                  onDoubleClick={() => insertSqlIntoActiveTab(h.sqlText)}
                  title="Double-click to insert into SQL tab"
                >
                  <div className="min-w-0 flex-1">
                    <div className="font-mono truncate">{h.sqlText}</div>
                    {h.errorMsg && (
                      <div className="text-[11px] text-rose-400 truncate">{h.errorMsg}</div>
                    )}
                  </div>
                  <div className="flex items-center gap-2 shrink-0 text-[11px] dh-subtle tabular-nums">
                    <span
                      className={cn(
                        'px-1.5 py-0.5 rounded font-medium text-[10px] uppercase',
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
              <div className="p-2.5 rounded-lg border dh-border dh-surface space-y-2">
                <div className="flex gap-2">
                  <input
                    value={newSnippetName}
                    onChange={(e) => setNewSnippetName(e.target.value)}
                    placeholder="Snippet name"
                    className="flex-1 h-7 px-2 dh-input text-xs"
                  />
                  <select
                    value={newSnippetDb}
                    onChange={(e) => setNewSnippetDb(e.target.value as DbType | 'all')}
                    className="h-7 px-2 dh-input text-xs"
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
                  className="w-full p-2 font-mono dh-input text-xs"
                />
                <div className="flex justify-end gap-2">
                  <button
                    onClick={() => setAddingSnippet(false)}
                    className="h-6 px-2.5 dh-btn dh-muted"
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
                    className="h-6 px-2.5 rounded-md bg-blue-600 text-white hover:bg-blue-500 cursor-pointer"
                  >
                    Save Snippet
                  </button>
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
              {snippets.map((s) => (
                <div
                  key={s.id}
                  className="p-2.5 rounded-lg border dh-border dh-surface hover:border-blue-500/40 flex flex-col gap-1.5 transition-colors"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium truncate">{s.name}</span>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <span className="text-[10px] px-1.5 py-0.5 rounded dh-elevated dh-muted uppercase font-mono">
                        {s.dbType}
                      </span>
                      <button
                        onClick={() => insertSqlIntoActiveTab(s.sqlText)}
                        className="text-[10.5px] px-2 py-0.5 rounded bg-blue-600 text-white hover:bg-blue-500 cursor-pointer"
                      >
                        Insert
                      </button>
                      <button
                        onClick={() => void deleteSnippet(s.id)}
                        className="dh-subtle hover:text-rose-500 cursor-pointer"
                        title="Delete snippet"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                  <pre className="font-mono text-[11px] dh-muted truncate">{s.sqlText}</pre>
                </div>
              ))}
            </div>
          </div>
        )}

        {drawerTab === 'explain' && (
          <div>
            {!lastExplain ? (
              <div className="dh-subtle py-1">
                Click "Explain" in the SQL editor toolbar to visualize its execution plan.
              </div>
            ) : (
              <div className="space-y-2">
                <div className="text-[11px] dh-muted">
                  Dialect: <span className="uppercase font-medium">{lastExplain.dialect}</span> ·{' '}
                  {lastExplain.durationMs}ms
                </div>
                {lastExplain.nodes.map((node) => (
                  <PlanNodeView key={node.id} node={node} />
                ))}
                <details className="mt-2">
                  <summary className="cursor-pointer text-[11px] dh-muted hover:text-current">
                    Raw Explain Output
                  </summary>
                  <pre className="mt-1 p-2 rounded-md border dh-border dh-surface font-mono text-[11px] overflow-auto">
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
