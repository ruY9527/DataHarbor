import React, { useEffect, useState } from 'react'
import { Container, Cpu, FolderSearch, Radio, Server, ExternalLink, Layers, RefreshCw } from 'lucide-react'
import type {
  AppPerfStats,
  DockerDbContainer,
  EnvImportedConnection,
  McpServerStatus,
  MockApiStatus,
  OrmMigrationRecord
} from '@shared/types'
import { useWorkbenchStore } from '../../stores/workbench'

/**
 * F161-F170, F180, F191, F197, F200:
 * Docker Auto-Discovery, ORM Migrations, .env Importer, Shadow DB, Mock REST API,
 * Self-Performance Monitor, Pop-out Window & Built-in MCP Server Gateway.
 */
export const CloudNativeTab: React.FC = () => {
  const { activeConnectionId, activeDatabase, refreshConnections, connect, pushToast } = useWorkbenchStore()
  const [dockerList, setDockerList] = useState<DockerDbContainer[]>([])
  const [k8sList, setK8sList] = useState<import('@shared/types').K8sServiceTarget[]>([])
  const [k8sNs, setK8sNs] = useState('default')
  const [migrations, setMigrations] = useState<OrmMigrationRecord[]>([])
  const [envConns, setEnvConns] = useState<EnvImportedConnection[]>([])
  const [mcpStatus, setMcpStatus] = useState<McpServerStatus>({
    running: false,
    port: 17910,
    readOnlyEnforced: true,
    toolCount: 4
  })
  const [mockApi, setMockApi] = useState<MockApiStatus>({ running: false, port: 18900 })
  const [mockTable, setMockTable] = useState('')
  const [perf, setPerf] = useState<AppPerfStats | null>(null)

  const refreshAll = async (): Promise<void> => {
    const [mcp, mock, pf] = await Promise.all([
      window.api.native.mcpStatus(),
      window.api.cloud.mockApiStatus(),
      window.api.native.appPerf()
    ])
    setMcpStatus(mcp)
    setMockApi(mock)
    setPerf(pf)
  }

  useEffect(() => {
    void refreshAll()
  }, [])

  return (
    <div className="flex-1 overflow-auto p-4 space-y-4 dh-editor text-xs">
      {/* F200: Built-in MCP Server Gateway */}
      <div className="p-3.5 rounded-lg border dh-border dh-surface space-y-2">
        <div className="flex items-center justify-between">
          <div className="font-semibold flex items-center gap-2 text-sm">
            <Radio className="w-4 h-4 text-emerald-400" />
            F200: Built-in MCP Server (AI Agent Safe Gateway)
          </div>
          <div className="flex items-center gap-2">
            {/* O088: One-click copy mcp.json client config */}
            <button
              onClick={() => {
                const cfg = JSON.stringify(
                  {
                    mcpServers: {
                      dataharbor: {
                        url: mcpStatus.url || `http://127.0.0.1:${mcpStatus.port}/mcp`,
                        transport: 'http'
                      }
                    }
                  },
                  null,
                  2
                )
                void navigator.clipboard.writeText(cfg)
                pushToast({ level: 'success', text: 'Copied Cursor / Claude / Antigravity mcp.json config.' })
              }}
              className="px-2.5 py-1 rounded border dh-border hover:bg-slate-500/10 cursor-pointer"
            >
              Copy mcp.json (O088)
            </button>
            <button
              onClick={async () => {
                const next = await window.api.native.toggleMcp(!mcpStatus.running, mcpStatus.port)
                setMcpStatus(next)
                pushToast({
                  level: 'success',
                  text: next.running ? `MCP Server listening at ${next.url}` : 'MCP Server stopped.'
                })
              }}
              className={`px-3 py-1 rounded text-white cursor-pointer ${
                mcpStatus.running ? 'bg-rose-600' : 'bg-emerald-600'
              }`}
            >
              {mcpStatus.running ? 'Stop MCP Server' : 'Start MCP Server'}
            </button>
          </div>
        </div>
        <div className="dh-muted">
          Exposes {mcpStatus.toolCount} tools (<code>list_connections</code>, <code>list_tables</code>,{' '}
          <code>describe_table</code>, <code>execute_readonly_query</code>) with mandatory Read-Only &amp; Audit guards.
          {mcpStatus.running && (
            <span className="ml-2 text-emerald-400 font-mono">{mcpStatus.url}</span>
          )}
          <span className="ml-2 font-mono">· Total Calls: <b>{mcpStatus.callCount ?? 0}</b></span>
        </div>
        {/* O089: Recent MCP tool call telemetry */}
        {(mcpStatus.recentCalls?.length ?? 0) > 0 && (
          <div className="p-2 rounded bg-black/20 border dh-border space-y-1 text-[11px] font-mono">
            {mcpStatus.recentCalls!.slice(0, 5).map((c, idx) => (
              <div key={idx} className="flex justify-between gap-2">
                <span className={c.status === 'blocked' ? 'text-rose-400' : 'text-emerald-400'}>
                  [{c.status}] {c.tool}: {c.summary}
                </span>
                <span className="dh-subtle shrink-0">{new Date(c.timestamp).toLocaleTimeString()}</span>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* F161: Docker Auto-Discovery */}
        <div className="p-3.5 rounded-lg border dh-border dh-surface space-y-2">
          <div className="flex items-center justify-between">
            <span className="font-semibold inline-flex items-center gap-1.5">
              <Container className="w-4 h-4 text-sky-400" /> F161: Docker DB Auto-Discovery
            </span>
            <button
              onClick={async () => {
                const list = await window.api.cloud.discoverDocker()
                setDockerList(list)
                pushToast({ level: 'info', text: `Discovered ${list.length} Docker database containers.` })
              }}
              className="px-2.5 py-1 rounded bg-blue-600 text-white cursor-pointer"
            >
              Scan Docker
            </button>
          </div>
          {dockerList.length === 0 ? (
            <div className="dh-muted">Click "Scan Docker" to detect local MySQL/PG/Redis/ClickHouse containers.</div>
          ) : (
            dockerList.map((d) => {
              const isUp = /^up/i.test(d.status)
              return (
                <div key={d.id} className="p-2 rounded border dh-border flex items-center justify-between gap-2">
                  <div>
                    <strong>{d.name}</strong> ({d.dbType}:{d.hostPort})
                    <div className="dh-muted text-[11px]">{d.status}</div>
                  </div>
                  {/* O096: Start / Stop + Add & Connect Now */}
                  <div className="flex items-center gap-1.5">
                    <button
                      onClick={async () => {
                        const msg = await window.api.cloud.controlDocker(d.id, isUp ? 'stop' : 'start')
                        pushToast({ level: 'info', text: msg })
                        setDockerList(await window.api.cloud.discoverDocker())
                      }}
                      className={`px-2 py-1 rounded border dh-border cursor-pointer ${isUp ? 'text-rose-400' : 'text-emerald-400'}`}
                    >
                      {isUp ? 'Stop' : 'Start'}
                    </button>
                    <button
                      onClick={async () => {
                        const saved = await window.api.connections.save({
                          name: `Docker: ${d.name}`,
                          dbType: d.dbType,
                          host: '127.0.0.1',
                          port: d.hostPort,
                          envTag: 'local'
                        })
                        await refreshConnections()
                        if (isUp) await connect(saved.id).catch(() => undefined)
                        pushToast({ level: 'success', text: `Added & connected "${saved.name}".` })
                      }}
                      className="px-2 py-1 rounded bg-emerald-600 text-white cursor-pointer"
                    >
                      {isUp ? 'Connect Now' : 'Add'}
                    </button>
                  </div>
                </div>
              )
            })
          )}
        </div>

        {/* F170: .env / docker-compose Scanner */}
        <div className="p-3.5 rounded-lg border dh-border dh-surface space-y-2">
          <div className="flex items-center justify-between">
            <span className="font-semibold inline-flex items-center gap-1.5">
              <FolderSearch className="w-4 h-4 text-amber-400" /> F170: Scan Project .env / Compose
            </span>
            <button
              onClick={async () => {
                const list = await window.api.cloud.scanEnvFolder()
                setEnvConns(list)
                pushToast({ level: 'info', text: `Found ${list.length} connection URIs.` })
              }}
              className="px-2.5 py-1 rounded bg-blue-600 text-white cursor-pointer"
            >
              Select Project Folder
            </button>
          </div>
          {envConns.map((e, i) => (
            <div key={i} className="p-2 rounded border dh-border flex items-center justify-between">
              <span className="truncate">
                <strong>{e.envKey}</strong> ({e.sourceFile}) → {e.parsed.dbType}
              </span>
              <button
                onClick={async () => {
                  await window.api.connections.save({
                    name: e.parsed.name || e.envKey,
                    dbType: e.parsed.dbType || 'postgres',
                    host: e.parsed.host,
                    port: e.parsed.port,
                    username: e.parsed.username,
                    password: e.parsed.password,
                    defaultDb: e.parsed.defaultDb,
                    filePath: e.parsed.filePath
                  })
                  await refreshConnections()
                  pushToast({ level: 'success', text: `Imported ${e.envKey} into connections.` })
                }}
                className="px-2 py-1 rounded bg-emerald-600 text-white cursor-pointer"
              >
                Import
              </button>
            </div>
          ))}
        </div>

        {/* F165 ORM Migrations + F166 Shadow DB */}
        <div className="p-3.5 rounded-lg border dh-border dh-surface space-y-2">
          <div className="font-semibold inline-flex items-center gap-1.5">
            <Layers className="w-4 h-4 text-indigo-400" /> F165 ORM Migrations & F166 Shadow Sandbox
          </div>
          <div className="flex gap-2">
            <button
              onClick={async () => {
                if (!activeConnectionId || !activeDatabase) return
                setMigrations(await window.api.cloud.inspectOrmMigrations(activeConnectionId, activeDatabase))
              }}
              className="px-2.5 py-1 rounded bg-blue-600 text-white cursor-pointer"
            >
              Inspect ORM Migrations
            </button>
            <button
              onClick={async () => {
                if (!activeConnectionId || !activeDatabase) return
                const res = await window.api.cloud.createShadowDb(activeConnectionId, activeDatabase)
                await refreshConnections()
                pushToast({ level: 'success', text: `Created local Shadow DB (${res.tablesCreated} tables).` })
              }}
              className="px-2.5 py-1 rounded bg-indigo-600 text-white cursor-pointer"
            >
              Spawn Offline Shadow DB
            </button>
          </div>
          {migrations.map((m, i) => (
            <div key={i} className="text-[11px] border-b dh-border pb-1">
              [{m.tool}] <strong>{m.name}</strong> ({m.version}) — {m.success ? 'Applied' : 'Failed'}
            </div>
          ))}
        </div>

        {/* F167 Instant REST Mock API */}
        <div className="p-3.5 rounded-lg border dh-border dh-surface space-y-2">
          <div className="font-semibold inline-flex items-center gap-1.5">
            <Server className="w-4 h-4 text-teal-400" /> F167: Instant Table Read-Only REST API
          </div>
          <div className="flex gap-2">
            <input
              value={mockTable}
              onChange={(e) => setMockTable(e.target.value)}
              placeholder="Table name"
              className="flex-1 px-2.5 py-1 rounded border dh-border dh-editor"
            />
            <button
              onClick={async () => {
                if (!mockApi.running && (!activeConnectionId || !activeDatabase || !mockTable.trim())) return
                const next = await window.api.cloud.toggleMockApi(
                  !mockApi.running,
                  activeConnectionId ?? undefined,
                  activeDatabase ? { database: activeDatabase, table: mockTable.trim() } : undefined
                )
                setMockApi(next)
              }}
              className={`px-3 py-1 rounded text-white cursor-pointer ${
                mockApi.running ? 'bg-rose-600' : 'bg-teal-600'
              }`}
            >
              {mockApi.running ? 'Stop API' : 'Start Mock API'}
            </button>
          </div>
          {mockApi.running && <div className="font-mono text-emerald-400 text-[11px]">{mockApi.url}</div>}
        </div>

        {/* F162 Kubernetes DB Services + F180 Drag & Query Local File */}
        <div className="p-3.5 rounded-lg border dh-border dh-surface space-y-2 md:col-span-2">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <span className="font-semibold">F162 Kubernetes Services & F180 Local File Instant SQL</span>
            <div className="flex items-center gap-2">
              <input value={k8sNs} onChange={(e) => setK8sNs(e.target.value)} className="w-28 px-2 py-1 rounded border dh-border dh-editor" placeholder="namespace" />
              <button
                onClick={async () => {
                  const svcs = await window.api.cloud.listK8sServices(k8sNs)
                  setK8sList(svcs)
                  pushToast({ level: 'info', text: `Found ${svcs.length} K8s DB services in "${k8sNs}".` })
                }}
                className="px-2.5 py-1 rounded bg-blue-600 text-white cursor-pointer"
              >
                Scan K8s
              </button>
              <button
                onClick={async () => {
                  const file = await window.api.export.pickImportFile()
                  if (!file) return
                  const conn = await window.api.cloud.dragQueryFile(file)
                  await refreshConnections()
                  pushToast({ level: 'success', text: `Mounted local file as DuckDB connection "${conn.name}".` })
                }}
                className="px-2.5 py-1 rounded bg-emerald-600 text-white cursor-pointer"
              >
                Open CSV/JSON for Instant SQL (F180)
              </button>
            </div>
          </div>
          {k8sList.map((s) => (
            <div key={`${s.namespace}/${s.name}`} className="text-[11px] flex justify-between border-t dh-border pt-1">
              <span><strong>{s.name}</strong> ({s.dbType} · {s.clusterIp}:{s.port})</span>
              <span className="font-mono dh-muted">kubectl port-forward svc/{s.name} {s.port}:{s.port} -n {s.namespace}</span>
            </div>
          ))}
        </div>
      </div>

      {/* F191 Detach Window & F197 App Self-Perf Monitor */}
      <div className="p-3.5 rounded-lg border dh-border dh-surface flex items-center justify-between flex-wrap gap-3">
        <div className="flex items-center gap-4">
          <span className="font-semibold inline-flex items-center gap-1.5">
            <Cpu className="w-4 h-4 text-violet-400" /> F197 Self-Monitor:
          </span>
          {perf && (
            <span className="dh-muted font-mono">
              RSS: {perf.rssMb}MB | Heap: {perf.heapUsedMb}MB | Active Drivers: {perf.activeDrivers} | Portable:{' '}
              {perf.portableMode ? 'YES' : 'NO'}
            </span>
          )}
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => void refreshAll()}
            className="px-2.5 py-1 rounded border dh-border inline-flex items-center gap-1 cursor-pointer"
          >
            <RefreshCw className="w-3 h-3" /> Refresh
          </button>
          <button
            onClick={() => void window.api.native.detachWindow('Detached Workspace')}
            className="px-2.5 py-1 rounded bg-slate-700 text-white inline-flex items-center gap-1 cursor-pointer"
          >
            <ExternalLink className="w-3 h-3" /> Pop-out Window (F191)
          </button>
        </div>
      </div>
    </div>
  )
}
