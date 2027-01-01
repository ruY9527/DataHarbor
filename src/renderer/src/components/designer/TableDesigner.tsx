import React, { useEffect, useState } from 'react'
import { Plus, Trash2, Eye, Check, Loader2 } from 'lucide-react'
import type { ColumnMeta, IndexMeta, TabRecord } from '@shared/types'
import { useWorkbenchStore } from '../../stores/workbench'

interface Props {
  tab: TabRecord
}

export const TableDesigner: React.FC<Props> = ({ tab }) => {
  const { addMessage, loadObjects } = useWorkbenchStore()
  const isNew = tab.sqlContent === 'new' || !tab.tableName

  const [tableName, setTableName] = useState(tab.tableName || 'new_table')
  const [columns, setColumns] = useState<ColumnMeta[]>(
    isNew
      ? [
          {
            name: 'id',
            dataType: 'INTEGER',
            nullable: false,
            defaultValue: null,
            isPrimaryKey: true,
            isAutoIncrement: true,
            ordinalPosition: 0
          },
          {
            name: 'name',
            dataType: 'VARCHAR(255)',
            nullable: false,
            defaultValue: null,
            isPrimaryKey: false,
            isAutoIncrement: false,
            ordinalPosition: 1
          }
        ]
      : []
  )
  const [indexes, setIndexes] = useState<IndexMeta[]>([])
  const [droppedColumns, setDroppedColumns] = useState<string[]>([])
  const [previewSql, setPreviewSql] = useState<string[] | null>(null)
  const [loading, setLoading] = useState(!isNew)
  const [applying, setApplying] = useState(false)

  useEffect(() => {
    if (isNew || !tab.connectionId || !tab.tableName) return
    setLoading(true)
    void window.api.metadata
      .describeTable(
        tab.connectionId,
        { database: tab.databaseName, schema: tab.schemaName, table: tab.tableName },
        true
      )
      .then((schema) => {
        setColumns(schema.columns)
        setIndexes(schema.indexes)
      })
      .catch((err) => {
        addMessage({ level: 'error', text: err instanceof Error ? err.message : String(err) })
      })
      .finally(() => setLoading(false))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab.id])

  const updateCol = (idx: number, patch: Partial<ColumnMeta>): void => {
    setColumns((prev) => prev.map((c, i) => (i === idx ? { ...c, ...patch } : c)))
  }

  const handlePreview = async (): Promise<void> => {
    if (!tab.connectionId) return
    try {
      const sqls = await window.api.query.previewTableDdl(tab.connectionId, {
        target: { database: tab.databaseName, schema: tab.schemaName, table: tableName },
        isNewTable: isNew,
        columns,
        indexes,
        droppedColumns
      })
      setPreviewSql(sqls)
    } catch (err) {
      addMessage({ level: 'error', text: err instanceof Error ? err.message : String(err) })
    }
  }

  const handleApply = async (): Promise<void> => {
    if (!tab.connectionId) return
    setApplying(true)
    try {
      const res = await window.api.query.applyTableDdl(tab.connectionId, {
        target: { database: tab.databaseName, schema: tab.schemaName, table: tableName },
        isNewTable: isNew,
        columns,
        indexes,
        droppedColumns
      })
      addMessage({
        level: 'success',
        text: `Applied ${res.statements.length} DDL statement(s) on "${tableName}".`,
        durationMs: res.durationMs
      })
      setPreviewSql(null)
      await loadObjects(tab.connectionId, tab.databaseName, tab.schemaName, true)
    } catch (err) {
      addMessage({ level: 'error', text: err instanceof Error ? err.message : String(err) })
    } finally {
      setApplying(false)
    }
  }

  if (loading) {
    return (
      <div className="flex-1 flex items-center justify-center text-xs text-slate-400 gap-2">
        <Loader2 className="w-4 h-4 animate-spin text-sky-500" /> Loading table schema...
      </div>
    )
  }

  return (
    <div className="flex-1 flex flex-col min-h-0 p-4 overflow-auto space-y-4 bg-white dark:bg-slate-950 text-xs">
      <div className="flex items-center justify-between gap-4">
        <div className="flex items-center gap-2">
          <span className="text-slate-500">Table Name:</span>
          <input
            value={tableName}
            disabled={!isNew}
            onChange={(e) => setTableName(e.target.value)}
            className="h-8 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono disabled:opacity-70"
          />
          <span className="text-slate-400">in {tab.databaseName}</span>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() =>
              setColumns((prev) => [
                ...prev,
                {
                  name: `col_${prev.length + 1}`,
                  dataType: 'VARCHAR(255)',
                  nullable: true,
                  defaultValue: null,
                  isPrimaryKey: false,
                  isAutoIncrement: false,
                  ordinalPosition: prev.length
                }
              ])
            }
            className="h-7 px-2.5 rounded border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-1 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" /> Add Column
          </button>
          <button
            onClick={() => void handlePreview()}
            className="h-7 px-3 rounded bg-sky-600 hover:bg-sky-500 text-white inline-flex items-center gap-1 font-medium cursor-pointer"
          >
            <Eye className="w-3.5 h-3.5" /> Preview DDL
          </button>
        </div>
      </div>

      {/* Columns table */}
      <div className="rounded border border-slate-200 dark:border-slate-800 overflow-hidden">
        <table className="w-full text-left border-collapse">
          <thead className="bg-slate-100 dark:bg-slate-900 text-[11px] uppercase text-slate-500">
            <tr>
              <th className="p-2">Name</th>
              <th className="p-2">Type</th>
              <th className="p-2 w-16 text-center">PK</th>
              <th className="p-2 w-20 text-center">Nullable</th>
              <th className="p-2 w-20 text-center">Auto Inc</th>
              <th className="p-2">Default</th>
              <th className="p-2 w-12"></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
            {columns.map((col, idx) => (
              <tr key={idx}>
                <td className="p-1.5">
                  <input
                    value={col.name}
                    onChange={(e) => updateCol(idx, { name: e.target.value })}
                    className="w-full h-7 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono"
                  />
                </td>
                <td className="p-1.5">
                  <input
                    value={col.dataType}
                    onChange={(e) => updateCol(idx, { dataType: e.target.value })}
                    className="w-full h-7 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono"
                  />
                </td>
                <td className="p-1.5 text-center">
                  <input
                    type="checkbox"
                    checked={col.isPrimaryKey}
                    onChange={(e) => updateCol(idx, { isPrimaryKey: e.target.checked })}
                  />
                </td>
                <td className="p-1.5 text-center">
                  <input
                    type="checkbox"
                    checked={col.nullable}
                    onChange={(e) => updateCol(idx, { nullable: e.target.checked })}
                  />
                </td>
                <td className="p-1.5 text-center">
                  <input
                    type="checkbox"
                    checked={col.isAutoIncrement}
                    onChange={(e) => updateCol(idx, { isAutoIncrement: e.target.checked })}
                  />
                </td>
                <td className="p-1.5">
                  <input
                    value={col.defaultValue ?? ''}
                    onChange={(e) =>
                      updateCol(idx, { defaultValue: e.target.value || null })
                    }
                    placeholder="NULL"
                    className="w-full h-7 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono"
                  />
                </td>
                <td className="p-1.5 text-center">
                  <button
                    onClick={() => {
                      if (!isNew) setDroppedColumns((d) => [...d, col.name])
                      setColumns((prev) => prev.filter((_, i) => i !== idx))
                    }}
                    className="p-1 rounded hover:bg-rose-500/15 text-rose-500 cursor-pointer"
                    title="Drop column"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Indexes section */}
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <h3 className="font-semibold text-slate-700 dark:text-slate-300">Indexes</h3>
          <button
            onClick={() =>
              setIndexes((prev) => [
                ...prev,
                {
                  name: `idx_${tableName}_${prev.length + 1}`,
                  columns: columns[0] ? [columns[0].name] : [],
                  isUnique: false,
                  isPrimary: false
                }
              ])
            }
            className="h-6 px-2 rounded border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-1 cursor-pointer"
          >
            <Plus className="w-3 h-3" /> Add Index
          </button>
        </div>
        <div className="space-y-1.5">
          {indexes.map((idx, i) => (
            <div
              key={i}
              className="flex items-center gap-2 p-2 rounded border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60"
            >
              <input
                value={idx.name}
                disabled={idx.isPrimary}
                onChange={(e) =>
                  setIndexes((prev) =>
                    prev.map((x, j) => (j === i ? { ...x, name: e.target.value } : x))
                  )
                }
                className="h-7 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono"
              />
              <input
                value={idx.columns.join(', ')}
                disabled={idx.isPrimary}
                onChange={(e) =>
                  setIndexes((prev) =>
                    prev.map((x, j) =>
                      j === i
                        ? { ...x, columns: e.target.value.split(',').map((s) => s.trim()).filter(Boolean) }
                        : x
                    )
                  )
                }
                placeholder="col1, col2"
                className="flex-1 h-7 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono"
              />
              <label className="inline-flex items-center gap-1">
                <input
                  type="checkbox"
                  disabled={idx.isPrimary}
                  checked={idx.isUnique}
                  onChange={(e) =>
                    setIndexes((prev) =>
                      prev.map((x, j) => (j === i ? { ...x, isUnique: e.target.checked } : x))
                    )
                  }
                />
                Unique
              </label>
            </div>
          ))}
        </div>
      </div>

      {/* Preview DDL */}
      {previewSql && (
        <div className="rounded-lg border border-sky-500/40 bg-slate-950 p-3 space-y-2">
          <div className="text-[11px] font-medium text-sky-400">Generated DDL Preview</div>
          <pre className="text-xs font-mono text-emerald-300 overflow-auto max-h-60">
            {previewSql.join('\n\n') || '-- No changes detected.'}
          </pre>
          <div className="flex justify-end gap-2">
            <button
              onClick={() => setPreviewSql(null)}
              className="h-7 px-3 rounded text-slate-300 hover:bg-slate-800 cursor-pointer"
            >
              Close
            </button>
            {previewSql.length > 0 && (
              <button
                disabled={applying}
                onClick={() => void handleApply()}
                className="h-7 px-3 rounded bg-emerald-600 hover:bg-emerald-500 text-white inline-flex items-center gap-1 font-medium cursor-pointer"
              >
                {applying ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
                Execute DDL
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
