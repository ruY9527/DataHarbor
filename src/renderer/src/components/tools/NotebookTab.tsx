import React, { useEffect, useState } from 'react'
import { BookOpen, Play, Plus, Save, Share2, GitCompare, EyeOff } from 'lucide-react'
import type { ExplainDiffResult, NotebookCell, SqlNotebook } from '@shared/types'
import { useWorkbenchStore } from '../../stores/workbench'

/**
 * F181-F190 & F194: Interactive SQL Notebook, Offline HTML Snapshot, Explain Diff & Presentation Mode.
 */
export const NotebookTab: React.FC = () => {
  const { activeConnectionId, activeDatabase, connections, settings, updateSettings, pushToast } = useWorkbenchStore()
  const [notebooks, setNotebooks] = useState<SqlNotebook[]>([])
  const [title, setTitle] = useState('Investigation Notebook')
  const [cells, setCells] = useState<NotebookCell[]>([
    { id: 'c1', kind: 'markdown', content: '# Data Investigation\nDocument SQL steps and capture verifiable outputs.' },
    { id: 'c2', kind: 'sql', content: 'SELECT 1 AS ok;' }
  ])
  const [outputs, setOutputs] = useState<Record<string, string>>({})
  const [explainLeft, setExplainLeft] = useState('')
  const [explainRight, setExplainRight] = useState('')
  const [explainDiff, setExplainDiff] = useState<ExplainDiffResult | null>(null)
  const [subMode, setSubMode] = useState<'notebook' | 'explain_diff' | 'runbooks' | 'federated'>('notebook')

  // F184 + O095 Multi-step Runbooks with per-step status lamps
  const [runbooks, setRunbooks] = useState<import('@shared/types').SqlRunbook[]>([])
  const [rbName, setRbName] = useState('Safe Release Runbook')
  const [rbDraftSteps, setRbDraftSteps] = useState<import('@shared/types').RunbookStep[]>([
    { id: 'st-1', title: 'Pre-check Row Count', kind: 'check', sql: 'SELECT COUNT(*) AS cnt FROM sqlite_master;' },
    { id: 'st-2', title: 'Verify Integrity', kind: 'verify', sql: 'SELECT 1 AS verified;' }
  ])
  const [rbStepStatuses, setRbStepStatuses] = useState<Record<string, 'ok' | 'err'>>({})
  const [rbLog, setRbLog] = useState('')

  // F186 Federated Cross-DB JOIN
  const [fedLeftConn, setFedLeftConn] = useState(activeConnectionId ?? '')
  const [fedLeftSql, setFedLeftSql] = useState('SELECT 1 AS id, "Alice" AS name')
  const [fedRightConn, setFedRightConn] = useState(activeConnectionId ?? '')
  const [fedRightSql, setFedRightSql] = useState('SELECT 1 AS id, 99 AS score')
  const [fedJoinSql, setFedJoinSql] = useState('SELECT l.*, r.score FROM left_tbl l JOIN right_tbl r ON l.id = r.id')
  const [fedResult, setFedResult] = useState('')

  useEffect(() => {
    void window.api.collab.listNotebooks().then(setNotebooks).catch(() => undefined)
    void window.api.collab.listRunbooks().then(setRunbooks).catch(() => undefined)
  }, [])

  const runCell = async (cell: NotebookCell): Promise<void> => {
    if (!activeConnectionId) {
      pushToast({ level: 'warn', text: 'Connect to a database first.' })
      return
    }
    try {
      const res = await window.api.query.execute(activeConnectionId, {
        queryId: `nb-${Date.now()}`,
        sql: cell.content,
        database: activeDatabase || undefined,
        limit: 100
      })
      setOutputs((prev) => ({
        ...prev,
        [cell.id]: `${res.rowCount} rows (${res.durationMs}ms)\n${JSON.stringify(res.rows.slice(0, 10), null, 2)}`
      }))
    } catch (err) {
      setOutputs((prev) => ({
        ...prev,
        [cell.id]: `ERROR: ${err instanceof Error ? err.message : String(err)}`
      }))
    }
  }

  return (
    <div className="flex-1 flex flex-col min-h-0 dh-editor text-xs">
      <div className="px-3 py-2 border-b dh-border dh-surface flex items-center justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-2">
          <button
            onClick={() => setSubMode('notebook')}
            className={`px-2.5 py-1 rounded inline-flex items-center gap-1.5 font-medium cursor-pointer ${
              subMode === 'notebook' ? 'bg-blue-600 text-white' : 'dh-muted hover:bg-slate-500/12'
            }`}
          >
            <BookOpen className="w-3.5 h-3.5" /> SQL Notebook (F181)
          </button>
          <button
            onClick={() => setSubMode('explain_diff')}
            className={`px-2.5 py-1 rounded inline-flex items-center gap-1.5 font-medium cursor-pointer ${
              subMode === 'explain_diff' ? 'bg-blue-600 text-white' : 'dh-muted hover:bg-slate-500/12'
            }`}
          >
            <GitCompare className="w-3.5 h-3.5" /> Explain Diff (F194)
          </button>
          <button
            onClick={() => setSubMode('runbooks')}
            className={`px-2.5 py-1 rounded inline-flex items-center gap-1.5 font-medium cursor-pointer ${
              subMode === 'runbooks' ? 'bg-blue-600 text-white' : 'dh-muted hover:bg-slate-500/12'
            }`}
          >
            <Play className="w-3.5 h-3.5" /> Runbooks (F184)
          </button>
          <button
            onClick={() => setSubMode('federated')}
            className={`px-2.5 py-1 rounded inline-flex items-center gap-1.5 font-medium cursor-pointer ${
              subMode === 'federated' ? 'bg-blue-600 text-white' : 'dh-muted hover:bg-slate-500/12'
            }`}
          >
            <GitCompare className="w-3.5 h-3.5" /> Federated JOIN (F186)
          </button>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => void updateSettings({ presentationMode: !settings.presentationMode })}
            className={`px-2.5 py-1 rounded border dh-border inline-flex items-center gap-1 cursor-pointer ${
              settings.presentationMode ? 'bg-amber-500/20 text-amber-400 border-amber-500/40' : 'dh-muted'
            }`}
          >
            <EyeOff className="w-3.5 h-3.5" />
            {settings.presentationMode ? 'Presentation Mode ON' : 'Presentation Mode (F185)'}
          </button>
          <button
            onClick={async () => {
              const saved = await window.api.collab.saveNotebook({
                title,
                connectionId: activeConnectionId,
                database: activeDatabase,
                cells
              })
              setNotebooks((prev) => [saved, ...prev.filter((n) => n.id !== saved.id)])
              pushToast({ level: 'success', text: `Saved notebook "${saved.title}".` })
            }}
            className="px-2.5 py-1 rounded bg-blue-600 text-white inline-flex items-center gap-1 cursor-pointer"
          >
            <Save className="w-3.5 h-3.5" /> Save
          </button>
          <button
            onClick={async () => {
              const p = await window.api.v3.exportHtmlSnapshot(
                title,
                ['cell', 'kind', 'content'],
                cells.map((c, idx) => ({ cell: idx + 1, kind: c.kind, content: c.content }))
              )
              if (p) pushToast({ level: 'success', text: `Saved offline HTML snapshot to ${p}` })
            }}
            className="px-2.5 py-1 rounded border dh-border inline-flex items-center gap-1 cursor-pointer"
          >
            <Share2 className="w-3.5 h-3.5" /> HTML Snapshot (F182)
          </button>
        </div>
      </div>

      {subMode === 'notebook' ? (
        <div className="flex-1 overflow-auto p-4 space-y-3 max-w-4xl">
          <div className="flex items-center gap-2">
            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="flex-1 px-3 py-1.5 rounded border dh-border dh-surface font-semibold text-sm"
            />
            {notebooks.length > 0 && (
              <select
                onChange={(e) => {
                  const nb = notebooks.find((n) => n.id === e.target.value)
                  if (nb) {
                    setTitle(nb.title)
                    setCells(nb.cells)
                  }
                }}
                className="px-2 py-1.5 rounded border dh-border dh-surface"
                defaultValue=""
              >
                <option value="">Load Saved Notebook ({notebooks.length})</option>
                {notebooks.map((n) => (
                  <option key={n.id} value={n.id}>{n.title}</option>
                ))}
              </select>
            )}
          </div>

          {cells.map((cell, idx) => (
            <div key={cell.id} className="p-3 rounded-lg border dh-border dh-surface space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="uppercase text-[10px] font-semibold dh-muted">
                  Cell #{idx + 1} · {cell.kind}
                </span>
                <div className="flex items-center gap-1">
                  <button
                    disabled={idx === 0}
                    onClick={() =>
                      setCells((prev) => {
                        const arr = [...prev]
                        ;[arr[idx - 1], arr[idx]] = [arr[idx], arr[idx - 1]]
                        return arr
                      })
                    }
                    className="px-1.5 py-0.5 rounded border dh-border disabled:opacity-30 cursor-pointer"
                    title="Move Cell Up (O094)"
                  >
                    ↑
                  </button>
                  <button
                    disabled={idx === cells.length - 1}
                    onClick={() =>
                      setCells((prev) => {
                        const arr = [...prev]
                        ;[arr[idx + 1], arr[idx]] = [arr[idx], arr[idx + 1]]
                        return arr
                      })
                    }
                    className="px-1.5 py-0.5 rounded border dh-border disabled:opacity-30 cursor-pointer"
                    title="Move Cell Down (O094)"
                  >
                    ↓
                  </button>
                  <button
                    onClick={() => setCells((prev) => prev.filter((c) => c.id !== cell.id))}
                    className="px-1.5 py-0.5 rounded border border-rose-500/30 text-rose-400 cursor-pointer"
                    title="Delete Cell (O094)"
                  >
                    ×
                  </button>
                  {cell.kind === 'sql' && (
                    <button
                      onClick={() => void runCell(cell)}
                      className="px-2 py-0.5 rounded bg-emerald-600 text-white inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Play className="w-3 h-3" /> Run Cell
                    </button>
                  )}
                </div>
              </div>
              <textarea
                value={cell.content}
                onChange={(e) =>
                  setCells((prev) => prev.map((c) => (c.id === cell.id ? { ...c, content: e.target.value } : c)))
                }
                rows={cell.kind === 'sql' ? 3 : 2}
                className="w-full p-2 rounded border dh-border dh-editor font-mono"
              />
              {outputs[cell.id] && (
                <pre className="p-2 rounded bg-black/25 font-mono text-[11px] max-h-40 overflow-auto">
                  {outputs[cell.id]}
                </pre>
              )}
            </div>
          ))}

          <div className="flex gap-2 flex-wrap">
            <button
              onClick={async () => {
                for (const c of cells) {
                  if (c.kind === 'sql') await runCell(c)
                }
                pushToast({ level: 'success', text: 'Finished running all SQL cells.' })
              }}
              className="px-3 py-1.5 rounded bg-emerald-600 text-white inline-flex items-center gap-1 cursor-pointer"
            >
              <Play className="w-3.5 h-3.5" /> Run All Cells (O094)
            </button>
            <button
              onClick={() => setCells((p) => [...p, { id: `c-${Date.now()}`, kind: 'sql', content: 'SELECT 1;' }])}
              className="px-3 py-1.5 rounded border dh-border inline-flex items-center gap-1 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" /> Add SQL Cell
            </button>
            <button
              onClick={() => setCells((p) => [...p, { id: `m-${Date.now()}`, kind: 'markdown', content: '## Notes' }])}
              className="px-3 py-1.5 rounded border dh-border inline-flex items-center gap-1 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" /> Add Markdown Cell
            </button>
          </div>
        </div>
      ) : subMode === 'runbooks' ? (
        <div className="flex-1 overflow-auto p-4 space-y-3 max-w-3xl">
          <div className="flex gap-2">
            <input value={rbName} onChange={(e) => setRbName(e.target.value)} className="flex-1 px-2.5 py-1.5 rounded border dh-border dh-surface" />
            <button
              onClick={() =>
                setRbDraftSteps((p) => [...p, { id: `st-${Date.now()}`, title: `Step ${p.length + 1}`, kind: 'sql', sql: 'SELECT 1;' }])
              }
              className="px-2.5 py-1.5 rounded border dh-border cursor-pointer"
            >
              + Add Step
            </button>
            <button
              onClick={async () => {
                const saved = await window.api.collab.saveRunbook({
                  name: rbName,
                  description: 'Multi-step SOP Runbook',
                  steps: rbDraftSteps
                })
                setRunbooks((p) => [saved, ...p.filter((x) => x.id !== saved.id)])
                pushToast({ level: 'success', text: `Saved runbook "${saved.name}" (${saved.steps.length} steps).` })
              }}
              className="px-3 py-1.5 rounded bg-blue-600 text-white cursor-pointer"
            >
              Save Runbook
            </button>
          </div>
          {/* O095: Multi-Step Editor */}
          <div className="space-y-2">
            {rbDraftSteps.map((st, idx) => (
              <div key={st.id} className="p-2.5 rounded border dh-border dh-surface space-y-1.5">
                <div className="flex items-center gap-2">
                  <span
                    className={`w-2.5 h-2.5 rounded-full ${
                      rbStepStatuses[st.id] === 'ok'
                        ? 'bg-emerald-500'
                        : rbStepStatuses[st.id] === 'err'
                          ? 'bg-rose-500'
                          : 'bg-slate-500/40'
                    }`}
                  />
                  <input
                    value={st.title}
                    onChange={(e) => setRbDraftSteps((p) => p.map((x, i) => (i === idx ? { ...x, title: e.target.value } : x)))}
                    className="flex-1 px-2 py-0.5 dh-input"
                  />
                  <select
                    value={st.kind}
                    onChange={(e) => setRbDraftSteps((p) => p.map((x, i) => (i === idx ? { ...x, kind: e.target.value as typeof st.kind } : x)))}
                    className="px-2 py-0.5 dh-input"
                  >
                    <option value="check">check</option>
                    <option value="backup">backup</option>
                    <option value="sql">sql</option>
                    <option value="verify">verify</option>
                  </select>
                  <button onClick={() => setRbDraftSteps((p) => p.filter((_, i) => i !== idx))} className="text-rose-400 cursor-pointer">×</button>
                </div>
                <textarea
                  value={st.sql ?? ''}
                  onChange={(e) => setRbDraftSteps((p) => p.map((x, i) => (i === idx ? { ...x, sql: e.target.value } : x)))}
                  rows={2}
                  className="w-full p-1.5 rounded border dh-border dh-editor font-mono"
                />
              </div>
            ))}
          </div>
          <div className="space-y-2">
            {runbooks.map((rb) => (
              <div key={rb.id} className="p-2.5 rounded border dh-border dh-surface flex items-center justify-between">
                <span><strong>{rb.name}</strong> ({rb.steps.length} steps)</span>
                <button
                  onClick={async () => {
                    if (!activeConnectionId) return
                    const logs: string[] = []
                    const nextStatuses: Record<string, 'ok' | 'err'> = {}
                    for (const st of rb.steps) {
                      if (st.sql) {
                        try {
                          const r = await window.api.query.execute(activeConnectionId, {
                            queryId: `rb-${Date.now()}`,
                            database: activeDatabase || undefined,
                            sql: st.sql
                          })
                          nextStatuses[st.id] = 'ok'
                          logs.push(`✓ [${st.kind}] ${st.title}: ${r.rowCount} rows (${r.durationMs}ms)`)
                        } catch (err) {
                          nextStatuses[st.id] = 'err'
                          logs.push(`✗ [${st.kind}] ${st.title}: ${err instanceof Error ? err.message : String(err)}`)
                        }
                      }
                    }
                    setRbStepStatuses(nextStatuses)
                    setRbLog(logs.join('\n'))
                  }}
                  className="px-2.5 py-1 rounded bg-emerald-600 text-white cursor-pointer"
                >
                  Run SOP
                </button>
              </div>
            ))}
          </div>
          {rbLog && <pre className="p-2.5 rounded bg-black/25 font-mono text-[11px]">{rbLog}</pre>}
        </div>
      ) : subMode === 'federated' ? (
        <div className="flex-1 overflow-auto p-4 space-y-3 max-w-4xl">
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <div className="font-semibold">Left Source (alias: <code>left_tbl</code>)</div>
              <select value={fedLeftConn} onChange={(e) => setFedLeftConn(e.target.value)} className="w-full px-2 py-1 rounded border dh-border dh-surface">
                <option value="">Select Connection</option>
                {connections.map((c) => <option key={c.id} value={c.id}>{c.name} ({c.dbType})</option>)}
              </select>
              <textarea value={fedLeftSql} onChange={(e) => setFedLeftSql(e.target.value)} rows={3} className="w-full p-2 rounded border dh-border dh-surface font-mono" />
            </div>
            <div className="space-y-1.5">
              <div className="font-semibold">Right Source (alias: <code>right_tbl</code>)</div>
              <select value={fedRightConn} onChange={(e) => setFedRightConn(e.target.value)} className="w-full px-2 py-1 rounded border dh-border dh-surface">
                <option value="">Select Connection</option>
                {connections.map((c) => <option key={c.id} value={c.id}>{c.name} ({c.dbType})</option>)}
              </select>
              <textarea value={fedRightSql} onChange={(e) => setFedRightSql(e.target.value)} rows={3} className="w-full p-2 rounded border dh-border dh-surface font-mono" />
            </div>
          </div>
          <div className="space-y-1.5">
            <div className="font-semibold">Federated JOIN SQL</div>
            <textarea value={fedJoinSql} onChange={(e) => setFedJoinSql(e.target.value)} rows={2} className="w-full p-2 rounded border dh-border dh-surface font-mono" />
          </div>
          <button
            onClick={async () => {
              if (!fedLeftConn || !fedRightConn) {
                pushToast({ level: 'warn', text: 'Select both Left and Right connections.' })
                return
              }
              try {
                const res = await window.api.cloud.runFederatedJoin({
                  leftConnectionId: fedLeftConn,
                  leftDatabase: activeDatabase,
                  leftSql: fedLeftSql,
                  leftAlias: 'left_tbl',
                  rightConnectionId: fedRightConn,
                  rightDatabase: activeDatabase,
                  rightSql: fedRightSql,
                  rightAlias: 'right_tbl',
                  joinSql: fedJoinSql
                })
                setFedResult(JSON.stringify(res.rows, null, 2))
                pushToast({ level: 'success', text: `Federated JOIN returned ${res.rowCount} rows in ${res.durationMs}ms.` })
              } catch (err) {
                pushToast({ level: 'error', text: err instanceof Error ? err.message : String(err) })
              }
            }}
            className="px-3 py-1.5 rounded bg-blue-600 text-white cursor-pointer"
          >
            Execute Federated Cross-DB JOIN
          </button>
          {fedResult && <pre className="p-3 rounded bg-black/25 font-mono text-[11px] max-h-64 overflow-auto">{fedResult}</pre>}
        </div>
      ) : (
        <div className="flex-1 overflow-auto p-4 space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <textarea
              value={explainLeft}
              onChange={(e) => setExplainLeft(e.target.value)}
              rows={8}
              placeholder="Paste BEFORE EXPLAIN output..."
              className="p-2.5 rounded border dh-border dh-surface font-mono"
            />
            <textarea
              value={explainRight}
              onChange={(e) => setExplainRight(e.target.value)}
              rows={8}
              placeholder="Paste AFTER EXPLAIN output..."
              className="p-2.5 rounded border dh-border dh-surface font-mono"
            />
          </div>
          <button
            onClick={async () => setExplainDiff(await window.api.v3.diffExplain(explainLeft, explainRight))}
            className="px-3 py-1.5 rounded bg-blue-600 text-white cursor-pointer"
          >
            Compare Execution Plans
          </button>
          {explainDiff && (
            <pre className="p-3 rounded border dh-border dh-surface font-mono text-[11px] whitespace-pre-wrap">
              {explainDiff.differences.length > 0 ? explainDiff.differences.join('\n\n') : 'Execution plans are identical.'}
            </pre>
          )}
        </div>
      )}
    </div>
  )
}
