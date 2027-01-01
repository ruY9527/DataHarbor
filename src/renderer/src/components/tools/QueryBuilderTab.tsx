import React, { useEffect, useState } from 'react'
import { Play, Layers, Plus, Trash2 } from 'lucide-react'
import type { ObjectMeta, TableSchema } from '@shared/types'
import { useWorkbenchStore } from '../../stores/workbench'

/**
 * F300: Visual Query Builder — Zero-code interactive SQL generator.
 * Pick tables, check columns, add WHERE filters, GROUP BY, ORDER BY, LIMIT, and execute directly.
 */
export const QueryBuilderTab: React.FC = () => {
  const { activeConnectionId, activeDatabase, openSqlTab, pushToast } = useWorkbenchStore()
  const [tables, setTables] = useState<ObjectMeta[]>([])
  const [selectedTable, setSelectedTable] = useState('')
  const [schema, setSchema] = useState<TableSchema | null>(null)
  const [checkedCols, setCheckedCols] = useState<string[]>([])
  const [filters, setFilters] = useState<{ col: string; op: string; val: string }[]>([])
  const [orderCol, setOrderCol] = useState('')
  const [orderDir, setOrderDir] = useState<'ASC' | 'DESC'>('ASC')
  const [limit, setLimit] = useState(100)

  useEffect(() => {
    if (!activeConnectionId || !activeDatabase) return
    void window.api.metadata
      .listObjects(activeConnectionId, activeDatabase)
      .then((objs) => setTables(objs.filter((o) => o.type === 'table' || o.type === 'view')))
      .catch(() => undefined)
  }, [activeConnectionId, activeDatabase])

  const handleSelectTable = async (name: string): Promise<void> => {
    setSelectedTable(name)
    if (!activeConnectionId || !activeDatabase || !name) return
    const desc = await window.api.metadata.describeTable(activeConnectionId, {
      database: activeDatabase,
      table: name
    })
    setSchema(desc)
    setCheckedCols(desc.columns.map((c) => c.name))
    setFilters([])
    setOrderCol('')
  }

  const generatedSql = (() => {
    if (!selectedTable) return '-- Select a table on the left to start building a visual query.'
    const colsSql = checkedCols.length > 0 ? checkedCols.join(', ') : '*'
    const whereParts = filters
      .filter((f) => f.col)
      .map((f) => {
        if (f.op === 'IS NULL' || f.op === 'IS NOT NULL') return `${f.col} ${f.op}`
        const lit = /^-?\d+(\.\d+)?$/.test(f.val) ? f.val : `'${f.val.replace(/'/g, "''")}'`
        return `${f.col} ${f.op} ${lit}`
      })
    const whereSql = whereParts.length > 0 ? `\nWHERE ${whereParts.join('\n  AND ')}` : ''
    const orderSql = orderCol ? `\nORDER BY ${orderCol} ${orderDir}` : ''
    return `SELECT ${colsSql}\nFROM ${selectedTable}${whereSql}${orderSql}\nLIMIT ${limit};`
  })()

  return (
    <div className="flex-1 flex min-h-0 dh-editor text-xs">
      {/* Left: Tables */}
      <div className="w-56 border-r dh-border dh-sidebar p-3 overflow-auto space-y-1">
        <div className="font-semibold mb-2 inline-flex items-center gap-1.5">
          <Layers className="w-3.5 h-3.5 text-blue-400" /> Tables ({tables.length})
        </div>
        {tables.map((t) => (
          <button
            key={t.name}
            onClick={() => void handleSelectTable(t.name)}
            className={`w-full text-left px-2 py-1.5 rounded truncate cursor-pointer ${
              selectedTable === t.name ? 'bg-blue-600 text-white' : 'dh-muted hover:bg-slate-500/12'
            }`}
          >
            {t.name}
          </button>
        ))}
      </div>

      {/* Right: Visual Config + Live SQL */}
      <div className="flex-1 p-4 overflow-auto space-y-4">
        <div className="font-semibold text-sm">F300: Visual Query Builder</div>
        {schema && (
          <>
            <div className="p-3 rounded-lg border dh-border dh-surface space-y-2">
              <div className="font-semibold">1. Select Columns</div>
              <div className="flex flex-wrap gap-2">
                {schema.columns.map((c) => (
                  <label key={c.name} className="inline-flex items-center gap-1.5 px-2 py-1 rounded border dh-border cursor-pointer">
                    <input
                      type="checkbox"
                      checked={checkedCols.includes(c.name)}
                      onChange={(e) =>
                        setCheckedCols((prev) =>
                          e.target.checked ? [...prev, c.name] : prev.filter((x) => x !== c.name)
                        )
                      }
                    />
                    <span className="font-mono">{c.name}</span>
                  </label>
                ))}
              </div>
            </div>

            <div className="p-3 rounded-lg border dh-border dh-surface space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-semibold">2. WHERE Filters</span>
                <button
                  onClick={() =>
                    setFilters((p) => [...p, { col: schema.columns[0]?.name || '', op: '=', val: '' }])
                  }
                  className="px-2 py-0.5 rounded border dh-border inline-flex items-center gap-1 cursor-pointer"
                >
                  <Plus className="w-3 h-3" /> Add Condition
                </button>
              </div>
              {filters.map((f, idx) => (
                <div key={idx} className="flex items-center gap-2">
                  <select
                    value={f.col}
                    onChange={(e) => setFilters((p) => p.map((x, i) => (i === idx ? { ...x, col: e.target.value } : x)))}
                    className="px-2 py-1 rounded border dh-border dh-editor"
                  >
                    {schema.columns.map((c) => <option key={c.name} value={c.name}>{c.name}</option>)}
                  </select>
                  <select
                    value={f.op}
                    onChange={(e) => setFilters((p) => p.map((x, i) => (i === idx ? { ...x, op: e.target.value } : x)))}
                    className="px-2 py-1 rounded border dh-border dh-editor"
                  >
                    {['=', '!=', '>', '>=', '<', '<=', 'LIKE', 'IS NULL', 'IS NOT NULL'].map((op) => (
                      <option key={op} value={op}>{op}</option>
                    ))}
                  </select>
                  {f.op !== 'IS NULL' && f.op !== 'IS NOT NULL' && (
                    <input
                      value={f.val}
                      onChange={(e) => setFilters((p) => p.map((x, i) => (i === idx ? { ...x, val: e.target.value } : x)))}
                      placeholder="value"
                      className="flex-1 px-2 py-1 rounded border dh-border dh-editor"
                    />
                  )}
                  <button onClick={() => setFilters((p) => p.filter((_, i) => i !== idx))} className="text-rose-400 cursor-pointer">
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>

            <div className="flex items-center gap-3">
              <label className="flex items-center gap-1.5">
                Order By:
                <select value={orderCol} onChange={(e) => setOrderCol(e.target.value)} className="px-2 py-1 rounded border dh-border dh-surface">
                  <option value="">(None)</option>
                  {schema.columns.map((c) => <option key={c.name} value={c.name}>{c.name}</option>)}
                </select>
              </label>
              <select value={orderDir} onChange={(e) => setOrderDir(e.target.value as 'ASC' | 'DESC')} className="px-2 py-1 rounded border dh-border dh-surface">
                <option value="ASC">ASC</option>
                <option value="DESC">DESC</option>
              </select>
              <label className="flex items-center gap-1.5">
                Limit:
                <input type="number" value={limit} onChange={(e) => setLimit(Number(e.target.value))} className="w-20 px-2 py-1 rounded border dh-border dh-surface" />
              </label>
            </div>
          </>
        )}

        <div className="p-3 rounded-lg border dh-border dh-surface space-y-2">
          <div className="flex items-center justify-between">
            <span className="font-semibold">Live Generated SQL</span>
            <button
              onClick={() => {
                if (!selectedTable) {
                  pushToast({ level: 'warn', text: 'Select a table first.' })
                  return
                }
                openSqlTab(activeConnectionId, activeDatabase, generatedSql, `qb_${selectedTable}.sql`)
              }}
              className="px-3 py-1 rounded bg-emerald-600 text-white inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Play className="w-3.5 h-3.5" /> Open in SQL Editor
            </button>
          </div>
          <pre className="p-2.5 rounded bg-black/25 font-mono text-[11px] whitespace-pre-wrap">{generatedSql}</pre>
        </div>
      </div>
    </div>
  )
}
