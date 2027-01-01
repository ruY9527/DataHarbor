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
  Check
} from 'lucide-react'
import type { CellMutation, SqlValue, TabRecord } from '@shared/types'
import { useWorkbenchStore } from '../../stores/workbench'
import { cn, formatCsvFromRows } from '../../lib/utils'

interface Props {
  tab: TabRecord
}

export const ResultGrid: React.FC<Props> = ({ tab }) => {
  const {
    connections,
    tabRuntime,
    updateTabRuntime,
    fetchTabPage,
    openExportModal,
    addMessage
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
  const [copiedNotice, setCopiedNotice] = useState(false)

  const parentRef = useRef<HTMLDivElement | null>(null)

  const dirtyEdits = runtime?.dirtyEdits ?? {}
  const deletedRowKeys = runtime?.deletedRowKeys ?? []
  const newRows = runtime?.newRows ?? []
  const hasDirtyChanges =
    Object.keys(dirtyEdits).length > 0 || deletedRowKeys.length > 0 || newRows.length > 0

  const displayRows = useMemo(() => {
    const base = result?.rows ?? []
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
            <div className="flex items-center justify-between gap-1 text-slate-400 font-mono text-[11px]">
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
            {c.isPrimaryKey && <span className="text-[10px] text-amber-500 font-bold">PK</span>}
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
                className="w-full h-full px-1.5 bg-sky-500/15 outline outline-1 outline-sky-500 text-xs font-mono"
              />
            )
          }

          return (
            <div
              className={cn(
                'truncate w-full h-full flex items-center cursor-cell font-mono text-[12px]',
                isDirty && 'bg-amber-500/20 text-amber-700 dark:text-amber-300 font-medium',
                rawVal === null && 'text-slate-400 italic'
              )}
              onDoubleClick={() => {
                if (canEdit) {
                  setEditingCell({ rowKey, col: c.name })
                  setEditValue(rawVal === null ? '' : String(rawVal))
                } else {
                  void navigator.clipboard.writeText(rawVal === null ? '' : String(rawVal))
                }
              }}
              title={rawVal === null ? 'NULL' : String(rawVal)}
            >
              {rawVal === null ? 'NULL' : String(rawVal)}
            </div>
          )
        }
      }))
    ]
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [result?.columns, result?.rows.length, canEdit, dirtyEdits, deletedRowKeys, editingCell, editValue])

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
      setPreviewSql(null)
      await fetchTabPage(tab.id)
    } catch (err) {
      addMessage({ level: 'error', text: `Commit failed (rolled back): ${err instanceof Error ? err.message : String(err)}` })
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
    setTimeout(() => setCopiedNotice(false), 1500)
  }

  if (runtime?.loading) {
    return (
      <div className="flex-1 flex items-center justify-center text-xs text-slate-400 gap-2">
        <Loader2 className="w-4 h-4 animate-spin text-sky-500" />
        Running query...
      </div>
    )
  }

  if (runtime?.error) {
    return (
      <div className="flex-1 p-4 text-xs text-rose-500 font-mono bg-rose-500/5 overflow-auto">
        {runtime.error}
      </div>
    )
  }

  if (!result) {
    return (
      <div className="flex-1 flex items-center justify-center text-xs text-slate-400">
        No results yet. Run a query (F5 / Ctrl+Enter) or double-click a table.
      </div>
    )
  }

  const totalPages =
    result.totalRows !== undefined && result.totalRows !== null && result.pageSize
      ? Math.max(1, Math.ceil(result.totalRows / result.pageSize))
      : 1

  return (
    <div className="flex-1 flex flex-col min-h-0 bg-white dark:bg-slate-950">
      {/* Grid toolbar */}
      <div className="h-8 shrink-0 flex items-center justify-between gap-2 px-2 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/70 text-[11px]">
        <div className="flex items-center gap-1.5 min-w-0">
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
                className="h-6 w-48 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono"
              />
              <button
                onClick={() => void fetchTabPage(tab.id, 1, { filterClause: filterInput })}
                className="h-6 px-2 rounded hover:bg-slate-200 dark:hover:bg-slate-800 cursor-pointer"
                title="Refresh"
              >
                <RefreshCw className="w-3 h-3" />
              </button>

              {!canEdit && (
                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-amber-500/10 text-amber-600 dark:text-amber-400">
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
                    className="h-6 px-2 rounded hover:bg-slate-200 dark:hover:bg-slate-800 inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3 h-3" /> Add Row
                  </button>
                  {hasDirtyChanges && (
                    <>
                      <button
                        onClick={() => void handlePreviewSql()}
                        className="h-6 px-2 rounded bg-amber-600 hover:bg-amber-500 text-white inline-flex items-center gap-1 font-medium cursor-pointer"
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
                        className="h-6 px-2 rounded hover:bg-slate-200 dark:hover:bg-slate-800 inline-flex items-center gap-1 text-slate-500 cursor-pointer"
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
            <span className="text-slate-500">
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
                className="h-6 w-6 inline-flex items-center justify-center rounded hover:bg-slate-200 dark:hover:bg-slate-800 disabled:opacity-30 cursor-pointer"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
              <span className="text-slate-500 tabular-nums">
                {runtime?.page ?? 1} / {totalPages}
              </span>
              <button
                disabled={(runtime?.page ?? 1) >= totalPages}
                onClick={() => void fetchTabPage(tab.id, (runtime?.page ?? 1) + 1)}
                className="h-6 w-6 inline-flex items-center justify-center rounded hover:bg-slate-200 dark:hover:bg-slate-800 disabled:opacity-30 cursor-pointer"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {result.columns.length > 0 && (
            <>
              <button
                onClick={() => void handleCopyCsv()}
                className="h-6 px-2 rounded hover:bg-slate-200 dark:hover:bg-slate-800 inline-flex items-center gap-1 cursor-pointer"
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
                className="h-6 px-2 rounded hover:bg-slate-200 dark:hover:bg-slate-800 inline-flex items-center gap-1 cursor-pointer"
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
        <div className="p-4 text-xs font-mono text-emerald-600 dark:text-emerald-400">
          {result.message || 'Statement executed successfully.'}
        </div>
      ) : (
        <div ref={parentRef} className="flex-1 overflow-auto relative">
          <div style={{ minWidth: table.getTotalSize() }}>
            {/* Sticky Header */}
            <div className="sticky top-0 z-10 flex border-b border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-900">
              {table.getFlatHeaders().map((header) => (
                <div
                  key={header.id}
                  style={{ width: header.getSize() }}
                  onClick={header.column.getToggleSortingHandler()}
                  className="shrink-0 h-7 px-2 flex items-center justify-between gap-1 text-[11px] font-semibold text-slate-700 dark:text-slate-300 border-r border-slate-200 dark:border-slate-800 cursor-pointer select-none hover:bg-slate-200/70 dark:hover:bg-slate-800"
                >
                  {flexRender(header.column.columnDef.header, header.getContext())}
                  {header.column.getCanSort() && (
                    <ArrowUpDown className="w-2.5 h-2.5 text-slate-400 shrink-0" />
                  )}
                </div>
              ))}
            </div>

            {/* Virtual Rows */}
            <div style={{ height: rowVirtualizer.getTotalSize(), position: 'relative' }}>
              {rowVirtualizer.getVirtualItems().map((vRow) => {
                const row = rows[vRow.index]
                const isDeleted = deletedRowKeys.includes(String(row.index))
                return (
                  <div
                    key={row.id}
                    className={cn(
                      'group/row absolute left-0 right-0 flex border-b border-slate-100 dark:border-slate-800/70 hover:bg-sky-500/5',
                      vRow.index % 2 === 1 && 'bg-slate-50/50 dark:bg-slate-900/30',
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
                        className="shrink-0 h-full px-2 flex items-center border-r border-slate-100 dark:border-slate-800/70 overflow-hidden"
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
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-2xl rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden">
            <div className="h-10 px-4 flex items-center justify-between border-b border-slate-200 dark:border-slate-800">
              <span className="text-sm font-semibold">
                Preview Transaction SQL ({previewSql.length} statement{previewSql.length === 1 ? '' : 's'})
              </span>
            </div>
            <pre className="p-4 max-h-80 overflow-auto text-xs font-mono bg-slate-950 text-emerald-300">
              {`BEGIN;\n\n${previewSql.join('\n')}\n\nCOMMIT;`}
            </pre>
            <div className="h-12 px-4 flex items-center justify-end gap-2 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60">
              <button
                onClick={() => setPreviewSql(null)}
                className="h-8 px-3 text-xs rounded hover:bg-slate-200 dark:hover:bg-slate-800 cursor-pointer"
              >
                Cancel
              </button>
              <button
                disabled={committing}
                onClick={() => void handleCommit()}
                className="h-8 px-3 text-xs font-medium rounded bg-emerald-600 hover:bg-emerald-500 text-white inline-flex items-center gap-1.5 cursor-pointer"
              >
                {committing && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                Confirm & Commit Transaction
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
