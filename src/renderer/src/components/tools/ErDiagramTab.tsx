import React, { useEffect, useState } from 'react'
import { ReactFlow, Background, Controls, MiniMap, type Node, type Edge } from '@xyflow/react'
import { Loader2, RefreshCw, Sparkles, Download } from 'lucide-react'
import type { ErGraphData, ErTableNode, TabRecord } from '@shared/types'
import { useWorkbenchStore } from '../../stores/workbench'
import { generateDbml } from '../../lib/v4-engines'

interface Props {
  tab: TabRecord
}

const TableNodeCard: React.FC<{ data: { table: ErTableNode } }> = ({ data }) => {
  const { table } = data
  return (
    <div className="min-w-[210px] rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-md overflow-hidden text-xs">
      <div className="px-2.5 py-1.5 bg-sky-600 text-white font-semibold truncate">
        {table.name}
      </div>
      <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-56 overflow-auto">
        {table.columns.map((c) => (
          <div key={c.name} className="px-2.5 py-1 flex items-center justify-between gap-3">
            <span className="font-mono text-slate-800 dark:text-slate-200 truncate">
              {c.isPrimaryKey ? '🔑 ' : ''}
              {c.name}
            </span>
            <span className="text-[10px] text-slate-400 shrink-0">{c.dataType}</span>
          </div>
        ))}
      </div>
    </div>
  )
}

const nodeTypes = { erTable: TableNodeCard }

export const ErDiagramTab: React.FC<Props> = ({ tab }) => {
  const { pushToast } = useWorkbenchStore()
  const [graphData, setGraphData] = useState<ErGraphData | null>(null)
  const [nodes, setNodes] = useState<Node[]>([])
  const [edges, setEdges] = useState<Edge[]>([])
  const [showVirtualFks, setShowVirtualFks] = useState(false)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const load = async (includeVirtual = showVirtualFks): Promise<void> => {
    if (!tab.connectionId || !tab.databaseName) return
    setLoading(true)
    setError(null)
    try {
      const data = await window.api.tools.erGraph(tab.connectionId, tab.databaseName, tab.schemaName)
      setGraphData(data)
      setNodes(
        data.tables.map((t) => ({
          id: t.id,
          type: 'erTable',
          position: { x: t.x, y: t.y },
          data: { table: t }
        }))
      )
      const baseEdges: Edge[] = data.edges.map((e) => ({
        id: e.id,
        source: e.sourceTable,
        target: e.targetTable,
        label: `${e.sourceColumn} → ${e.targetColumn}`,
        animated: true,
        style: { stroke: '#0ea5e9', strokeWidth: 1.5 }
      }))
      // O068: Overlay inferred virtual FKs as dashed amber edges
      if (includeVirtual) {
        const vfks = await window.api.pro
          .inferVirtualFks(tab.connectionId, tab.databaseName, tab.schemaName)
          .catch(() => [])
        const existingKeys = new Set(data.edges.map((e) => `${e.sourceTable}.${e.sourceColumn}`))
        for (const v of vfks) {
          if (existingKeys.has(`${v.sourceTable}.${v.sourceColumn}`)) continue
          baseEdges.push({
            id: `vfk-${v.sourceTable}-${v.sourceColumn}-${v.targetTable}`,
            source: v.sourceTable,
            target: v.targetTable,
            label: `${v.sourceColumn} ⇢ ${v.targetColumn} (virtual)`,
            style: { stroke: '#f59e0b', strokeWidth: 1.5, strokeDasharray: '5 4' }
          })
        }
      }
      setEdges(baseEdges)
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab.id])

  if (loading) {
    return (
      <div className="flex-1 flex items-center justify-center text-xs text-slate-400 gap-2">
        <Loader2 className="w-4 h-4 animate-spin text-sky-500" /> Building ER diagram...
      </div>
    )
  }

  if (error) {
    return <div className="flex-1 p-4 text-xs text-rose-500 font-mono">{error}</div>
  }

  return (
    <div className="flex-1 flex flex-col min-h-0 relative">
      <div className="absolute top-3 right-3 z-10 flex items-center gap-2">
        <span className="px-2 py-1 rounded bg-white/90 dark:bg-slate-900/90 border border-slate-200 dark:border-slate-700 text-[11px] text-slate-600 dark:text-slate-300">
          {nodes.length} table(s) · {edges.length} relation(s)
        </span>
        <button
          onClick={() => {
            const next = !showVirtualFks
            setShowVirtualFks(next)
            void load(next)
          }}
          className={`h-7 px-2.5 rounded border text-xs inline-flex items-center gap-1 cursor-pointer ${
            showVirtualFks
              ? 'bg-amber-500/20 border-amber-500 text-amber-400'
              : 'bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-700'
          }`}
          title="Overlay inferred virtual foreign keys as dashed lines (O068)"
        >
          <Sparkles className="w-3 h-3" /> Virtual FKs
        </button>
        <button
          onClick={async () => {
            if (!graphData) return
            const dbml = generateDbml(
              graphData.tables.map((t) => ({
                name: t.name,
                columns: t.columns.map((c) => ({ name: c.name, dataType: c.dataType, isPk: c.isPrimaryKey })),
                fks: graphData.edges
                  .filter((e) => e.sourceTable === t.name)
                  .map((e) => ({ col: e.sourceColumn, refTable: e.targetTable, refCol: e.targetColumn }))
              }))
            )
            const saved = await window.api.files.saveText(dbml, `${tab.databaseName}.dbml`, 'dbml')
            if (saved) pushToast({ level: 'success', text: `Saved DBML to ${saved}` })
          }}
          className="h-7 px-2.5 rounded bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs inline-flex items-center gap-1 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          title="Export DBML (O068)"
        >
          <Download className="w-3 h-3" /> DBML
        </button>
        <button
          onClick={() => void load()}
          className="h-7 px-2.5 rounded bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs inline-flex items-center gap-1 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
        >
          <RefreshCw className="w-3 h-3" /> Refresh
        </button>
      </div>
      <div className="flex-1">
        <ReactFlow nodes={nodes} edges={edges} nodeTypes={nodeTypes} fitView>
          <Background gap={18} />
          <Controls />
          <MiniMap />
        </ReactFlow>
      </div>
    </div>
  )
}
