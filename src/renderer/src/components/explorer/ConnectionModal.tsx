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
import {
  DB_ENGINE_REGISTRY,
  ENGINE_CATEGORIES,
  getEngineSpec,
  type DbEngineSpec,
  type EngineCategory
} from '@shared/db-registry'
import type {
  AuthMode,
  ConnectionInput,
  ConnectionMode,
  DbType,
  DiscoveredSshHost,
  EnvTag
} from '@shared/types'
import { useWorkbenchStore } from '../../stores/workbench'

const ENV_COLORS: Record<EnvTag, string> = {
  local: '#22c55e',
  dev: '#3b82f6',
  staging: '#f59e0b',
  prod: '#ef4444'
}

const MODE_LABELS: Record<ConnectionMode, string> = {
  standard: 'Standard TCP',
  uri: 'Connection URI',
  socket: 'Unix Socket / Pipe',
  file: 'Local File / Memory',
  http: 'HTTP / REST API',
  cluster: 'Cluster / Sentinel',
  pooler: 'Serverless Pooler'
}

const AUTH_LABELS: Record<AuthMode, string> = {
  password: 'Username & Password',
  token: 'Bearer / Auth Token',
  apikey: 'API Key',
  iam_aws: 'AWS IAM Auth',
  gcp_sa: 'GCP Service Account JSON',
  mtls: 'mTLS Client Certificate',
  kerberos: 'Kerberos / GSSAPI',
  ntlm: 'Windows NTLM / AD',
  acl: 'Redis ACL (User + Pass)',
  none: 'No Authentication'
}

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
  const [connectionMode, setConnectionMode] = useState<ConnectionMode>(
    existing?.connectionMode ?? getEngineSpec(existing?.dbType ?? 'mysql').supportedModes[0]
  )
  const [authMode, setAuthMode] = useState<AuthMode>(
    existing?.authMode ?? getEngineSpec(existing?.dbType ?? 'mysql').supportedAuth[0]
  )
  const [uriInput, setUriInput] = useState('')
  const [uriError, setUriError] = useState<string | null>(null)
  const [socketPath, setSocketPath] = useState(existing?.socketPath ?? '')
  const [httpEndpoint, setHttpEndpoint] = useState(existing?.httpEndpoint ?? '')
  const [clusterNodes, setClusterNodes] = useState(existing?.clusterNodes ?? '')
  const [extraOptions, setExtraOptions] = useState<Record<string, string>>(existing?.extraOptions ?? {})
  const [apiToken, setApiToken] = useState('')
  const [serviceAccountJson, setServiceAccountJson] = useState('')
  const [sslCa, setSslCa] = useState(existing?.sslConfig?.ca ?? '')
  const [sslCert, setSslCert] = useState(existing?.sslConfig?.cert ?? '')
  const [clientKeyPem, setClientKeyPem] = useState('')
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
    const spec = getEngineSpec(initType)
    setStep(editingConnection ? 'configure' : 'select')
    setEngineSearch('')
    setEngineCategory('All')
    setConfigTab('general')
    setName(editingConnection?.name ?? '')
    setDbType(initType)
    setConnectionMode(editingConnection?.connectionMode ?? spec.supportedModes[0])
    setAuthMode(editingConnection?.authMode ?? spec.supportedAuth[0])
    setUriInput('')
    setUriError(null)
    setSocketPath(editingConnection?.socketPath ?? '')
    setHttpEndpoint(editingConnection?.httpEndpoint ?? '')
    setClusterNodes(editingConnection?.clusterNodes ?? '')
    setExtraOptions(editingConnection?.extraOptions ?? {})
    setApiToken('')
    setServiceAccountJson('')
    setSslCa(editingConnection?.sslConfig?.ca ?? '')
    setSslCert(editingConnection?.sslConfig?.cert ?? '')
    setClientKeyPem('')
    setGroupId(editingConnection?.groupId ?? '')
    setHost(editingConnection?.host ?? '127.0.0.1')
    setPort(editingConnection?.port || spec.defaultPort || 0)
    setUsername(editingConnection?.username ?? spec.defaultUser ?? '')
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
    return DB_ENGINE_REGISTRY.filter((e) => {
      if (engineCategory !== 'All' && e.category !== engineCategory) return false
      if (!q) return true
      return (
        e.name.toLowerCase().includes(q) ||
        e.dbType.toLowerCase().includes(q) ||
        e.subtitle.toLowerCase().includes(q) ||
        e.category.toLowerCase().includes(q) ||
        e.protocolFamily.toLowerCase().includes(q)
      )
    })
  }, [engineSearch, engineCategory])

  if (modal !== 'connection') return null

  const activeEngine = getEngineSpec(dbType)

  const selectEngine = (eng: DbEngineSpec): void => {
    setDbType(eng.dbType)
    setConnectionMode(eng.supportedModes[0])
    setAuthMode(eng.supportedAuth[0])
    setConfigTab('general')
    setTestMsg(null)
    setUriInput('')
    setUriError(null)
    setExtraOptions({})
    setPort(eng.defaultPort ?? 0)
    setUsername(eng.defaultUser ?? '')
    setStep('configure')
  }

  const handleParseUri = async (): Promise<void> => {
    if (!uriInput.trim()) return
    setUriError(null)
    try {
      const parsed = await window.api.connections.parseUri(uriInput)
      if (parsed.dbType) setDbType(parsed.dbType)
      if (parsed.name && !name) setName(parsed.name)
      if (parsed.host) setHost(parsed.host)
      if (parsed.port !== undefined) setPort(parsed.port)
      if (parsed.username !== undefined) setUsername(parsed.username)
      if (parsed.password !== undefined) setPassword(parsed.password)
      if (parsed.defaultDb !== undefined) setDefaultDb(parsed.defaultDb)
      if (parsed.filePath !== undefined) setFilePath(parsed.filePath)
      if (parsed.socketPath) setSocketPath(parsed.socketPath)
      if (parsed.httpEndpoint) setHttpEndpoint(parsed.httpEndpoint)
      if (parsed.sslConfig?.enabled) setSslEnabled(true)
      if (parsed.extraOptions) setExtraOptions((prev) => ({ ...prev, ...parsed.extraOptions }))
      setTestMsg({ ok: true, text: `Parsed URI for ${getEngineSpec(parsed.dbType ?? dbType).name}` })
    } catch (err) {
      setUriError(err instanceof Error ? err.message : String(err))
    }
  }

  const isEmbeddedFileDb =
    connectionMode === 'file' ||
    activeEngine.protocolFamily === 'sqlite' ||
    activeEngine.protocolFamily === 'duckdb'

  const buildInput = (): ConnectionInput => ({
    id: existing?.id,
    groupId: groupId || null,
    name:
      name.trim() ||
      (isEmbeddedFileDb
        ? filePath.split(/[\\/]/).pop() || activeEngine.name
        : connectionMode === 'http' && httpEndpoint
          ? `${activeEngine.name} (${httpEndpoint.replace(/^https?:\/\//i, '')})`
          : `${activeEngine.name} (${host})`),
    dbType,
    connectionMode,
    authMode,
    host,
    port,
    username,
    defaultDb,
    filePath,
    socketPath: socketPath || undefined,
    httpEndpoint: httpEndpoint || undefined,
    clusterNodes: clusterNodes || undefined,
    extraOptions: Object.keys(extraOptions).length > 0 ? extraOptions : undefined,
    envTag,
    color,
    readOnly,
    password: password || undefined,
    apiToken: apiToken || undefined,
    serviceAccountJson: serviceAccountJson || undefined,
    clientKeyPem: clientKeyPem || undefined,
    sshPassword: sshPassword || undefined,
    proxyPassword: proxyPassword || undefined,
    iamSecretKey: iamSecretKey || undefined,
    keepExistingSecrets: Boolean(existing),
    sslConfig:
      sslEnabled || authMode === 'mtls'
        ? {
            enabled: true,
            rejectUnauthorized: sslRejectUnauthorized,
            ca: sslCa || undefined,
            cert: sslCert || undefined
          }
        : undefined,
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
            <div className="px-4 py-2.5 border-b dh-border dh-sidebar space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div className="relative flex-1">
                  <Search className="w-3.5 h-3.5 dh-subtle absolute left-2.5 top-2 pointer-events-none" />
                  <input
                    autoFocus
                    value={engineSearch}
                    onChange={(e) => setEngineSearch(e.target.value)}
                    placeholder={`Search ${DB_ENGINE_REGISTRY.length} databases (e.g. MySQL, Kingbase, Qdrant, Trino)...`}
                    className="w-full h-7 pl-8 pr-2 text-xs dh-input"
                  />
                </div>
                <span className="text-[11px] dh-subtle shrink-0">
                  {filteredEngines.length} / {DB_ENGINE_REGISTRY.length}
                </span>
              </div>
              <div className="flex items-center gap-1 flex-wrap">
                {ENGINE_CATEGORIES.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setEngineCategory(cat)}
                    className={`h-6 px-2 rounded-md text-[11px] font-medium transition-colors cursor-pointer ${
                      engineCategory === cat
                        ? 'bg-blue-600 text-white'
                        : 'dh-muted hover:text-current hover:bg-slate-500/10'
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>
            </div>

            {/* Scrollable Multi-Column Engine Grid */}
            <div className="flex-1 overflow-auto p-4">
              {filteredEngines.length === 0 ? (
                <div className="h-full flex items-center justify-center text-xs dh-subtle">
                  No matching database engines found.
                </div>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {filteredEngines.map((eng) => (
                    <button
                      key={eng.dbType}
                      type="button"
                      onClick={() => selectEngine(eng)}
                      className="group p-2.5 rounded-lg border text-left flex items-center gap-2.5 transition-all dh-border-strong dh-elevated hover:border-blue-500/60 hover:bg-blue-500/8 cursor-pointer"
                    >
                      <div
                        className="w-8 h-8 rounded-lg flex items-center justify-center text-white shrink-0 shadow-2xs"
                        style={{ backgroundColor: eng.accent }}
                      >
                        {eng.protocolFamily === 'sqlite' || eng.protocolFamily === 'duckdb' ? (
                          <HardDrive className="w-4 h-4" />
                        ) : (
                          <Database className="w-4 h-4" />
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-1">
                          <span className="text-[12px] font-semibold truncate">{eng.name}</span>
                          <ChevronRight className="w-3.5 h-3.5 dh-subtle group-hover:text-blue-500 shrink-0" />
                        </div>
                        <div className="text-[10px] dh-muted truncate mt-0.5">{eng.subtitle}</div>
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="h-11 shrink-0 flex items-center justify-between px-4 border-t dh-border dh-sidebar text-[11px] dh-subtle">
              <span>{DB_ENGINE_REGISTRY.length} engines · 9 categories · 12 connection & auth modes</span>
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

                  {/* Connection Mode Switcher */}
                  <div className="space-y-1.5">
                    <span className="dh-muted font-medium">Connection Method</span>
                    <div className="flex flex-wrap gap-1.5">
                      {activeEngine.supportedModes.map((m) => (
                        <button
                          key={m}
                          type="button"
                          onClick={() => setConnectionMode(m)}
                          className={`h-7 px-2.5 rounded-md text-[11px] font-medium border transition-colors cursor-pointer ${
                            connectionMode === m
                              ? 'bg-blue-600 text-white border-blue-600'
                              : 'dh-border dh-elevated dh-muted hover:text-current'
                          }`}
                        >
                          {MODE_LABELS[m]}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Connection URI Parser */}
                  {connectionMode === 'uri' && (
                    <div className="space-y-1.5 p-3 rounded-lg border dh-border dh-elevated">
                      <span className="dh-muted font-medium">
                        Paste Connection URI ({activeEngine.uriSchemes.map((s) => `${s}://`).join(', ')})
                      </span>
                      <div className="flex gap-2">
                        <input
                          value={uriInput}
                          onChange={(e) => setUriInput(e.target.value)}
                          placeholder={`${activeEngine.uriSchemes[0] ?? dbType}://user:pass@host:${activeEngine.defaultPort || 5432}/db`}
                          className="flex-1 h-8 px-2.5 dh-input font-mono"
                        />
                        <button
                          type="button"
                          onClick={() => void handleParseUri()}
                          className="h-8 px-3 rounded-md bg-blue-600 text-white font-medium hover:bg-blue-500 cursor-pointer"
                        >
                          Parse URI
                        </button>
                      </div>
                      {uriError && <p className="text-[11px] text-rose-400">{uriError}</p>}
                    </div>
                  )}

                  {connectionMode === 'file' ? (
                    <label className="space-y-1.5 block">
                      <span className="dh-muted font-medium">{activeEngine.name} File Path (or :memory:)</span>
                      <div className="flex gap-2">
                        <input
                          value={filePath}
                          onChange={(e) => setFilePath(e.target.value)}
                          placeholder={
                            dbType === 'duckdb'
                              ? 'C:\\path\\to\\analytics.duckdb (or :memory:)'
                              : 'C:\\path\\to\\database.db (or :memory:)'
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
                  ) : connectionMode === 'socket' ? (
                    <label className="space-y-1.5 block">
                      <span className="dh-muted font-medium">Unix Socket / Windows Named Pipe Path</span>
                      <input
                        value={socketPath}
                        onChange={(e) => setSocketPath(e.target.value)}
                        placeholder="/var/run/mysqld/mysqld.sock or \\.\pipe\MySQL"
                        className="w-full h-8 px-2.5 dh-input font-mono"
                      />
                    </label>
                  ) : connectionMode === 'http' ? (
                    <label className="space-y-1.5 block">
                      <span className="dh-muted font-medium">HTTP / HTTPS Endpoint URL</span>
                      <input
                        value={httpEndpoint}
                        onChange={(e) => setHttpEndpoint(e.target.value)}
                        placeholder={`https://your-instance.example.com:${activeEngine.defaultPort || 443}`}
                        className="w-full h-8 px-2.5 dh-input font-mono"
                      />
                    </label>
                  ) : connectionMode === 'cluster' ? (
                    <label className="space-y-1.5 block">
                      <span className="dh-muted font-medium">Cluster / Sentinel Seed Nodes (comma-separated host:port)</span>
                      <input
                        value={clusterNodes}
                        onChange={(e) => setClusterNodes(e.target.value)}
                        placeholder={`node1.internal:${activeEngine.defaultPort || 6379}, node2.internal:${activeEngine.defaultPort || 6379}`}
                        className="w-full h-8 px-2.5 dh-input font-mono"
                      />
                    </label>
                  ) : (
                    <div className="grid grid-cols-4 gap-3.5">
                      <label className="col-span-3 space-y-1.5 block">
                        <span className="dh-muted font-medium">
                          {connectionMode === 'pooler' ? 'Pooler Host (PgBouncer / Supavisor)' : 'Host'}
                        </span>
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
                  )}

                  {/* Authentication Method Selector */}
                  {activeEngine.supportedAuth.length > 0 && (
                    <div className="grid grid-cols-2 gap-3.5">
                      <label className="space-y-1.5 block">
                        <span className="dh-muted font-medium">Authentication Method</span>
                        <div className="relative">
                          <select
                            value={authMode}
                            onChange={(e) => setAuthMode(e.target.value as AuthMode)}
                            className="appearance-none w-full h-8 pl-2.5 pr-7 dh-input cursor-pointer"
                          >
                            {activeEngine.supportedAuth.map((a) => (
                              <option key={a} value={a}>
                                {AUTH_LABELS[a]}
                              </option>
                            ))}
                          </select>
                          <ChevronDown className="w-3.5 h-3.5 dh-subtle absolute right-2 top-2.5 pointer-events-none" />
                        </div>
                      </label>
                      {connectionMode !== 'file' && (
                        <label className="space-y-1.5 block">
                          <span className="dh-muted font-medium">
                            {activeEngine.protocolFamily === 'redis'
                              ? 'Redis DB Index (0–15)'
                              : activeEngine.protocolFamily === 'elasticsearch'
                                ? 'Default Index Prefix'
                                : 'Default Database / Schema'}
                          </span>
                          <input
                            value={defaultDb}
                            onChange={(e) => setDefaultDb(e.target.value)}
                            placeholder={
                              activeEngine.protocolFamily === 'redis'
                                ? '0'
                                : activeEngine.protocolFamily === 'postgres'
                                  ? 'postgres'
                                  : 'optional'
                            }
                            className="w-full h-8 px-2.5 dh-input font-mono"
                          />
                        </label>
                      )}
                    </div>
                  )}

                  {/* Dynamic Credential Inputs based on authMode */}
                  {(authMode === 'password' || authMode === 'acl' || authMode === 'kerberos' || authMode === 'ntlm') && (
                    <div className="grid grid-cols-2 gap-3.5">
                      <label className="space-y-1.5 block">
                        <span className="dh-muted font-medium">
                          {authMode === 'kerberos' ? 'Principal' : authMode === 'ntlm' ? 'DOMAIN\\User' : 'Username'}
                        </span>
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
                  )}

                  {(authMode === 'token' || authMode === 'apikey') && (
                    <label className="space-y-1.5 block">
                      <span className="dh-muted font-medium">
                        {authMode === 'apikey' ? 'API Key' : 'Bearer / Auth Token'}{' '}
                        {existing?.hasApiToken && '(saved in vault)'}
                      </span>
                      <input
                        type="password"
                        value={apiToken}
                        onChange={(e) => setApiToken(e.target.value)}
                        placeholder={existing?.hasApiToken ? '••••••••' : 'Paste secret token / API key'}
                        className="w-full h-8 px-2.5 dh-input font-mono"
                      />
                    </label>
                  )}

                  {authMode === 'gcp_sa' && (
                    <label className="space-y-1.5 block">
                      <span className="dh-muted font-medium">
                        GCP Service Account JSON {existing?.hasApiToken && '(saved in vault)'}
                      </span>
                      <textarea
                        rows={3}
                        value={serviceAccountJson}
                        onChange={(e) => setServiceAccountJson(e.target.value)}
                        placeholder='{"type": "service_account", "project_id": "...", ...}'
                        className="w-full p-2 dh-input font-mono text-[11px]"
                      />
                    </label>
                  )}

                  {/* Engine-specific Extra Fields (e.g. Oracle Service Name, OceanBase Tenant, Snowflake Warehouse, Influx Org) */}
                  {activeEngine.extraFields && activeEngine.extraFields.length > 0 && (
                    <div className="grid grid-cols-2 gap-3.5 pt-1">
                      {activeEngine.extraFields.map((field) => (
                        <label key={field.key} className="space-y-1.5 block">
                          <span className="dh-muted font-medium">{field.label}</span>
                          <input
                            value={extraOptions[field.key] ?? ''}
                            onChange={(e) =>
                              setExtraOptions((prev) => ({ ...prev, [field.key]: e.target.value }))
                            }
                            placeholder={field.placeholder}
                            className="w-full h-8 px-2.5 dh-input font-mono"
                          />
                        </label>
                      ))}
                    </div>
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

                  {(sslEnabled || authMode === 'mtls') && (
                    <div className="p-3.5 rounded-lg border dh-border dh-elevated space-y-3">
                      <label className="inline-flex items-center gap-2 cursor-pointer dh-muted">
                        <input
                          type="checkbox"
                          checked={sslRejectUnauthorized}
                          onChange={(e) => setSslRejectUnauthorized(e.target.checked)}
                        />
                        <span>Verify server certificate (rejectUnauthorized)</span>
                      </label>
                      <label className="space-y-1 block">
                        <span className="dh-muted">CA Certificate PEM (optional)</span>
                        <textarea
                          rows={2}
                          value={sslCa}
                          onChange={(e) => setSslCa(e.target.value)}
                          placeholder="-----BEGIN CERTIFICATE-----"
                          className="w-full p-2 dh-input font-mono text-[11px]"
                        />
                      </label>
                      <div className="grid grid-cols-2 gap-3">
                        <label className="space-y-1 block">
                          <span className="dh-muted">mTLS Client Certificate PEM</span>
                          <textarea
                            rows={2}
                            value={sslCert}
                            onChange={(e) => setSslCert(e.target.value)}
                            placeholder="-----BEGIN CERTIFICATE-----"
                            className="w-full p-2 dh-input font-mono text-[11px]"
                          />
                        </label>
                        <label className="space-y-1 block">
                          <span className="dh-muted">mTLS Client Private Key PEM (encrypted)</span>
                          <textarea
                            rows={2}
                            value={clientKeyPem}
                            onChange={(e) => setClientKeyPem(e.target.value)}
                            placeholder="-----BEGIN PRIVATE KEY-----"
                            className="w-full p-2 dh-input font-mono text-[11px]"
                          />
                        </label>
                      </div>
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
