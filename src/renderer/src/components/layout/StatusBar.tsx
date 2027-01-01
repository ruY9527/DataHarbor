import React from 'react'
import { Lock, PanelBottomClose, PanelBottomOpen, Wifi, WifiOff, Server } from 'lucide-react'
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
    <footer className="h-6 shrink-0 flex items-center justify-between px-3 text-[11px] border-t border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-900 text-slate-600 dark:text-slate-400 select-none">
      <div className="flex items-center gap-3 min-w-0">
        <span className="inline-flex items-center gap-1.5">
          {status?.connected ? (
            <>
              <Wifi className="w-3 h-3 text-emerald-500" />
              <span className="text-emerald-600 dark:text-emerald-400 font-medium">Connected</span>
              {status.version && <span className="truncate max-w-[180px]">{status.version}</span>}
              {status.latencyMs !== undefined && <span>{status.latencyMs}ms</span>}
            </>
          ) : (
            <>
              <WifiOff className="w-3 h-3 text-slate-400" />
              <span>Disconnected</span>
            </>
          )}
        </span>

        {result && (
          <>
            <span className="text-slate-300 dark:text-slate-700">|</span>
            <span>
              {result.rowCount.toLocaleString()} row(s)
              {result.totalRows !== undefined && result.totalRows !== null
                ? ` / ${result.totalRows.toLocaleString()} total`
                : ''}
            </span>
            <span>{result.durationMs}ms</span>
            {result.truncated && (
              <span className="text-amber-500">Limited to {result.limitApplied}</span>
            )}
          </>
        )}

        {activeConn?.readOnly && (
          <>
            <span className="text-slate-300 dark:text-slate-700">|</span>
            <span className="inline-flex items-center gap-1 text-amber-600 dark:text-amber-400 font-medium">
              <Lock className="w-2.5 h-2.5" /> Read-Only Mode
            </span>
          </>
        )}
      </div>

      <div className="flex items-center gap-3">
        {httpStatus.running && (
          <span className="inline-flex items-center gap-1 text-sky-500">
            <Server className="w-3 h-3" /> API :{httpStatus.port}
          </span>
        )}
        <span>UTF-8</span>
        <button
          onClick={() => setDrawerOpen(!drawerOpen)}
          className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-slate-200 cursor-pointer"
          title="Toggle Bottom Drawer"
        >
          {drawerOpen ? (
            <PanelBottomClose className="w-3.5 h-3.5" />
          ) : (
            <PanelBottomOpen className="w-3.5 h-3.5" />
          )}
          Drawer
        </button>
      </div>
    </footer>
  )
}
