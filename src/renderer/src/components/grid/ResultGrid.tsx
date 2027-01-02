import React, { useEffect, useMemo, useRef, useState } from 'react'
import {
  useReactTable,
  getCoreRowModel,
  getSortedRowModel,
  flexRender,
  type ColumnDef,
  type SortingState
} from '@tanstack/react-table'
import { useVirtualizer } from '@tanstack/react-virtual'
import {
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  Plus,
  Trash2,
  Eye,
  RotateCcw,
  RefreshCw,
  ArrowUpDown,
  Lock,
  Loader2,
  Terminal,
  Database,
  PanelRightOpen,
  ArrowLeftRight,
  GitCompare,
  Pin,
  Replace,
  X,
  CopyPlus
} from 'lucide-react'
import type { CellMutation, QueryResult, SqlValue, TabRecord } from '@shared/types'
import { useWorkbenchStore } from '../../stores/workbench'
import { cn, formatCsvFromRows } from '../../lib/utils'
import { computeSelectionStats, maskCellValue, formatRowsForClipboard } from '../../lib/data-helpers'
import { decodeTimestampOrSnowflake, formatCellUnit } from '../../lib/sql-refactor'
import { exportRowsToLatex, exportRowsToJira } from '../../lib/v4-engines'
import { buildDatasetFromRows } from '../canvas/canvas-themes'

interface Props {
  tab: TabRecord
}

const EMPTY_ROWS: Record<string, SqlValue>[] = []
const EMPTY_EDITS: Record<string, Record<string, SqlValue>> = {}
const EMPTY_KEYS: string[] = []

type UnitFmt = 'raw' | 'bytes' | 'currency_cents' | 'duration_ms'

/**
 * Upgraded ResultGrid covering O041–O050 + O084:
 * - O041: Transpose View toggle
 * - O042: Right-side Record Inspector drawer with JSON formatter
 * - O043: Multi-cell selection + live bottom Selection Stats bar
 * - O044: Unified 8-format Copy dropdown (CSV/MD/SQL/WHERE IN/JSON/YAML/LaTeX/Jira)
 * - O045: Column header context menu (Pin Left / Hide / Unit Formatter)
 * - O046: Duplicate Row action (auto-clears auto-inc PK)
 * - O047: Temporary 15s unmask eye toggle on masked cells with audit log
 * - O048: Multi-result Pin & 2-way Grid Diff
 * - O049: Editable table Find & Replace / Batch Set NULL
 * - O050: Always-on Find in Grid on both Table & SQL tabs with match counter
 * - O084: AI Diagnose & Fix pre-fills SQL + error message
 */
export const ResultGrid: React.FC<Props> = ({ tab }) => {
  const {
    connections,
    settings,
    tabRuntime,
    updateTabRuntime,
    fetchTabPage,
    openExportModal,
    openCanvasTab,
    openAiWithContext,
    addMessage,
    pushToast,
    setModal
  } = useWorkbenchStore()

  const runtime = tabRuntime[tab.id]
  const result = runtime?.result
  const schema = runtime?.tableSchema
  const conn = connections.find((c) => c.id === tab.connectionId)
  const isTableTab = tab.tabType === 'table'
  const pkCols = schema?.primaryKeyColumns ?? []
  const autoIncCols = useMemo(
    () => new Set((schema?.columns ?? []).filter((c) => c.isAutoIncrement).map((c) => c.name)),
    [schema]
  )
  const canEdit = isTableTab && !conn?.readOnly && pkCols.length > 0

  const [sorting, setSorting] = useState<SortingState>([])
  const [editingCell, setEditingCell] = useState<{ rowKey: string; col: string } | null>(null)
  const [editValue, setEditValue] = useState<string>('')
  const [previewSql, setPreviewSql] = useState<string[] | null>(null)
  const [committing, setCommitting] = useState(false)
  const [filterInput, setFilterInput] = useState(runtime?.filterClause ?? '')
  const [gridSearch, setGridSearch] = useState('')

  // O041: Transpose View
  const [transposed, setTransposed] = useState(false)

  // O042: Record Inspector Drawer
  const [inspectedRowIdx, setInspectedRowIdx] = useState<number | null>(null)

  // O043: Multi-cell selection for live stats
  const [selectedCells, setSelectedCells] = useState<Record<string, SqlValue>>({})

  // O044: Unified Copy menu
  const [copyMenuOpen, setCopyMenuOpen] = useState(false)

  // O045: Column header menu (Pin / Hide / Unit Format)
  const [pinnedCols, setPinnedCols] = useState<string[]>([])
  const [hiddenCols, setHiddenCols] = useState<string[]>([])
  const [colUnitFmt, setColUnitFmt] = useState<Record<string, UnitFmt>>({})
  const [colMenu, setColMenu] = useState<{ col: string; x: number; y: number } | null>(null)

  // O047: Temporarily unmasked cells (15s auto-remask)
  const [unmaskedCells, setUnmaskedCells] = useState<Record<string, boolean>>({})

  // O048: Pinned result set & Diff mode
  const [pinnedResult, setPinnedResult] = useState<QueryResult | null>(null)
  const [diffMode, setDiffMode] = useState(false)

  // O049: Batch Find & Replace modal
  const [replaceOpen, setReplaceOpen] = useState(false)
  const [replaceCol, setReplaceCol] = useState('')
  const [replaceFind, setReplaceFind] = useState('')
  const [replaceWith, setReplaceWith] = useState('')
  const [replaceSetNull, setReplaceSetNull] = useState(false)

  const parentRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    setFilterInput(runtime?.filterClause ?? '')
  }, [runtime?.filterClause])

  useEffect(() => {
    const close = (): void => {
      setColMenu(null)
      setCopyMenuOpen(false)
    }
    window.addEventListener('click', close)
    return () => window.removeEventListener('click', close)
  }, [])

  const dirtyEdits = runtime?.dirtyEdits ?? EMPTY_EDITS
  const deletedRowKeys = runtime?.deletedRowKeys ?? EMPTY_KEYS
  const newRows = runtime?.newRows ?? EMPTY_ROWS
  const hasDirtyChanges =
    Object.keys(dirtyEdits).length > 0 || deletedRowKeys.length > 0 || newRows.length > 0

  const displayRows = useMemo(() => {
    const base = result?.rows ?? EMPTY_ROWS
    if (newRows.length === 0) return base
    return [...base, ...newRows]
  }, [result?.rows, newRows])

  // O045: Ordered visible columns (pinned first, excluding hidden)
  const orderedResultCols = useMemo(() => {
    const cols = (result?.columns ?? []).filter((c) => !hiddenCols.includes(c.name))
    const pinned = cols.filter((c) => pinnedCols.includes(c.name))
    const rest = cols.filter((c) => !pinnedCols.includes(c.name))
    return [...pinned, ...rest]
  }, [result?.columns, pinnedCols, hiddenCols])

  // O050: Grid search match count
  const gridMatchCount = useMemo(() => {
    const q = gridSearch.trim().toLowerCase()
    if (!q || !result) return 0
    let count = 0
    for (const r of displayRows) {
      for (const c of orderedResultCols) {
        const v = r[c.name]
        if (v !== null && v !== undefined && String(v).toLowerCase().includes(q)) count++
      }
    }
    return count
  }, [gridSearch, displayRows, orderedResultCols, result])

  // O043: Live selection stats
  const selectionStats = useMemo(() => {
    const vals = Object.values(selectedCells)
    if (vals.length === 0) return null
    return computeSelectionStats(vals)
  }, [selectedCells])

  const revealMaskedCell = (cellKey: string, colName: string): void => {
    setUnmaskedCells((m) => ({ ...m, [cellKey]: true }))
    if (tab.connectionId) {
      void window.api.security
        .recordAudit({
          connectionId: tab.connectionId,
          connectionName: conn?.name ?? 'Unknown',
          action: 'grid.unmask_cell',
          detail: `Temporarily revealed masked cell in column "${colName}" (${tab.tableName || tab.title}) for 15s`,
          status: 'ok',
          durationMs: 0
        })
        .catch(() => undefined)
    }
    setTimeout(() => {
      setUnmaskedCells((m) => {
        const next = { ...m }
        delete next[cellKey]
        return next
      })
    }, 15000)
  }

  // O046: Duplicate row into newRows clearing auto-increment PK
  const duplicateRow = (rowIndex: number): void => {
    const src = displayRows[rowIndex]
    if (!src) return
    const copy: Record<string, SqlValue> = {}
    for (const c of result?.columns ?? []) {
      copy[c.name] = autoIncCols.has(c.name) ? null : (src[c.name] ?? null)
    }
    updateTabRuntime(tab.id, { newRows: [...newRows, copy] })
    pushToast({ level: 'info', text: 'Duplicated row into pending inserts (auto-inc PK cleared).' })
  }

  const columns = useMemo<ColumnDef<Record<string, SqlValue>>[]>(() => {
    return [
      {
        id: '__row_num',
        header: '#',
        size: 74,
        enableSorting: false,
        cell: ({ row }) => {
          const isNew = row.index >= (result?.rows.length ?? 0)
          const rowKey = String(row.index)
          const isDeleted = deletedRowKeys.includes(rowKey)
          return (
            <div className="flex items-center justify-between gap-1 dh-subtle font-mono text-[11px]">
              <span className={cn(isDeleted && 'line-through text-rose-500')}>
                {isNew ? '+' : row.index + 1}
              </span>
              <div className="flex items-center gap-0.5 opacity-0 group-hover/row:opacity-100">
                <button
                  onClick={() => setInspectedRowIdx(row.index)}
                  className="hover:text-blue-400 cursor-pointer"
                  title="Open Record Inspector (O042)"
                >
                  <PanelRightOpen className="w-3 h-3" />
                </button>
                {canEdit && !isNew && (
                  <>
                    <button
                      onClick={() => duplicateRow(row.index)}
                      className="hover:text-emerald-400 cursor-pointer"
                      title="Duplicate Row (O046)"
                    >
                      <CopyPlus className="w-3 h-3" />
                    </button>
                    <button
                      onClick={() => {
                        const next = isDeleted
                          ? deletedRowKeys.filter((k) => k !== rowKey)
                          : [...deletedRowKeys, rowKey]
                        updateTabRuntime(tab.id, { deletedRowKeys: next })
                      }}
                      className={cn(
                        'hover:text-rose-500 cursor-pointer',
                        isDeleted && 'text-rose-500'
                      )}
                      title={isDeleted ? 'Undo delete' : 'Mark row for deletion'}
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </>
                )}
              </div>
            </div>
          )
        }
      },
      ...orderedResultCols.map<ColumnDef<Record<string, SqlValue>>>((c) => ({
        id: c.name,
        accessorKey: c.name,
        header: () => (
          <div
            className="flex items-center gap-1 truncate w-full"
            onContextMenu={(e) => {
              e.preventDefault()
              e.stopPropagation()
              setColMenu({ col: c.name, x: e.clientX, y: e.clientY })
            }}
            title="Right-click for Pin / Hide / Unit Format (O045)"
          >
            {pinnedCols.includes(c.name) && <Pin className="w-2.5 h-2.5 text-amber-400 shrink-0" />}
            {c.isPrimaryKey && <span className="text-[10px] text-amber-400 font-bold">PK</span>}
            <span className="truncate">{c.name}</span>
          </div>
        ),
        size: 160,
        cell: ({ row, getValue }) => {
          const rowKey = String(row.index)
          const cellKey = `${rowKey}::${c.name}`
          const isNew = row.index >= (result?.rows.length ?? 0)
          const dirtyVal = dirtyEdits[rowKey]?.[c.name]
          const isDirty = dirtyVal !== undefined
          const rawVal = isDirty ? dirtyVal : (getValue() as SqlValue)
          const isEditing = editingCell?.rowKey === rowKey && editingCell?.col === c.name

          if (isEditing) {
            return (
              <input
                autoFocus
                value={editValue}
                onChange={(e) => setEditValue(e.target.value)}
                onBlur={() => commitCellDraft(row.index, c.name, editValue, isNew)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') commitCellDraft(row.index, c.name, editValue, isNew)
                  if (e.key === 'Escape') setEditingCell(null)
                }}
                className="w-full h-full px-1.5 bg-blue-500/15 outline outline-1 outline-blue-500 text-xs font-mono"
              />
            )
          }

          const rules = settings.maskingRules ?? []
          const maskedVal = rawVal === null ? null : maskCellValue(c.name, rawVal, rules)
          const isMasked =
            rawVal !== null &&
            maskedVal !== null &&
            maskedVal !== String(rawVal) &&
            !unmaskedCells[cellKey]

          const unitFmt = colUnitFmt[c.name] ?? 'raw'
          let displayedText =
            rawVal === null
              ? 'NULL'
              : isMasked
                ? maskedVal
                : unitFmt !== 'raw'
                  ? formatCellUnit(rawVal, unitFmt)
                  : String(rawVal)

          const decodedTs = decodeTimestampOrSnowflake(rawVal)
          const isColorHex = /^#[0-9a-fA-F]{6}$/.test(displayedText)
          const isMatch =
            gridSearch.trim().length > 0 &&
            displayedText.toLowerCase().includes(gridSearch.trim().toLowerCase())
          const isSelected = cellKey in selectedCells

          // O048: Grid Diff cell highlight against pinnedResult
          const pinnedVal = diffMode && pinnedResult ? pinnedResult.rows[row.index]?.[c.name] : undefined
          const isDiffCell =
            diffMode && pinnedResult && String(pinnedVal ?? 'NULL') !== String(rawVal ?? 'NULL')

          return (
            <div
              className={cn(
                'group/cell truncate w-full h-full flex items-center gap-1.5 cursor-cell font-mono text-[12px] px-0.5 rounded-xs',
                isDirty && 'bg-amber-500/20 text-amber-500 font-medium',
                isMatch && 'bg-blue-500/25 ring-1 ring-blue-400/50',
                isSelected && 'bg-indigo-500/25 ring-1 ring-indigo-400',
                isDiffCell && 'bg-rose-500/25 text-rose-300',
                rawVal === null && 'dh-subtle italic'
              )}
              onClick={(e) => {
                if (e.ctrlKey || e.metaKey || e.shiftKey) {
                  setSelectedCells((prev) => {
                    const next = { ...prev }
                    if (cellKey in next) delete next[cellKey]
                    else next[cellKey] = rawVal
                    return next
                  })
                } else {
                  setSelectedCells({ [cellKey]: rawVal })
                }
              }}
              onDoubleClick={() => {
                if (canEdit) {
                  setEditingCell({ rowKey, col: c.name })
                  setEditValue(rawVal === null ? '' : String(rawVal))
                } else {
                  void navigator.clipboard.writeText(displayedText)
                  pushToast({ level: 'info', text: 'Cell value copied.' })
                }
              }}
              title={
                isDiffCell
                  ? `Current: ${displayedText} | Pinned: ${String(pinnedVal ?? 'NULL')}`
                  : decodedTs
                    ? `${displayedText} (${decodedTs})`
                    : displayedText
              }
            >
              {isColorHex && (
                <span
                  className="w-2.5 h-2.5 rounded-xs shrink-0 border border-white/20"
                  style={{ backgroundColor: displayedText }}
                />
              )}
              <span className="truncate flex-1">{displayedText}</span>
              {/* O047: Temporary 15s unmask button */}
              {isMasked && (
                <button
                  onClick={(e) => {
                    e.stopPropagation()
                    revealMaskedCell(cellKey, c.name)
                  }}
                  className="opacity-60 hover:opacity-100 text-amber-400 cursor-pointer shrink-0"
                  title="Reveal plaintext for 15 seconds (audited)"
                >
                  <Eye className="w-3 h-3" />
                </button>
              )}
            </div>
          )
        }
      }))
    ]
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    orderedResultCols,
    result?.rows.length,
    canEdit,
    dirtyEdits,
    deletedRowKeys,
    editingCell,
    editValue,
    gridSearch,
    selectedCells,
    unmaskedCells,
    pinnedCols,
    colUnitFmt,
    diffMode,
    pinnedResult
  ])

  const commitCellDraft = (rowIndex: number, col: string, value: string, isNew: boolean): void => {
    setEditingCell(null)
    const parsedVal: SqlValue = value === '' ? null : value
    if (isNew) {
      const newIdx = rowIndex - (result?.rows.length ?? 0)
      const nextNew = [...newRows]
      nextNew[newIdx] = { ...nextNew[newIdx], [col]: parsedVal }
      updateTabRuntime(tab.id, { newRows: nextNew })
    } else {
      const rowKey = String(rowIndex)
      const nextDirty = {
        ...dirtyEdits,
        [rowKey]: { ...(dirtyEdits[rowKey] ?? {}), [col]: parsedVal }
      }
      updateTabRuntime(tab.id, { dirtyEdits: nextDirty })
    }
  }

  const table = useReactTable({
    data: displayRows,
    columns,
    state: { sorting },
    onSortingChange: setSorting,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel()
  })

  const { rows } = table.getRowModel()
  const rowVirtualizer = useVirtualizer({
    count: rows.length,
    getScrollElement: () => parentRef.current,
    estimateSize: () => 28,
    overscan: 12
  })

  const buildMutations = (): CellMutation[] => {
    if (!tab.tableName || !result) return []
    const target = { database: tab.databaseName, schema: tab.schemaName, table: tab.tableName }
    const mutations: CellMutation[] = []
    for (const row of newRows) mutations.push({ type: 'insert', target, values: row })
    for (const rowKey of Object.keys(dirtyEdits)) {
      if (deletedRowKeys.includes(rowKey)) continue
      const idx = Number(rowKey)
      const orig = result.rows[idx]
      if (!orig) continue
      const pkValues: Record<string, SqlValue> = {}
      for (const pk of pkCols) pkValues[pk] = orig[pk] ?? null
      mutations.push({
        type: 'update',
        target,
        primaryKeyValues: pkValues,
        values: dirtyEdits[rowKey],
        originalRow: orig
      })
    }
    for (const rowKey of deletedRowKeys) {
      const idx = Number(rowKey)
      const orig = result.rows[idx]
      if (!orig) continue
      const pkValues: Record<string, SqlValue> = {}
      for (const pk of pkCols) pkValues[pk] = orig[pk] ?? null
      mutations.push({ type: 'delete', target, primaryKeyValues: pkValues, originalRow: orig })
    }
    return mutations
  }

  const handlePreviewSql = async (): Promise<void> => {
    if (!tab.connectionId || !tab.tableName) return
    try {
      const sqls = await window.api.query.previewMutations(
        tab.connectionId,
        { database: tab.databaseName, schema: tab.schemaName, table: tab.tableName },
        buildMutations()
      )
      setPreviewSql(sqls)
    } catch (err) {
      addMessage({ level: 'error', text: err instanceof Error ? err.message : String(err) })
    }
  }

  const handleCommit = async (): Promise<void> => {
    if (!tab.connectionId || !tab.tableName) return
    setCommitting(true)
    try {
      const res = await window.api.query.commitMutations({
        connectionId: tab.connectionId,
        target: { database: tab.databaseName, schema: tab.schemaName, table: tab.tableName },
        mutations: buildMutations()
      })
      addMessage({
        level: 'success',
        text: `Committed ${res.statements.length} statement(s), ${res.affectedRows} row(s) affected.`,
        durationMs: res.durationMs
      })
      pushToast({ level: 'success', text: `Committed ${res.affectedRows} row(s).` })
      setPreviewSql(null)
      await fetchTabPage(tab.id)
    } catch (err) {
      addMessage({
        level: 'error',
        text: `Commit failed (rolled back): ${err instanceof Error ? err.message : String(err)}`
      })
    } finally {
      setCommitting(false)
    }
  }

  // O044: Unified 8-format Copy handler
  const handleCopyFormat = async (
    fmt: 'csv' | 'markdown' | 'insert_sql' | 'where_in' | 'json' | 'yaml' | 'latex' | 'jira'
  ): Promise<void> => {
    if (!result) return
    const cols = orderedResultCols.map((c) => c.name)
    let text = ''
    if (fmt === 'csv') text = formatCsvFromRows(cols, result.rows)
    else if (fmt === 'latex') text = exportRowsToLatex(cols, result.rows)
    else if (fmt === 'jira') text = exportRowsToJira(cols, result.rows)
    else text = formatRowsForClipboard(cols, result.rows, fmt, tab.tableName || 'exported_table')
    await navigator.clipboard.writeText(text)
    setCopyMenuOpen(false)
    pushToast({ level: 'success', text: `Copied ${result.rows.length} rows as ${fmt.toUpperCase()}.` })
  }

  // O049: Apply batch Find & Replace / Set NULL to dirtyEdits
  const handleBatchReplace = (): void => {
    if (!result || !replaceCol) return
    const nextDirty: Record<string, Record<string, SqlValue>> = { ...dirtyEdits }
    let changed = 0
    result.rows.forEach((row, idx) => {
      const rk = String(idx)
      const cur = nextDirty[rk]?.[replaceCol] !== undefined ? nextDirty[rk][replaceCol] : row[replaceCol]
      const curStr = cur === null || cur === undefined ? '' : String(cur)
      if (!replaceFind || curStr.includes(replaceFind)) {
        const nextVal: SqlValue = replaceSetNull
          ? null
          : replaceFind
            ? curStr.split(replaceFind).join(replaceWith)
            : replaceWith
        nextDirty[rk] = { ...(nextDirty[rk] ?? {}), [replaceCol]: nextVal }
        changed++
      }
    })
    updateTabRuntime(tab.id, { dirtyEdits: nextDirty })
    setReplaceOpen(false)
    pushToast({ level: 'success', text: `Staged ${changed} cell updates in "${replaceCol}". Click Preview SQL to commit.` })
  }

  if (runtime?.loading) {
    return (
      <div className="flex-1 flex items-center justify-center text-xs dh-muted gap-2 dh-app">
        <Loader2 className="w-4 h-4 animate-spin text-blue-500" />
        Running query...
      </div>
    )
  }

  if (runtime?.error) {
    return (
      <div className="flex-1 p-4 text-xs text-rose-400 font-mono bg-rose-500/8 overflow-auto space-y-3">
        <div className="whitespace-pre-wrap">{runtime.error}</div>
        {/* O084: Auto-prefill AI Diagnose & Fix with current SQL & full error */}
        <button
          onClick={() =>
            openAiWithContext({
              mode: 'diagnose_error',
              sql: tab.sqlContent,
              errorMessage: runtime.error ?? undefined,
              prompt: 'Diagnose this SQL error and provide a fixed query.'
            })
          }
          className="px-3 py-1.5 rounded bg-blue-600 hover:bg-blue-500 text-white font-sans text-xs font-medium cursor-pointer"
        >
          AI Diagnose &amp; Fix Error
        </button>
      </div>
    )
  }

  if (!result) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center p-6 dh-editor text-center gap-3">
        <div className="w-9 h-9 rounded-lg dh-elevated flex items-center justify-center dh-subtle">
          <Terminal className="w-4 h-4" />
        </div>
        <div className="space-y-1">
          <p className="text-[12.5px] font-medium">No results yet</p>
          <p className="text-[11.5px] dh-muted">
            Run a query or double-click a table in the Explorer to inspect rows.
          </p>
        </div>
        <div className="flex items-center gap-4 text-[11px] dh-subtle pt-1">
          <span className="inline-flex items-center gap-1.5"><kbd className="dh-kbd">Ctrl+Enter</kbd> Current</span>
          <span className="inline-flex items-center gap-1.5"><kbd className="dh-kbd">F5</kbd> All</span>
          <span className="inline-flex items-center gap-1.5"><kbd className="dh-kbd">?</kbd> Shortcuts</span>
        </div>
        {connections.length === 0 && (
          <button
            onClick={() => setModal('connection', null)}
            className="mt-1 h-7 px-3 text-[11.5px] font-medium rounded-md bg-blue-600/12 text-blue-500 hover:bg-blue-600 hover:text-white inline-flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <Database className="w-3.5 h-3.5" /> Add connection
          </button>
        )}
      </div>
    )
  }

  const totalPages =
    result.totalRows !== undefined && result.totalRows !== null && result.pageSize
      ? Math.max(1, Math.ceil(result.totalRows / result.pageSize))
      : 1

  const inspectedRow = inspectedRowIdx !== null ? displayRows[inspectedRowIdx] : null

  return (
    <div className="flex-1 flex flex-col min-h-0 dh-editor relative">
      {/* F122 + O048: Multi-Result Set Sub-Tabs with Pin & Grid Diff */}
      {runtime?.multiResults && runtime.multiResults.length > 1 && (
        <div className="h-7 shrink-0 flex items-center justify-between gap-2 px-2 border-b dh-border dh-sidebar overflow-x-auto text-[11px]">
          <div className="flex items-center gap-1">
            {runtime.multiResults.map((r, idx) => (
              <button
                key={r.queryId}
                onClick={() => updateTabRuntime(tab.id, { result: r, activeResultIndex: idx })}
                className={cn(
                  'px-2 py-0.5 rounded cursor-pointer',
                  (runtime.activeResultIndex ?? 0) === idx
                    ? 'bg-blue-600 text-white font-medium'
                    : 'dh-muted hover:bg-slate-500/12'
                )}
              >
                Result {idx + 1} ({r.rowCount})
              </button>
            ))}
          </div>
          <div className="flex items-center gap-1 shrink-0">
            <button
              onClick={() => {
                setPinnedResult(result)
                pushToast({ level: 'info', text: 'Pinned current result set for Grid Diff.' })
              }}
              className="px-2 py-0.5 rounded border dh-border dh-muted hover:text-current inline-flex items-center gap-1 cursor-pointer"
              title="Pin current result set as baseline (O048)"
            >
              <Pin className="w-2.5 h-2.5" /> Pin
            </button>
            {pinnedResult && (
              <button
                onClick={() => setDiffMode((d) => !d)}
                className={cn(
                  'px-2 py-0.5 rounded border inline-flex items-center gap-1 cursor-pointer',
                  diffMode ? 'bg-rose-600 text-white border-rose-500' : 'dh-border dh-muted hover:text-current'
                )}
                title="Compare current result against pinned result (O048)"
              >
                <GitCompare className="w-2.5 h-2.5" /> {diffMode ? 'Diff ON' : 'Diff'}
              </button>
            )}
          </div>
        </div>
      )}

      {/* Grid toolbar */}
      <div className="h-9 shrink-0 flex items-center justify-between gap-2 px-3 border-b dh-border dh-surface text-[11px]">
        <div className="flex items-center gap-1.5 min-w-0">
          {isTableTab && (
            <>
              <form
                className="flex items-center gap-1"
                onSubmit={(e) => {
                  e.preventDefault()
                  void fetchTabPage(tab.id, 1, { filterClause: filterInput })
                }}
              >
                <input
                  value={filterInput}
                  onChange={(e) => setFilterInput(e.target.value)}
                  placeholder="WHERE filter (e.g. id > 10)"
                  className="w-44 h-6 px-2 text-[11px] dh-input font-mono"
                />
                <button
                  type="submit"
                  className="h-6 px-2 dh-btn border dh-border-strong dh-elevated text-[11px]"
                >
                  Filter
                </button>
              </form>

              <button
                onClick={() => void fetchTabPage(tab.id)}
                className="h-6 w-6 dh-btn dh-muted"
                title="Refresh"
              >
                <RefreshCw className="w-3 h-3" />
              </button>

              {canEdit ? (
                <>
                  <button
                    onClick={() => {
                      const empty: Record<string, SqlValue> = {}
                      for (const c of result.columns) empty[c.name] = null
                      updateTabRuntime(tab.id, { newRows: [...newRows, empty] })
                    }}
                    className="h-6 px-2 dh-btn border dh-border-strong dh-elevated text-[11px]"
                  >
                    <Plus className="w-3 h-3" /> Row
                  </button>
                  {/* O049: Batch Find & Replace / Set NULL */}
                  <button
                    onClick={() => {
                      setReplaceCol(orderedResultCols[0]?.name ?? '')
                      setReplaceOpen(true)
                    }}
                    className="h-6 px-2 dh-btn border dh-border-strong dh-elevated text-[11px]"
                    title="Batch Find & Replace / Set NULL (O049)"
                  >
                    <Replace className="w-3 h-3" /> Replace
                  </button>
                </>
              ) : (
                <span
                  className="inline-flex items-center gap-1 dh-subtle ml-1"
                  title={conn?.readOnly ? 'Connection is read-only' : 'Primary key required for inline editing'}
                >
                  <Lock className="w-3 h-3" /> {conn?.readOnly ? 'Read-only' : 'No PK'}
                </span>
              )}

              {hasDirtyChanges && (
                <>
                  <button
                    onClick={() => void handlePreviewSql()}
                    className="h-6 px-2 rounded-md bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Eye className="w-3 h-3" /> Preview SQL
                  </button>
                  <button
                    onClick={() =>
                      updateTabRuntime(tab.id, { dirtyEdits: {}, deletedRowKeys: [], newRows: [] })
                    }
                    className="h-6 px-2 dh-btn dh-muted"
                    title="Discard edits"
                  >
                    <RotateCcw className="w-3 h-3" />
                  </button>
                </>
              )}
            </>
          )}

          {/* O050: Find in Grid available on BOTH Table and SQL tabs with hit counter */}
          <div className="flex items-center gap-1">
            <input
              value={gridSearch}
              onChange={(e) => setGridSearch(e.target.value)}
              placeholder="Find in grid..."
              className="w-28 h-6 px-2 text-[11px] dh-input"
            />
            {gridSearch.trim() && (
              <span className="text-[10px] font-mono text-blue-400">{gridMatchCount} hits</span>
            )}
          </div>

          {hiddenCols.length > 0 && (
            <button
              onClick={() => setHiddenCols([])}
              className="h-6 px-2 rounded border border-amber-500/30 text-amber-400 text-[10.5px] cursor-pointer"
            >
              Show Hidden ({hiddenCols.length})
            </button>
          )}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {isTableTab && (
            <div className="flex items-center gap-1 mr-1">
              <button
                disabled={(runtime?.page ?? 1) <= 1}
                onClick={() => void fetchTabPage(tab.id, (runtime?.page ?? 1) - 1)}
                className="h-6 w-6 dh-btn dh-muted disabled:opacity-35"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
              <span className="dh-muted tabular-nums px-1">
                {runtime?.page ?? 1} / {totalPages}
              </span>
              <button
                disabled={(runtime?.page ?? 1) >= totalPages}
                onClick={() => void fetchTabPage(tab.id, (runtime?.page ?? 1) + 1)}
                className="h-6 w-6 dh-btn dh-muted disabled:opacity-35"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* O041: Transpose View Toggle */}
          <button
            onClick={() => setTransposed((v) => !v)}
            className={cn(
              'h-6 px-2 rounded border inline-flex items-center gap-1 cursor-pointer',
              transposed ? 'bg-blue-600 text-white border-blue-500' : 'dh-border dh-muted hover:text-current'
            )}
            title="Toggle Row/Column Transpose View (O041)"
          >
            <ArrowLeftRight className="w-3 h-3" /> Transpose
          </button>

          {/* O044: Unified 8-Format Copy Dropdown */}
          <div className="relative" onClick={(e) => e.stopPropagation()}>
            <button
              onClick={() => setCopyMenuOpen((v) => !v)}
              className="h-6 px-2 dh-btn dh-muted inline-flex items-center gap-1"
              title="Copy Result in 8 Formats (O044)"
            >
              <Copy className="w-3 h-3" /> Copy ▾
            </button>
            {copyMenuOpen && (
              <div className="absolute right-0 top-7 z-50 w-40 rounded-lg border dh-border-strong dh-surface shadow-2xl py-1 text-xs">
                {(
                  [
                    ['csv', 'CSV'],
                    ['markdown', 'Markdown Table'],
                    ['insert_sql', 'INSERT SQL'],
                    ['where_in', 'WHERE IN (...)'],
                    ['json', 'JSON Array'],
                    ['yaml', 'YAML'],
                    ['latex', 'LaTeX Table'],
                    ['jira', 'Jira Markup']
                  ] as const
                ).map(([fmt, label]) => (
                  <button
                    key={fmt}
                    onClick={() => void handleCopyFormat(fmt)}
                    className="w-full px-3 py-1.5 text-left hover:bg-slate-500/10 cursor-pointer"
                  >
                    {label}
                  </button>
                ))}
              </div>
            )}
          </div>

          <button
            onClick={async () => {
              const p = await window.api.v3.exportHtmlSnapshot(
                tab.title,
                orderedResultCols.map((c) => c.name),
                result.rows
              )
              if (p) pushToast({ level: 'success', text: `Saved HTML snapshot to ${p}` })
            }}
            className="h-6 px-2 dh-btn dh-muted"
            title="Save Read-Only HTML Snapshot (F182)"
          >
            HTML
          </button>

          <button
            onClick={() => {
              if (!result || result.rows.length === 0) return
              const ds = buildDatasetFromRows(
                tab.tableName || tab.title.replace(/\.sql$/i, '') || '查询结果',
                result.rows,
                { sourceSql: result.executedSql, connectionId: tab.connectionId ?? undefined, database: tab.databaseName }
              )
              openCanvasTab(ds)
            }}
            className="h-6 px-2 rounded bg-fuchsia-600/20 border border-fuchsia-500/40 text-fuchsia-300 hover:bg-fuchsia-600/30 inline-flex items-center gap-1 cursor-pointer"
            title="将当前查询结果一键生成炫酷大屏 / 精美报表"
          >
            ✨ 生成大屏
          </button>

          <button
            onClick={() => {
              if (!tab.connectionId) return
              openExportModal({
                connectionId: tab.connectionId,
                target: tab.tableName
                  ? { database: tab.databaseName, schema: tab.schemaName, table: tab.tableName }
                  : undefined,
                sql: isTableTab ? undefined : result.executedSql,
                database: tab.databaseName,
                schema: tab.schemaName,
                defaultName: tab.tableName || tab.title.replace(/\.sql$/i, '')
              })
            }}
            className="h-6 px-2 dh-btn dh-muted"
          >
            <Download className="w-3 h-3" /> Export
          </button>
        </div>
      </div>

      {/* Main Grid Area: Standard Virtualized Table OR O041 Transposed Table */}
      <div className="flex-1 flex min-h-0 overflow-hidden">
        {transposed ? (
          <div className="flex-1 overflow-auto text-xs font-mono">
            <table className="w-full border-collapse">
              <thead className="sticky top-0 dh-surface border-b dh-border">
                <tr>
                  <th className="px-3 py-1.5 text-left border-r dh-border w-44">Column</th>
                  {displayRows.slice(0, 50).map((_, rIdx) => (
                    <th key={rIdx} className="px-3 py-1.5 text-left border-r dh-border min-w-[140px]">
                      Row #{rIdx + 1}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {orderedResultCols.map((c) => (
                  <tr key={c.name} className="border-b dh-border hover:bg-slate-500/6">
                    <td className="px-3 py-1.5 font-semibold border-r dh-border dh-sidebar">{c.name}</td>
                    {displayRows.slice(0, 50).map((r, rIdx) => (
                      <td key={rIdx} className="px-3 py-1.5 border-r dh-border max-w-[260px] truncate">
                        {r[c.name] === null || r[c.name] === undefined ? (
                          <span className="dh-subtle italic">NULL</span>
                        ) : (
                          String(r[c.name])
                        )}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div ref={parentRef} className="flex-1 overflow-auto relative">
            <div style={{ minWidth: table.getTotalSize() }}>
              {/* Sticky header */}
              <div className="sticky top-0 z-10 flex dh-surface border-b dh-border text-[11.5px] font-medium">
                {table.getHeaderGroups().map((hg) =>
                  hg.headers.map((header) => (
                    <div
                      key={header.id}
                      style={{ width: header.getSize() }}
                      onClick={header.column.getToggleSortingHandler()}
                      className={cn(
                        'shrink-0 px-2.5 py-1.5 border-r dh-border flex items-center justify-between gap-1 select-none',
                        header.column.getCanSort() && 'cursor-pointer hover:bg-slate-500/10'
                      )}
                    >
                      {flexRender(header.column.columnDef.header, header.getContext())}
                      {header.column.getCanSort() && (
                        <ArrowUpDown className="w-3 h-3 dh-subtle shrink-0" />
                      )}
                    </div>
                  ))
                )}
              </div>

              {/* Virtualized rows */}
              <div style={{ height: `${rowVirtualizer.getTotalSize()}px`, position: 'relative' }}>
                {rowVirtualizer.getVirtualItems().map((vRow) => {
                  const row = rows[vRow.index]
                  const isDeleted = deletedRowKeys.includes(String(row.index))
                  const isNew = row.index >= result.rows.length
                  return (
                    <div
                      key={row.id}
                      style={{
                        position: 'absolute',
                        top: 0,
                        left: 0,
                        width: '100%',
                        height: `${vRow.size}px`,
                        transform: `translateY(${vRow.start}px)`
                      }}
                      className={cn(
                        'group/row flex items-center border-b dh-border hover:bg-slate-500/8',
                        row.index % 2 === 1 && 'bg-slate-500/[0.025]',
                        isDeleted && 'bg-rose-500/10 opacity-60',
                        isNew && 'bg-emerald-500/10'
                      )}
                    >
                      {row.getVisibleCells().map((cell) => (
                        <div
                          key={cell.id}
                          style={{ width: cell.column.getSize() }}
                          className="shrink-0 h-full px-2 border-r dh-border flex items-center overflow-hidden"
                        >
                          {flexRender(cell.column.columnDef.cell, cell.getContext())}
                        </div>
                      ))}
                    </div>
                  )
                })}
              </div>

              {rows.length === 0 && (
                <div className="p-8 text-center text-xs dh-subtle">
                  {result.message || 'Query returned 0 rows.'}
                </div>
              )}
            </div>
          </div>
        )}

        {/* O042: Right-side Slide-Over Record Inspector Drawer */}
        {inspectedRow && inspectedRowIdx !== null && (
          <div className="w-80 shrink-0 border-l dh-border dh-surface flex flex-col overflow-hidden">
            <div className="h-9 px-3 border-b dh-border flex items-center justify-between text-xs font-semibold">
              <span>Record Inspector — Row #{inspectedRowIdx + 1}</span>
              <button onClick={() => setInspectedRowIdx(null)} className="dh-muted hover:text-current cursor-pointer">
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-3 space-y-2.5 text-xs">
              {orderedResultCols.map((c) => {
                const rowKey = String(inspectedRowIdx)
                const isNew = inspectedRowIdx >= result.rows.length
                const rawVal =
                  dirtyEdits[rowKey]?.[c.name] !== undefined
                    ? dirtyEdits[rowKey][c.name]
                    : (inspectedRow[c.name] ?? null)
                const strVal = rawVal === null ? '' : String(rawVal)
                const looksJson = strVal.trim().startsWith('{') || strVal.trim().startsWith('[')
                return (
                  <div key={c.name} className="space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-[11px] font-medium text-blue-400">{c.name}</span>
                      {looksJson && (
                        <button
                          onClick={() => {
                            try {
                              const pretty = JSON.stringify(JSON.parse(strVal), null, 2)
                              if (canEdit) commitCellDraft(inspectedRowIdx, c.name, pretty, isNew)
                              else void navigator.clipboard.writeText(pretty)
                              pushToast({ level: 'success', text: 'JSON validated & formatted.' })
                            } catch {
                              pushToast({ level: 'error', text: 'Invalid JSON syntax.' })
                            }
                          }}
                          className="text-[10px] text-emerald-400 hover:underline cursor-pointer"
                        >
                          Format JSON
                        </button>
                      )}
                    </div>
                    <textarea
                      rows={looksJson || strVal.length > 60 ? 4 : 1}
                      readOnly={!canEdit}
                      value={strVal}
                      onChange={(e) => {
                        if (canEdit) commitCellDraft(inspectedRowIdx, c.name, e.target.value, isNew)
                      }}
                      placeholder="NULL"
                      className="w-full p-1.5 dh-input font-mono text-[11px]"
                    />
                  </div>
                )
              })}
            </div>
          </div>
        )}
      </div>

      {/* O043: Live Selection Aggregation Stats Bar */}
      {selectionStats && (
        <div className="h-6 shrink-0 px-3 border-t dh-border dh-sidebar flex items-center gap-4 text-[10.5px] font-mono dh-muted">
          <span>Selected: <b>{selectionStats.count}</b></span>
          <span>Non-Null: <b>{selectionStats.nonNull}</b></span>
          <span>Distinct: <b>{selectionStats.distinct}</b></span>
          {selectionStats.numericCount > 0 && (
            <>
              <span>Sum: <b className="text-emerald-400">{selectionStats.sum?.toLocaleString()}</b></span>
              <span>Avg: <b className="text-blue-400">{selectionStats.avg?.toFixed(2)}</b></span>
              <span>Min: <b>{selectionStats.min}</b></span>
              <span>Max: <b>{selectionStats.max}</b></span>
            </>
          )}
          <button
            onClick={() => setSelectedCells({})}
            className="ml-auto dh-subtle hover:text-current cursor-pointer"
          >
            Clear
          </button>
        </div>
      )}

      {/* O045: Column Header Context Menu */}
      {colMenu && (
        <div
          style={{ left: colMenu.x, top: colMenu.y }}
          className="fixed z-[85] w-48 rounded-lg border dh-border-strong dh-surface shadow-2xl py-1 text-xs"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="px-3 py-1 text-[10px] font-mono dh-subtle border-b dh-border truncate">
            Column: {colMenu.col}
          </div>
          <button
            onClick={() => {
              setPinnedCols((p) =>
                p.includes(colMenu.col) ? p.filter((x) => x !== colMenu.col) : [...p, colMenu.col]
              )
              setColMenu(null)
            }}
            className="w-full px-3 py-1.5 text-left hover:bg-slate-500/10 cursor-pointer"
          >
            {pinnedCols.includes(colMenu.col) ? 'Unpin Column' : 'Pin Column Left'}
          </button>
          <button
            onClick={() => {
              setHiddenCols((h) => [...h, colMenu.col])
              setColMenu(null)
            }}
            className="w-full px-3 py-1.5 text-left hover:bg-slate-500/10 cursor-pointer"
          >
            Hide Column
          </button>
          <div className="my-1 border-t dh-border" />
          <div className="px-3 py-0.5 text-[10px] uppercase dh-subtle">Format Unit</div>
          {(
            [
              ['raw', 'Raw Value'],
              ['bytes', 'Bytes (KB / MB / GB)'],
              ['currency_cents', 'Cents → Currency (¥)'],
              ['duration_ms', 'Duration (ms / s)']
            ] as const
          ).map(([fmt, label]) => (
            <button
              key={fmt}
              onClick={() => {
                setColUnitFmt((m) => ({ ...m, [colMenu.col]: fmt }))
                setColMenu(null)
              }}
              className="w-full px-3 py-1 text-left hover:bg-slate-500/10 cursor-pointer"
            >
              {(colUnitFmt[colMenu.col] ?? 'raw') === fmt ? '✓ ' : '   '}
              {label}
            </button>
          ))}
        </div>
      )}

      {/* O049: Batch Find & Replace / Set NULL Modal */}
      {replaceOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-xl border dh-border-strong dh-surface shadow-2xl p-4 space-y-3 text-xs">
            <div className="flex items-center justify-between font-semibold">
              <span>Batch Find &amp; Replace / Set NULL (O049)</span>
              <button onClick={() => setReplaceOpen(false)} className="dh-muted cursor-pointer">×</button>
            </div>
            <label className="block space-y-1">
              <span className="dh-muted">Target Column</span>
              <select value={replaceCol} onChange={(e) => setReplaceCol(e.target.value)} className="w-full h-8 px-2 dh-input">
                {orderedResultCols.map((c) => (
                  <option key={c.name} value={c.name}>{c.name}</option>
                ))}
              </select>
            </label>
            <label className="block space-y-1">
              <span className="dh-muted">Match substring (leave empty to match all rows on page)</span>
              <input value={replaceFind} onChange={(e) => setReplaceFind(e.target.value)} className="w-full h-8 px-2 dh-input font-mono" />
            </label>
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input type="checkbox" checked={replaceSetNull} onChange={(e) => setReplaceSetNull(e.target.checked)} />
              <span>Set matched cells to NULL</span>
            </label>
            {!replaceSetNull && (
              <label className="block space-y-1">
                <span className="dh-muted">Replace with</span>
                <input value={replaceWith} onChange={(e) => setReplaceWith(e.target.value)} className="w-full h-8 px-2 dh-input font-mono" />
              </label>
            )}
            <div className="flex justify-end gap-2 pt-2">
              <button onClick={() => setReplaceOpen(false)} className="h-7 px-3 rounded border dh-border dh-muted cursor-pointer">Cancel</button>
              <button onClick={handleBatchReplace} className="h-7 px-3 rounded bg-blue-600 text-white font-medium cursor-pointer">Stage Changes</button>
            </div>
          </div>
        </div>
      )}

      {/* SQL Mutation Preview & Transaction Commit Modal */}
      {previewSql && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="w-full max-w-2xl rounded-xl border dh-border-strong dh-surface shadow-2xl overflow-hidden flex flex-col max-h-[80vh]">
            <div className="h-11 px-4 border-b dh-border flex items-center justify-between">
              <h3 className="text-xs font-semibold">
                Preview Transactional SQL ({previewSql.length} statement{previewSql.length === 1 ? '' : 's'})
              </h3>
              <button onClick={() => setPreviewSql(null)} className="text-xs dh-muted hover:text-current cursor-pointer">
                Close
              </button>
            </div>
            <pre className="p-4 text-xs font-mono dh-editor overflow-auto flex-1 whitespace-pre-wrap">
              {previewSql.join('\n')}
            </pre>
            <div className="h-12 px-4 border-t dh-border flex items-center justify-end gap-2">
              <button onClick={() => setPreviewSql(null)} className="h-8 px-3 dh-btn dh-muted">Cancel</button>
              <button
                disabled={committing}
                onClick={() => void handleCommit()}
                className="h-8 px-3.5 text-xs font-medium rounded-md bg-emerald-600 hover:bg-emerald-500 text-white disabled:opacity-50 cursor-pointer"
              >
                {committing ? 'Committing...' : 'Commit in Transaction'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
