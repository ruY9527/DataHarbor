import React, { useEffect, useRef } from 'react'
import { EditorState, Compartment } from '@codemirror/state'
import {
  EditorView,
  keymap,
  lineNumbers,
  highlightActiveLineGutter,
  highlightActiveLine
} from '@codemirror/view'
import { defaultKeymap, history, historyKeymap, indentWithTab } from '@codemirror/commands'
import { searchKeymap, highlightSelectionMatches } from '@codemirror/search'
import { autocompletion, completionKeymap } from '@codemirror/autocomplete'
import { sql as sqlLang, MySQL, PostgreSQL, SQLite } from '@codemirror/lang-sql'
import { defaultHighlightStyle, syntaxHighlighting } from '@codemirror/language'
import { oneDarkHighlightStyle } from '@codemirror/theme-one-dark'
import { format as formatSql } from 'sql-formatter'
import { Play, Square, Wand2, Download, FileSearch, ShieldCheck, FolderOpen, Save, History } from 'lucide-react'
import type { DbType, TabRecord } from '@shared/types'
import { useWorkbenchStore } from '../../stores/workbench'

interface Props {
  tab: TabRecord
  readOnly?: boolean
}

const obsidianEditorTheme = EditorView.theme(
  {
    '&': {
      backgroundColor: 'var(--dh-bg-editor)',
      color: 'var(--dh-text)'
    },
    '.cm-content': {
      caretColor: '#60a5fa'
    },
    '&.cm-focused .cm-cursor': {
      borderLeftColor: '#60a5fa'
    },
    '&.cm-focused .cm-selectionBackground, .cm-selectionBackground, .cm-content ::selection': {
      backgroundColor: 'rgba(59, 130, 246, 0.25)'
    }
  },
  { dark: true }
)

const lightEditorTheme = EditorView.theme(
  {
    '&': {
      backgroundColor: 'var(--dh-bg-editor)',
      color: 'var(--dh-text)'
    },
    '.cm-content': {
      caretColor: '#2563eb'
    },
    '&.cm-focused .cm-selectionBackground, .cm-selectionBackground, .cm-content ::selection': {
      backgroundColor: 'rgba(37, 99, 235, 0.16)'
    }
  },
  { dark: false }
)

function getDialect(dbType?: DbType) {
  if (dbType === 'mysql' || dbType === 'mariadb' || dbType === 'tidb') return MySQL
  if (dbType === 'postgres') return PostgreSQL
  return SQLite
}

function getFormatterLang(dbType?: DbType): 'sql' | 'mysql' | 'postgresql' | 'sqlite' {
  if (dbType === 'mysql' || dbType === 'mariadb' || dbType === 'tidb') return 'mysql'
  if (dbType === 'postgres') return 'postgresql'
  return 'sqlite'
}

export const SqlEditorPane: React.FC<Props> = ({ tab, readOnly = false }) => {
  const containerRef = useRef<HTMLDivElement | null>(null)
  const viewRef = useRef<EditorView | null>(null)
  const themeCompRef = useRef(new Compartment())
  const sqlCompRef = useRef(new Compartment())

  const {
    connections,
    settings,
    tabRuntime,
    updateTabSql,
    executeTabQuery,
    cancelTabQuery,
    explainTabQuery,
    openExportModal,
    pushToast
  } = useWorkbenchStore()

  const conn = connections.find((c) => c.id === tab.connectionId)
  const runtime = tabRuntime[tab.id]
  const isDark =
    settings.theme === 'dark' || settings.theme === 'nord' || settings.theme === 'tokyo-night'

  const getSelectedOrAll = (): string => {
    const view = viewRef.current
    if (!view) return tab.sqlContent
    const sel = view.state.selection.main
    if (sel.from !== sel.to) {
      return view.state.sliceDoc(sel.from, sel.to)
    }
    return view.state.doc.toString()
  }

  useEffect(() => {
    if (!containerRef.current) return

    const state = EditorState.create({
      doc: tab.sqlContent,
      extensions: [
        lineNumbers(),
        highlightActiveLineGutter(),
        highlightActiveLine(),
        history(),
        highlightSelectionMatches(),
        autocompletion(),
        EditorState.readOnly.of(readOnly),
        themeCompRef.current.of([
          isDark ? obsidianEditorTheme : lightEditorTheme,
          syntaxHighlighting(isDark ? oneDarkHighlightStyle : defaultHighlightStyle)
        ]),
        sqlCompRef.current.of(sqlLang({ dialect: getDialect(conn?.dbType) })),
        keymap.of([
          {
            key: 'Mod-Enter',
            run: () => {
              if (!readOnly) void executeTabQuery(tab.id, getSelectedOrAll())
              return true
            }
          },
          {
            key: 'F5',
            run: () => {
              if (!readOnly) void executeTabQuery(tab.id, getSelectedOrAll())
              return true
            }
          },
          indentWithTab,
          ...completionKeymap,
          ...searchKeymap,
          ...defaultKeymap,
          ...historyKeymap
        ]),
        EditorView.updateListener.of((update) => {
          if (update.docChanged && !readOnly) {
            updateTabSql(tab.id, update.state.doc.toString())
          }
        })
      ]
    })

    const view = new EditorView({ state, parent: containerRef.current })
    viewRef.current = view

    if (tab.connectionId && tab.databaseName) {
      void window.api.metadata
        .autocomplete(tab.connectionId, tab.databaseName, tab.schemaName)
        .then((schemaData) => {
          if (!viewRef.current) return
          viewRef.current.dispatch({
            effects: sqlCompRef.current.reconfigure(
              sqlLang({
                dialect: getDialect(conn?.dbType),
                schema: schemaData.tables
              })
            )
          })
        })
        .catch(() => undefined)
    }

    return () => {
      view.destroy()
      viewRef.current = null
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab.id, readOnly])

  useEffect(() => {
    if (!viewRef.current) return
    viewRef.current.dispatch({
      effects: themeCompRef.current.reconfigure([
        isDark ? obsidianEditorTheme : lightEditorTheme,
        syntaxHighlighting(isDark ? oneDarkHighlightStyle : defaultHighlightStyle)
      ])
    })
  }, [isDark])

  useEffect(() => {
    const view = viewRef.current
    if (!view) return
    const current = view.state.doc.toString()
    if (current !== tab.sqlContent) {
      view.dispatch({
        changes: { from: 0, to: current.length, insert: tab.sqlContent }
      })
    }
  }, [tab.sqlContent])

  const handleFormat = (): void => {
    try {
      const formatted = formatSql(tab.sqlContent, {
        language: getFormatterLang(conn?.dbType),
        tabWidth: 2,
        keywordCase: 'upper'
      })
      updateTabSql(tab.id, formatted)
      pushToast({ level: 'success', text: 'SQL formatted.' })
    } catch {
      pushToast({ level: 'warn', text: 'Could not format SQL syntax.' })
    }
  }

  return (
    <div className="flex flex-col h-full min-h-[120px] dh-editor">
      {!readOnly && (
        <div className="h-9 shrink-0 flex items-center justify-between px-3 border-b dh-border dh-surface">
          <div className="flex items-center gap-1.5">
            {runtime?.loading ? (
              <button
                onClick={() => void cancelTabQuery(tab.id)}
                className="h-6 px-2.5 text-[11.5px] font-medium rounded-md bg-rose-600 hover:bg-rose-500 text-white inline-flex items-center gap-1.5 cursor-pointer"
                title="Cancel Running Query"
              >
                <Square className="w-2.5 h-2.5 fill-current" /> Stop
              </button>
            ) : (
              <button
                onClick={() => void executeTabQuery(tab.id, getSelectedOrAll())}
                className="h-6 px-2.5 text-[11.5px] font-medium rounded-md bg-emerald-600 hover:bg-emerald-500 text-white inline-flex items-center gap-1.5 cursor-pointer shadow-2xs"
                title="Run selected or all SQL (F5 / Ctrl+Enter)"
              >
                <Play className="w-3 h-3 fill-current" /> Run
              </button>
            )}

            <div className="h-4 w-px mx-1 bg-slate-500/20" />

            <button
              onClick={handleFormat}
              className="h-6 px-2 dh-btn dh-muted text-[11.5px]"
              title="Format SQL"
            >
              <Wand2 className="w-3 h-3" /> Format
            </button>
            <button
              onClick={() => void explainTabQuery(tab.id, getSelectedOrAll())}
              className="h-6 px-2 dh-btn dh-muted text-[11.5px]"
              title="Explain Execution Plan"
            >
              <FileSearch className="w-3 h-3" /> Explain
            </button>
            <button
              onClick={async () => {
                const issues = await window.api.query.lint(getSelectedOrAll(), conn?.dbType ?? 'sqlite')
                if (issues.length === 0) {
                  pushToast({ level: 'success', text: 'SQL Lint: No issues detected.' })
                } else {
                  pushToast({
                    level: 'warn',
                    text: `SQL Lint (${issues.length}): ${issues[0].message}`
                  })
                }
              }}
              className="h-6 px-2 dh-btn dh-muted text-[11.5px]"
              title="SQL Static Linter (F034)"
            >
              <ShieldCheck className="w-3 h-3" /> Lint
            </button>
            <button
              onClick={async () => {
                const file = await window.api.files.openSql()
                if (file) {
                  updateTabSql(tab.id, file.content)
                  pushToast({ level: 'success', text: `Loaded ${file.filePath}` })
                }
              }}
              className="h-6 px-2 dh-btn dh-muted text-[11.5px]"
              title="Open Local .sql File (F037)"
            >
              <FolderOpen className="w-3 h-3" />
            </button>
            <button
              onClick={async () => {
                const saved = await window.api.files.saveSql(tab.sqlContent, tab.filePath)
                if (saved) pushToast({ level: 'success', text: `Saved to ${saved}` })
              }}
              className="h-6 px-2 dh-btn dh-muted text-[11.5px]"
              title="Save .sql File (F037)"
            >
              <Save className="w-3 h-3" />
            </button>
            <button
              onClick={async () => {
                await window.api.files.saveSnapshot(tab.id, tab.title, tab.sqlContent)
                pushToast({ level: 'success', text: 'Saved local SQL snapshot.' })
              }}
              className="h-6 px-2 dh-btn dh-muted text-[11.5px]"
              title="Save Local Snapshot (F038)"
            >
              <History className="w-3 h-3" />
            </button>
            {conn && (
              <>
                <div className="h-4 w-px mx-1 bg-slate-500/20" />
                <button
                  onClick={async () => {
                    await window.api.query.txAction(conn.id, 'begin')
                    pushToast({ level: 'info', text: 'Transaction started (BEGIN).' })
                  }}
                  className="h-6 px-1.5 dh-btn dh-muted text-[11px]"
                  title="Begin Manual Transaction (F050)"
                >
                  BEGIN
                </button>
                <button
                  onClick={async () => {
                    await window.api.query.txAction(conn.id, 'commit')
                    pushToast({ level: 'success', text: 'Transaction committed.' })
                  }}
                  className="h-6 px-1.5 dh-btn text-emerald-400 text-[11px]"
                  title="Commit Transaction (F050)"
                >
                  COMMIT
                </button>
                <button
                  onClick={async () => {
                    await window.api.query.txAction(conn.id, 'rollback')
                    pushToast({ level: 'warn', text: 'Transaction rolled back.' })
                  }}
                  className="h-6 px-1.5 dh-btn text-rose-400 text-[11px]"
                  title="Rollback Transaction (F050)"
                >
                  ROLLBACK
                </button>
              </>
            )}
          </div>

          <div className="flex items-center gap-2">
            {conn && (
              <span className="text-[10.5px] uppercase font-mono dh-subtle">
                {conn.dbType}
                {tab.databaseName ? ` · ${tab.databaseName}` : ''}
              </span>
            )}
            <button
              onClick={() => {
                if (!tab.connectionId) {
                  pushToast({ level: 'warn', text: 'Connect to a database before exporting.' })
                  return
                }
                openExportModal({
                  connectionId: tab.connectionId,
                  sql: getSelectedOrAll(),
                  database: tab.databaseName,
                  schema: tab.schemaName,
                  defaultName: tab.title.replace(/\.sql$/i, '')
                })
              }}
              className="h-6 px-2 dh-btn dh-muted text-[11.5px]"
              title="Stream Export Result"
            >
              <Download className="w-3 h-3" /> Export
            </button>
          </div>
        </div>
      )}
      <div ref={containerRef} className="flex-1 overflow-hidden" />
    </div>
  )
}
