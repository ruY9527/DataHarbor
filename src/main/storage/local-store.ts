import Database from 'better-sqlite3'
import { randomUUID } from 'node:crypto'
import type { CanvasProject } from '@shared/canvas-types'
import { DEFAULT_DB_PORTS } from '@shared/db-registry'
import type {
  AiConfig,
  AiConfigInput,
  AppSettings,
  AuditLogEntry,
  AuthMode,
  BusinessMetricTerm,
  ConnectionConfig,
  ConnectionGroup,
  ConnectionInput,
  ConnectionMode,
  ConnectionSecret,
  DashboardConfig,
  DataQualityRule,
  DbType,
  EnvTag,
  FavoriteObject,
  IamAuthConfig,
  ProxyConfig,
  QueryHistoryEntry,
  QueryParamPreset,
  SavedSnippet,
  ScheduledJob,
  SqlNotebook,
  SqlRunbook,
  SshConfig,
  SslConfig,
  TabRecord,
  TabSnapshot,
  WorkspaceSnapshot
} from '@shared/types'
import { computeAuditHash } from '../core/v3-enhancements'
import type { SecretVault } from './vault'

const DEFAULT_SETTINGS: AppSettings = {
  theme: 'dark',
  locale: 'zh-CN',
  density: 'comfortable',
  fontFamily: 'JetBrains Mono, Consolas, monospace',
  fontSize: 13,
  keymapPreset: 'default',
  vimMode: false,
  defaultLimit: 1000,
  queryTimeoutMs: 30000,
  httpServerEnabled: false,
  httpServerPort: 17890,
  httpServerReadOnly: false,
  lockTimeoutMinutes: 0,
  maskingRules: [
    { id: 'mask-phone', name: 'Phone Number', columnPattern: '(phone|mobile|tel)', strategy: 'phone', enabled: false },
    { id: 'mask-email', name: 'Email Address', columnPattern: '(email|mail)', strategy: 'email', enabled: false },
    { id: 'mask-idcard', name: 'ID Card / SSN', columnPattern: '(id_card|ssn|passport)', strategy: 'partial', enabled: false },
    { id: 'mask-secret', name: 'Tokens & Secrets', columnPattern: '(password|secret|token|api_key)', strategy: 'full', enabled: true }
  ]
}

const DEFAULT_AI_CONFIG: {
  enabled: boolean
  provider: AiConfig['provider']
  baseUrl: string
  model: string
  schemaOnlyGuard: boolean
  previewPromptBeforeSend: boolean
} = {
  enabled: false,
  provider: 'openai',
  baseUrl: 'https://api.openai.com/v1',
  model: 'gpt-4o-mini',
  schemaOnlyGuard: true,
  previewPromptBeforeSend: false
}

interface RawConnectionRow {
  id: string
  group_id: string | null
  name: string
  db_type: string
  connection_mode?: string | null
  auth_mode?: string | null
  host: string
  port: number
  username: string
  default_db: string
  file_path: string
  socket_path?: string | null
  http_endpoint?: string | null
  cluster_nodes?: string | null
  extra_options_json?: string | null
  env_tag: string
  color: string
  read_only: number
  ssl_config_json: string | null
  ssh_config_json: string | null
  proxy_config_json?: string | null
  iam_config_json?: string | null
  encrypted_password: string | null
  encrypted_ssh_password: string | null
  encrypted_ssh_passphrase: string | null
  encrypted_proxy_password?: string | null
  encrypted_iam_secret?: string | null
  encrypted_api_token?: string | null
  encrypted_sa_json?: string | null
  encrypted_client_key?: string | null
  created_at: number
  updated_at: number
}

function safeJsonParse<T>(raw: string | null): T | undefined {
  if (!raw) return undefined
  try {
    return JSON.parse(raw) as T
  } catch {
    return undefined
  }
}

export class LocalStore {
  private readonly db: Database.Database
  private readonly vault: SecretVault

  constructor(dbPath: string, vault: SecretVault) {
    this.vault = vault
    this.db = new Database(dbPath)
    this.db.pragma('journal_mode = WAL')
    this.db.pragma('foreign_keys = ON')
    this.migrate()
  }

  private migrate(): void {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS connection_groups (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        sort_order INTEGER NOT NULL DEFAULT 0,
        created_at INTEGER NOT NULL
      );

      CREATE TABLE IF NOT EXISTS connections (
        id TEXT PRIMARY KEY,
        group_id TEXT,
        name TEXT NOT NULL,
        db_type TEXT NOT NULL,
        host TEXT NOT NULL DEFAULT '',
        port INTEGER NOT NULL DEFAULT 0,
        username TEXT NOT NULL DEFAULT '',
        default_db TEXT NOT NULL DEFAULT '',
        file_path TEXT NOT NULL DEFAULT '',
        env_tag TEXT NOT NULL DEFAULT 'local',
        color TEXT NOT NULL DEFAULT '#22c55e',
        read_only INTEGER NOT NULL DEFAULT 0,
        ssl_config_json TEXT,
        ssh_config_json TEXT,
        encrypted_password TEXT,
        encrypted_ssh_password TEXT,
        encrypted_ssh_passphrase TEXT,
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL,
        FOREIGN KEY (group_id) REFERENCES connection_groups(id) ON DELETE SET NULL
      );

      CREATE TABLE IF NOT EXISTS query_tabs (
        id TEXT PRIMARY KEY,
        connection_id TEXT,
        database_name TEXT NOT NULL DEFAULT '',
        schema_name TEXT,
        table_name TEXT,
        title TEXT NOT NULL,
        tab_type TEXT NOT NULL DEFAULT 'sql',
        sql_content TEXT NOT NULL DEFAULT '',
        cursor_pos INTEGER NOT NULL DEFAULT 0,
        sort_order INTEGER NOT NULL DEFAULT 0,
        updated_at INTEGER NOT NULL
      );

      CREATE TABLE IF NOT EXISTS query_history (
        id TEXT PRIMARY KEY,
        connection_id TEXT,
        database_name TEXT NOT NULL DEFAULT '',
        sql_text TEXT NOT NULL,
        status TEXT NOT NULL,
        duration_ms INTEGER NOT NULL DEFAULT 0,
        rows_affected INTEGER NOT NULL DEFAULT 0,
        error_msg TEXT,
        executed_at INTEGER NOT NULL
      );

      CREATE TABLE IF NOT EXISTS saved_snippets (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        db_type TEXT NOT NULL DEFAULT 'all',
        sql_text TEXT NOT NULL,
        tags TEXT NOT NULL DEFAULT '',
        updated_at INTEGER NOT NULL
      );

      CREATE TABLE IF NOT EXISTS app_settings (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS audit_logs (
        id TEXT PRIMARY KEY,
        connection_id TEXT,
        connection_name TEXT NOT NULL DEFAULT '',
        action TEXT NOT NULL,
        detail TEXT NOT NULL DEFAULT '',
        status TEXT NOT NULL DEFAULT 'ok',
        duration_ms INTEGER NOT NULL DEFAULT 0,
        created_at INTEGER NOT NULL
      );

      CREATE TABLE IF NOT EXISTS favorite_objects (
        id TEXT PRIMARY KEY,
        connection_id TEXT NOT NULL,
        database_name TEXT NOT NULL,
        schema_name TEXT,
        object_name TEXT NOT NULL,
        object_type TEXT NOT NULL,
        tag TEXT,
        created_at INTEGER NOT NULL
      );

      CREATE TABLE IF NOT EXISTS tab_snapshots (
        id TEXT PRIMARY KEY,
        tab_id TEXT NOT NULL,
        title TEXT NOT NULL,
        sql_content TEXT NOT NULL,
        created_at INTEGER NOT NULL
      );

      CREATE TABLE IF NOT EXISTS scheduled_jobs (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        connection_id TEXT NOT NULL,
        database_name TEXT NOT NULL,
        job_type TEXT NOT NULL,
        cron_expr TEXT NOT NULL,
        target_path TEXT NOT NULL,
        sql_text TEXT,
        retention_count INTEGER NOT NULL DEFAULT 5,
        enabled INTEGER NOT NULL DEFAULT 1,
        last_run_at INTEGER,
        last_status TEXT,
        created_at INTEGER NOT NULL
      );

      CREATE TABLE IF NOT EXISTS dashboards (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        cards_json TEXT NOT NULL,
        updated_at INTEGER NOT NULL
      );

      CREATE TABLE IF NOT EXISTS workspaces (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        tabs_json TEXT NOT NULL,
        active_tab_id TEXT,
        updated_at INTEGER NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_history_executed_at ON query_history(executed_at DESC);
      CREATE INDEX IF NOT EXISTS idx_connections_group ON connections(group_id);
      CREATE INDEX IF NOT EXISTS idx_audit_created_at ON audit_logs(created_at DESC);
      CREATE INDEX IF NOT EXISTS idx_snapshots_tab ON tab_snapshots(tab_id, created_at DESC);
    `)

    // Non-destructive column migrations for existing v1.0 databases
    const extraCols = [
      'ALTER TABLE connections ADD COLUMN proxy_config_json TEXT',
      'ALTER TABLE connections ADD COLUMN iam_config_json TEXT',
      'ALTER TABLE connections ADD COLUMN encrypted_proxy_password TEXT',
      'ALTER TABLE connections ADD COLUMN encrypted_iam_secret TEXT',
      'ALTER TABLE connections ADD COLUMN connection_mode TEXT',
      'ALTER TABLE connections ADD COLUMN auth_mode TEXT',
      'ALTER TABLE connections ADD COLUMN socket_path TEXT',
      'ALTER TABLE connections ADD COLUMN http_endpoint TEXT',
      'ALTER TABLE connections ADD COLUMN cluster_nodes TEXT',
      'ALTER TABLE connections ADD COLUMN extra_options_json TEXT',
      'ALTER TABLE connections ADD COLUMN encrypted_api_token TEXT',
      'ALTER TABLE connections ADD COLUMN encrypted_sa_json TEXT',
      'ALTER TABLE connections ADD COLUMN encrypted_client_key TEXT',
      'ALTER TABLE audit_logs ADD COLUMN audit_hash TEXT'
    ]
    for (const ddl of extraCols) {
      try {
        this.db.exec(ddl)
      } catch {
        // column already exists
      }
    }

    this.db.exec(`
      CREATE TABLE IF NOT EXISTS dq_rules (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        connection_id TEXT NOT NULL,
        database_name TEXT NOT NULL,
        table_name TEXT NOT NULL,
        column_name TEXT,
        rule_type TEXT NOT NULL,
        threshold REAL NOT NULL DEFAULT 0,
        custom_sql TEXT,
        enabled INTEGER NOT NULL DEFAULT 1
      );

      CREATE TABLE IF NOT EXISTS business_glossary (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        domain TEXT NOT NULL DEFAULT '',
        definition TEXT NOT NULL DEFAULT '',
        sql_expression TEXT NOT NULL DEFAULT '',
        updated_at INTEGER NOT NULL
      );

      CREATE TABLE IF NOT EXISTS param_presets (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        params_json TEXT NOT NULL,
        updated_at INTEGER NOT NULL
      );

      CREATE TABLE IF NOT EXISTS notebooks (
        id TEXT PRIMARY KEY,
        title TEXT NOT NULL,
        connection_id TEXT,
        database_name TEXT NOT NULL DEFAULT '',
        cells_json TEXT NOT NULL,
        updated_at INTEGER NOT NULL
      );

      CREATE TABLE IF NOT EXISTS runbooks (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        description TEXT NOT NULL DEFAULT '',
        steps_json TEXT NOT NULL,
        updated_at INTEGER NOT NULL
      );

      CREATE TABLE IF NOT EXISTS canvas_projects (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        mode TEXT NOT NULL DEFAULT 'screen',
        theme_id TEXT NOT NULL DEFAULT 'cyber-command',
        project_json TEXT NOT NULL,
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL
      );
    `)

    const countRow = this.db.prepare('SELECT COUNT(*) as cnt FROM saved_snippets').get() as {
      cnt: number
    }
    if (countRow.cnt === 0) {
      const now = Date.now()
      const insert = this.db.prepare(`
        INSERT INTO saved_snippets (id, name, db_type, sql_text, tags, updated_at)
        VALUES (?, ?, ?, ?, ?, ?)
      `)
      insert.run(
        randomUUID(),
        'Inspect row count',
        'all',
        'SELECT COUNT(*) AS total_rows FROM table_name;',
        'common,count',
        now
      )
      insert.run(
        randomUUID(),
        'MySQL active processes',
        'mysql',
        'SHOW FULL PROCESSLIST;',
        'mysql,admin',
        now
      )
      insert.run(
        randomUUID(),
        'SQLite tables list',
        'sqlite',
        "SELECT name, type, sql FROM sqlite_master WHERE type IN ('table', 'view') ORDER BY name;",
        'sqlite,meta',
        now
      )
      insert.run(
        randomUUID(),
        'PostgreSQL table sizes',
        'postgres',
        "SELECT schemaname, tablename, pg_size_pretty(pg_total_relation_size(schemaname || '.' || tablename)) AS total_size\nFROM pg_tables\nWHERE schemaname NOT IN ('pg_catalog', 'information_schema')\nORDER BY pg_total_relation_size(schemaname || '.' || tablename) DESC;",
        'postgres,admin',
        now
      )
    }
  }

  close(): void {
    this.db.close()
  }

  // ---- Groups ----
  listGroups(): ConnectionGroup[] {
    const rows = this.db
      .prepare('SELECT id, name, sort_order, created_at FROM connection_groups ORDER BY sort_order, name')
      .all() as { id: string; name: string; sort_order: number; created_at: number }[]
    return rows.map((r) => ({
      id: r.id,
      name: r.name,
      sortOrder: r.sort_order,
      createdAt: r.created_at
    }))
  }

  saveGroup(name: string, id?: string): ConnectionGroup {
    const now = Date.now()
    if (id) {
      this.db.prepare('UPDATE connection_groups SET name = ? WHERE id = ?').run(name.trim(), id)
      const row = this.db
        .prepare('SELECT id, name, sort_order, created_at FROM connection_groups WHERE id = ?')
        .get(id) as { id: string; name: string; sort_order: number; created_at: number }
      return {
        id: row.id,
        name: row.name,
        sortOrder: row.sort_order,
        createdAt: row.created_at
      }
    }
    const newId = randomUUID()
    const maxOrder = this.db
      .prepare('SELECT COALESCE(MAX(sort_order), -1) as m FROM connection_groups')
      .get() as { m: number }
    const sortOrder = maxOrder.m + 1
    this.db
      .prepare(
        'INSERT INTO connection_groups (id, name, sort_order, created_at) VALUES (?, ?, ?, ?)'
      )
      .run(newId, name.trim(), sortOrder, now)
    return { id: newId, name: name.trim(), sortOrder, createdAt: now }
  }

  deleteGroup(id: string): void {
    this.db.prepare('DELETE FROM connection_groups WHERE id = ?').run(id)
  }

  // ---- Connections ----
  private mapConnection(row: RawConnectionRow): ConnectionConfig {
    return {
      id: row.id,
      groupId: row.group_id,
      name: row.name,
      dbType: row.db_type as DbType,
      connectionMode: (row.connection_mode as ConnectionMode) || undefined,
      authMode: (row.auth_mode as AuthMode) || undefined,
      host: row.host,
      port: row.port,
      username: row.username,
      defaultDb: row.default_db,
      filePath: row.file_path,
      socketPath: row.socket_path || undefined,
      httpEndpoint: row.http_endpoint || undefined,
      clusterNodes: row.cluster_nodes || undefined,
      extraOptions: safeJsonParse<Record<string, string>>(row.extra_options_json ?? null),
      envTag: row.env_tag as EnvTag,
      color: row.color,
      readOnly: row.read_only === 1,
      sslConfig: safeJsonParse<SslConfig>(row.ssl_config_json),
      sshConfig: safeJsonParse<SshConfig>(row.ssh_config_json),
      proxyConfig: safeJsonParse<ProxyConfig>(row.proxy_config_json ?? null),
      iamConfig: safeJsonParse<IamAuthConfig>(row.iam_config_json ?? null),
      hasPassword: Boolean(row.encrypted_password),
      hasSshSecret: Boolean(row.encrypted_ssh_password || row.encrypted_ssh_passphrase),
      hasApiToken: Boolean(row.encrypted_api_token || row.encrypted_sa_json),
      createdAt: row.created_at,
      updatedAt: row.updated_at
    }
  }

  listConnections(): ConnectionConfig[] {
    const rows = this.db
      .prepare('SELECT * FROM connections ORDER BY name COLLATE NOCASE')
      .all() as RawConnectionRow[]
    return rows.map((r) => this.mapConnection(r))
  }

  getConnection(id: string): ConnectionConfig | null {
    const row = this.db.prepare('SELECT * FROM connections WHERE id = ?').get(id) as
      | RawConnectionRow
      | undefined
    return row ? this.mapConnection(row) : null
  }

  getConnectionSecret(id: string): ConnectionSecret {
    const row = this.db
      .prepare(
        'SELECT encrypted_password, encrypted_ssh_password, encrypted_ssh_passphrase, encrypted_proxy_password, encrypted_iam_secret, encrypted_api_token, encrypted_sa_json, encrypted_client_key FROM connections WHERE id = ?'
      )
      .get(id) as
      | {
          encrypted_password: string | null
          encrypted_ssh_password: string | null
          encrypted_ssh_passphrase: string | null
          encrypted_proxy_password: string | null
          encrypted_iam_secret: string | null
          encrypted_api_token: string | null
          encrypted_sa_json: string | null
          encrypted_client_key: string | null
        }
      | undefined
    if (!row) return {}
    return {
      password: row.encrypted_password ? this.vault.decrypt(row.encrypted_password) : undefined,
      sshPassword: row.encrypted_ssh_password
        ? this.vault.decrypt(row.encrypted_ssh_password)
        : undefined,
      sshPassphrase: row.encrypted_ssh_passphrase
        ? this.vault.decrypt(row.encrypted_ssh_passphrase)
        : undefined,
      proxyPassword: row.encrypted_proxy_password
        ? this.vault.decrypt(row.encrypted_proxy_password)
        : undefined,
      iamSecretKey: row.encrypted_iam_secret
        ? this.vault.decrypt(row.encrypted_iam_secret)
        : undefined,
      apiToken: row.encrypted_api_token ? this.vault.decrypt(row.encrypted_api_token) : undefined,
      serviceAccountJson: row.encrypted_sa_json ? this.vault.decrypt(row.encrypted_sa_json) : undefined,
      clientKeyPem: row.encrypted_client_key ? this.vault.decrypt(row.encrypted_client_key) : undefined
    }
  }

  saveConnection(input: ConnectionInput): ConnectionConfig {
    const now = Date.now()
    const id = input.id ?? randomUUID()
    const existing = input.id
      ? (this.db.prepare('SELECT * FROM connections WHERE id = ?').get(id) as
          | RawConnectionRow
          | undefined)
      : undefined

    const defaultPort = DEFAULT_DB_PORTS[input.dbType] ?? 0
    const keepSecrets = Boolean(input.keepExistingSecrets && existing)

    const encPassword =
      input.password !== undefined && input.password !== ''
        ? this.vault.encrypt(input.password)
        : keepSecrets
          ? existing?.encrypted_password ?? null
          : input.password === ''
            ? null
            : existing?.encrypted_password ?? null

    const encSshPassword =
      input.sshPassword !== undefined && input.sshPassword !== ''
        ? this.vault.encrypt(input.sshPassword)
        : keepSecrets
          ? existing?.encrypted_ssh_password ?? null
          : existing?.encrypted_ssh_password ?? null

    const encSshPassphrase =
      input.sshPassphrase !== undefined && input.sshPassphrase !== ''
        ? this.vault.encrypt(input.sshPassphrase)
        : keepSecrets
          ? existing?.encrypted_ssh_passphrase ?? null
          : existing?.encrypted_ssh_passphrase ?? null

    const encProxyPassword =
      input.proxyPassword !== undefined && input.proxyPassword !== ''
        ? this.vault.encrypt(input.proxyPassword)
        : keepSecrets
          ? existing?.encrypted_proxy_password ?? null
          : existing?.encrypted_proxy_password ?? null

    const encIamSecret =
      input.iamSecretKey !== undefined && input.iamSecretKey !== ''
        ? this.vault.encrypt(input.iamSecretKey)
        : keepSecrets
          ? existing?.encrypted_iam_secret ?? null
          : existing?.encrypted_iam_secret ?? null

    const encApiToken =
      input.apiToken !== undefined && input.apiToken !== ''
        ? this.vault.encrypt(input.apiToken)
        : keepSecrets
          ? existing?.encrypted_api_token ?? null
          : existing?.encrypted_api_token ?? null

    const encSaJson =
      input.serviceAccountJson !== undefined && input.serviceAccountJson !== ''
        ? this.vault.encrypt(input.serviceAccountJson)
        : keepSecrets
          ? existing?.encrypted_sa_json ?? null
          : existing?.encrypted_sa_json ?? null

    const encClientKey =
      input.clientKeyPem !== undefined && input.clientKeyPem !== ''
        ? this.vault.encrypt(input.clientKeyPem)
        : keepSecrets
          ? existing?.encrypted_client_key ?? null
          : existing?.encrypted_client_key ?? null

    const envTag: EnvTag = input.envTag ?? 'local'
    const defaultColor =
      envTag === 'prod'
        ? '#ef4444'
        : envTag === 'staging'
          ? '#f59e0b'
          : envTag === 'dev'
            ? '#3b82f6'
            : '#22c55e'

    if (existing) {
      this.db
        .prepare(`
          UPDATE connections SET
            group_id = ?,
            name = ?,
            db_type = ?,
            connection_mode = ?,
            auth_mode = ?,
            host = ?,
            port = ?,
            username = ?,
            default_db = ?,
            file_path = ?,
            socket_path = ?,
            http_endpoint = ?,
            cluster_nodes = ?,
            extra_options_json = ?,
            env_tag = ?,
            color = ?,
            read_only = ?,
            ssl_config_json = ?,
            ssh_config_json = ?,
            proxy_config_json = ?,
            iam_config_json = ?,
            encrypted_password = ?,
            encrypted_ssh_password = ?,
            encrypted_ssh_passphrase = ?,
            encrypted_proxy_password = ?,
            encrypted_iam_secret = ?,
            encrypted_api_token = ?,
            encrypted_sa_json = ?,
            encrypted_client_key = ?,
            updated_at = ?
          WHERE id = ?
        `)
        .run(
          input.groupId ?? null,
          input.name.trim(),
          input.dbType,
          input.connectionMode ?? null,
          input.authMode ?? null,
          input.host ?? '',
          input.port ?? defaultPort,
          input.username ?? '',
          input.defaultDb ?? '',
          input.filePath ?? '',
          input.socketPath ?? null,
          input.httpEndpoint ?? null,
          input.clusterNodes ?? null,
          input.extraOptions ? JSON.stringify(input.extraOptions) : null,
          envTag,
          input.color ?? defaultColor,
          input.readOnly ? 1 : 0,
          input.sslConfig ? JSON.stringify(input.sslConfig) : null,
          input.sshConfig ? JSON.stringify(input.sshConfig) : null,
          input.proxyConfig ? JSON.stringify(input.proxyConfig) : null,
          input.iamConfig ? JSON.stringify(input.iamConfig) : null,
          encPassword,
          encSshPassword,
          encSshPassphrase,
          encProxyPassword,
          encIamSecret,
          encApiToken,
          encSaJson,
          encClientKey,
          now,
          id
        )
    } else {
      this.db
        .prepare(`
          INSERT INTO connections (
            id, group_id, name, db_type, connection_mode, auth_mode,
            host, port, username, default_db, file_path,
            socket_path, http_endpoint, cluster_nodes, extra_options_json,
            env_tag, color, read_only, ssl_config_json, ssh_config_json,
            proxy_config_json, iam_config_json,
            encrypted_password, encrypted_ssh_password, encrypted_ssh_passphrase,
            encrypted_proxy_password, encrypted_iam_secret,
            encrypted_api_token, encrypted_sa_json, encrypted_client_key,
            created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `)
        .run(
          id,
          input.groupId ?? null,
          input.name.trim(),
          input.dbType,
          input.connectionMode ?? null,
          input.authMode ?? null,
          input.host ?? '',
          input.port ?? defaultPort,
          input.username ?? '',
          input.defaultDb ?? '',
          input.filePath ?? '',
          input.socketPath ?? null,
          input.httpEndpoint ?? null,
          input.clusterNodes ?? null,
          input.extraOptions ? JSON.stringify(input.extraOptions) : null,
          envTag,
          input.color ?? defaultColor,
          input.readOnly ? 1 : 0,
          input.sslConfig ? JSON.stringify(input.sslConfig) : null,
          input.sshConfig ? JSON.stringify(input.sshConfig) : null,
          input.proxyConfig ? JSON.stringify(input.proxyConfig) : null,
          input.iamConfig ? JSON.stringify(input.iamConfig) : null,
          encPassword,
          encSshPassword,
          encSshPassphrase,
          encProxyPassword,
          encIamSecret,
          encApiToken,
          encSaJson,
          encClientKey,
          now,
          now
        )
    }

    const updated = this.getConnection(id)
    if (!updated) throw new Error('Failed to persist connection configuration.')
    return updated
  }

  deleteConnection(id: string): void {
    this.db.prepare('DELETE FROM connections WHERE id = ?').run(id)
  }

  // ---- Tabs ----
  listTabs(): TabRecord[] {
    const rows = this.db
      .prepare('SELECT * FROM query_tabs ORDER BY sort_order, updated_at')
      .all() as {
      id: string
      connection_id: string | null
      database_name: string
      schema_name: string | null
      table_name: string | null
      title: string
      tab_type: string
      sql_content: string
      cursor_pos: number
      sort_order: number
      updated_at: number
    }[]
    return rows.map((r) => ({
      id: r.id,
      connectionId: r.connection_id,
      databaseName: r.database_name,
      schemaName: r.schema_name ?? undefined,
      tableName: r.table_name ?? undefined,
      title: r.title,
      tabType: r.tab_type as TabRecord['tabType'],
      sqlContent: r.sql_content,
      cursorPos: r.cursor_pos,
      sortOrder: r.sort_order,
      updatedAt: r.updated_at
    }))
  }

  saveAllTabs(tabs: TabRecord[]): void {
    const tx = this.db.transaction((items: TabRecord[]) => {
      this.db.prepare('DELETE FROM query_tabs').run()
      const insert = this.db.prepare(`
        INSERT INTO query_tabs (
          id, connection_id, database_name, schema_name, table_name,
          title, tab_type, sql_content, cursor_pos, sort_order, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `)
      for (let i = 0; i < items.length; i++) {
        const t = items[i]
        insert.run(
          t.id,
          t.connectionId,
          t.databaseName,
          t.schemaName ?? null,
          t.tableName ?? null,
          t.title,
          t.tabType,
          t.sqlContent,
          t.cursorPos,
          i,
          t.updatedAt || Date.now()
        )
      }
    })
    tx(tabs)
  }

  // ---- History ----
  recordHistory(entry: Omit<QueryHistoryEntry, 'id'>): QueryHistoryEntry {
    const id = randomUUID()
    this.db
      .prepare(`
        INSERT INTO query_history (
          id, connection_id, database_name, sql_text, status,
          duration_ms, rows_affected, error_msg, executed_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      `)
      .run(
        id,
        entry.connectionId,
        entry.databaseName,
        entry.sqlText,
        entry.status,
        entry.durationMs,
        entry.rowsAffected,
        entry.errorMsg,
        entry.executedAt
      )
    return { id, ...entry }
  }

  listHistory(search?: string, limit = 200): QueryHistoryEntry[] {
    const safeLimit = Math.min(Math.max(limit, 1), 1000)
    let rows: {
      id: string
      connection_id: string | null
      database_name: string
      sql_text: string
      status: string
      duration_ms: number
      rows_affected: number
      error_msg: string | null
      executed_at: number
    }[]
    if (search && search.trim()) {
      rows = this.db
        .prepare(
          'SELECT * FROM query_history WHERE sql_text LIKE ? ORDER BY executed_at DESC LIMIT ?'
        )
        .all(`%${search.trim()}%`, safeLimit) as typeof rows
    } else {
      rows = this.db
        .prepare('SELECT * FROM query_history ORDER BY executed_at DESC LIMIT ?')
        .all(safeLimit) as typeof rows
    }
    return rows.map((r) => ({
      id: r.id,
      connectionId: r.connection_id,
      databaseName: r.database_name,
      sqlText: r.sql_text,
      status: r.status as QueryHistoryEntry['status'],
      durationMs: r.duration_ms,
      rowsAffected: r.rows_affected,
      errorMsg: r.error_msg,
      executedAt: r.executed_at
    }))
  }

  clearHistory(): void {
    this.db.prepare('DELETE FROM query_history').run()
  }

  // ---- Snippets ----
  listSnippets(): SavedSnippet[] {
    const rows = this.db
      .prepare('SELECT id, name, db_type, sql_text, tags, updated_at FROM saved_snippets ORDER BY name')
      .all() as {
      id: string
      name: string
      db_type: string
      sql_text: string
      tags: string
      updated_at: number
    }[]
    return rows.map((r) => ({
      id: r.id,
      name: r.name,
      dbType: r.db_type as SavedSnippet['dbType'],
      sqlText: r.sql_text,
      tags: r.tags,
      updatedAt: r.updated_at
    }))
  }

  saveSnippet(snippet: Omit<SavedSnippet, 'id' | 'updatedAt'> & { id?: string }): SavedSnippet {
    const id = snippet.id ?? randomUUID()
    const now = Date.now()
    const existing = this.db.prepare('SELECT id FROM saved_snippets WHERE id = ?').get(id)
    if (existing) {
      this.db
        .prepare(
          'UPDATE saved_snippets SET name = ?, db_type = ?, sql_text = ?, tags = ?, updated_at = ? WHERE id = ?'
        )
        .run(snippet.name.trim(), snippet.dbType, snippet.sqlText, snippet.tags, now, id)
    } else {
      this.db
        .prepare(
          'INSERT INTO saved_snippets (id, name, db_type, sql_text, tags, updated_at) VALUES (?, ?, ?, ?, ?, ?)'
        )
        .run(id, snippet.name.trim(), snippet.dbType, snippet.sqlText, snippet.tags, now)
    }
    return {
      id,
      name: snippet.name.trim(),
      dbType: snippet.dbType,
      sqlText: snippet.sqlText,
      tags: snippet.tags,
      updatedAt: now
    }
  }

  deleteSnippet(id: string): void {
    this.db.prepare('DELETE FROM saved_snippets WHERE id = ?').run(id)
  }

  // ---- Settings & AI Config ----
  private getSetting<T>(key: string, fallback: T): T {
    const row = this.db.prepare('SELECT value FROM app_settings WHERE key = ?').get(key) as
      | { value: string }
      | undefined
    if (!row) return fallback
    try {
      return JSON.parse(row.value) as T
    } catch {
      return fallback
    }
  }

  private setSetting(key: string, value: unknown): void {
    this.db
      .prepare(
        'INSERT INTO app_settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value'
      )
      .run(key, JSON.stringify(value))
  }

  getSettings(): AppSettings {
    const stored = this.getSetting<Partial<AppSettings>>('app_settings', {})
    return { ...DEFAULT_SETTINGS, ...stored }
  }

  saveSettings(partial: Partial<AppSettings>): AppSettings {
    const merged = { ...this.getSettings(), ...partial }
    this.setSetting('app_settings', merged)
    return merged
  }

  getAiConfig(): AiConfig {
    const cfg = this.getSetting<typeof DEFAULT_AI_CONFIG>('ai_config', DEFAULT_AI_CONFIG)
    const encKey = this.db
      .prepare('SELECT value FROM app_settings WHERE key = ?')
      .get('ai_api_key_enc') as { value: string } | undefined
    return {
      enabled: Boolean(cfg.enabled),
      provider: cfg.provider || 'openai',
      baseUrl: cfg.baseUrl || DEFAULT_AI_CONFIG.baseUrl,
      model: cfg.model || DEFAULT_AI_CONFIG.model,
      hasApiKey: Boolean(encKey?.value),
      schemaOnlyGuard: cfg.schemaOnlyGuard ?? true,
      previewPromptBeforeSend: Boolean(cfg.previewPromptBeforeSend)
    }
  }

  getAiApiKey(): string | undefined {
    const row = this.db
      .prepare('SELECT value FROM app_settings WHERE key = ?')
      .get('ai_api_key_enc') as { value: string } | undefined
    if (!row?.value) return undefined
    return this.vault.decrypt(row.value)
  }

  saveAiConfig(input: AiConfigInput): AiConfig {
    const current = this.getAiConfig()
    this.setSetting('ai_config', {
      enabled: input.enabled,
      provider: input.provider ?? current.provider,
      baseUrl: input.baseUrl.trim() || DEFAULT_AI_CONFIG.baseUrl,
      model: input.model.trim() || DEFAULT_AI_CONFIG.model,
      schemaOnlyGuard: input.schemaOnlyGuard ?? current.schemaOnlyGuard,
      previewPromptBeforeSend: input.previewPromptBeforeSend ?? current.previewPromptBeforeSend
    })
    if (input.apiKey !== undefined && input.apiKey !== '') {
      const enc = this.vault.encrypt(input.apiKey)
      this.db
        .prepare(
          'INSERT INTO app_settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value'
        )
        .run('ai_api_key_enc', enc)
    } else if (!input.keepExistingKey) {
      this.db.prepare('DELETE FROM app_settings WHERE key = ?').run('ai_api_key_enc')
    }
    return this.getAiConfig()
  }

  // ---- F018: Master Password ----
  getMasterPasswordHash(): string | null {
    return this.getSetting<string | null>('master_password_hash', null)
  }

  setMasterPasswordHash(hash: string | null): void {
    if (hash === null) {
      this.db.prepare('DELETE FROM app_settings WHERE key = ?').run('master_password_hash')
    } else {
      this.setSetting('master_password_hash', hash)
    }
  }

  // ---- F019 & F119: Audit Logs with Tamper-Evident Hash Chain ----
  recordAuditLog(entry: Omit<AuditLogEntry, 'id' | 'createdAt'>): AuditLogEntry {
    const id = randomUUID()
    const createdAt = Date.now()
    const last = this.db
      .prepare('SELECT audit_hash FROM audit_logs WHERE audit_hash IS NOT NULL ORDER BY rowid DESC LIMIT 1')
      .get() as { audit_hash?: string } | undefined
    const auditHash = computeAuditHash(last?.audit_hash || 'GENESIS', {
      action: entry.action,
      detail: entry.detail,
      status: entry.status,
      createdAt
    })
    this.db
      .prepare(
        'INSERT INTO audit_logs (id, connection_id, connection_name, action, detail, status, duration_ms, created_at, audit_hash) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)'
      )
      .run(
        id,
        entry.connectionId,
        entry.connectionName,
        entry.action,
        entry.detail,
        entry.status,
        entry.durationMs,
        createdAt,
        auditHash
      )
    return { id, ...entry, createdAt }
  }

  listAuditLogsWithHash(limit = 1000): (AuditLogEntry & { hash?: string })[] {
    const rows = this.db
      .prepare('SELECT * FROM audit_logs ORDER BY rowid ASC LIMIT ?')
      .all(limit) as {
      id: string
      connection_id: string | null
      connection_name: string
      action: string
      detail: string
      status: string
      duration_ms: number
      created_at: number
      audit_hash?: string | null
    }[]
    return rows.map((r) => ({
      id: r.id,
      connectionId: r.connection_id,
      connectionName: r.connection_name,
      action: r.action,
      detail: r.detail,
      status: r.status as AuditLogEntry['status'],
      durationMs: r.duration_ms,
      createdAt: r.created_at,
      hash: r.audit_hash ?? undefined
    }))
  }

  listAuditLogs(search?: string, limit = 300): AuditLogEntry[] {
    const safeLimit = Math.min(Math.max(limit, 1), 2000)
    type AuditRow = {
      id: string
      connection_id: string | null
      connection_name: string
      action: string
      detail: string
      status: string
      duration_ms: number
      created_at: number
    }
    const rows =
      search && search.trim()
        ? (this.db
            .prepare(
              'SELECT * FROM audit_logs WHERE action LIKE ? OR detail LIKE ? OR connection_name LIKE ? ORDER BY created_at DESC LIMIT ?'
            )
            .all(`%${search.trim()}%`, `%${search.trim()}%`, `%${search.trim()}%`, safeLimit) as AuditRow[])
        : (this.db
            .prepare('SELECT * FROM audit_logs ORDER BY created_at DESC LIMIT ?')
            .all(safeLimit) as AuditRow[])
    return rows.map((r) => ({
      id: r.id,
      connectionId: r.connection_id,
      connectionName: r.connection_name,
      action: r.action,
      detail: r.detail,
      status: r.status as AuditLogEntry['status'],
      durationMs: r.duration_ms,
      createdAt: r.created_at
    }))
  }

  // ---- F027: Favorites ----
  listFavorites(): FavoriteObject[] {
    const rows = this.db
      .prepare('SELECT * FROM favorite_objects ORDER BY created_at DESC')
      .all() as {
      id: string
      connection_id: string
      database_name: string
      schema_name: string | null
      object_name: string
      object_type: string
      tag: string | null
      created_at: number
    }[]
    return rows.map((r) => ({
      id: r.id,
      connectionId: r.connection_id,
      database: r.database_name,
      schema: r.schema_name ?? undefined,
      objectName: r.object_name,
      objectType: r.object_type as FavoriteObject['objectType'],
      tag: r.tag ?? undefined,
      createdAt: r.created_at
    }))
  }

  toggleFavorite(fav: Omit<FavoriteObject, 'id' | 'createdAt'>): FavoriteObject[] {
    const existing = this.db
      .prepare(
        'SELECT id FROM favorite_objects WHERE connection_id = ? AND database_name = ? AND object_name = ? AND object_type = ?'
      )
      .get(fav.connectionId, fav.database, fav.objectName, fav.objectType) as { id: string } | undefined
    if (existing) {
      this.db.prepare('DELETE FROM favorite_objects WHERE id = ?').run(existing.id)
    } else {
      this.db
        .prepare(
          'INSERT INTO favorite_objects (id, connection_id, database_name, schema_name, object_name, object_type, tag, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
        )
        .run(
          randomUUID(),
          fav.connectionId,
          fav.database,
          fav.schema ?? null,
          fav.objectName,
          fav.objectType,
          fav.tag ?? null,
          Date.now()
        )
    }
    return this.listFavorites()
  }

  // ---- F038: Tab Snapshots ----
  listSnapshots(tabId: string): TabSnapshot[] {
    const rows = this.db
      .prepare('SELECT * FROM tab_snapshots WHERE tab_id = ? ORDER BY created_at DESC LIMIT 50')
      .all(tabId) as { id: string; tab_id: string; title: string; sql_content: string; created_at: number }[]
    return rows.map((r) => ({
      id: r.id,
      tabId: r.tab_id,
      title: r.title,
      sqlContent: r.sql_content,
      createdAt: r.created_at
    }))
  }

  saveSnapshot(tabId: string, title: string, sqlContent: string): TabSnapshot {
    const id = randomUUID()
    const createdAt = Date.now()
    this.db
      .prepare('INSERT INTO tab_snapshots (id, tab_id, title, sql_content, created_at) VALUES (?, ?, ?, ?, ?)')
      .run(id, tabId, title, sqlContent, createdAt)
    return { id, tabId, title, sqlContent, createdAt }
  }

  // ---- F059: Scheduled Jobs ----
  listScheduledJobs(): ScheduledJob[] {
    const rows = this.db
      .prepare('SELECT * FROM scheduled_jobs ORDER BY created_at DESC')
      .all() as {
      id: string
      name: string
      connection_id: string
      database_name: string
      job_type: string
      cron_expr: string
      target_path: string
      sql_text: string | null
      retention_count: number
      enabled: number
      last_run_at: number | null
      last_status: string | null
      created_at: number
    }[]
    return rows.map((r) => ({
      id: r.id,
      name: r.name,
      connectionId: r.connection_id,
      database: r.database_name,
      jobType: r.job_type as ScheduledJob['jobType'],
      cronExpr: r.cron_expr,
      targetPath: r.target_path,
      sql: r.sql_text ?? undefined,
      retentionCount: r.retention_count,
      enabled: r.enabled === 1,
      lastRunAt: r.last_run_at,
      lastStatus: r.last_status,
      createdAt: r.created_at
    }))
  }

  saveScheduledJob(job: Omit<ScheduledJob, 'id' | 'createdAt'> & { id?: string }): ScheduledJob {
    const id = job.id ?? randomUUID()
    const now = Date.now()
    const existing = this.db.prepare('SELECT created_at FROM scheduled_jobs WHERE id = ?').get(id) as
      | { created_at: number }
      | undefined
    if (existing) {
      this.db
        .prepare(
          'UPDATE scheduled_jobs SET name=?, connection_id=?, database_name=?, job_type=?, cron_expr=?, target_path=?, sql_text=?, retention_count=?, enabled=?, last_run_at=?, last_status=? WHERE id=?'
        )
        .run(
          job.name,
          job.connectionId,
          job.database,
          job.jobType,
          job.cronExpr,
          job.targetPath,
          job.sql ?? null,
          job.retentionCount,
          job.enabled ? 1 : 0,
          job.lastRunAt ?? null,
          job.lastStatus ?? null,
          id
        )
      return { ...job, id, createdAt: existing.created_at }
    }
    this.db
      .prepare(
        'INSERT INTO scheduled_jobs (id, name, connection_id, database_name, job_type, cron_expr, target_path, sql_text, retention_count, enabled, last_run_at, last_status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
      )
      .run(
        id,
        job.name,
        job.connectionId,
        job.database,
        job.jobType,
        job.cronExpr,
        job.targetPath,
        job.sql ?? null,
        job.retentionCount,
        job.enabled ? 1 : 0,
        job.lastRunAt ?? null,
        job.lastStatus ?? null,
        now
      )
    return { ...job, id, createdAt: now }
  }

  deleteScheduledJob(id: string): void {
    this.db.prepare('DELETE FROM scheduled_jobs WHERE id = ?').run(id)
  }

  // ---- F062: Dashboards ----
  listDashboards(): DashboardConfig[] {
    const rows = this.db.prepare('SELECT * FROM dashboards ORDER BY updated_at DESC').all() as {
      id: string
      name: string
      cards_json: string
      updated_at: number
    }[]
    return rows.map((r) => ({
      id: r.id,
      name: r.name,
      cards: safeJsonParse(r.cards_json) ?? [],
      updatedAt: r.updated_at
    }))
  }

  saveDashboard(dash: Omit<DashboardConfig, 'id' | 'updatedAt'> & { id?: string }): DashboardConfig {
    const id = dash.id ?? randomUUID()
    const updatedAt = Date.now()
    this.db
      .prepare(
        'INSERT INTO dashboards (id, name, cards_json, updated_at) VALUES (?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET name=excluded.name, cards_json=excluded.cards_json, updated_at=excluded.updated_at'
      )
      .run(id, dash.name, JSON.stringify(dash.cards), updatedAt)
    return { id, name: dash.name, cards: dash.cards, updatedAt }
  }

  deleteDashboard(id: string): void {
    this.db.prepare('DELETE FROM dashboards WHERE id = ?').run(id)
  }

  // ---- F092: Workspaces ----
  listWorkspaces(): WorkspaceSnapshot[] {
    const rows = this.db.prepare('SELECT * FROM workspaces ORDER BY updated_at DESC').all() as {
      id: string
      name: string
      tabs_json: string
      active_tab_id: string | null
      updated_at: number
    }[]
    return rows.map((r) => ({
      id: r.id,
      name: r.name,
      tabs: safeJsonParse(r.tabs_json) ?? [],
      activeTabId: r.active_tab_id,
      updatedAt: r.updated_at
    }))
  }

  saveWorkspace(ws: Omit<WorkspaceSnapshot, 'id' | 'updatedAt'> & { id?: string }): WorkspaceSnapshot {
    const id = ws.id ?? randomUUID()
    const updatedAt = Date.now()
    this.db
      .prepare(
        'INSERT INTO workspaces (id, name, tabs_json, active_tab_id, updated_at) VALUES (?, ?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET name=excluded.name, tabs_json=excluded.tabs_json, active_tab_id=excluded.active_tab_id, updated_at=excluded.updated_at'
      )
      .run(id, ws.name, JSON.stringify(ws.tabs), ws.activeTabId, updatedAt)
    return { id, name: ws.name, tabs: ws.tabs, activeTabId: ws.activeTabId, updatedAt }
  }

  deleteWorkspace(id: string): void {
    this.db.prepare('DELETE FROM workspaces WHERE id = ?').run(id)
  }

  // Keep unused type imports referenced cleanly for proxy/iam extensions
  getExtraConnectionConfig(config: ConnectionConfig): { proxy?: ProxyConfig; iam?: IamAuthConfig } {
    return { proxy: config.proxyConfig, iam: config.iamConfig }
  }

  // ---- F128: Param Presets ----
  listParamPresets(): QueryParamPreset[] {
    const rows = this.db.prepare('SELECT * FROM param_presets ORDER BY updated_at DESC').all() as {
      id: string
      name: string
      params_json: string
      updated_at: number
    }[]
    return rows.map((r) => ({
      id: r.id,
      name: r.name,
      params: safeJsonParse(r.params_json) ?? {},
      updatedAt: r.updated_at
    }))
  }

  saveParamPreset(preset: Omit<QueryParamPreset, 'id' | 'updatedAt'> & { id?: string }): QueryParamPreset {
    const id = preset.id ?? randomUUID()
    const updatedAt = Date.now()
    this.db
      .prepare(
        'INSERT INTO param_presets (id, name, params_json, updated_at) VALUES (?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET name=excluded.name, params_json=excluded.params_json, updated_at=excluded.updated_at'
      )
      .run(id, preset.name, JSON.stringify(preset.params), updatedAt)
    return { id, name: preset.name, params: preset.params, updatedAt }
  }

  // ---- F151: DQ Rules ----
  listDqRules(): DataQualityRule[] {
    const rows = this.db.prepare('SELECT * FROM dq_rules ORDER BY name').all() as {
      id: string
      name: string
      connection_id: string
      database_name: string
      table_name: string
      column_name: string | null
      rule_type: string
      threshold: number
      custom_sql: string | null
      enabled: number
    }[]
    return rows.map((r) => ({
      id: r.id,
      name: r.name,
      connectionId: r.connection_id,
      database: r.database_name,
      table: r.table_name,
      column: r.column_name ?? undefined,
      ruleType: r.rule_type as DataQualityRule['ruleType'],
      threshold: r.threshold,
      customSql: r.custom_sql ?? undefined,
      enabled: r.enabled === 1
    }))
  }

  saveDqRule(rule: Omit<DataQualityRule, 'id'> & { id?: string }): DataQualityRule {
    const id = rule.id ?? randomUUID()
    this.db
      .prepare(
        'INSERT INTO dq_rules (id, name, connection_id, database_name, table_name, column_name, rule_type, threshold, custom_sql, enabled) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET name=excluded.name, table_name=excluded.table_name, column_name=excluded.column_name, rule_type=excluded.rule_type, threshold=excluded.threshold, custom_sql=excluded.custom_sql, enabled=excluded.enabled'
      )
      .run(
        id,
        rule.name,
        rule.connectionId,
        rule.database,
        rule.table,
        rule.column ?? null,
        rule.ruleType,
        rule.threshold,
        rule.customSql ?? null,
        rule.enabled ? 1 : 0
      )
    return { ...rule, id }
  }

  deleteDqRule(id: string): void {
    this.db.prepare('DELETE FROM dq_rules WHERE id = ?').run(id)
  }

  // ---- F155: Business Glossary ----
  listGlossary(): BusinessMetricTerm[] {
    const rows = this.db.prepare('SELECT * FROM business_glossary ORDER BY name').all() as {
      id: string
      name: string
      domain: string
      definition: string
      sql_expression: string
      updated_at: number
    }[]
    return rows.map((r) => ({
      id: r.id,
      name: r.name,
      domain: r.domain,
      definition: r.definition,
      sqlExpression: r.sql_expression,
      updatedAt: r.updated_at
    }))
  }

  saveGlossary(term: Omit<BusinessMetricTerm, 'id' | 'updatedAt'> & { id?: string }): BusinessMetricTerm {
    const id = term.id ?? randomUUID()
    const updatedAt = Date.now()
    this.db
      .prepare(
        'INSERT INTO business_glossary (id, name, domain, definition, sql_expression, updated_at) VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET name=excluded.name, domain=excluded.domain, definition=excluded.definition, sql_expression=excluded.sql_expression, updated_at=excluded.updated_at'
      )
      .run(id, term.name, term.domain, term.definition, term.sqlExpression, updatedAt)
    return { id, ...term, updatedAt }
  }

  // ---- F181: SQL Notebooks ----
  listNotebooks(): SqlNotebook[] {
    const rows = this.db.prepare('SELECT * FROM notebooks ORDER BY updated_at DESC').all() as {
      id: string
      title: string
      connection_id: string | null
      database_name: string
      cells_json: string
      updated_at: number
    }[]
    return rows.map((r) => ({
      id: r.id,
      title: r.title,
      connectionId: r.connection_id,
      database: r.database_name,
      cells: safeJsonParse(r.cells_json) ?? [],
      updatedAt: r.updated_at
    }))
  }

  saveNotebook(nb: Omit<SqlNotebook, 'id' | 'updatedAt'> & { id?: string }): SqlNotebook {
    const id = nb.id ?? randomUUID()
    const updatedAt = Date.now()
    this.db
      .prepare(
        'INSERT INTO notebooks (id, title, connection_id, database_name, cells_json, updated_at) VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET title=excluded.title, connection_id=excluded.connection_id, database_name=excluded.database_name, cells_json=excluded.cells_json, updated_at=excluded.updated_at'
      )
      .run(id, nb.title, nb.connectionId, nb.database, JSON.stringify(nb.cells), updatedAt)
    return { id, ...nb, updatedAt }
  }

  deleteNotebook(id: string): void {
    this.db.prepare('DELETE FROM notebooks WHERE id = ?').run(id)
  }

  // ---- F184: SQL Runbooks ----
  listRunbooks(): SqlRunbook[] {
    const rows = this.db.prepare('SELECT * FROM runbooks ORDER BY updated_at DESC').all() as {
      id: string
      name: string
      description: string
      steps_json: string
      updated_at: number
    }[]
    return rows.map((r) => ({
      id: r.id,
      name: r.name,
      description: r.description,
      steps: safeJsonParse(r.steps_json) ?? [],
      updatedAt: r.updated_at
    }))
  }

  saveRunbook(rb: Omit<SqlRunbook, 'id' | 'updatedAt'> & { id?: string }): SqlRunbook {
    const id = rb.id ?? randomUUID()
    const updatedAt = Date.now()
    this.db
      .prepare(
        'INSERT INTO runbooks (id, name, description, steps_json, updated_at) VALUES (?, ?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET name=excluded.name, description=excluded.description, steps_json=excluded.steps_json, updated_at=excluded.updated_at'
      )
      .run(id, rb.name, rb.description, JSON.stringify(rb.steps), updatedAt)
    return { id, ...rb, updatedAt }
  }

  // ---- DataHarbor Canvas Studio Projects ----
  listCanvasProjects(): CanvasProject[] {
    const rows = this.db.prepare('SELECT project_json FROM canvas_projects ORDER BY updated_at DESC').all() as {
      project_json: string
    }[]
    return rows
      .map((r) => safeJsonParse<CanvasProject>(r.project_json))
      .filter((p): p is CanvasProject => Boolean(p))
  }

  saveCanvasProject(project: CanvasProject): CanvasProject {
    const now = Date.now()
    const saved: CanvasProject = {
      ...project,
      id: project.id || randomUUID(),
      createdAt: project.createdAt || now,
      updatedAt: now
    }
    this.db
      .prepare(
        `INSERT INTO canvas_projects (id, name, mode, theme_id, project_json, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET
           name=excluded.name,
           mode=excluded.mode,
           theme_id=excluded.theme_id,
           project_json=excluded.project_json,
           updated_at=excluded.updated_at`
      )
      .run(saved.id, saved.name, saved.mode, saved.themeId, JSON.stringify(saved), saved.createdAt, saved.updatedAt)
    return saved
  }

  deleteCanvasProject(id: string): void {
    this.db.prepare('DELETE FROM canvas_projects WHERE id = ?').run(id)
  }
}
