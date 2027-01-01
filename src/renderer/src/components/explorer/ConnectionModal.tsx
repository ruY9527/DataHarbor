import React, { useEffect, useMemo, useState } from 'react'
import {
  X,
  FolderOpen,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Shield,
  Search,
  Database,
  Server,
  HardDrive,
  Lock,
  Terminal,
  SlidersHorizontal,
  ChevronDown
} from 'lucide-react'
import type { ConnectionInput, DbType, EnvTag } from '@shared/types'
import { useWorkbenchStore } from '../../stores/workbench'

const ENV_COLORS: Record<EnvTag, string> = {
  local: '#22c55e',
  dev: '#3b82f6',
  staging: '#f59e0b',
  prod: '#ef4444'
}

interface EngineCatalogItem {
  id: string
  dbType?: DbType
  name: string
  subtitle: string
  category: 'Supported' | 'Roadmap'
  accent: string
  defaultPort?: number
  defaultUser?: string
  available: boolean
}

const ENGINE_CATALOG: EngineCatalogItem[] = [
  {
    id: 'mysql',
    dbType: 'mysql',
    name: 'MySQL',
    subtitle: 'MySQL / MariaDB · 3306',
    category: 'Supported',
    accent: '#0ea5e9',
    defaultPort: 3306,
    defaultUser: 'root',
    available: true
  },
  {
    id: 'postgres',
    dbType: 'postgres',
    name: 'PostgreSQL',
    subtitle: 'Schema-aware · 5432',
    category: 'Supported',
    accent: '#6366f1',
    defaultPort: 5432,
    defaultUser: 'postgres',
    available: true
  },
  {
    id: 'sqlite',
    dbType: 'sqlite',
    name: 'SQLite',
    subtitle: 'Local File · Embedded',
    category: 'Supported',
    accent: '#10b981',
    defaultPort: 0,
    defaultUser: '',
    available: true
  },
  {
    id: 'mariadb',
    name: 'MariaDB',
    subtitle: 'Use MySQL driver · 3306',
    category: 'Roadmap',
    accent: '#06b6d4',
    available: false
  },
  {
    id: 'sqlserver',
    name: 'SQL Server',
    subtitle: 'TDS · 1433',
    category: 'Roadmap',
    accent: '#ef4444',
    available: false
  },
  {
    id: 'oracle',
    name: 'Oracle',
    subtitle: 'OCI · 1521',
    category: 'Roadmap',
    accent: '#f97316',
    available: false
  },
  {
    id: 'redis',
    name: 'Redis',
    subtitle: 'Key-Value · 6379',
    category: 'Roadmap',
    accent: '#e11d48',
    available: false
  },
  {
    id: 'clickhouse',
    name: 'ClickHouse',
    subtitle: 'OLAP · 8123',
    category: 'Roadmap',
    accent: '#eab308',
    available: false
  }
]

type ConfigTab = 'general' | 'ssl' | 'ssh' | 'advanced'

export const ConnectionModal: React.FC = () => {
  const { modal, editingConnection, groups, setModal, saveConnection, connect } =
    useWorkbenchStore()

  const existing = editingConnection
  const [engineSearch, setEngineSearch] = useState('')
  const [configTab, setConfigTab] = useState<ConfigTab>('general')

  const [name, setName] = useState(existing?.name ?? '')
  const [dbType, setDbType] = useState<DbType>(existing?.dbType ?? 'mysql')
  const [groupId, setGroupId] = useState<string>(existing?.groupId ?? '')
  const [host, setHost] = useState(existing?.host ?? '127.0.0.1')
  const [port, setPort] = useState<number>(existing?.port || 3306)
  const [username, setUsername] = useState(existing?.username ?? 'root')
  const [password, setPassword] = useState('')
  const [defaultDb, setDefaultDb] = useState(existing?.defaultDb ?? '')
  const [filePath, setFilePath] = useState(existing?.filePath ?? '')
  const [envTag, setEnvTag] = useState<EnvTag>(existing?.envTag ?? 'local')
  const [color, setColor] = useState(existing?.color ?? ENV_COLORS.local)
  const [readOnly, setReadOnly] = useState(existing?.readOnly ?? false)
  const [sslEnabled, setSslEnabled] = useState(existing?.sslConfig?.enabled ?? false)
  const [sslRejectUnauthorized, setSslRejectUnauthorized] = useState(
    existing?.sslConfig?.rejectUnauthorized ?? false
  )
  const [sshEnabled, setSshEnabled] = useState(existing?.sshConfig?.enabled ?? false)
  const [sshHost, setSshHost] = useState(existing?.sshConfig?.host ?? '')
  const [sshPort, setSshPort] = useState(existing?.sshConfig?.port ?? 22)
  const [sshUser, setSshUser] = useState(existing?.sshConfig?.username ?? '')
  const [sshPassword, setSshPassword] = useState('')
  const [sshKeyPath, setSshKeyPath] = useState(existing?.sshConfig?.privateKeyPath ?? '')
  const [sshAuthType, setSshAuthType] = useState<'password' | 'privateKey'>(
    existing?.sshConfig?.authType ?? 'password'
  )

  const [testing, setTesting] = useState(false)
  const [testMsg, setTestMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (modal !== 'connection') return
    const initType: DbType = editingConnection?.dbType ?? 'mysql'
    setEngineSearch('')
    setConfigTab('general')
    setName(editingConnection?.name ?? '')
    setDbType(initType)
    setGroupId(editingConnection?.groupId ?? '')
    setHost(editingConnection?.host ?? '127.0.0.1')
    setPort(editingConnection?.port || (initType === 'postgres' ? 5432 : initType === 'mysql' ? 3306 : 0))
    setUsername(
      editingConnection?.username ?? (initType === 'postgres' ? 'postgres' : initType === 'mysql' ? 'root' : '')
    )
    setPassword('')
    setDefaultDb(editingConnection?.defaultDb ?? '')
    setFilePath(editingConnection?.filePath ?? '')
    const tag: EnvTag = editingConnection?.envTag ?? 'local'
    setEnvTag(tag)
    setColor(editingConnection?.color ?? ENV_COLORS[tag])
    setReadOnly(editingConnection?.readOnly ?? false)
    setSslEnabled(editingConnection?.sslConfig?.enabled ?? false)
    setSslRejectUnauthorized(editingConnection?.sslConfig?.rejectUnauthorized ?? false)
    setSshEnabled(editingConnection?.sshConfig?.enabled ?? false)
    setSshHost(editingConnection?.sshConfig?.host ?? '')
    setSshPort(editingConnection?.sshConfig?.port ?? 22)
    setSshUser(editingConnection?.sshConfig?.username ?? '')
    setSshPassword('')
    setSshKeyPath(editingConnection?.sshConfig?.privateKeyPath ?? '')
    setSshAuthType(editingConnection?.sshConfig?.authType ?? 'password')
    setTestMsg(null)
  }, [modal, editingConnection])

  const filteredEngines = useMemo(() => {
    const q = engineSearch.trim().toLowerCase()
    if (!q) return ENGINE_CATALOG
    return ENGINE_CATALOG.filter(
      (e) =>
        e.name.toLowerCase().includes(q) ||
        e.subtitle.toLowerCase().includes(q) ||
        e.category.toLowerCase().includes(q)
    )
  }, [engineSearch])

  if (modal !== 'connection') return null

  const activeEngine = ENGINE_CATALOG.find((e) => e.dbType === dbType) ?? ENGINE_CATALOG[0]
  const supportedList = filteredEngines.filter((e) => e.available)
  const roadmapList = filteredEngines.filter((e) => !e.available)

  const buildInput = (): ConnectionInput => ({
    id: existing?.id,
    groupId: groupId || null,
    name:
      name.trim() ||
      (dbType === 'sqlite' ? filePath.split(/[\\/]/).pop() || 'SQLite' : `${activeEngine.name} (${host})`),
    dbType,
    host,
    port,
    username,
    defaultDb,
    filePath,
    envTag,
    color,
    readOnly,
    password: password || undefined,
    sshPassword: sshPassword || undefined,
    keepExistingSecrets: Boolean(existing),
    sslConfig: sslEnabled ? { enabled: true, rejectUnauthorized: sslRejectUnauthorized } : undefined,
    sshConfig: sshEnabled
      ? {
          enabled: true,
          host: sshHost,
          port: sshPort,
          username: sshUser,
          authType: sshAuthType,
          privateKeyPath: sshKeyPath || undefined
        }
      : undefined
  })

  const handleDbTypeChange = (next: DbType): void => {
    setDbType(next)
    setTestMsg(null)
    if (next === 'sqlite') {
      if (configTab === 'ssl' || configTab === 'ssh') setConfigTab('general')
      return
    }
    if (next === 'mysql') {
      if (port === 5432 || port === 0) setPort(3306)
      if (!username || username === 'postgres') setUsername('root')
    } else if (next === 'postgres') {
      if (port === 3306 || port === 0) setPort(5432)
      if (!username || username === 'root') setUsername('postgres')
    }
  }

  const handleTest = async (): Promise<void> => {
    setTesting(true)
    setTestMsg(null)
    try {
      const res = await window.api.connections.test(buildInput())
      setTestMsg({ ok: true, text: `Connected: ${res.version} (${res.latencyMs}ms)` })
    } catch (err) {
      setTestMsg({ ok: false, text: err instanceof Error ? err.message : String(err) })
    } finally {
      setTesting(false)
    }
  }

  const handleSave = async (connectAfter: boolean): Promise<void> => {
    setSaving(true)
    try {
      const saved = await saveConnection(buildInput())
      setModal(null)
      if (connectAfter) {
        await connect(saved.id).catch(() => undefined)
      }
    } catch (err) {
      setTestMsg({ ok: false, text: err instanceof Error ? err.message : String(err) })
    } finally {
      setSaving(false)
    }
  }

  const configTabs: { id: ConfigTab; label: string; icon: React.ReactNode; hidden?: boolean }[] = [
    { id: 'general', label: 'General', icon: <SlidersHorizontal className="w-3.5 h-3.5" /> },
    { id: 'ssl', label: 'SSL', icon: <Lock className="w-3.5 h-3.5" />, hidden: dbType === 'sqlite' },
    { id: 'ssh', label: 'SSH', icon: <Terminal className="w-3.5 h-3.5" />, hidden: dbType === 'sqlite' },
    { id: 'advanced', label: 'Safety & Tags', icon: <Shield className="w-3.5 h-3.5" /> }
  ]

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4"
      onClick={() => setModal(null)}
    >
      <div
        className="w-full max-w-3xl h-[540px] max-h-[86vh] rounded-xl border dh-border-strong dh-surface shadow-2xl overflow-hidden flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Modal Header */}
        <div className="h-11 shrink-0 flex items-center justify-between px-4 border-b dh-border">
          <div className="flex items-center gap-2">
            <span
              className="w-2.5 h-2.5 rounded-full"
              style={{ backgroundColor: activeEngine.accent }}
            />
            <h2 className="text-[13px] font-semibold">
              {existing ? `Edit Connection — ${existing.name}` : `New ${activeEngine.name} Connection`}
            </h2>
          </div>
          <button
            type="button"
            onClick={() => setModal(null)}
            className="h-7 w-7 dh-btn dh-muted"
            title="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Split Body: Left Scalable Engine List | Right Navicat-style Tabbed Form */}
        <div className="flex-1 flex min-h-0 overflow-hidden">
          {/* Left Engine Selector Rail */}
          <aside className="w-52 shrink-0 flex flex-col border-r dh-border dh-sidebar">
            <div className="p-2.5 border-b dh-border">
              <div className="relative">
                <Search className="w-3.5 h-3.5 dh-subtle absolute left-2.5 top-2 pointer-events-none" />
                <input
                  value={engineSearch}
                  onChange={(e) => setEngineSearch(e.target.value)}
                  placeholder="Search database..."
                  className="w-full h-7 pl-8 pr-2 text-xs dh-input"
                />
              </div>
            </div>

            <div className="flex-1 overflow-auto p-2 space-y-3">
              {supportedList.length > 0 && (
                <div className="space-y-1">
                  <div className="px-2 text-[10px] font-semibold uppercase tracking-wider dh-subtle">
                    Databases ({supportedList.length})
                  </div>
                  {supportedList.map((eng) => {
                    const selected = eng.dbType === dbType
                    return (
                      <button
                        key={eng.id}
                        type="button"
                        onClick={() => eng.dbType && handleDbTypeChange(eng.dbType)}
                        className={`w-full px-2.5 py-2 rounded-lg text-left flex items-center gap-2.5 transition-colors cursor-pointer border ${
                          selected
                            ? 'bg-blue-500/12 border-blue-500/40'
                            : 'border-transparent hover:bg-slate-500/10'
                        }`}
                      >
                        <div
                          className="w-7 h-7 rounded-md flex items-center justify-center text-white shrink-0"
                          style={{ backgroundColor: eng.accent }}
                        >
                          {eng.dbType === 'sqlite' ? (
                            <HardDrive className="w-3.5 h-3.5" />
                          ) : (
                            <Database className="w-3.5 h-3.5" />
                          )}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="text-xs font-medium truncate">{eng.name}</div>
                          <div className="text-[10.5px] dh-subtle truncate">{eng.subtitle}</div>
                        </div>
                      </button>
                    )
                  })}
                </div>
              )}

              {roadmapList.length > 0 && (
                <div className="space-y-1">
                  <div className="px-2 text-[10px] font-semibold uppercase tracking-wider dh-subtle">
                    More Engines (Soon)
                  </div>
                  {roadmapList.map((eng) => (
                    <div
                      key={eng.id}
                      className="w-full px-2.5 py-1.5 rounded-lg flex items-center gap-2.5 opacity-45 select-none"
                      title="Planned driver"
                    >
                      <div
                        className="w-6 h-6 rounded-md flex items-center justify-center text-white shrink-0"
                        style={{ backgroundColor: eng.accent }}
                      >
                        <Server className="w-3 h-3" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="text-[11.5px] font-medium truncate">{eng.name}</div>
                        <div className="text-[10px] dh-subtle truncate">{eng.subtitle}</div>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {filteredEngines.length === 0 && (
                <div className="px-2 py-4 text-center text-[11px] dh-subtle">
                  No matching database engine
                </div>
              )}
            </div>
          </aside>

          {/* Right Form Panel with Navicat-style Config Tabs */}
          <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
            {/* Config Sub-Tabs */}
            <div className="h-9 shrink-0 flex items-center gap-4 px-4 border-b dh-border dh-sidebar">
              {configTabs
                .filter((t) => !t.hidden)
                .map((t) => {
                  const active = configTab === t.id
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setConfigTab(t.id)}
                      className={`h-full inline-flex items-center gap-1.5 text-xs border-b-2 transition-colors cursor-pointer ${
                        active
                          ? 'border-blue-500 font-medium'
                          : 'border-transparent dh-muted hover:text-current'
                      }`}
                    >
                      {t.icon}
                      {t.label}
                      {t.id === 'ssl' && sslEnabled && (
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                      )}
                      {t.id === 'ssh' && sshEnabled && (
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                      )}
                    </button>
                  )
                })}
            </div>

            {/* Form Body */}
            <div className="flex-1 overflow-auto p-4 space-y-3.5 text-xs">
              {configTab === 'general' && (
                <>
                  <div className="grid grid-cols-2 gap-3">
                    <label className="space-y-1.5 block">
                      <span className="dh-muted font-medium">Connection Name</span>
                      <input
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        placeholder={`e.g. Local ${activeEngine.name}`}
                        className="w-full h-8 px-2.5 dh-input"
                      />
                    </label>
                    <label className="space-y-1.5 block">
                      <span className="dh-muted font-medium">Group</span>
                      <div className="relative">
                        <select
                          value={groupId}
                          onChange={(e) => setGroupId(e.target.value)}
                          className="appearance-none w-full h-8 pl-2.5 pr-7 dh-input cursor-pointer"
                        >
                          <option value="">Ungrouped</option>
                          {groups.map((g) => (
                            <option key={g.id} value={g.id}>
                              {g.name}
                            </option>
                          ))}
                        </select>
                        <ChevronDown className="w-3.5 h-3.5 dh-subtle absolute right-2 top-2.5 pointer-events-none" />
                      </div>
                    </label>
                  </div>

                  {dbType === 'sqlite' ? (
                    <label className="space-y-1.5 block">
                      <span className="dh-muted font-medium">SQLite Database File</span>
                      <div className="flex gap-2">
                        <input
                          value={filePath}
                          onChange={(e) => setFilePath(e.target.value)}
                          placeholder="C:\path\to\database.db"
                          className="flex-1 h-8 px-2.5 dh-input font-mono"
                        />
                        <button
                          type="button"
                          onClick={async () => {
                            const picked = await window.api.connections.pickSqliteFile()
                            if (picked) setFilePath(picked)
                          }}
                          className="h-8 px-3 dh-btn border dh-border-strong dh-elevated"
                        >
                          <FolderOpen className="w-3.5 h-3.5" /> Browse
                        </button>
                      </div>
                    </label>
                  ) : (
                    <>
                      <div className="grid grid-cols-4 gap-3">
                        <label className="col-span-3 space-y-1.5 block">
                          <span className="dh-muted font-medium">Host</span>
                          <input
                            value={host}
                            onChange={(e) => setHost(e.target.value)}
                            placeholder="127.0.0.1"
                            className="w-full h-8 px-2.5 dh-input font-mono"
                          />
                        </label>
                        <label className="space-y-1.5 block">
                          <span className="dh-muted font-medium">Port</span>
                          <input
                            type="number"
                            value={port}
                            onChange={(e) => setPort(Number(e.target.value))}
                            className="w-full h-8 px-2.5 dh-input font-mono"
                          />
                        </label>
                      </div>

                      <div className="grid grid-cols-2 gap-3">
                        <label className="space-y-1.5 block">
                          <span className="dh-muted font-medium">Username</span>
                          <input
                            value={username}
                            onChange={(e) => setUsername(e.target.value)}
                            className="w-full h-8 px-2.5 dh-input font-mono"
                          />
                        </label>
                        <label className="space-y-1.5 block">
                          <span className="dh-muted font-medium">
                            Password {existing?.hasPassword && '(saved in vault)'}
                          </span>
                          <input
                            type="password"
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            placeholder={existing?.hasPassword ? '••••••••' : 'Enter password'}
                            className="w-full h-8 px-2.5 dh-input"
                          />
                        </label>
                      </div>

                      <label className="space-y-1.5 block">
                        <span className="dh-muted font-medium">Default Database</span>
                        <input
                          value={defaultDb}
                          onChange={(e) => setDefaultDb(e.target.value)}
                          placeholder={dbType === 'postgres' ? 'postgres' : 'optional'}
                          className="w-full h-8 px-2.5 dh-input font-mono"
                        />
                      </label>
                    </>
                  )}
                </>
              )}

              {configTab === 'ssl' && dbType !== 'sqlite' && (
                <div className="space-y-3">
                  <label className="inline-flex items-center gap-2 cursor-pointer font-medium">
                    <input
                      type="checkbox"
                      checked={sslEnabled}
                      onChange={(e) => setSslEnabled(e.target.checked)}
                    />
                    <span>Enable SSL / TLS Encryption</span>
                  </label>

                  {sslEnabled && (
                    <div className="p-3 rounded-lg border dh-border dh-elevated space-y-2.5">
                      <label className="inline-flex items-center gap-2 cursor-pointer dh-muted">
                        <input
                          type="checkbox"
                          checked={sslRejectUnauthorized}
                          onChange={(e) => setSslRejectUnauthorized(e.target.checked)}
                        />
                        <span>Verify server certificate (rejectUnauthorized)</span>
                      </label>
                      <p className="text-[11px] dh-subtle">
                        Uncheck when connecting to self-signed certificates in staging or internal networks.
                      </p>
                    </div>
                  )}
                </div>
              )}

              {configTab === 'ssh' && dbType !== 'sqlite' && (
                <div className="space-y-3">
                  <label className="inline-flex items-center gap-2 cursor-pointer font-medium">
                    <input
                      type="checkbox"
                      checked={sshEnabled}
                      onChange={(e) => setSshEnabled(e.target.checked)}
                    />
                    <span>Connect via SSH Tunnel (Local Port Forwarding)</span>
                  </label>

                  {sshEnabled && (
                    <div className="p-3 rounded-lg border dh-border dh-elevated space-y-3">
                      <div className="grid grid-cols-4 gap-2.5">
                        <label className="col-span-3 space-y-1 block">
                          <span className="dh-muted">SSH Host</span>
                          <input
                            value={sshHost}
                            onChange={(e) => setSshHost(e.target.value)}
                            placeholder="bastion.example.com"
                            className="w-full h-8 px-2.5 dh-input font-mono"
                          />
                        </label>
                        <label className="space-y-1 block">
                          <span className="dh-muted">Port</span>
                          <input
                            type="number"
                            value={sshPort}
                            onChange={(e) => setSshPort(Number(e.target.value))}
                            className="w-full h-8 px-2.5 dh-input font-mono"
                          />
                        </label>
                      </div>

                      <div className="grid grid-cols-2 gap-2.5">
                        <label className="space-y-1 block">
                          <span className="dh-muted">SSH User</span>
                          <input
                            value={sshUser}
                            onChange={(e) => setSshUser(e.target.value)}
                            placeholder="ubuntu"
                            className="w-full h-8 px-2.5 dh-input font-mono"
                          />
                        </label>
                        <label className="space-y-1 block">
                          <span className="dh-muted">Auth Method</span>
                          <select
                            value={sshAuthType}
                            onChange={(e) => setSshAuthType(e.target.value as 'password' | 'privateKey')}
                            className="w-full h-8 px-2.5 dh-input"
                          >
                            <option value="password">Password</option>
                            <option value="privateKey">Private Key File</option>
                          </select>
                        </label>
                      </div>

                      {sshAuthType === 'password' ? (
                        <label className="space-y-1 block">
                          <span className="dh-muted">SSH Password</span>
                          <input
                            type="password"
                            value={sshPassword}
                            onChange={(e) => setSshPassword(e.target.value)}
                            placeholder="Encrypted via OS safeStorage"
                            className="w-full h-8 px-2.5 dh-input"
                          />
                        </label>
                      ) : (
                        <label className="space-y-1 block">
                          <span className="dh-muted">Private Key Path</span>
                          <input
                            value={sshKeyPath}
                            onChange={(e) => setSshKeyPath(e.target.value)}
                            placeholder="C:\Users\you\.ssh\id_rsa"
                            className="w-full h-8 px-2.5 dh-input font-mono"
                          />
                        </label>
                      )}
                    </div>
                  )}
                </div>
              )}

              {configTab === 'advanced' && (
                <div className="space-y-4">
                  <div className="space-y-2">
                    <div className="dh-muted font-medium">Environment Badge & Color</div>
                    <div className="flex items-center gap-2">
                      {(['local', 'dev', 'staging', 'prod'] as EnvTag[]).map((tag) => (
                        <button
                          key={tag}
                          type="button"
                          onClick={() => {
                            setEnvTag(tag)
                            setColor(ENV_COLORS[tag])
                          }}
                          className={`px-3 py-1 rounded-full text-[11px] uppercase border transition-colors cursor-pointer ${
                            envTag === tag
                              ? 'border-transparent text-white font-semibold'
                              : 'dh-border-strong dh-muted hover:text-current'
                          }`}
                          style={envTag === tag ? { backgroundColor: ENV_COLORS[tag] } : undefined}
                        >
                          {tag}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="p-3 rounded-lg border border-amber-500/30 bg-amber-500/8 space-y-1.5">
                    <label className="inline-flex items-center gap-2 cursor-pointer text-amber-500 font-medium">
                      <input
                        type="checkbox"
                        checked={readOnly}
                        onChange={(e) => setReadOnly(e.target.checked)}
                      />
                      <Shield className="w-3.5 h-3.5" />
                      <span>Read-Only Protection Mode</span>
                    </label>
                    <p className="text-[11px] dh-muted pl-5">
                      Blocks INSERT / UPDATE / DELETE / DDL in both the UI and Main Process execution guard. Recommended for production databases.
                    </p>
                  </div>
                </div>
              )}

              {testMsg && (
                <div
                  className={`p-2.5 rounded-lg flex items-center gap-2 text-xs ${
                    testMsg.ok
                      ? 'bg-emerald-500/10 text-emerald-500 border border-emerald-500/30'
                      : 'bg-rose-500/10 text-rose-400 border border-rose-500/30'
                  }`}
                >
                  {testMsg.ok ? (
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                  ) : (
                    <AlertCircle className="w-4 h-4 shrink-0" />
                  )}
                  <span className="break-all">{testMsg.text}</span>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="h-12 shrink-0 flex items-center justify-between px-4 border-t dh-border dh-sidebar">
          <button
            type="button"
            onClick={() => void handleTest()}
            disabled={testing}
            className="h-8 px-3 dh-btn border dh-border-strong dh-elevated"
          >
            {testing && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            Test Connection
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setModal(null)}
              className="h-8 px-3 dh-btn dh-muted"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleSave(false)}
              className="h-8 px-3 dh-btn border dh-border-strong dh-elevated"
            >
              Save
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleSave(true)}
              className="h-8 px-3.5 text-xs font-medium rounded-md bg-blue-600 hover:bg-blue-500 text-white cursor-pointer transition-colors"
            >
              Save & Connect
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
