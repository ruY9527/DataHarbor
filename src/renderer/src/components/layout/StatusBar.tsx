import React from 'react'
import { Lock, PanelBottomClose, PanelBottomOpen, Server } from 'lucide-react'
import { useWorkbenchStore } from '../../stores/workbench'

export const StatusBar: React.FC = () => {
  const {
    connections,
    statuses,
    activeConnectionId,
    activeTabId,
    tabRuntime,
    httpStatus,
    drawerOpen,
    setDrawerOpen
  } = useWorkbenchStore()

  const activeConn = connections.find((c) => c.id === activeConnectionId)
  const status = activeConnectionId ? statuses[activeConnectionId] : undefined
  const runtime = activeTabId ? tabRuntime[activeTabId] : undefined
  const result = runtime?.result

  return (
    <footer className="h-6 shrink-0 flex items-center justify-between px-3 text-[11px] border-t dh-border dh-surface dh-muted select-none">
      <div className="flex items-center gap-3 min-w-0">
        <span className="inline-flex items-center gap-1.5">
          <span
            className={`w-1.5 h-1.5 rounded-full ${
              status?.connected ? 'bg-emerald-500' : 'bg-slate-400/70'
            }`}
          />
          <span className={status?.connected ? 'text-emerald-500 font-medium' : ''}>
            {status?.connected ? 'Connected' : 'Disconnected'}
          </span>
          {status?.connected && status.version && (
            <span className="truncate max-w-[180px] dh-subtle">{status.version}</span>
          )}
          {status?.connected && status.latencyMs !== undefined && (
            <span className="tabular-nums dh-subtle">{status.latencyMs}ms</span>
          )}
        </span>

        {result && (
          <>
            <span className="opacity-30">|</span>
            <span className="tabular-nums">
              {result.rowCount.toLocaleString()} row(s)
              {result.totalRows !== undefined && result.totalRows !== null
                ? ` / ${result.totalRows.toLocaleString()}`
                : ''}
            </span>
            <span className="tabular-nums dh-subtle">{result.durationMs}ms</span>
            {result.truncated && (
              <span className="text-amber-500">Limit {result.limitApplied}</span>
            )}
          </>
        )}

        {activeConn?.readOnly && (
          <>
            <span className="opacity-30">|</span>
            <span className="inline-flex items-center gap-1 text-amber-500 font-medium">
              <Lock className="w-2.5 h-2.5" /> Read-Only
            </span>
          </>
        )}
      </div>

      <div className="flex items-center gap-3">
        {httpStatus.running && (
          <span className="inline-flex items-center gap-1 text-blue-500 tabular-nums">
            <Server className="w-3 h-3" /> API :{httpStatus.port}
          </span>
        )}
        <span className="dh-subtle">UTF-8</span>
        <button
          onClick={() => setDrawerOpen(!drawerOpen)}
          className="inline-flex items-center gap-1 hover:text-current cursor-pointer"
          title="Toggle Bottom Drawer"
        >
          {drawerOpen ? (
            <PanelBottomClose className="w-3.5 h-3.5" />
          ) : (
            <PanelBottomOpen className="w-3.5 h-3.5" />
          )}
          Panel
        </button>
      </div>
    </footer>
  )
}
