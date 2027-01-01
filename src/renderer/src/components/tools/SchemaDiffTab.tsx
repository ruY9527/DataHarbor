import React, { useState } from 'react'
import { GitCompare, Loader2, Copy } from 'lucide-react'
import type { SchemaDiffResult } from '@shared/types'
import { useWorkbenchStore } from '../../stores/workbench'

export const SchemaDiffTab: React.FC = () => {
  const { connections, databasesByConn, loadDatabases, openSqlTab, addMessage } =
    useWorkbenchStore()

  const [srcConn, setSrcConn] = useState(connections[0]?.id ?? '')
  const [srcDb, setSrcDb] = useState('')
  const [tgtConn, setTgtConn] = useState(connections[0]?.id ?? '')
  const [tgtDb, setTgtDb] = useState('')
  const [loading, setLoading] = useState(false)
  const [result, setResult] = useState<SchemaDiffResult | null>(null)
  const [migStyle, setMigStyle] = useState<'flyway' | 'prisma' | 'goose'>('flyway')

  const handleCompare = async (): Promise<void> => {
    if (!srcConn || !srcDb || !tgtConn || !tgtDb) {
      addMessage({ level: 'warn', text: 'Select both source and target connection + database.' })
      return
    }
    setLoading(true)
    try {
      const diff = await window.api.tools.schemaDiff({
        sourceConnectionId: srcConn,
        sourceDatabase: srcDb,
        targetConnectionId: tgtConn,
        targetDatabase: tgtDb
      })
      setResult(diff)
    } catch (err) {
      addMessage({ level: 'error', text: err instanceof Error ? err.message : String(err) })
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="flex-1 flex flex-col min-h-0 p-4 overflow-auto space-y-4 bg-white dark:bg-slate-950 text-xs">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="p-3 rounded border border-slate-200 dark:border-slate-800 space-y-2">
          <div className="font-semibold text-slate-700 dark:text-slate-300">Source Schema</div>
          <select
            value={srcConn}
            onChange={(e) => {
              const id = e.target.value
              setSrcConn(id)
              if (id) void loadDatabases(id).then((dbs) => setSrcDb(dbs[0]?.name ?? ''))
            }}
            className="w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
          >
            <option value="">Select source connection...</option>
            {connections.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name} ({c.dbType})
              </option>
            ))}
          </select>
          <select
            value={srcDb}
            onChange={(e) => setSrcDb(e.target.value)}
            className="w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
          >
            <option value="">Select database...</option>
            {(databasesByConn[srcConn] ?? []).map((db) => (
              <option key={db.name} value={db.name}>
                {db.name}
              </option>
            ))}
          </select>
        </div>

        <div className="p-3 rounded border border-slate-200 dark:border-slate-800 space-y-2">
          <div className="font-semibold text-slate-700 dark:text-slate-300">Target Schema</div>
          <select
            value={tgtConn}
            onChange={(e) => {
              const id = e.target.value
              setTgtConn(id)
              if (id) void loadDatabases(id).then((dbs) => setTgtDb(dbs[0]?.name ?? ''))
            }}
            className="w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
          >
            <option value="">Select target connection...</option>
            {connections.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name} ({c.dbType})
              </option>
            ))}
          </select>
          <select
            value={tgtDb}
            onChange={(e) => setTgtDb(e.target.value)}
            className="w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
          >
            <option value="">Select database...</option>
            {(databasesByConn[tgtConn] ?? []).map((db) => (
              <option key={db.name} value={db.name}>
                {db.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="flex items-center gap-2">
        <button
          disabled={loading}
          onClick={() => void handleCompare()}
          className="h-8 px-4 rounded bg-sky-600 hover:bg-sky-500 text-white inline-flex items-center gap-1.5 font-medium cursor-pointer"
        >
          {loading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <GitCompare className="w-3.5 h-3.5" />}
          Compare Schemas
        </button>

        {result && result.allSyncSql.length > 0 && (
          <>
            <button
              onClick={() =>
                openSqlTab(tgtConn, tgtDb, result.allSyncSql.join('\n\n'), 'schema_sync.sql')
              }
              className="h-8 px-3 rounded border border-emerald-500/40 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Copy className="w-3.5 h-3.5" /> Open Sync SQL in Tab
            </button>
            {/* O060: Direct Up/Down Migration Export */}
            <select
              value={migStyle}
              onChange={(e) => setMigStyle(e.target.value as 'flyway' | 'prisma' | 'goose')}
              className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
            >
              <option value="flyway">Flyway</option>
              <option value="prisma">Prisma</option>
              <option value="goose">Goose</option>
            </select>
            <button
              onClick={async () => {
                const pair = await window.api.export.generateMigration(
                  {
                    sourceConnectionId: srcConn,
                    sourceDatabase: srcDb,
                    targetConnectionId: tgtConn,
                    targetDatabase: tgtDb
                  },
                  `diff_${srcDb}_to_${tgtDb}`,
                  migStyle
                )
                openSqlTab(
                  tgtConn,
                  tgtDb,
                  `-- UP (${pair.upFilename})\n${pair.upSql}\n\n-- DOWN (${pair.downFilename})\n${pair.downSql}`,
                  pair.upFilename
                )
              }}
              className="h-8 px-3 rounded border border-indigo-500/40 bg-indigo-500/10 text-indigo-400 inline-flex items-center gap-1.5 cursor-pointer"
            >
              Export Up/Down Migration (O060)
            </button>
          </>
        )}
      </div>

      {result && (
        <div className="space-y-3">
          <div className="flex items-center gap-3 text-[11px]">
            <span className="px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-500">
              +{result.summary.added} added
            </span>
            <span className="px-2 py-0.5 rounded bg-amber-500/15 text-amber-500">
              ~{result.summary.modified} modified
            </span>
            <span className="px-2 py-0.5 rounded bg-rose-500/15 text-rose-500">
              -{result.summary.removed} removed
            </span>
            <span className="px-2 py-0.5 rounded bg-slate-500/15 text-slate-400">
              ={result.summary.unchanged} unchanged
            </span>
          </div>

          <div className="space-y-2">
            {result.tables
              .filter((t) => t.status !== 'unchanged')
              .map((t) => (
                <div
                  key={t.tableName}
                  className="p-3 rounded border border-slate-200 dark:border-slate-800 space-y-1.5"
                >
                  <div className="flex items-center gap-2 font-mono font-semibold">
                    <span className="uppercase text-[10px] px-1.5 py-0.5 rounded bg-sky-500/15 text-sky-500">
                      {t.status}
                    </span>
                    {t.tableName}
                  </div>
                  {t.columnDiffs
                    .filter((c) => c.status !== 'unchanged')
                    .map((c) => (
                      <div key={c.columnName} className="text-[11px] text-slate-500 pl-4">
                        <span className="font-mono text-slate-700 dark:text-slate-300">
                          {c.columnName}
                        </span>
                        : {c.changes.join(', ')}
                      </div>
                    ))}
                </div>
              ))}
          </div>

          {result.allSyncSql.length > 0 && (
            <pre className="p-3 rounded bg-slate-950 text-emerald-300 font-mono text-xs overflow-auto max-h-64">
              {result.allSyncSql.join('\n\n')}
            </pre>
          )}
        </div>
      )}
    </div>
  )
}
