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
  ChevronDown,
  ArrowLeft,
  ChevronRight
} from 'lucide-react'
import type { ConnectionInput, DbType, DiscoveredSshHost, EnvTag } from '@shared/types'
import { useWorkbenchStore } from '../../stores/workbench'

const ENV_COLORS: Record<EnvTag, string> = {
  local: '#22c55e',
  dev: '#3b82f6',
  staging: '#f59e0b',
  prod: '#ef4444'
}

type EngineCategory = 'All' | 'Relational' | 'Embedded' | 'NoSQL' | 'Analytical'

interface EngineCatalogItem {
  id: string
  dbType?: DbType
  name: string
  subtitle: string
  category: Exclude<EngineCategory, 'All'>
  accent: string
  defaultPort?: number
  defaultUser?: string
  available: boolean
}

const ENGINE_CATEGORIES: EngineCategory[] = ['All', 'Relational', 'Embedded', 'NoSQL', 'Analytical']

const ENGINE_CATALOG: EngineCatalogItem[] = [
  {
    id: 'mysql',
    dbType: 'mysql',
    name: 'MySQL',
    subtitle: 'MySQL / MariaDB · 3306',
    category: 'Relational',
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
    category: 'Relational',
    accent: '#6366f1',
    defaultPort: 5432,
    defaultUser: 'postgres',
    available: true
  },
  {
    id: 'sqlite',
    dbType: 'sqlite',
    name: 'SQLite',
    subtitle: 'Local file · Embedded',
    category: 'Embedded',
    accent: '#10b981',
    defaultPort: 0,
    defaultUser: '',
    available: true
  },
  {
    id: 'mariadb',
    dbType: 'mariadb',
    name: 'MariaDB',
    subtitle: 'Relational · 3306',
    category: 'Relational',
    accent: '#06b6d4',
    defaultPort: 3306,
    defaultUser: 'root',
    available: true
  },
  {
    id: 'sqlserver',
    dbType: 'mssql',
    name: 'SQL Server',
    subtitle: 'Microsoft TDS · 1433',
    category: 'Relational',
    accent: '#ef4444',
    defaultPort: 1433,
    defaultUser: 'sa',
    available: true
  },
  {
    id: 'oracle',
    dbType: 'oracle',
    name: 'Oracle',
    subtitle: 'Enterprise OCI · 1521',
    category: 'Relational',
    accent: '#f97316',
    defaultPort: 1521,
    defaultUser: 'system',
    available: true
  },
  {
    id: 'duckdb',
    dbType: 'duckdb',
    name: 'DuckDB',
    subtitle: 'In-process OLAP · CSV/JSON',
    category: 'Embedded',
    accent: '#eab308',
    defaultPort: 0,
    defaultUser: '',
    available: true
  },
  {
    id: 'redis',
    dbType: 'redis',
    name: 'Redis',
    subtitle: 'In-memory KV · 6379',
    category: 'NoSQL',
    accent: '#e11d48',
    defaultPort: 6379,
    defaultUser: '',
    available: true
  },
  {
    id: 'mongodb',
    dbType: 'mongodb',
    name: 'MongoDB',
    subtitle: 'Document store · 27017',
    category: 'NoSQL',
    accent: '#22c55e',
    defaultPort: 27017,
    defaultUser: '',
    available: true
  },
  {
    id: 'clickhouse',
    dbType: 'clickhouse',
    name: 'ClickHouse',
    subtitle: 'Columnar OLAP · 8123',
    category: 'Analytical',
    accent: '#f59e0b',
    defaultPort: 8123,
    defaultUser: 'default',
    available: true
  },
  {
    id: 'tidb',
    dbType: 'tidb',
    name: 'TiDB',
    subtitle: 'Distributed SQL · 4000',
    category: 'Relational',
    accent: '#ec4899',
    defaultPort: 4000,
    defaultUser: 'root',
    available: true
  },
  {
    id: 'elasticsearch',
    dbType: 'elasticsearch',
    name: 'Elasticsearch',
    subtitle: 'Search & DSL · 9200',
    category: 'NoSQL',
    accent: '#14b8a6',
    defaultPort: 9200,
    defaultUser: 'elastic',
    available: true
  },
  {
    id: 'supabase',
    dbType: 'supabase',
    name: 'Supabase',
    subtitle: 'Serverless PG · 5432',
    category: 'Relational',
    accent: '#10b981',
    defaultPort: 5432,
    defaultUser: 'postgres',
    available: true
  },
  {
    id: 'neon',
    dbType: 'neon',
    name: 'Neon',
    subtitle: 'Serverless Branch PG · 5432',
    category: 'Relational',
    accent: '#22c55e',
    defaultPort: 5432,
    defaultUser: 'neondb_owner',
    available: true
  },
  {
    id: 'turso',
    dbType: 'turso',
    name: 'Turso / LibSQL',
    subtitle: 'Edge SQLite',
    category: 'Embedded',
    accent: '#06b6d4',
    defaultPort: 0,
    defaultUser: '',
    available: true
  },
  {
    id: 'neo4j',
    dbType: 'neo4j',
    name: 'Neo4j',
    subtitle: 'Graph Cypher · 7687',
    category: 'NoSQL',
    accent: '#3b82f6',
    defaultPort: 7687,
    defaultUser: 'neo4j',
    available: true
  },
  {
    id: 'influxdb',
    dbType: 'influxdb',
    name: 'InfluxDB',
    subtitle: 'Time Series · 8086',
    category: 'Analytical',
    accent: '#8b5cf6',
    defaultPort: 8086,
    defaultUser: 'admin',
    available: true
  },
  {
    id: 'cassandra',
    dbType: 'cassandra',
    name: 'Cassandra',
    subtitle: 'Wide-Column CQL · 9042',
    category: 'NoSQL',
    accent: '#6366f1',
    defaultPort: 9042,
    defaultUser: 'cassandra',
    available: true
  },
  {
    id: 'bigquery',
    dbType: 'bigquery',
    name: 'BigQuery',
    subtitle: 'Cloud Data Warehouse',
    category: 'Analytical',
    accent: '#2563eb',
    defaultPort: 443,
    defaultUser: '',
    available: true
  },
  {
    id: 'snowflake',
    dbType: 'snowflake',
    name: 'Snowflake',
    subtitle: 'Cloud Data Warehouse',
    category: 'Analytical',
    accent: '#38bdf8',
    defaultPort: 443,
    defaultUser: '',
    available: true
  }
]

type ModalStep = 'select' | 'configure'
type ConfigTab = 'general' | 'ssl' | 'ssh' | 'advanced'

export const ConnectionModal: React.FC = () => {
  const { modal, editingConnection, groups, setModal, saveConnection, connect } =
    useWorkbenchStore()

  const existing = editingConnection
  const [step, setStep] = useState<ModalStep>(existing ? 'configure' : 'select')
  const [engineSearch, setEngineSearch] = useState('')
  const [engineCategory, setEngineCategory] = useState<EngineCategory>('All')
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
  const [sshAuthType, setSshAuthType] = useState<'password' | 'privateKey' | 'agent'>(
    existing?.sshConfig?.authType ?? 'password'
  )
  const [sshDiscovered, setSshDiscovered] = useState<DiscoveredSshHost[]>([])

  // O015: HTTP / SOCKS5 Proxy state
  const [proxyEnabled, setProxyEnabled] = useState(existing?.proxyConfig?.enabled ?? false)
  const [proxyType, setProxyType] = useState<'http' | 'socks5'>(existing?.proxyConfig?.type ?? 'socks5')
  const [proxyHost, setProxyHost] = useState(existing?.proxyConfig?.host ?? '')
  const [proxyPort, setProxyPort] = useState(existing?.proxyConfig?.port ?? 1080)
  const [proxyUser, setProxyUser] = useState(existing?.proxyConfig?.username ?? '')
  const [proxyPassword, setProxyPassword] = useState('')

  // O016: AWS RDS IAM Auth state
  const [iamEnabled, setIamEnabled] = useState(existing?.iamConfig?.enabled ?? false)
  const [iamRegion, setIamRegion] = useState(existing?.iamConfig?.region ?? 'us-east-1')
  const [iamAccessKeyId, setIamAccessKeyId] = useState(existing?.iamConfig?.accessKeyId ?? '')
  const [iamSecretKey, setIamSecretKey] = useState('')

  const [testing, setTesting] = useState(false)
  const [testMsg, setTestMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (modal !== 'connection') return
    const initType: DbType = editingConnection?.dbType ?? 'mysql'
    setStep(editingConnection ? 'configure' : 'select')
    setEngineSearch('')
    setEngineCategory('All')
    setConfigTab('general')
    setName(editingConnection?.name ?? '')
    setDbType(initType)
    setGroupId(editingConnection?.groupId ?? '')
    setHost(editingConnection?.host ?? '127.0.0.1')
    setPort(
      editingConnection?.port ||
        (ENGINE_CATALOG.find((e) => e.dbType === initType)?.defaultPort ?? 0)
    )
    setUsername(
      editingConnection?.username ??
        (ENGINE_CATALOG.find((e) => e.dbType === initType)?.defaultUser ?? '')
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
    setProxyEnabled(editingConnection?.proxyConfig?.enabled ?? false)
    setProxyType(editingConnection?.proxyConfig?.type ?? 'socks5')
    setProxyHost(editingConnection?.proxyConfig?.host ?? '')
    setProxyPort(editingConnection?.proxyConfig?.port ?? 1080)
    setProxyUser(editingConnection?.proxyConfig?.username ?? '')
    setProxyPassword('')
    setIamEnabled(editingConnection?.iamConfig?.enabled ?? false)
    setIamRegion(editingConnection?.iamConfig?.region ?? 'us-east-1')
    setIamAccessKeyId(editingConnection?.iamConfig?.accessKeyId ?? '')
    setIamSecretKey('')
    setTestMsg(null)
    void window.api.connections.discoverSshConfig().then(setSshDiscovered).catch(() => setSshDiscovered([]))
  }, [modal, editingConnection])

  const filteredEngines = useMemo(() => {
    const q = engineSearch.trim().toLowerCase()
    return ENGINE_CATALOG.filter((e) => {
      if (engineCategory !== 'All' && e.category !== engineCategory) return false
      if (!q) return true
      return (
        e.name.toLowerCase().includes(q) ||
        e.subtitle.toLowerCase().includes(q) ||
        e.category.toLowerCase().includes(q)
      )
    })
  }, [engineSearch, engineCategory])

  if (modal !== 'connection') return null

  const activeEngine = ENGINE_CATALOG.find((e) => e.dbType === dbType) ?? ENGINE_CATALOG[0]

  const selectEngine = (eng: EngineCatalogItem): void => {
    if (!eng.available || !eng.dbType) return
    const next = eng.dbType
    setDbType(next)
    setConfigTab('general')
    setTestMsg(null)
    setPort(eng.defaultPort ?? 0)
    setUsername(eng.defaultUser ?? '')
    setStep('configure')
  }

  const isEmbeddedFileDb = dbType === 'sqlite' || dbType === 'duckdb' || dbType === 'turso'

  const buildInput = (): ConnectionInput => ({
    id: existing?.id,
    groupId: groupId || null,
    name:
      name.trim() ||
      (isEmbeddedFileDb
        ? filePath.split(/[\\/]/).pop() || activeEngine.name
        : `${activeEngine.name} (${host})`),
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
    proxyPassword: proxyPassword || undefined,
    iamSecretKey: iamSecretKey || undefined,
    keepExistingSecrets: Boolean(existing),
    sslConfig: sslEnabled ? { enabled: true, rejectUnauthorized: sslRejectUnauthorized } : undefined,
    sshConfig: sshEnabled
      ? {
          enabled: true,
          host: sshHost,
          port: sshPort,
          username: sshUser,
          authType: sshAuthType,
          privateKeyPath: sshKeyPath || undefined,
          useAgent: sshAuthType === 'agent'
        }
      : undefined,
    proxyConfig: proxyEnabled
      ? {
          enabled: true,
          type: proxyType,
          host: proxyHost,
          port: proxyPort,
          username: proxyUser || undefined
        }
      : undefined,
    iamConfig: iamEnabled
      ? {
          enabled: true,
          provider: 'aws_rds',
          region: iamRegion,
          accessKeyId: iamAccessKeyId
        }
      : undefined
  })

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
    { id: 'ssl', label: 'SSL', icon: <Lock className="w-3.5 h-3.5" />, hidden: isEmbeddedFileDb },
    { id: 'ssh', label: 'SSH', icon: <Terminal className="w-3.5 h-3.5" />, hidden: isEmbeddedFileDb },
    { id: 'advanced', label: 'Proxy / IAM / Safety', icon: <Shield className="w-3.5 h-3.5" /> }
  ]

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4"
      onClick={() => setModal(null)}
    >
      <div
        className="w-full max-w-2xl h-[520px] max-h-[86vh] rounded-xl border dh-border-strong dh-surface shadow-2xl overflow-hidden flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Step 1: Navicat-style Dedicated Database Engine Picker Grid */}
        {step === 'select' ? (
          <>
            <div className="h-12 shrink-0 flex items-center justify-between px-4 border-b dh-border">
              <div>
                <h2 className="text-[13.5px] font-semibold">New Connection</h2>
                <p className="text-[11px] dh-subtle">Select a database engine to configure</p>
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

            {/* Search + Category Filter Bar */}
            <div className="px-4 py-3 border-b dh-border dh-sidebar flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1">
                {ENGINE_CATEGORIES.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setEngineCategory(cat)}
                    className={`h-7 px-2.5 rounded-md text-[11.5px] font-medium transition-colors cursor-pointer ${
                      engineCategory === cat
                        ? 'bg-blue-600 text-white'
                        : 'dh-muted hover:text-current hover:bg-slate-500/10'
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>

              <div className="relative w-48">
                <Search className="w-3.5 h-3.5 dh-subtle absolute left-2.5 top-2 pointer-events-none" />
                <input
                  autoFocus
                  value={engineSearch}
                  onChange={(e) => setEngineSearch(e.target.value)}
                  placeholder="Search engine..."
                  className="w-full h-7 pl-8 pr-2 text-xs dh-input"
                />
              </div>
            </div>

            {/* Scrollable Multi-Column Engine Grid */}
            <div className="flex-1 overflow-auto p-4">
              {filteredEngines.length === 0 ? (
                <div className="h-full flex items-center justify-center text-xs dh-subtle">
                  No matching database engines found.
                </div>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                  {filteredEngines.map((eng) => (
                    <button
                      key={eng.id}
                      type="button"
                      disabled={!eng.available}
                      onClick={() => selectEngine(eng)}
                      className={`group p-3 rounded-lg border text-left flex items-center gap-3 transition-all ${
                        eng.available
                          ? 'dh-border-strong dh-elevated hover:border-blue-500/60 hover:bg-blue-500/8 cursor-pointer'
                          : 'dh-border opacity-45 cursor-not-allowed'
                      }`}
                    >
                      <div
                        className="w-9 h-9 rounded-lg flex items-center justify-center text-white shrink-0 shadow-2xs"
                        style={{ backgroundColor: eng.accent }}
                      >
                        {eng.dbType === 'sqlite' ? (
                          <HardDrive className="w-4 h-4" />
                        ) : eng.available ? (
                          <Database className="w-4 h-4" />
                        ) : (
                          <Server className="w-4 h-4" />
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-1">
                          <span className="text-[12.5px] font-semibold truncate">{eng.name}</span>
                          {eng.available ? (
                            <ChevronRight className="w-3.5 h-3.5 dh-subtle group-hover:text-blue-500 shrink-0" />
                          ) : (
                            <span className="text-[9.5px] uppercase px-1.5 py-0.5 rounded dh-surface dh-subtle shrink-0">
                              Soon
                            </span>
                          )}
                        </div>
                        <div className="text-[10.5px] dh-muted truncate mt-0.5">{eng.subtitle}</div>
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="h-11 shrink-0 flex items-center justify-between px-4 border-t dh-border dh-sidebar text-[11px] dh-subtle">
              <span>
                {ENGINE_CATALOG.filter((e) => e.available).length} ready ·{' '}
                {ENGINE_CATALOG.filter((e) => !e.available).length} planned
              </span>
              <button
                type="button"
                onClick={() => setModal(null)}
                className="h-7 px-3 dh-btn dh-muted"
              >
                Cancel
              </button>
            </div>
          </>
        ) : (
          /* Step 2: Full-Width Navicat-style Tabbed Configuration Form */
          <>
            <div className="h-12 shrink-0 flex items-center justify-between px-4 border-b dh-border">
              <div className="flex items-center gap-2.5">
                {!existing && (
                  <button
                    type="button"
                    onClick={() => setStep('select')}
                    className="h-7 px-2 dh-btn dh-muted border dh-border"
                    title="Change Database Engine"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    Engines
                  </button>
                )}
                <div
                  className="w-6 h-6 rounded-md flex items-center justify-center text-white shrink-0"
                  style={{ backgroundColor: activeEngine.accent }}
                >
                  {dbType === 'sqlite' ? (
                    <HardDrive className="w-3.5 h-3.5" />
                  ) : (
                    <Database className="w-3.5 h-3.5" />
                  )}
                </div>
                <h2 className="text-[13.5px] font-semibold">
                  {existing
                    ? `Edit Connection — ${existing.name}`
                    : `New ${activeEngine.name} Connection`}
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

            {/* Config Sub-Tabs */}
            <div className="h-9 shrink-0 flex items-center gap-5 px-4 border-b dh-border dh-sidebar">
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
            <div className="flex-1 overflow-auto p-5 space-y-4 text-xs">
              {configTab === 'general' && (
                <>
                  <div className="grid grid-cols-2 gap-3.5">
                    <label className="space-y-1.5 block">
                      <span className="dh-muted font-medium">Connection Name</span>
                      <input
                        autoFocus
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

                  {isEmbeddedFileDb ? (
                    <label className="space-y-1.5 block">
                      <span className="dh-muted font-medium">{activeEngine.name} File Path / URL</span>
                      <div className="flex gap-2">
                        <input
                          value={filePath}
                          onChange={(e) => setFilePath(e.target.value)}
                          placeholder={
                            dbType === 'duckdb'
                              ? 'C:\\path\\to\\analytics.duckdb (or :memory:)'
                              : dbType === 'turso'
                                ? 'libsql://your-db.turso.io or local .db'
                                : 'C:\\path\\to\\database.db'
                          }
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
                      <div className="grid grid-cols-4 gap-3.5">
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

                      <div className="grid grid-cols-2 gap-3.5">
                        {dbType !== 'redis' && (
                          <label className="space-y-1.5 block">
                            <span className="dh-muted font-medium">Username</span>
                            <input
                              value={username}
                              onChange={(e) => setUsername(e.target.value)}
                              className="w-full h-8 px-2.5 dh-input font-mono"
                            />
                          </label>
                        )}
                        <label className={`space-y-1.5 block ${dbType === 'redis' ? 'col-span-2' : ''}`}>
                          <span className="dh-muted font-medium">
                            {dbType === 'redis' ? 'AUTH Password' : 'Password'}{' '}
                            {existing?.hasPassword && '(saved in vault)'}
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
                        <span className="dh-muted font-medium">
                          {dbType === 'redis' ? 'Redis DB Index (0–15)' : dbType === 'elasticsearch' ? 'Default Index Prefix' : 'Default Database'}
                        </span>
                        <input
                          value={defaultDb}
                          onChange={(e) => setDefaultDb(e.target.value)}
                          placeholder={
                            dbType === 'redis'
                              ? '0'
                              : dbType === 'postgres' || dbType === 'supabase' || dbType === 'neon'
                                ? 'postgres'
                                : 'optional'
                          }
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
                    <div className="p-3.5 rounded-lg border dh-border dh-elevated space-y-2">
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

              {configTab === 'ssh' && !isEmbeddedFileDb && (
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <label className="inline-flex items-center gap-2 cursor-pointer font-medium">
                      <input
                        type="checkbox"
                        checked={sshEnabled}
                        onChange={(e) => setSshEnabled(e.target.checked)}
                      />
                      <span>Connect via SSH Tunnel (Local Port Forwarding)</span>
                    </label>
                    {sshDiscovered.length > 0 && (
                      <select
                        defaultValue=""
                        onChange={(e) => {
                          const found = sshDiscovered.find((h) => h.alias === e.target.value)
                          if (!found) return
                          setSshEnabled(true)
                          setSshHost(found.hostName)
                          setSshPort(found.port || 22)
                          if (found.user) setSshUser(found.user)
                          if (found.identityFile) {
                            setSshAuthType('privateKey')
                            setSshKeyPath(found.identityFile)
                          }
                        }}
                        className="h-7 px-2 text-[11px] dh-input max-w-[180px]"
                        title="O014: Import from ~/.ssh/config"
                      >
                        <option value="">Import ~/.ssh/config...</option>
                        {sshDiscovered.map((h) => (
                          <option key={h.alias} value={h.alias}>
                            {h.alias} ({h.hostName})
                          </option>
                        ))}
                      </select>
                    )}
                  </div>

                  {sshEnabled && (
                    <div className="p-3.5 rounded-lg border dh-border dh-elevated space-y-3">
                      <div className="grid grid-cols-4 gap-3">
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

                      <div className="grid grid-cols-2 gap-3">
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
                            onChange={(e) =>
                              setSshAuthType(e.target.value as 'password' | 'privateKey' | 'agent')
                            }
                            className="w-full h-8 px-2.5 dh-input"
                          >
                            <option value="password">Password</option>
                            <option value="privateKey">Private Key File</option>
                            <option value="agent">System SSH Agent</option>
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
                      ) : sshAuthType === 'privateKey' ? (
                        <label className="space-y-1 block">
                          <span className="dh-muted">Private Key Path</span>
                          <input
                            value={sshKeyPath}
                            onChange={(e) => setSshKeyPath(e.target.value)}
                            placeholder="C:\Users\you\.ssh\id_rsa"
                            className="w-full h-8 px-2.5 dh-input font-mono"
                          />
                        </label>
                      ) : (
                        <div className="text-[11px] dh-subtle">
                          Uses SSH_AUTH_SOCK / Windows OpenSSH Agent automatically.
                        </div>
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

                  <div className="p-3.5 rounded-lg border border-amber-500/30 bg-amber-500/8 space-y-1.5">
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
                      Blocks INSERT / UPDATE / DELETE / DDL in both the UI and Main Process execution guard.
                    </p>
                  </div>

                  {/* O015: HTTP / SOCKS5 Proxy */}
                  {!isEmbeddedFileDb && (
                    <div className="p-3 rounded-lg border dh-border dh-elevated space-y-2">
                      <label className="inline-flex items-center gap-2 cursor-pointer font-medium">
                        <input
                          type="checkbox"
                          checked={proxyEnabled}
                          onChange={(e) => setProxyEnabled(e.target.checked)}
                        />
                        <span>Route via HTTP / SOCKS5 Proxy (O015)</span>
                      </label>
                      {proxyEnabled && (
                        <div className="grid grid-cols-4 gap-2 pt-1">
                          <select
                            value={proxyType}
                            onChange={(e) => setProxyType(e.target.value as 'http' | 'socks5')}
                            className="h-7 px-2 dh-input"
                          >
                            <option value="socks5">SOCKS5</option>
                            <option value="http">HTTP</option>
                          </select>
                          <input
                            value={proxyHost}
                            onChange={(e) => setProxyHost(e.target.value)}
                            placeholder="127.0.0.1"
                            className="col-span-2 h-7 px-2 dh-input font-mono"
                          />
                          <input
                            type="number"
                            value={proxyPort}
                            onChange={(e) => setProxyPort(Number(e.target.value))}
                            className="h-7 px-2 dh-input font-mono"
                          />
                          <input
                            value={proxyUser}
                            onChange={(e) => setProxyUser(e.target.value)}
                            placeholder="Username (opt)"
                            className="col-span-2 h-7 px-2 dh-input"
                          />
                          <input
                            type="password"
                            value={proxyPassword}
                            onChange={(e) => setProxyPassword(e.target.value)}
                            placeholder="Password (encrypted)"
                            className="col-span-2 h-7 px-2 dh-input"
                          />
                        </div>
                      )}
                    </div>
                  )}

                  {/* O016: AWS RDS IAM Auth */}
                  {(dbType === 'mysql' || dbType === 'postgres' || dbType === 'mariadb') && (
                    <div className="p-3 rounded-lg border dh-border dh-elevated space-y-2">
                      <label className="inline-flex items-center gap-2 cursor-pointer font-medium">
                        <input
                          type="checkbox"
                          checked={iamEnabled}
                          onChange={(e) => setIamEnabled(e.target.checked)}
                        />
                        <span>AWS RDS IAM SigV4 Dynamic Token Auth (O016)</span>
                      </label>
                      {iamEnabled && (
                        <div className="grid grid-cols-3 gap-2 pt-1">
                          <input
                            value={iamRegion}
                            onChange={(e) => setIamRegion(e.target.value)}
                            placeholder="us-east-1"
                            className="h-7 px-2 dh-input font-mono"
                          />
                          <input
                            value={iamAccessKeyId}
                            onChange={(e) => setIamAccessKeyId(e.target.value)}
                            placeholder="AWS AccessKeyId"
                            className="h-7 px-2 dh-input font-mono"
                          />
                          <input
                            type="password"
                            value={iamSecretKey}
                            onChange={(e) => setIamSecretKey(e.target.value)}
                            placeholder="SecretKey (vault)"
                            className="h-7 px-2 dh-input"
                          />
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}

              {testMsg && (
                <div
                  className={`p-2.5 rounded-lg flex items-start gap-2 text-xs whitespace-pre-wrap ${
                    testMsg.ok
                      ? 'bg-emerald-500/10 text-emerald-500 border border-emerald-500/30'
                      : 'bg-rose-500/10 text-rose-400 border border-rose-500/30'
                  }`}
                >
                  {testMsg.ok ? (
                    <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                  ) : (
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  )}
                  <span className="break-words">{testMsg.text}</span>
                </div>
              )}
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
          </>
        )}
      </div>
    </div>
  )
}
