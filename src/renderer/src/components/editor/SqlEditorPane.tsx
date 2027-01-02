import React, { useEffect, useRef, useState } from 'react'
import { EditorState, Compartment } from '@codemirror/state'
import {
  EditorView,
  keymap,
  lineNumbers,
  highlightActiveLineGutter,
  highlightActiveLine,
  hoverTooltip
} from '@codemirror/view'
import { defaultKeymap, history, historyKeymap, indentWithTab } from '@codemirror/commands'
import { searchKeymap, highlightSelectionMatches } from '@codemirror/search'
import { autocompletion, closeBrackets, closeBracketsKeymap, completionKeymap, type CompletionContext, type CompletionResult } from '@codemirror/autocomplete'
import { sql as sqlLang, MySQL, PostgreSQL, SQLite, MSSQL, PLSQL, StandardSQL } from '@codemirror/lang-sql'
import { bracketMatching, codeFolding, defaultHighlightStyle, foldGutter, foldKeymap, syntaxHighlighting } from '@codemirror/language'
import { oneDarkHighlightStyle } from '@codemirror/theme-one-dark'
import { format as formatSql } from 'sql-formatter'
import { getEngineSpec } from '@shared/db-registry'
import {
  Play,
  Square,
  Wand2,
  Download,
  FileSearch,
  ShieldCheck,
  FolderOpen,
  Save,
  History,
  Sparkles,
  ListFilter
} from 'lucide-react'
import type { AutocompleteSchema, DbType, SqlLintIssue, TabRecord, TabSnapshot } from '@shared/types'
import { useWorkbenchStore } from '../../stores/workbench'
import { convertLinesToInClause, expandSelectStar } from '../../lib/sql-refactor'

interface Props {
  tab: TabRecord
  readOnly?: boolean
}

const obsidianEditorTheme = EditorView.theme(
  {
    '&': { backgroundColor: 'var(--dh-bg-editor)', color: 'var(--dh-text)' },
    '.cm-content': { caretColor: '#60a5fa' },
    '&.cm-focused .cm-cursor': { borderLeftColor: '#60a5fa' },
    '&.cm-focused .cm-selectionBackground, .cm-selectionBackground, .cm-content ::selection': {
      backgroundColor: 'rgba(59, 130, 246, 0.25)'
    }
  },
  { dark: true }
)

const lightEditorTheme = EditorView.theme(
  {
    '&': { backgroundColor: 'var(--dh-bg-editor)', color: 'var(--dh-text)' },
    '.cm-content': { caretColor: '#2563eb' },
    '&.cm-focused .cm-selectionBackground, .cm-selectionBackground, .cm-content ::selection': {
      backgroundColor: 'rgba(37, 99, 235, 0.16)'
    }
  },
  { dark: false }
)

function getDialect(dbType?: DbType) {
  if (!dbType) return StandardSQL
  if (dbType === 'mssql') return MSSQL
  if (dbType === 'oracle' || dbType === 'dameng') return PLSQL
  const family = getEngineSpec(dbType).protocolFamily
  if (family === 'mysql' || family === 'clickhouse') return MySQL
  if (family === 'postgres') return PostgreSQL
  if (family === 'sqlite' || family === 'duckdb') return SQLite
  return StandardSQL
}

function getFormatterLang(dbType?: DbType): 'sql' | 'mysql' | 'postgresql' | 'sqlite' | 'tsql' | 'plsql' {
  if (!dbType) return 'sql'
  if (dbType === 'mssql') return 'tsql'
  if (dbType === 'oracle' || dbType === 'dameng') return 'plsql'
  const family = getEngineSpec(dbType).protocolFamily
  if (family === 'mysql' || family === 'clickhouse') return 'mysql'
  if (family === 'postgres') return 'postgresql'
  if (family === 'sqlite' || family === 'duckdb') return 'sqlite'
  return 'sql'
}

const SQL_FUNCTION_COMPLETIONS = [
  { label: 'COUNT(*)', type: 'function', detail: 'Aggregate row count' },
  { label: 'SUM()', type: 'function', apply: 'SUM()', detail: 'Aggregate sum' },
  { label: 'AVG()', type: 'function', apply: 'AVG()', detail: 'Aggregate average' },
  { label: 'COALESCE()', type: 'function', detail: 'First non-null value' },
  { label: 'ROW_NUMBER() OVER ()', type: 'function', detail: 'Window row number' },
  { label: 'RANK() OVER ()', type: 'function', detail: 'Window rank' },
  { label: 'DENSE_RANK() OVER ()', type: 'function', detail: 'Window dense rank' },
  { label: 'LAG() OVER ()', type: 'function', detail: 'Previous row value' },
  { label: 'LEAD() OVER ()', type: 'function', detail: 'Next row value' },
  { label: 'DATE_TRUNC()', type: 'function', detail: 'Truncate timestamp' },
  { label: 'GROUP_CONCAT()', type: 'function', detail: 'Concatenate group values' },
  { label: 'STRING_AGG()', type: 'function', detail: 'PG string aggregation' },
  { label: 'JSON_EXTRACT()', type: 'function', detail: 'Extract JSON path' },
  { label: 'CASE WHEN  THEN  ELSE  END', type: 'keyword', detail: 'Conditional expression' },
  { label: 'WITH cte AS (\n  SELECT *\n)\nSELECT * FROM cte;', type: 'keyword', detail: 'CTE template' }
]

const REDIS_COMMAND_COMPLETIONS = [
  'GET', 'SET', 'SETEX', 'DEL', 'EXISTS', 'EXPIRE', 'TTL', 'PTTL', 'TYPE',
  'SCAN', 'KEYS', 'HGET', 'HSET', 'HGETALL', 'HDEL', 'LPUSH', 'RPUSH', 'LRANGE',
  'SADD', 'SMEMBERS', 'ZADD', 'ZRANGE', 'INCR', 'DECR', 'MGET', 'MSET',
  'INFO', 'DBSIZE', 'CLIENT LIST', 'CONFIG GET', 'SLOWLOG GET 10'
].map((cmd) => ({ label: cmd, type: 'keyword', detail: 'Redis Command' }))

const CLICKHOUSE_COMPLETIONS = [
  { label: 'toStartOfHour()', type: 'function', detail: 'ClickHouse time bucket' },
  { label: 'toStartOfDay()', type: 'function', detail: 'ClickHouse day bucket' },
  { label: 'uniqExact()', type: 'function', detail: 'Exact distinct count' },
  { label: 'argMax()', type: 'function', detail: 'Value at max key' },
  { label: 'quantile(0.95)()', type: 'function', detail: 'P95 quantile' },
  { label: 'FORMAT JSON', type: 'keyword', detail: 'ClickHouse JSON output' },
  { label: 'FINAL', type: 'keyword', detail: 'ReplacingMergeTree deduplicate' }
]

/** Parse `FROM table [AS] alias` and `JOIN table [AS] alias` pairs for `alias.` column autocomplete */
function extractTableAliases(doc: string): Map<string, string> {
  const map = new Map<string, string>()
  const re = /\b(?:FROM|JOIN)\s+(?:[`"\w]+\.)?[`"]?([a-zA-Z_][a-zA-Z0-9_]*)[`"]?(?:\s+(?:AS\s+)?([a-zA-Z_][a-zA-Z0-9_]*))?/gi
  const reserved = new Set(['WHERE', 'ON', 'SET', 'GROUP', 'ORDER', 'LIMIT', 'INNER', 'LEFT', 'RIGHT', 'FULL', 'CROSS', 'JOIN', 'UNION', 'HAVING', 'VALUES'])
  let m: RegExpExecArray | null
  while ((m = re.exec(doc)) !== null) {
    const table = m[1]
    const alias = m[2]
    if (alias && !reserved.has(alias.toUpperCase())) {
      map.set(alias.toLowerCase(), table)
    }
    map.set(table.toLowerCase(), table)
  }
  return map
}

/** O034: Extract the single SQL statement enclosing the cursor offset */
function extractStatementAtCursor(doc: string, pos: number): string {
  let start = 0
  let end = doc.length
  let inSingle = false
  let inDouble = false
  for (let i = 0; i < doc.length; i++) {
    const ch = doc[i]
    if (ch === "'" && !inDouble) inSingle = !inSingle
    else if (ch === '"' && !inSingle) inDouble = !inDouble
    else if (ch === ';' && !inSingle && !inDouble) {
      if (i < pos) start = i + 1
      else {
        end = i + 1
        break
      }
    }
  }
  const slice = doc.slice(start, end).trim()
  return slice || doc.trim()
}

export const SqlEditorPane: React.FC<Props> = ({ tab, readOnly = false }) => {
  const containerRef = useRef<HTMLDivElement | null>(null)
  const viewRef = useRef<EditorView | null>(null)
  const themeCompRef = useRef(new Compartment())
  const fontCompRef = useRef(new Compartment())
  const sqlCompRef = useRef(new Compartment())
  const schemaRef = useRef<AutocompleteSchema>({ databases: [], tables: {}, foreignKeys: [] })

  const {
    connections,
    settings,
    tabRuntime,
    updateTabSql,
    markTabFileSaved,
    executeTabQuery,
    cancelTabQuery,
    explainTabQuery,
    openExportModal,
    setTxActive,
    pushToast
  } = useWorkbenchStore()

  const conn = connections.find((c) => c.id === tab.connectionId)
  const runtime = tabRuntime[tab.id]
  const isDark =
    settings.theme === 'dark' || settings.theme === 'nord' || settings.theme === 'tokyo-night'

  // O032: Live debounced SQL Lint issues
  const [lintIssues, setLintIssues] = useState<SqlLintIssue[]>([])
  const [showLintPopover, setShowLintPopover] = useState(false)

  // O036: Snapshot history dropdown
  const [snapshots, setSnapshots] = useState<TabSnapshot[]>([])
  const [showSnapshots, setShowSnapshots] = useState(false)

  const getSelectedOrAll = (): string => {
    const view = viewRef.current
    if (!view) return tab.sqlContent
    const sel = view.state.selection.main
    if (sel.from !== sel.to) {
      return view.state.sliceDoc(sel.from, sel.to)
    }
    return view.state.doc.toString()
  }

  const getCurrentStatement = (): string => {
    const view = viewRef.current
    if (!view) return tab.sqlContent
    const sel = view.state.selection.main
    if (sel.from !== sel.to) return view.state.sliceDoc(sel.from, sel.to)
    return extractStatementAtCursor(view.state.doc.toString(), sel.head)
  }

  const handleSaveFile = async (): Promise<void> => {
    const saved = await window.api.files.saveSql(tab.sqlContent, tab.filePath)
    if (saved) {
      markTabFileSaved(tab.id, saved)
      pushToast({ level: 'success', text: `Saved to ${saved}` })
    }
  }

  // O037 + O007: Dynamic font theme helper
  const makeFontTheme = () => {
    const effectiveSize = (settings.fontSize || 13) + (settings.presentationMode ? 3 : 0)
    return EditorView.theme({
      '&': { fontSize: `${effectiveSize}px` },
      '.cm-content, .cm-gutters': {
        fontFamily: settings.fontFamily || 'JetBrains Mono, Consolas, monospace'
      }
    })
  }

  useEffect(() => {
    if (!containerRef.current) return

    // O040: Foreign-key JOIN ON autocomplete source
    const fkJoinCompletion = (context: CompletionContext): CompletionResult | null => {
      const lineBefore = context.state.sliceDoc(Math.max(0, context.pos - 120), context.pos)
      const joinMatch = lineBefore.match(/\bJOIN\s+["`]?([a-zA-Z0-9_]+)["`]?\s+ON\s*([a-zA-Z0-9_.]*)$/i)
      if (!joinMatch) return null
      const targetTable = joinMatch[1].toLowerCase()
      const fks = schemaRef.current.foreignKeys ?? []
      const options = fks
        .filter((f) => f.table.toLowerCase() === targetTable || f.refTable.toLowerCase() === targetTable)
        .map((f) => ({
          label: `${f.table}.${f.column} = ${f.refTable}.${f.refColumn}`,
          type: 'keyword',
          detail: 'FK Join'
        }))
      if (options.length === 0) return null
      return { from: context.pos - joinMatch[2].length, options }
    }

    // O039: Table hover column peek tooltip
    const tableHoverExtension = hoverTooltip((view, pos) => {
      const line = view.state.doc.lineAt(pos)
      const offset = pos - line.from
      const text = line.text
      let s = offset
      let e = offset
      while (s > 0 && /[a-zA-Z0-9_]/.test(text[s - 1])) s--
      while (e < text.length && /[a-zA-Z0-9_]/.test(text[e])) e++
      const word = text.slice(s, e)
      if (!word) return null
      const matchedKey = Object.keys(schemaRef.current.tables).find(
        (t) => t.toLowerCase() === word.toLowerCase()
      )
      if (!matchedKey) return null
      const cols = schemaRef.current.tables[matchedKey]
      if (!cols || cols.length === 0) return null
      return {
        pos: line.from + s,
        end: line.from + e,
        above: true,
        create() {
          const dom = document.createElement('div')
          dom.style.cssText =
            'padding:6px 10px;border-radius:8px;background:#0f172a;color:#e2e8f0;border:1px solid #334155;font-size:11px;max-width:300px;box-shadow:0 8px 24px rgba(0,0,0,0.4);'
          dom.innerHTML = `<div style="font-weight:600;color:#38bdf8;margin-bottom:3px;">Table: ${matchedKey} (${cols.length} cols)</div><div style="font-family:monospace;color:#cbd5e1;white-space:pre-wrap;">${cols.slice(0, 16).join(', ')}${cols.length > 16 ? ', ...' : ''}</div>`
          return { dom }
        }
      }
    })

    // Alias-aware column completion: `SELECT u.` -> columns of `users`
    const aliasColumnCompletion = (context: CompletionContext): CompletionResult | null => {
      const before = context.matchBefore(/[a-zA-Z_][a-zA-Z0-9_]*\.[a-zA-Z0-9_]*$/)
      if (!before) return null
      const dotIdx = before.text.indexOf('.')
      const prefix = before.text.slice(0, dotIdx).toLowerCase()
      const aliases = extractTableAliases(context.state.doc.toString())
      const resolvedTable = aliases.get(prefix)
      if (!resolvedTable) return null
      const matchedKey = Object.keys(schemaRef.current.tables).find(
        (t) => t.toLowerCase() === resolvedTable.toLowerCase()
      )
      if (!matchedKey) return null
      const cols = schemaRef.current.tables[matchedKey] ?? []
      if (cols.length === 0) return null
      return {
        from: before.from + dotIdx + 1,
        options: cols.map((col) => ({
          label: col,
          type: 'property',
          detail: `${matchedKey}`,
          boost: 5
        }))
      }
    }

    // Dialect functions, snippets & Redis/ClickHouse commands
    const dialectHelperCompletion = (context: CompletionContext): CompletionResult | null => {
      const word = context.matchBefore(/[a-zA-Z_][a-zA-Z0-9_]*$/)
      if (!word && !context.explicit) return null
      const from = word ? word.from : context.pos
      const family = conn?.dbType ? getEngineSpec(conn.dbType).protocolFamily : 'sqlite'
      if (family === 'redis') {
        return { from, options: REDIS_COMMAND_COMPLETIONS }
      }
      const baseOpts =
        family === 'clickhouse'
          ? [...SQL_FUNCTION_COMPLETIONS, ...CLICKHOUSE_COMPLETIONS]
          : SQL_FUNCTION_COMPLETIONS
      // Also surface live table & column names at high priority when schema is loaded
      const tableOpts = Object.keys(schemaRef.current.tables).map((tbl) => ({
        label: tbl,
        type: 'class',
        detail: `table (${schemaRef.current.tables[tbl]?.length ?? 0} cols)`,
        boost: 4
      }))
      return { from, options: [...tableOpts, ...baseOpts] }
    }

    const state = EditorState.create({
      doc: tab.sqlContent,
      extensions: [
        lineNumbers(),
        foldGutter(),
        codeFolding(),
        bracketMatching(),
        closeBrackets(),
        highlightActiveLineGutter(),
        highlightActiveLine(),
        history(),
        highlightSelectionMatches(),
        // IMPORTANT: Do NOT use `override` here — `override` disables built-in @codemirror/lang-sql keyword/schema completions!
        autocompletion({ activateOnTyping: true, maxRenderedOptions: 40 }),
        EditorState.languageData.of(() => [
          { autocomplete: fkJoinCompletion },
          { autocomplete: aliasColumnCompletion },
          { autocomplete: dialectHelperCompletion }
        ]),
        tableHoverExtension,
        EditorState.readOnly.of(readOnly),
        themeCompRef.current.of([
          isDark ? obsidianEditorTheme : lightEditorTheme,
          syntaxHighlighting(isDark ? oneDarkHighlightStyle : defaultHighlightStyle)
        ]),
        fontCompRef.current.of(makeFontTheme()),
        sqlCompRef.current.of(sqlLang({ dialect: getDialect(conn?.dbType) })),
        keymap.of([
          {
            // O034: Ctrl+Enter executes statement under cursor
            key: 'Mod-Enter',
            run: () => {
              if (!readOnly) void executeTabQuery(tab.id, getCurrentStatement())
              return true
            }
          },
          {
            // O034: F5 executes selection or all statements
            key: 'F5',
            run: () => {
              if (!readOnly) void executeTabQuery(tab.id, getSelectedOrAll())
              return true
            }
          },
          {
            // O035: Ctrl+S saves local .sql file
            key: 'Mod-s',
            run: () => {
              if (!readOnly) void handleSaveFile()
              return true
            }
          },
          indentWithTab,
          ...closeBracketsKeymap,
          ...foldKeymap,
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

    return () => {
      view.destroy()
      viewRef.current = null
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab.id, readOnly])

  // Reactive autocomplete schema + dialect refresh whenever connection/database/schema changes
  useEffect(() => {
    if (!viewRef.current) return
    viewRef.current.dispatch({
      effects: sqlCompRef.current.reconfigure(
        sqlLang({
          dialect: getDialect(conn?.dbType),
          schema: schemaRef.current.tables
        })
      )
    })
    if (!tab.connectionId || !tab.databaseName) return
    let cancelled = false
    void window.api.metadata
      .autocomplete(tab.connectionId, tab.databaseName, tab.schemaName)
      .then((schemaData) => {
        if (cancelled || !viewRef.current) return
        schemaRef.current = schemaData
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
    return () => {
      cancelled = true
    }
  }, [tab.id, tab.connectionId, tab.databaseName, tab.schemaName, conn?.dbType])

  useEffect(() => {
    if (!viewRef.current) return
    viewRef.current.dispatch({
      effects: themeCompRef.current.reconfigure([
        isDark ? obsidianEditorTheme : lightEditorTheme,
        syntaxHighlighting(isDark ? oneDarkHighlightStyle : defaultHighlightStyle)
      ])
    })
  }, [isDark])

  // O037 + O007: Live font size/family update
  useEffect(() => {
    if (!viewRef.current) return
    viewRef.current.dispatch({
      effects: fontCompRef.current.reconfigure(makeFontTheme())
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [settings.fontSize, settings.fontFamily, settings.presentationMode])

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

  // O032: Debounced 500ms live SQL Linter
  useEffect(() => {
    if (readOnly || !tab.sqlContent.trim()) {
      setLintIssues([])
      return
    }
    const timer = setTimeout(() => {
      void window.api.query
        .lint(tab.sqlContent, conn?.dbType ?? 'sqlite')
        .then(setLintIssues)
        .catch(() => undefined)
    }, 500)
    return () => clearTimeout(timer)
  }, [tab.sqlContent, conn?.dbType, readOnly])

  // O038: Auto-scroll to SQL syntax error line number
  useEffect(() => {
    if (!runtime?.error || !viewRef.current) return
    const match = runtime.error.match(/\bline\s+(\d+)/i)
    if (!match) return
    const lineNo = Number(match[1])
    const view = viewRef.current
    if (lineNo >= 1 && lineNo <= view.state.doc.lines) {
      const line = view.state.doc.line(lineNo)
      view.dispatch({
        selection: { anchor: line.from, head: line.to },
        scrollIntoView: true
      })
    }
  }, [runtime?.error])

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

  // O033: Expand SELECT * in-place using metadata cache
  const handleExpandStar = (): void => {
    const m = tab.sqlContent.match(/\bFROM\s+["`]?([a-zA-Z0-9_]+)["`]?/i)
    const tbl = m?.[1]
    const cols = tbl ? schemaRef.current.tables[tbl] : undefined
    if (!cols || cols.length === 0) {
      pushToast({ level: 'warn', text: 'Expand the table in Explorer first so its columns are cached.' })
      return
    }
    const expanded = expandSelectStar(tab.sqlContent, cols)
    updateTabSql(tab.id, expanded)
    pushToast({ level: 'success', text: `Expanded SELECT * to ${cols.length} columns.` })
  }

  // O033: Paste clipboard lines as SQL IN (...) clause
  const handlePasteIn = async (): Promise<void> => {
    try {
      const raw = await navigator.clipboard.readText()
      if (!raw.trim()) return
      const inClause = convertLinesToInClause(raw)
      const view = viewRef.current
      if (view) {
        const sel = view.state.selection.main
        view.dispatch({ changes: { from: sel.from, to: sel.to, insert: inClause } })
      } else {
        updateTabSql(tab.id, `${tab.sqlContent} ${inClause}`)
      }
      pushToast({ level: 'success', text: 'Inserted IN (...) clause from clipboard.' })
    } catch {
      pushToast({ level: 'warn', text: 'Clipboard read unavailable.' })
    }
  }

  const toggleSnapshots = async (): Promise<void> => {
    if (!showSnapshots) {
      const list = await window.api.files.listSnapshots(tab.id).catch(() => [])
      setSnapshots(list)
    }
    setShowSnapshots((v) => !v)
  }

  return (
    <div className="flex flex-col h-full min-h-[120px] dh-editor relative">
      {!readOnly && (
        <div className="h-9 shrink-0 flex items-center justify-between px-3 border-b dh-border dh-surface">
          <div className="flex items-center gap-1 flex-wrap">
            {runtime?.loading ? (
              <button
                onClick={() => void cancelTabQuery(tab.id)}
                className="h-6 px-2.5 text-[11.5px] font-medium rounded-md bg-rose-600 hover:bg-rose-500 text-white inline-flex items-center gap-1.5 cursor-pointer"
                title="Cancel Running Query"
              >
                <Square className="w-2.5 h-2.5 fill-current" /> Stop
              </button>
            ) : (
              <>
                <button
                  onClick={() => void executeTabQuery(tab.id, getCurrentStatement())}
                  className="h-6 px-2.5 text-[11.5px] font-medium rounded-md bg-emerald-600 hover:bg-emerald-500 text-white inline-flex items-center gap-1 cursor-pointer shadow-2xs"
                  title="Run Current Statement under Cursor (Ctrl+Enter)"
                >
                  <Play className="w-3 h-3 fill-current" /> Run
                </button>
                <button
                  onClick={() => void executeTabQuery(tab.id, getSelectedOrAll())}
                  className="h-6 px-2 text-[11px] rounded-md border dh-border dh-muted hover:text-current cursor-pointer"
                  title="Run All / Selected Statements (F5)"
                >
                  All (F5)
                </button>
              </>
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
              onClick={() => void explainTabQuery(tab.id, getCurrentStatement())}
              className="h-6 px-2 dh-btn dh-muted text-[11.5px]"
              title="Explain Execution Plan"
            >
              <FileSearch className="w-3 h-3" /> Explain
            </button>

            {/* O032: Live Lint Diagnostic Badge */}
            <div className="relative">
              <button
                onClick={() => setShowLintPopover((v) => !v)}
                className="h-6 px-2 dh-btn dh-muted text-[11.5px] inline-flex items-center gap-1"
                title="Live SQL Linter Diagnostics (O032)"
              >
                <ShieldCheck className="w-3 h-3" /> Lint
                {lintIssues.length > 0 && (
                  <span className="px-1 rounded-full bg-amber-500/25 text-amber-400 text-[10px] font-bold">
                    {lintIssues.length}
                  </span>
                )}
              </button>
              {showLintPopover && (
                <div className="absolute left-0 top-7 z-50 w-80 max-h-56 overflow-y-auto rounded-lg border dh-border-strong dh-surface shadow-2xl p-2 space-y-1 text-xs">
                  <div className="flex justify-between items-center px-1 pb-1 border-b dh-border text-[11px] font-semibold">
                    <span>SQL Lint Diagnostics ({lintIssues.length})</span>
                    <button onClick={() => setShowLintPopover(false)} className="dh-subtle cursor-pointer">×</button>
                  </div>
                  {lintIssues.length === 0 ? (
                    <div className="p-2 text-emerald-400 text-[11px]">No issues detected.</div>
                  ) : (
                    lintIssues.map((iss, i) => (
                      <div key={i} className="p-1.5 rounded bg-amber-500/10 border border-amber-500/20 text-[11px]">
                        <span className="font-mono text-amber-400">L{iss.line} [{iss.rule}]:</span> {iss.message}
                      </div>
                    ))
                  )}
                </div>
              )}
            </div>

            {/* O033: Expand SELECT * & Paste to IN (...) */}
            <button
              onClick={handleExpandStar}
              className="h-6 px-1.5 dh-btn dh-muted text-[11px]"
              title="Expand SELECT * to explicit columns (O033)"
            >
              <Sparkles className="w-3 h-3" /> *→Cols
            </button>
            <button
              onClick={() => void handlePasteIn()}
              className="h-6 px-1.5 dh-btn dh-muted text-[11px]"
              title="Paste clipboard lines as SQL IN (...) (O033)"
            >
              <ListFilter className="w-3 h-3" /> Paste IN
            </button>

            <button
              onClick={async () => {
                const file = await window.api.files.openSql()
                if (file) {
                  updateTabSql(tab.id, file.content)
                  markTabFileSaved(tab.id, file.filePath)
                  pushToast({ level: 'success', text: `Loaded ${file.filePath}` })
                }
              }}
              className="h-6 px-1.5 dh-btn dh-muted text-[11.5px]"
              title="Open Local .sql File (F037)"
            >
              <FolderOpen className="w-3 h-3" />
            </button>
            <button
              onClick={() => void handleSaveFile()}
              className="h-6 px-1.5 dh-btn dh-muted text-[11.5px]"
              title="Save .sql File (Ctrl+S)"
            >
              <Save className="w-3 h-3" />
            </button>

            {/* O036: Snapshot Save + History Dropdown */}
            <div className="relative flex items-center">
              <button
                onClick={async () => {
                  await window.api.files.saveSnapshot(tab.id, tab.title, tab.sqlContent)
                  pushToast({ level: 'success', text: 'Saved local SQL snapshot.' })
                }}
                className="h-6 px-1.5 dh-btn dh-muted text-[11.5px]"
                title="Save Local Snapshot (F038)"
              >
                <History className="w-3 h-3" />
              </button>
              <button
                onClick={() => void toggleSnapshots()}
                className="h-6 px-1 dh-btn dh-muted text-[10px]"
                title="Browse & Restore Snapshots (O036)"
              >
                ▾
              </button>
              {showSnapshots && (
                <div className="absolute left-0 top-7 z-50 w-72 max-h-60 overflow-y-auto rounded-lg border dh-border-strong dh-surface shadow-2xl p-2 space-y-1 text-xs">
                  <div className="flex justify-between items-center px-1 pb-1 border-b dh-border text-[11px] font-semibold">
                    <span>Snapshots ({snapshots.length})</span>
                    <button onClick={() => setShowSnapshots(false)} className="dh-subtle cursor-pointer">×</button>
                  </div>
                  {snapshots.length === 0 ? (
                    <div className="p-2 dh-subtle text-[11px]">No snapshots saved yet.</div>
                  ) : (
                    snapshots.map((snap) => (
                      <div key={snap.id} className="p-1.5 rounded border dh-border hover:bg-slate-500/10 space-y-1">
                        <div className="flex justify-between text-[10.5px]">
                          <span className="dh-subtle">{new Date(snap.createdAt).toLocaleString()}</span>
                          <button
                            onClick={() => {
                              updateTabSql(tab.id, snap.sqlContent)
                              setShowSnapshots(false)
                              pushToast({ level: 'success', text: 'Restored SQL snapshot.' })
                            }}
                            className="text-blue-400 hover:underline cursor-pointer"
                          >
                            Restore
                          </button>
                        </div>
                        <div className="font-mono text-[10.5px] truncate dh-muted">{snap.sqlContent}</div>
                      </div>
                    ))
                  )}
                </div>
              )}
            </div>

            {conn && (
              <>
                <div className="h-4 w-px mx-1 bg-slate-500/20" />
                <button
                  onClick={async () => {
                    const st = await window.api.query.txAction(conn.id, 'begin')
                    setTxActive(conn.id, st.active)
                    pushToast({ level: 'info', text: 'Transaction started (BEGIN).' })
                  }}
                  className="h-6 px-1.5 dh-btn dh-muted text-[11px]"
                  title="Begin Manual Transaction (F050)"
                >
                  BEGIN
                </button>
                <button
                  onClick={async () => {
                    const st = await window.api.query.txAction(conn.id, 'commit')
                    setTxActive(conn.id, st.active)
                    pushToast({ level: 'success', text: 'Transaction committed.' })
                  }}
                  className="h-6 px-1.5 dh-btn text-emerald-400 text-[11px]"
                  title="Commit Transaction (F050)"
                >
                  COMMIT
                </button>
                <button
                  onClick={async () => {
                    const st = await window.api.query.txAction(conn.id, 'rollback')
                    setTxActive(conn.id, st.active)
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

          <div className="flex items-center gap-2 shrink-0">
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
