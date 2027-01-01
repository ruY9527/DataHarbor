import Database from 'better-sqlite3'
import { randomUUID } from 'node:crypto'
import type {
  AiConfig,
  AiConfigInput,
  AppSettings,
  ConnectionConfig,
  ConnectionGroup,
  ConnectionInput,
  ConnectionSecret,
  DbType,
  EnvTag,
  QueryHistoryEntry,
  SavedSnippet,
  SshConfig,
  SslConfig,
  TabRecord
} from '@shared/types'
import type { SecretVault } from './vault'

const DEFAULT_SETTINGS: AppSettings = {
  theme: 'dark',
  defaultLimit: 1000,
  queryTimeoutMs: 30000,
  httpServerEnabled: false,
  httpServerPort: 17890
}

const DEFAULT_AI_CONFIG: { enabled: boolean; baseUrl: string; model: string } = {
  enabled: false,
  baseUrl: 'https://api.openai.com/v1',
  model: 'gpt-4o-mini'
}

interface RawConnectionRow {
  id: string
  group_id: string | null
  name: string
  db_type: string
  host: string
  port: number
  username: string
  default_db: string
  file_path: string
  env_tag: string
  color: string
  read_only: number
  ssl_config_json: string | null
  ssh_config_json: string | null
  encrypted_password: string | null
  encrypted_ssh_password: string | null
  encrypted_ssh_passphrase: string | null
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

      CREATE INDEX IF NOT EXISTS idx_history_executed_at ON query_history(executed_at DESC);
      CREATE INDEX IF NOT EXISTS idx_connections_group ON connections(group_id);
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
      host: row.host,
      port: row.port,
      username: row.username,
      defaultDb: row.default_db,
      filePath: row.file_path,
      envTag: row.env_tag as EnvTag,
      color: row.color,
      readOnly: row.read_only === 1,
      sslConfig: safeJsonParse<SslConfig>(row.ssl_config_json),
      sshConfig: safeJsonParse<SshConfig>(row.ssh_config_json),
      hasPassword: Boolean(row.encrypted_password),
      hasSshSecret: Boolean(row.encrypted_ssh_password || row.encrypted_ssh_passphrase),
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
        'SELECT encrypted_password, encrypted_ssh_password, encrypted_ssh_passphrase FROM connections WHERE id = ?'
      )
      .get(id) as
      | {
          encrypted_password: string | null
          encrypted_ssh_password: string | null
          encrypted_ssh_passphrase: string | null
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
        : undefined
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

    const defaultPort = input.dbType === 'postgres' ? 5432 : input.dbType === 'mysql' ? 3306 : 0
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
            host = ?,
            port = ?,
            username = ?,
            default_db = ?,
            file_path = ?,
            env_tag = ?,
            color = ?,
            read_only = ?,
            ssl_config_json = ?,
            ssh_config_json = ?,
            encrypted_password = ?,
            encrypted_ssh_password = ?,
            encrypted_ssh_passphrase = ?,
            updated_at = ?
          WHERE id = ?
        `)
        .run(
          input.groupId ?? null,
          input.name.trim(),
          input.dbType,
          input.host ?? '',
          input.port ?? defaultPort,
          input.username ?? '',
          input.defaultDb ?? '',
          input.filePath ?? '',
          envTag,
          input.color ?? defaultColor,
          input.readOnly ? 1 : 0,
          input.sslConfig ? JSON.stringify(input.sslConfig) : null,
          input.sshConfig ? JSON.stringify(input.sshConfig) : null,
          encPassword,
          encSshPassword,
          encSshPassphrase,
          now,
          id
        )
    } else {
      this.db
        .prepare(`
          INSERT INTO connections (
            id, group_id, name, db_type, host, port, username, default_db, file_path,
            env_tag, color, read_only, ssl_config_json, ssh_config_json,
            encrypted_password, encrypted_ssh_password, encrypted_ssh_passphrase,
            created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `)
        .run(
          id,
          input.groupId ?? null,
          input.name.trim(),
          input.dbType,
          input.host ?? '',
          input.port ?? defaultPort,
          input.username ?? '',
          input.defaultDb ?? '',
          input.filePath ?? '',
          envTag,
          input.color ?? defaultColor,
          input.readOnly ? 1 : 0,
          input.sslConfig ? JSON.stringify(input.sslConfig) : null,
          input.sshConfig ? JSON.stringify(input.sshConfig) : null,
          encPassword,
          encSshPassword,
          encSshPassphrase,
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
      baseUrl: cfg.baseUrl || DEFAULT_AI_CONFIG.baseUrl,
      model: cfg.model || DEFAULT_AI_CONFIG.model,
      hasApiKey: Boolean(encKey?.value)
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
    this.setSetting('ai_config', {
      enabled: input.enabled,
      baseUrl: input.baseUrl.trim() || DEFAULT_AI_CONFIG.baseUrl,
      model: input.model.trim() || DEFAULT_AI_CONFIG.model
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
}
