import React, { useEffect, useRef } from 'react'
import { EditorState, Compartment } from '@codemirror/state'
import { EditorView, keymap, lineNumbers, highlightActiveLineGutter, highlightActiveLine } from '@codemirror/view'
import { defaultKeymap, history, historyKeymap, indentWithTab } from '@codemirror/commands'
import { searchKeymap, highlightSelectionMatches } from '@codemirror/search'
import { autocompletion, completionKeymap } from '@codemirror/autocomplete'
import { sql as sqlLang, MySQL, PostgreSQL, SQLite } from '@codemirror/lang-sql'
import { oneDark } from '@codemirror/theme-one-dark'
import { format as formatSql } from 'sql-formatter'
import { Play, Wand2, Download, FileSearch } from 'lucide-react'
import type { DbType, TabRecord } from '@shared/types'
import { useWorkbenchStore } from '../../stores/workbench'

interface Props {
  tab: TabRecord
  readOnly?: boolean
}

function getDialect(dbType?: DbType) {
  if (dbType === 'mysql') return MySQL
  if (dbType === 'postgres') return PostgreSQL
  return SQLite
}

function getFormatterLang(dbType?: DbType): 'sql' | 'mysql' | 'postgresql' | 'sqlite' {
  if (dbType === 'mysql') return 'mysql'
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
    updateTabSql,
    executeTabQuery,
    explainTabQuery,
    openExportModal
  } = useWorkbenchStore()

  const conn = connections.find((c) => c.id === tab.connectionId)
  const isDark = settings.theme === 'dark'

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
        themeCompRef.current.of(isDark ? oneDark : []),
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

    // Load autocomplete schema lazily from MetadataCache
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

  // Sync theme changes
  useEffect(() => {
    if (!viewRef.current) return
    viewRef.current.dispatch({
      effects: themeCompRef.current.reconfigure(isDark ? oneDark : [])
    })
  }, [isDark])

  // Sync external SQL updates (e.g. snippet insert)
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
    } catch {
      // ignore unparseable SQL gracefully
    }
  }

  return (
    <div className="flex flex-col h-full min-h-[120px] bg-white dark:bg-slate-950">
      {!readOnly && (
        <div className="h-8 shrink-0 flex items-center justify-between px-2 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/70">
          <div className="flex items-center gap-1">
            <button
              onClick={() => void executeTabQuery(tab.id, getSelectedOrAll())}
              className="h-6 px-2 text-[11px] font-medium rounded bg-emerald-600/15 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-600/25 inline-flex items-center gap-1 cursor-pointer"
              title="Run selected or all SQL (F5 / Ctrl+Enter)"
            >
              <Play className="w-3 h-3 fill-current" /> Run
            </button>
            <button
              onClick={handleFormat}
              className="h-6 px-2 text-[11px] rounded hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 inline-flex items-center gap-1 cursor-pointer"
              title="Format SQL"
            >
              <Wand2 className="w-3 h-3" /> Format
            </button>
            <button
              onClick={() => void explainTabQuery(tab.id, getSelectedOrAll())}
              className="h-6 px-2 text-[11px] rounded hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 inline-flex items-center gap-1 cursor-pointer"
              title="Explain Plan"
            >
              <FileSearch className="w-3 h-3" /> Explain
            </button>
          </div>
          <button
            onClick={() =>
              tab.connectionId &&
              openExportModal({
                connectionId: tab.connectionId,
                sql: getSelectedOrAll(),
                database: tab.databaseName,
                schema: tab.schemaName,
                defaultName: tab.title.replace(/\.sql$/i, '')
              })
            }
            disabled={!tab.connectionId}
            className="h-6 px-2 text-[11px] rounded hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 inline-flex items-center gap-1 disabled:opacity-40 cursor-pointer"
            title="Stream Export Result"
          >
            <Download className="w-3 h-3" /> Export
          </button>
        </div>
      )}
      <div ref={containerRef} className="flex-1 overflow-hidden" />
    </div>
  )
}
