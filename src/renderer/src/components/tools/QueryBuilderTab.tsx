import React, { useEffect, useState } from 'react'
import { Play, Layers, Plus, Trash2 } from 'lucide-react'
import type { ObjectMeta, TableSchema } from '@shared/types'
import { useWorkbenchStore } from '../../stores/workbench'

/**
 * F300 + O030 + O067: Visual Query Builder with Multi-Table JOIN (FK auto-suggest) & GROUP BY / Aggregates.
 */
export const QueryBuilderTab: React.FC = () => {
  const { activeConnectionId, activeDatabase, pendingToolTable, clearPendingToolTable, openSqlTab, pushToast } =
    useWorkbenchStore()
  const [tables, setTables] = useState<ObjectMeta[]>([])
  const [selectedTable, setSelectedTable] = useState('')
  const [schema, setSchema] = useState<TableSchema | null>(null)
  const [checkedCols, setCheckedCols] = useState<string[]>([])
  const [joins, setJoins] = useState<{ type: 'INNER JOIN' | 'LEFT JOIN'; table: string; onClause: string }[]>([])
  const [aggregates, setAggregates] = useState<{ fn: 'COUNT' | 'SUM' | 'AVG' | 'MAX' | 'MIN'; col: string; alias: string }[]>([])
  const [groupByCols, setGroupByCols] = useState<string[]>([])
  const [filters, setFilters] = useState<{ col: string; op: string; val: string }[]>([])
  const [orderCol, setOrderCol] = useState('')
  const [orderDir, setOrderDir] = useState<'ASC' | 'DESC'>('ASC')
  const [limit, setLimit] = useState(100)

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
    setJoins([])
    setAggregates([])
    setGroupByCols([])
    setOrderCol('')
  }

  useEffect(() => {
    if (!activeConnectionId || !activeDatabase) return
    void window.api.metadata
      .listObjects(activeConnectionId, activeDatabase)
      .then((objs) => setTables(objs.filter((o) => o.type === 'table' || o.type === 'view')))
      .catch(() => undefined)
  }, [activeConnectionId, activeDatabase])

  // O030: Auto-load table passed from ObjectExplorer right-click
  useEffect(() => {
    if (pendingToolTable && activeConnectionId && activeDatabase) {
      const target = pendingToolTable
      clearPendingToolTable()
      void handleSelectTable(target)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingToolTable, activeConnectionId, activeDatabase])

  const generatedSql = (() => {
    if (!selectedTable) return '-- Select a table on the left to start building a visual query.'
    const selectItems: string[] = []
    for (const c of checkedCols) selectItems.push(`${selectedTable}.${c}`)
    for (const a of aggregates) {
      if (a.col) selectItems.push(`${a.fn}(${a.col})${a.alias ? ` AS ${a.alias}` : ''}`)
    }
    const colsSql = selectItems.length > 0 ? selectItems.join(', ') : '*'
    const joinSql = joins
      .filter((j) => j.table)
      .map((j) => `\n${j.type} ${j.table} ON ${j.onClause || `${selectedTable}.id = ${j.table}.${selectedTable}_id`}`)
      .join('')
    const whereParts = filters
      .filter((f) => f.col)
      .map((f) => {
        if (f.op === 'IS NULL' || f.op === 'IS NOT NULL') return `${f.col} ${f.op}`
        const lit = /^-?\d+(\.\d+)?$/.test(f.val) ? f.val : `'${f.val.replace(/'/g, "''")}'`
        return `${f.col} ${f.op} ${lit}`
      })
    const whereSql = whereParts.length > 0 ? `\nWHERE ${whereParts.join('\n  AND ')}` : ''
    const groupSql = groupByCols.length > 0 ? `\nGROUP BY ${groupByCols.join(', ')}` : ''
    const orderSql = orderCol ? `\nORDER BY ${orderCol} ${orderDir}` : ''
    return `SELECT ${colsSql}\nFROM ${selectedTable}${joinSql}${whereSql}${groupSql}${orderSql}\nLIMIT ${limit};`
  })()

  return (
    <div className="flex-1 flex min-h-0 dh-editor text-xs">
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

      <div className="flex-1 p-4 overflow-auto space-y-4">
        <div className="font-semibold text-sm">F300/O067: Visual Query Builder (Multi-JOIN &amp; GROUP BY)</div>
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

            {/* O067: Multi-Table JOIN with FK ON Auto-Suggest */}
            <div className="p-3 rounded-lg border dh-border dh-surface space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-semibold">2. Multi-Table JOIN (O067)</span>
                <button
                  onClick={() => {
                    const fk = schema.foreignKeys[0]
                    const defaultTbl = fk?.referencedTable ?? tables.find((t) => t.name !== selectedTable)?.name ?? ''
                    const defaultOn = fk
                      ? `${selectedTable}.${fk.column} = ${fk.referencedTable}.${fk.referencedColumn}`
                      : defaultTbl
                        ? `${selectedTable}.id = ${defaultTbl}.${selectedTable}_id`
                        : ''
                    setJoins((p) => [...p, { type: 'LEFT JOIN', table: defaultTbl, onClause: defaultOn }])
                  }}
                  className="px-2 py-0.5 rounded border dh-border inline-flex items-center gap-1 cursor-pointer"
                >
                  <Plus className="w-3 h-3" /> Add JOIN
                </button>
              </div>
              {joins.map((j, idx) => (
                <div key={idx} className="flex items-center gap-2">
                  <select
                    value={j.type}
                    onChange={(e) =>
                      setJoins((p) => p.map((x, i) => (i === idx ? { ...x, type: e.target.value as 'INNER JOIN' | 'LEFT JOIN' } : x)))
                    }
                    className="px-2 py-1 rounded border dh-border dh-editor"
                  >
                    <option value="LEFT JOIN">LEFT JOIN</option>
                    <option value="INNER JOIN">INNER JOIN</option>
                  </select>
                  <select
                    value={j.table}
                    onChange={(e) => {
                      const tName = e.target.value
                      const fk = schema.foreignKeys.find((f) => f.referencedTable === tName)
                      const onClause = fk
                        ? `${selectedTable}.${fk.column} = ${tName}.${fk.referencedColumn}`
                        : `${selectedTable}.id = ${tName}.${selectedTable}_id`
                      setJoins((p) => p.map((x, i) => (i === idx ? { ...x, table: tName, onClause } : x)))
                    }}
                    className="px-2 py-1 rounded border dh-border dh-editor"
                  >
                    <option value="">Select table...</option>
                    {tables.filter((t) => t.name !== selectedTable).map((t) => (
                      <option key={t.name} value={t.name}>{t.name}</option>
                    ))}
                  </select>
                  <input
                    value={j.onClause}
                    onChange={(e) => setJoins((p) => p.map((x, i) => (i === idx ? { ...x, onClause: e.target.value } : x)))}
                    placeholder="ON a.id = b.a_id"
                    className="flex-1 px-2 py-1 rounded border dh-border dh-editor font-mono"
                  />
                  <button onClick={() => setJoins((p) => p.filter((_, i) => i !== idx))} className="text-rose-400 cursor-pointer">
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>

            {/* O067: Aggregates & GROUP BY */}
            <div className="p-3 rounded-lg border dh-border dh-surface space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-semibold">3. Aggregates &amp; GROUP BY (O067)</span>
                <button
                  onClick={() =>
                    setAggregates((p) => [
                      ...p,
                      { fn: 'COUNT', col: schema.columns[0]?.name || '*', alias: 'cnt' }
                    ])
                  }
                  className="px-2 py-0.5 rounded border dh-border inline-flex items-center gap-1 cursor-pointer"
                >
                  <Plus className="w-3 h-3" /> Add Aggregate
                </button>
              </div>
              {aggregates.map((a, idx) => (
                <div key={idx} className="flex items-center gap-2">
                  <select
                    value={a.fn}
                    onChange={(e) =>
                      setAggregates((p) => p.map((x, i) => (i === idx ? { ...x, fn: e.target.value as typeof a.fn } : x)))
                    }
                    className="px-2 py-1 rounded border dh-border dh-editor"
                  >
                    {(['COUNT', 'SUM', 'AVG', 'MAX', 'MIN'] as const).map((fn) => (
                      <option key={fn} value={fn}>{fn}</option>
                    ))}
                  </select>
                  <select
                    value={a.col}
                    onChange={(e) => setAggregates((p) => p.map((x, i) => (i === idx ? { ...x, col: e.target.value } : x)))}
                    className="px-2 py-1 rounded border dh-border dh-editor"
                  >
                    <option value="*">*</option>
                    {schema.columns.map((c) => <option key={c.name} value={c.name}>{c.name}</option>)}
                  </select>
                  <input
                    value={a.alias}
                    onChange={(e) => setAggregates((p) => p.map((x, i) => (i === idx ? { ...x, alias: e.target.value } : x)))}
                    placeholder="alias"
                    className="w-32 px-2 py-1 rounded border dh-border dh-editor font-mono"
                  />
                  <button onClick={() => setAggregates((p) => p.filter((_, i) => i !== idx))} className="text-rose-400 cursor-pointer">
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
              <div className="flex flex-wrap items-center gap-1.5 pt-1">
                <span className="dh-muted">GROUP BY:</span>
                {schema.columns.map((c) => (
                  <label key={c.name} className="inline-flex items-center gap-1 px-2 py-0.5 rounded border dh-border cursor-pointer">
                    <input
                      type="checkbox"
                      checked={groupByCols.includes(c.name)}
                      onChange={(e) =>
                        setGroupByCols((prev) =>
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
                <span className="font-semibold">4. WHERE Filters</span>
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
