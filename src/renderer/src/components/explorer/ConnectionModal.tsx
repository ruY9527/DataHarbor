import React, { useEffect, useState } from 'react'
import { X, FolderOpen, CheckCircle2, AlertCircle, Loader2, Shield } from 'lucide-react'
import type { ConnectionInput, DbType, EnvTag } from '@shared/types'
import { useWorkbenchStore } from '../../stores/workbench'

const ENV_COLORS: Record<EnvTag, string> = {
  local: '#22c55e',
  dev: '#3b82f6',
  staging: '#f59e0b',
  prod: '#ef4444'
}

export const ConnectionModal: React.FC = () => {
  const { modal, editingConnection, groups, setModal, saveConnection, connect } =
    useWorkbenchStore()

  const existing = editingConnection
  const [name, setName] = useState(existing?.name ?? '')
  const [dbType, setDbType] = useState<DbType>(existing?.dbType ?? 'sqlite')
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
    setName(editingConnection?.name ?? '')
    setDbType(editingConnection?.dbType ?? 'sqlite')
    setGroupId(editingConnection?.groupId ?? '')
    setHost(editingConnection?.host ?? '127.0.0.1')
    setPort(editingConnection?.port || (editingConnection?.dbType === 'postgres' ? 5432 : 3306))
    setUsername(editingConnection?.username ?? (editingConnection?.dbType === 'postgres' ? 'postgres' : 'root'))
    setPassword('')
    setDefaultDb(editingConnection?.defaultDb ?? '')
    setFilePath(editingConnection?.filePath ?? '')
    const tag: EnvTag = editingConnection?.envTag ?? 'local'
    setEnvTag(tag)
    setColor(editingConnection?.color ?? ENV_COLORS[tag])
    setReadOnly(editingConnection?.readOnly ?? false)
    setSslEnabled(editingConnection?.sslConfig?.enabled ?? false)
    setSshEnabled(editingConnection?.sshConfig?.enabled ?? false)
    setSshHost(editingConnection?.sshConfig?.host ?? '')
    setSshPort(editingConnection?.sshConfig?.port ?? 22)
    setSshUser(editingConnection?.sshConfig?.username ?? '')
    setSshPassword('')
    setSshKeyPath(editingConnection?.sshConfig?.privateKeyPath ?? '')
    setSshAuthType(editingConnection?.sshConfig?.authType ?? 'password')
    setTestMsg(null)
  }, [modal, editingConnection])

  if (modal !== 'connection') return null

  const buildInput = (): ConnectionInput => ({
    id: existing?.id,
    groupId: groupId || null,
    name: name.trim() || (dbType === 'sqlite' ? filePath.split(/[\\/]/).pop() || 'SQLite' : host),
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
    sslConfig: sslEnabled ? { enabled: true, rejectUnauthorized: false } : undefined,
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
    if (next === 'mysql') {
      setPort(3306)
      if (!username) setUsername('root')
    } else if (next === 'postgres') {
      setPort(5432)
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

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-[1px] p-4">
      <div className="w-full max-w-xl rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden">
        <div className="h-11 flex items-center justify-between px-4 border-b border-slate-200 dark:border-slate-800">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            {existing ? `Edit Connection: ${existing.name}` : 'New Database Connection'}
          </h2>
          <button
            onClick={() => setModal(null)}
            className="p-1 rounded hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-3 text-xs max-h-[72vh] overflow-auto">
          <div className="grid grid-cols-3 gap-2">
            {(['sqlite', 'mysql', 'postgres'] as DbType[]).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => handleDbTypeChange(t)}
                className={`h-9 rounded border font-medium uppercase tracking-wide cursor-pointer ${
                  dbType === t
                    ? 'border-sky-500 bg-sky-500/10 text-sky-600 dark:text-sky-400'
                    : 'border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
                }`}
              >
                {t}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <label className="space-y-1">
              <span className="text-slate-500">Connection Name</span>
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Local Dev DB"
                className="w-full h-8 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
              />
            </label>
            <label className="space-y-1">
              <span className="text-slate-500">Group</span>
              <select
                value={groupId}
                onChange={(e) => setGroupId(e.target.value)}
                className="w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
              >
                <option value="">Ungrouped</option>
                {groups.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.name}
                  </option>
                ))}
              </select>
            </label>
          </div>

          {dbType === 'sqlite' ? (
            <label className="space-y-1 block">
              <span className="text-slate-500">SQLite File Path</span>
              <div className="flex gap-2">
                <input
                  value={filePath}
                  onChange={(e) => setFilePath(e.target.value)}
                  placeholder="C:\path\to\database.db"
                  className="flex-1 h-8 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono"
                />
                <button
                  type="button"
                  onClick={async () => {
                    const picked = await window.api.connections.pickSqliteFile()
                    if (picked) setFilePath(picked)
                  }}
                  className="h-8 px-2.5 rounded border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-1 cursor-pointer"
                >
                  <FolderOpen className="w-3.5 h-3.5" /> Browse
                </button>
              </div>
            </label>
          ) : (
            <>
              <div className="grid grid-cols-4 gap-3">
                <label className="col-span-3 space-y-1">
                  <span className="text-slate-500">Host</span>
                  <input
                    value={host}
                    onChange={(e) => setHost(e.target.value)}
                    className="w-full h-8 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-slate-500">Port</span>
                  <input
                    type="number"
                    value={port}
                    onChange={(e) => setPort(Number(e.target.value))}
                    className="w-full h-8 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
                  />
                </label>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <label className="space-y-1">
                  <span className="text-slate-500">Username</span>
                  <input
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    className="w-full h-8 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-slate-500">
                    Password {existing?.hasPassword && '(saved)'}
                  </span>
                  <input
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={existing?.hasPassword ? '••••••••' : ''}
                    className="w-full h-8 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-slate-500">Default DB</span>
                  <input
                    value={defaultDb}
                    onChange={(e) => setDefaultDb(e.target.value)}
                    placeholder={dbType === 'postgres' ? 'postgres' : 'optional'}
                    className="w-full h-8 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
                  />
                </label>
              </div>

              <div className="flex items-center gap-4 pt-1">
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={sslEnabled}
                    onChange={(e) => setSslEnabled(e.target.checked)}
                  />
                  <span>Enable SSL</span>
                </label>
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={sshEnabled}
                    onChange={(e) => setSshEnabled(e.target.checked)}
                  />
                  <span>SSH Tunnel</span>
                </label>
              </div>

              {sshEnabled && (
                <div className="p-3 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50 space-y-2">
                  <div className="text-[11px] font-medium text-slate-600 dark:text-slate-300">
                    SSH Bastion Configuration
                  </div>
                  <div className="grid grid-cols-4 gap-2">
                    <input
                      value={sshHost}
                      onChange={(e) => setSshHost(e.target.value)}
                      placeholder="SSH Host"
                      className="col-span-3 h-7 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                    />
                    <input
                      type="number"
                      value={sshPort}
                      onChange={(e) => setSshPort(Number(e.target.value))}
                      placeholder="22"
                      className="h-7 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                    />
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    <input
                      value={sshUser}
                      onChange={(e) => setSshUser(e.target.value)}
                      placeholder="SSH User"
                      className="h-7 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                    />
                    <select
                      value={sshAuthType}
                      onChange={(e) => setSshAuthType(e.target.value as 'password' | 'privateKey')}
                      className="h-7 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                    >
                      <option value="password">Password</option>
                      <option value="privateKey">Private Key</option>
                    </select>
                    {sshAuthType === 'password' ? (
                      <input
                        type="password"
                        value={sshPassword}
                        onChange={(e) => setSshPassword(e.target.value)}
                        placeholder="SSH Password"
                        className="h-7 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                      />
                    ) : (
                      <input
                        value={sshKeyPath}
                        onChange={(e) => setSshKeyPath(e.target.value)}
                        placeholder="~/.ssh/id_rsa"
                        className="h-7 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                      />
                    )}
                  </div>
                </div>
              )}
            </>
          )}

          {/* Env tag, color & safety */}
          <div className="flex items-center justify-between gap-3 pt-2 border-t border-slate-200 dark:border-slate-800">
            <div className="flex items-center gap-2">
              <span className="text-slate-500">Env:</span>
              {(['local', 'dev', 'staging', 'prod'] as EnvTag[]).map((tag) => (
                <button
                  key={tag}
                  type="button"
                  onClick={() => {
                    setEnvTag(tag)
                    setColor(ENV_COLORS[tag])
                  }}
                  className={`px-2 py-0.5 rounded-full text-[11px] uppercase border cursor-pointer ${
                    envTag === tag
                      ? 'border-transparent text-white font-medium'
                      : 'border-slate-300 dark:border-slate-700 text-slate-500'
                  }`}
                  style={envTag === tag ? { backgroundColor: ENV_COLORS[tag] } : undefined}
                >
                  {tag}
                </button>
              ))}
            </div>

            <label className="inline-flex items-center gap-1.5 cursor-pointer text-amber-600 dark:text-amber-400">
              <input
                type="checkbox"
                checked={readOnly}
                onChange={(e) => setReadOnly(e.target.checked)}
              />
              <Shield className="w-3.5 h-3.5" />
              <span>Read-Only</span>
            </label>
          </div>

          {testMsg && (
            <div
              className={`p-2 rounded flex items-center gap-2 ${
                testMsg.ok
                  ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30'
                  : 'bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/30'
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

        <div className="h-12 flex items-center justify-between px-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60">
          <button
            type="button"
            onClick={() => void handleTest()}
            disabled={testing}
            className="h-8 px-3 text-xs rounded border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 cursor-pointer"
          >
            {testing && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            Test Connection
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setModal(null)}
              className="h-8 px-3 text-xs rounded text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-800 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleSave(false)}
              className="h-8 px-3 text-xs rounded border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              Save
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleSave(true)}
              className="h-8 px-3 text-xs font-medium rounded bg-sky-600 hover:bg-sky-500 text-white cursor-pointer"
            >
              Save & Connect
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
