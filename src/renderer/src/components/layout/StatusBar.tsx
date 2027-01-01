import React, { useEffect, useState } from 'react'
import { Lock, PanelBottomClose, PanelBottomOpen, RefreshCw, Server, Unlock } from 'lucide-react'
import { useWorkbenchStore } from '../../stores/workbench'

/**
 * O005: Live countdown badge for Temporary Write Window + 1-click re-lock.
 * O006: Persistent "TX Active" pulsing badge with quick COMMIT / ROLLBACK buttons.
 * O013: Displays reconnecting spinner when exponential backoff auto-reconnect is running.
 */
export const StatusBar: React.FC = () => {
  const {
    connections,
    statuses,
    activeConnectionId,
    activeTabId,
    tabRuntime,
    httpStatus,
    drawerOpen,
    setDrawerOpen,
    tempWriteWindows,
    setTempWriteWindow,
    txActiveByConn,
    setTxActive,
    pushToast
  } = useWorkbenchStore()

  const [now, setNow] = useState(Date.now())

  const activeConn = connections.find((c) => c.id === activeConnectionId)
  const status = activeConnectionId ? statuses[activeConnectionId] : undefined
  const runtime = activeTabId ? tabRuntime[activeTabId] : undefined
  const result = runtime?.result

  const expiresAt = activeConnectionId ? tempWriteWindows[activeConnectionId] ?? 0 : 0
  const remainingSec = Math.max(0, Math.ceil((expiresAt - now) / 1000))
  const txActive = activeConnectionId ? Boolean(txActiveByConn[activeConnectionId]) : false

  useEffect(() => {
    if (expiresAt <= Date.now()) return
    const timer = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [expiresAt])

  const relockNow = async (): Promise<void> => {
    if (!activeConnectionId) return
    await window.api.v3.tempWriteWindow(activeConnectionId, 0)
    setTempWriteWindow(activeConnectionId, 0)
    pushToast({ level: 'info', text: 'Re-locked Read-Only protection immediately.' })
  }

  const quickTx = async (action: 'commit' | 'rollback'): Promise<void> => {
    if (!activeConnectionId) return
    try {
      const st = await window.api.query.txAction(activeConnectionId, action)
      setTxActive(activeConnectionId, st.active)
      pushToast({ level: 'success', text: `Transaction ${action.toUpperCase()} executed.` })
    } catch (err) {
      pushToast({ level: 'error', text: err instanceof Error ? err.message : String(err) })
    }
  }

  return (
    <footer className="h-6 shrink-0 flex items-center justify-between px-3 text-[11px] border-t dh-border dh-surface dh-muted select-none">
      <div className="flex items-center gap-3 min-w-0">
        <span className="inline-flex items-center gap-1.5">
          {status?.reconnecting ? (
            <RefreshCw className="w-3 h-3 text-amber-400 animate-spin" />
          ) : (
            <span
              className={`w-1.5 h-1.5 rounded-full ${
                status?.connected ? 'bg-emerald-500' : 'bg-slate-400/70'
              }`}
            />
          )}
          <span
            className={
              status?.reconnecting
                ? 'text-amber-400 font-medium'
                : status?.connected
                  ? 'text-emerald-500 font-medium'
                  : ''
            }
          >
            {status?.reconnecting ? 'Reconnecting...' : status?.connected ? 'Connected' : 'Disconnected'}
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

        {/* O005: Temporary Write Window live countdown */}
        {remainingSec > 0 ? (
          <>
            <span className="opacity-30">|</span>
            <span className="inline-flex items-center gap-1.5 px-1.5 py-0.2 rounded bg-rose-500/20 text-rose-400 font-semibold tabular-nums">
              <Unlock className="w-2.5 h-2.5" /> Write Unlocked ({Math.floor(remainingSec / 60)}:
              {String(remainingSec % 60).padStart(2, '0')})
              <button
                onClick={() => void relockNow()}
                className="underline hover:text-rose-200 cursor-pointer ml-1"
                title="Re-lock Read-Only immediately"
              >
                Re-lock
              </button>
            </span>
          </>
        ) : (
          activeConn?.readOnly && (
            <>
              <span className="opacity-30">|</span>
              <span className="inline-flex items-center gap-1 text-amber-500 font-medium">
                <Lock className="w-2.5 h-2.5" /> Read-Only
              </span>
            </>
          )
        )}

        {/* O006: Persistent Manual Transaction Uncommitted Indicator */}
        {txActive && (
          <>
            <span className="opacity-30">|</span>
            <span className="inline-flex items-center gap-1.5 px-1.5 rounded bg-amber-500/20 text-amber-400 font-semibold">
              <span className="w-1.5 h-1.5 rounded-full bg-amber-400 animate-pulse" />
              TX Active
              <button
                onClick={() => void quickTx('commit')}
                className="px-1 rounded bg-emerald-600/80 text-white text-[10px] hover:bg-emerald-500 cursor-pointer"
              >
                COMMIT
              </button>
              <button
                onClick={() => void quickTx('rollback')}
                className="px-1 rounded bg-rose-600/80 text-white text-[10px] hover:bg-rose-500 cursor-pointer"
              >
                ROLLBACK
              </button>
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
