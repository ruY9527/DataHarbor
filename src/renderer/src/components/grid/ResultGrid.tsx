import React, { useMemo, useRef, useState } from 'react'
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
  Check,
  Terminal,
  Database
} from 'lucide-react'
import type { CellMutation, SqlValue, TabRecord } from '@shared/types'
import { useWorkbenchStore } from '../../stores/workbench'
import { cn, formatCsvFromRows } from '../../lib/utils'
import { maskCellValue, formatRowsForClipboard } from '../../lib/data-helpers'
import { decodeTimestampOrSnowflake } from '../../lib/sql-refactor'

interface Props {
  tab: TabRecord
}

const EMPTY_ROWS: Record<string, SqlValue>[] = []
const EMPTY_EDITS: Record<string, Record<string, SqlValue>> = {}
const EMPTY_KEYS: string[] = []

export const ResultGrid: React.FC<Props> = ({ tab }) => {
  const {
    connections,
    settings,
    tabRuntime,
    updateTabRuntime,
    fetchTabPage,
    openExportModal,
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
  const canEdit = isTableTab && !conn?.readOnly && pkCols.length > 0

  const [sorting, setSorting] = useState<SortingState>([])
  const [editingCell, setEditingCell] = useState<{ rowKey: string; col: string } | null>(null)
  const [editValue, setEditValue] = useState<string>('')
  const [previewSql, setPreviewSql] = useState<string[] | null>(null)
  const [committing, setCommitting] = useState(false)
  const [filterInput, setFilterInput] = useState(runtime?.filterClause ?? '')
  const [gridSearch, setGridSearch] = useState('')
  const [copiedNotice, setCopiedNotice] = useState(false)

  const parentRef = useRef<HTMLDivElement | null>(null)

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

  const columns = useMemo<ColumnDef<Record<string, SqlValue>>[]>(() => {
    const cols = result?.columns ?? []
    return [
      {
        id: '__row_num',
        header: '#',
        size: 52,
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
              {canEdit && !isNew && (
                <button
                  onClick={() => {
                    const next = isDeleted
                      ? deletedRowKeys.filter((k) => k !== rowKey)
                      : [...deletedRowKeys, rowKey]
                    updateTabRuntime(tab.id, { deletedRowKeys: next })
                  }}
                  className={cn(
                    'opacity-0 group-hover/row:opacity-100 hover:text-rose-500 cursor-pointer',
                    isDeleted && 'opacity-100 text-rose-500'
                  )}
                  title={isDeleted ? 'Undo delete' : 'Mark row for deletion'}
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              )}
            </div>
          )
        }
      },
      ...cols.map<ColumnDef<Record<string, SqlValue>>>((c) => ({
        id: c.name,
        accessorKey: c.name,
        header: () => (
          <div className="flex items-center gap-1 truncate">
            {c.isPrimaryKey && <span className="text-[10px] text-amber-400 font-bold">PK</span>}
            <span className="truncate">{c.name}</span>
          </div>
        ),
        size: 160,
        cell: ({ row, getValue }) => {
          const rowKey = String(row.index)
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

          const displayedText =
            rawVal === null
              ? 'NULL'
              : maskCellValue(c.name, rawVal, settings.maskingRules ?? []) ?? String(rawVal)
          const decodedTs = decodeTimestampOrSnowflake(rawVal)
          const isColorHex = /^#[0-9a-fA-F]{6}$/.test(displayedText)
          const isMatch =
            gridSearch.trim().length > 0 &&
            displayedText.toLowerCase().includes(gridSearch.trim().toLowerCase())

          return (
            <div
              className={cn(
                'truncate w-full h-full flex items-center gap-1.5 cursor-cell font-mono text-[12px]',
                isDirty && 'bg-amber-500/20 text-amber-500 font-medium',
                isMatch && 'bg-blue-500/25 ring-1 ring-blue-400/50',
                rawVal === null && 'dh-subtle italic'
              )}
              onDoubleClick={() => {
                if (canEdit) {
                  setEditingCell({ rowKey, col: c.name })
                  setEditValue(rawVal === null ? '' : String(rawVal))
                } else {
                  void navigator.clipboard.writeText(displayedText)
                  pushToast({ level: 'info', text: 'Cell value copied.' })
                }
              }}
              title={decodedTs ? `${displayedText} (${decodedTs})` : displayedText}
            >
              {isColorHex && (
                <span
                  className="w-2.5 h-2.5 rounded-xs shrink-0 border border-white/20"
                  style={{ backgroundColor: displayedText }}
                />
              )}
              <span className="truncate">{displayedText}</span>
            </div>
          )
        }
      }))
    ]
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [result?.columns, result?.rows.length, canEdit, dirtyEdits, deletedRowKeys, editingCell, editValue, gridSearch])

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

    for (const row of newRows) {
      mutations.push({ type: 'insert', target, values: row })
    }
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
      const mutations = buildMutations()
      const sqls = await window.api.query.previewMutations(
        tab.connectionId,
        { database: tab.databaseName, schema: tab.schemaName, table: tab.tableName },
        mutations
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

  const handleCopyCsv = async (): Promise<void> => {
    if (!result) return
    const csv = formatCsvFromRows(
      result.columns.map((c) => c.name),
      result.rows
    )
    await navigator.clipboard.writeText(csv)
    setCopiedNotice(true)
    pushToast({ level: 'success', text: 'Copied current result page as CSV.' })
    setTimeout(() => setCopiedNotice(false), 1500)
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
        <div>{runtime.error}</div>
        {/* F141: Direct AI Diagnose & Fix button on error banner */}
        <button
          onClick={() => setModal('ai')}
          className="px-3 py-1.5 rounded bg-blue-600 hover:bg-blue-500 text-white font-sans text-xs font-medium cursor-pointer"
        >
          AI Diagnose &amp; Fix Error (F141)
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
          <span className="inline-flex items-center gap-1.5">
            <kbd className="dh-kbd">F5</kbd> Execute
          </span>
          <span className="inline-flex items-center gap-1.5">
            <kbd className="dh-kbd">Ctrl+N</kbd> New Tab
          </span>
          <span className="inline-flex items-center gap-1.5">
            <kbd className="dh-kbd">Ctrl+K</kbd> Commands
          </span>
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

  return (
    <div className="flex-1 flex flex-col min-h-0 dh-editor">
      {/* F122: Multi-Result Set Sub-Tabs */}
      {runtime?.multiResults && runtime.multiResults.length > 1 && (
        <div className="h-7 shrink-0 flex items-center gap-1 px-2 border-b dh-border dh-sidebar overflow-x-auto text-[11px]">
          {runtime.multiResults.map((r, idx) => (
            <button
              key={r.queryId}
              onClick={() =>
                updateTabRuntime(tab.id, { result: r, activeResultIndex: idx })
              }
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
      )}
      {/* Grid toolbar */}
      <div className="h-9 shrink-0 flex items-center justify-between gap-2 px-3 border-b dh-border dh-surface text-[11px]">
        <div className="flex items-center gap-1.5 min-w-0">
          {!isTableTab && (
            <div className="flex items-center gap-1">
              <button
                onClick={() => {
                  const md = formatRowsForClipboard(
                    result.columns.map((c) => c.name),
                    result.rows,
                    'markdown'
                  )
                  void navigator.clipboard.writeText(md)
                  pushToast({ level: 'success', text: 'Copied results as Markdown table.' })
                }}
                className="h-6 px-2 rounded border dh-border dh-muted hover:text-current cursor-pointer"
                title="Copy as Markdown (F125)"
              >
                Copy MD
              </button>
              <button
                onClick={() => {
                  const sqlOut = formatRowsForClipboard(
                    result.columns.map((c) => c.name),
                    result.rows,
                    'insert_sql',
                    tab.tableName || 'exported_table'
                  )
                  void navigator.clipboard.writeText(sqlOut)
                  pushToast({ level: 'success', text: 'Copied results as INSERT SQL.' })
                }}
                className="h-6 px-2 rounded border dh-border dh-muted hover:text-current cursor-pointer"
                title="Copy as INSERT SQL (F125)"
              >
                Copy SQL
              </button>
              <button
                onClick={async () => {
                  const p = await window.api.v3.exportHtmlSnapshot(
                    tab.title,
                    result.columns.map((c) => c.name),
                    result.rows
                  )
                  if (p) pushToast({ level: 'success', text: `Saved HTML snapshot to ${p}` })
                }}
                className="h-6 px-2 rounded border dh-border dh-muted hover:text-current cursor-pointer"
                title="Save Read-Only HTML Snapshot (F182)"
              >
                HTML
              </button>
              <input
                value={gridSearch}
                onChange={(e) => setGridSearch(e.target.value)}
                placeholder="Find in grid (F214)..."
                className="h-6 w-36 px-2 rounded border dh-border dh-editor text-[11px]"
              />
            </div>
          )}
          {isTableTab && (
            <>
              <input
                value={filterInput}
                onChange={(e) => setFilterInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    void fetchTabPage(tab.id, 1, { filterClause: filterInput })
                  }
                }}
                placeholder="WHERE filter (e.g. id > 10)"
                className="h-6 w-52 px-2 dh-input font-mono text-[11px]"
              />
              <button
                onClick={() => void fetchTabPage(tab.id, 1, { filterClause: filterInput })}
                className="h-6 w-6 dh-btn dh-muted"
                title="Refresh"
              >
                <RefreshCw className="w-3 h-3" />
              </button>

              {!canEdit && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-500/12 text-amber-500">
                  <Lock className="w-2.5 h-2.5" />
                  {conn?.readOnly ? 'Read-Only' : 'No PK (Read-Only)'}
                </span>
              )}

              {canEdit && (
                <>
                  <button
                    onClick={() => {
                      const emptyRow: Record<string, SqlValue> = {}
                      for (const c of result.columns) emptyRow[c.name] = null
                      updateTabRuntime(tab.id, { newRows: [...newRows, emptyRow] })
                    }}
                    className="h-6 px-2 dh-btn text-[11px]"
                  >
                    <Plus className="w-3 h-3" /> Add Row
                  </button>
                  {hasDirtyChanges && (
                    <>
                      <button
                        onClick={() => void handlePreviewSql()}
                        className="h-6 px-2.5 rounded-md bg-amber-600 hover:bg-amber-500 text-white inline-flex items-center gap-1 font-medium cursor-pointer"
                      >
                        <Eye className="w-3 h-3" /> Preview SQL & Commit
                      </button>
                      <button
                        onClick={() =>
                          updateTabRuntime(tab.id, {
                            dirtyEdits: {},
                            deletedRowKeys: [],
                            newRows: []
                          })
                        }
                        className="h-6 px-2 dh-btn dh-muted text-[11px]"
                      >
                        <RotateCcw className="w-3 h-3" /> Discard
                      </button>
                    </>
                  )}
                </>
              )}
            </>
          )}
          {!isTableTab && (
            <span className="dh-muted tabular-nums">
              {result.columns.length > 0
                ? `${result.rowCount.toLocaleString()} row(s) · ${result.durationMs}ms`
                : result.message || `OK (${result.durationMs}ms)`}
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          {isTableTab && (
            <div className="flex items-center gap-1 mr-1">
              <button
                disabled={(runtime?.page ?? 1) <= 1}
                onClick={() => void fetchTabPage(tab.id, (runtime?.page ?? 1) - 1)}
                className="h-6 w-6 dh-btn dh-muted"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
              <span className="dh-muted tabular-nums px-1">
                {runtime?.page ?? 1} / {totalPages}
              </span>
              <button
                disabled={(runtime?.page ?? 1) >= totalPages}
                onClick={() => void fetchTabPage(tab.id, (runtime?.page ?? 1) + 1)}
                className="h-6 w-6 dh-btn dh-muted"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {result.columns.length > 0 && (
            <>
              <button
                onClick={() => void handleCopyCsv()}
                className="h-6 px-2 dh-btn dh-muted text-[11px]"
                title="Copy current page as CSV"
              >
                {copiedNotice ? (
                  <Check className="w-3 h-3 text-emerald-500" />
                ) : (
                  <Copy className="w-3 h-3" />
                )}
                CSV
              </button>
              <button
                onClick={() =>
                  tab.connectionId &&
                  openExportModal({
                    connectionId: tab.connectionId,
                    target:
                      isTableTab && tab.tableName
                        ? { database: tab.databaseName, schema: tab.schemaName, table: tab.tableName }
                        : undefined,
                    sql: isTableTab ? undefined : result.executedSql,
                    database: tab.databaseName,
                    schema: tab.schemaName,
                    defaultName: tab.tableName || 'query_result'
                  })
                }
                className="h-6 px-2 dh-btn dh-muted text-[11px]"
                title="Streaming export to CSV/JSON/SQL"
              >
                <Download className="w-3 h-3" /> Export
              </button>
            </>
          )}
        </div>
      </div>

      {/* Virtualized Table */}
      {result.columns.length === 0 ? (
        <div className="p-4 text-xs font-mono text-emerald-500">
          {result.message || 'Statement executed successfully.'}
        </div>
      ) : (
        <div ref={parentRef} className="flex-1 overflow-auto relative">
          <div style={{ minWidth: table.getTotalSize() }}>
            <div className="sticky top-0 z-10 flex border-b dh-border dh-elevated">
              {table.getFlatHeaders().map((header) => (
                <div
                  key={header.id}
                  style={{ width: header.getSize() }}
                  onClick={header.column.getToggleSortingHandler()}
                  className="shrink-0 h-7 px-2 flex items-center justify-between gap-1 text-[11px] font-semibold border-r dh-border cursor-pointer select-none hover:bg-slate-500/10"
                >
                  {flexRender(header.column.columnDef.header, header.getContext())}
                  {header.column.getCanSort() && (
                    <ArrowUpDown className="w-2.5 h-2.5 dh-subtle shrink-0" />
                  )}
                </div>
              ))}
            </div>

            <div style={{ height: rowVirtualizer.getTotalSize(), position: 'relative' }}>
              {rowVirtualizer.getVirtualItems().map((vRow) => {
                const row = rows[vRow.index]
                const isDeleted = deletedRowKeys.includes(String(row.index))
                return (
                  <div
                    key={row.id}
                    className={cn(
                      'group/row absolute left-0 right-0 flex border-b dh-border hover:bg-blue-500/8',
                      vRow.index % 2 === 1 && 'bg-slate-500/[0.03]',
                      isDeleted && 'bg-rose-500/10 line-through opacity-70'
                    )}
                    style={{
                      height: vRow.size,
                      transform: `translateY(${vRow.start}px)`
                    }}
                  >
                    {row.getVisibleCells().map((cell) => (
                      <div
                        key={cell.id}
                        style={{ width: cell.column.getSize() }}
                        className="shrink-0 h-full px-2 flex items-center border-r dh-border overflow-hidden"
                      >
                        {flexRender(cell.column.columnDef.cell, cell.getContext())}
                      </div>
                    ))}
                  </div>
                )
              })}
            </div>
          </div>
        </div>
      )}

      {/* Preview SQL & Commit Modal */}
      {previewSql && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4">
          <div className="w-full max-w-2xl rounded-xl border dh-border-strong dh-surface shadow-2xl overflow-hidden">
            <div className="h-11 px-4 flex items-center justify-between border-b dh-border">
              <span className="text-sm font-semibold">
                Preview Transaction SQL ({previewSql.length} statement{previewSql.length === 1 ? '' : 's'})
              </span>
            </div>
            <pre className="p-4 max-h-80 overflow-auto text-xs font-mono dh-editor text-emerald-400">
              {`BEGIN;\n\n${previewSql.join('\n')}\n\nCOMMIT;`}
            </pre>
            <div className="h-12 px-4 flex items-center justify-end gap-2 border-t dh-border dh-elevated">
              <button onClick={() => setPreviewSql(null)} className="h-8 px-3 dh-btn dh-muted">
                Cancel
              </button>
              <button
                disabled={committing}
                onClick={() => void handleCommit()}
                className="h-8 px-3.5 text-xs font-medium rounded-md bg-emerald-600 hover:bg-emerald-500 text-white inline-flex items-center gap-1.5 cursor-pointer"
              >
                {committing && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                Confirm & Commit
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
