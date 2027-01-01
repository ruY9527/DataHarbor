import React, { useEffect, useState } from 'react'
import { ReactFlow, Background, Controls, MiniMap, type Node, type Edge } from '@xyflow/react'
import { Loader2, RefreshCw } from 'lucide-react'
import type { ErTableNode, TabRecord } from '@shared/types'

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
  const [nodes, setNodes] = useState<Node[]>([])
  const [edges, setEdges] = useState<Edge[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const load = async (): Promise<void> => {
    if (!tab.connectionId || !tab.databaseName) return
    setLoading(true)
    setError(null)
    try {
      const data = await window.api.tools.erGraph(tab.connectionId, tab.databaseName, tab.schemaName)
      setNodes(
        data.tables.map((t) => ({
          id: t.id,
          type: 'erTable',
          position: { x: t.x, y: t.y },
          data: { table: t }
        }))
      )
      setEdges(
        data.edges.map((e) => ({
          id: e.id,
          source: e.sourceTable,
          target: e.targetTable,
          label: `${e.sourceColumn} → ${e.targetColumn}`,
          animated: true,
          style: { stroke: '#0ea5e9', strokeWidth: 1.5 }
        }))
      )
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
