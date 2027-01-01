export type DbType = 'mysql' | 'sqlite' | 'postgres'

export type EnvTag = 'local' | 'dev' | 'staging' | 'prod'

export interface DriverCapabilities {
  hasSchemas: boolean
  supportsTransactions: boolean
  supportsCancelQuery: boolean
  supportsExplainJson: boolean
}

export interface SslConfig {
  enabled: boolean
  rejectUnauthorized?: boolean
  ca?: string
  cert?: string
  key?: string
}

export interface SshConfig {
  enabled: boolean
  host: string
  port: number
  username: string
  authType: 'password' | 'privateKey'
  privateKeyPath?: string
}

export interface ConnectionGroup {
  id: string
  name: string
  sortOrder: number
  createdAt: number
}

export interface ConnectionConfig {
  id: string
  groupId: string | null
  name: string
  dbType: DbType
  host: string
  port: number
  username: string
  defaultDb: string
  filePath: string
  envTag: EnvTag
  color: string
  readOnly: boolean
  sslConfig?: SslConfig
  sshConfig?: SshConfig
  hasPassword?: boolean
  hasSshSecret?: boolean
  createdAt: number
  updatedAt: number
}

export interface ConnectionInput {
  id?: string
  groupId?: string | null
  name: string
  dbType: DbType
  host?: string
  port?: number
  username?: string
  defaultDb?: string
  filePath?: string
  envTag?: EnvTag
  color?: string
  readOnly?: boolean
  sslConfig?: SslConfig
  sshConfig?: SshConfig
  password?: string
  sshPassword?: string
  sshPassphrase?: string
  keepExistingSecrets?: boolean
}

export interface ConnectionSecret {
  password?: string
  sshPassword?: string
  sshPassphrase?: string
}

export interface ConnectionStatusInfo {
  connectionId: string
  connected: boolean
  version?: string
  latencyMs?: number
  lastError?: string
  updatedAt: number
}

export interface PingResult {
  version: string
  latencyMs: number
}

export interface DatabaseMeta {
  name: string
  charset?: string
  collation?: string
}

export type DbObjectType = 'table' | 'view'

export interface ObjectMeta {
  name: string
  type: DbObjectType
  schema?: string
  rowCountEstimate?: number
  comment?: string
}

export interface TableRef {
  database: string
  schema?: string
  table: string
}

export interface ColumnMeta {
  name: string
  dataType: string
  nullable: boolean
  defaultValue: string | null
  isPrimaryKey: boolean
  isAutoIncrement: boolean
  comment?: string
  ordinalPosition: number
}

export interface IndexMeta {
  name: string
  columns: string[]
  isUnique: boolean
  isPrimary: boolean
  type?: string
}

export interface ForeignKeyMeta {
  name: string
  column: string
  referencedTable: string
  referencedSchema?: string
  referencedColumn: string
  onUpdate?: string
  onDelete?: string
}

export interface TableSchema {
  ref: TableRef
  columns: ColumnMeta[]
  indexes: IndexMeta[]
  foreignKeys: ForeignKeyMeta[]
  primaryKeyColumns: string[]
  comment?: string
}

export type SqlValue = string | number | boolean | null

export interface QueryColumn {
  name: string
  dataType?: string
  isPrimaryKey?: boolean
}

export interface QueryRequest {
  queryId: string
  sql: string
  database?: string
  schema?: string
  limit?: number
  allowUnsafe?: boolean
}

export interface QueryResult {
  queryId: string
  columns: QueryColumn[]
  rows: Record<string, SqlValue>[]
  rowCount: number
  affectedRows?: number
  durationMs: number
  truncated?: boolean
  limitApplied?: number
  page?: number
  pageSize?: number
  totalRows?: number | null
  message?: string
  planJson?: unknown
  executedSql: string
}

export interface PageRequest {
  queryId: string
  target: TableRef
  page: number
  pageSize: number
  sortColumn?: string
  sortDirection?: 'asc' | 'desc'
  filterClause?: string
}

export type CellMutationType = 'insert' | 'update' | 'delete'

export interface CellMutation {
  type: CellMutationType
  target: TableRef
  primaryKeyValues?: Record<string, SqlValue>
  values?: Record<string, SqlValue>
  originalRow?: Record<string, SqlValue>
}

export interface CommitMutationsRequest {
  connectionId: string
  target: TableRef
  mutations: CellMutation[]
}

export interface CommitMutationsResult {
  statements: string[]
  affectedRows: number
  durationMs: number
}

export type TabType = 'sql' | 'table' | 'ddl' | 'designer' | 'er' | 'diff'

export interface TabRecord {
  id: string
  connectionId: string | null
  databaseName: string
  schemaName?: string
  tableName?: string
  title: string
  tabType: TabType
  sqlContent: string
  cursorPos: number
  sortOrder: number
  updatedAt: number
}

export type QueryHistoryStatus = 'success' | 'error' | 'cancelled'

export interface QueryHistoryEntry {
  id: string
  connectionId: string | null
  databaseName: string
  sqlText: string
  status: QueryHistoryStatus
  durationMs: number
  rowsAffected: number
  errorMsg: string | null
  executedAt: number
}

export interface SavedSnippet {
  id: string
  name: string
  dbType: DbType | 'all'
  sqlText: string
  tags: string
  updatedAt: number
}

export type ExportFormat = 'csv' | 'json' | 'sql'

export interface ExportRequest {
  connectionId: string
  target?: TableRef
  sql?: string
  database?: string
  schema?: string
  format: ExportFormat
  filePath: string
  batchSize?: number
}

export interface ExportResult {
  filePath: string
  rowsExported: number
  bytesWritten: number
  durationMs: number
}

export interface ExplainPlanNode {
  id: string
  title: string
  detail: string
  cost?: number | null
  rows?: number | null
  extra?: Record<string, SqlValue>
  children: ExplainPlanNode[]
}

export interface ExplainResult {
  queryId: string
  dialect: DbType
  rawText: string
  rawJson?: unknown
  nodes: ExplainPlanNode[]
  durationMs: number
}

export interface TableDesignerChange {
  target: TableRef
  isNewTable: boolean
  columns: ColumnMeta[]
  indexes: IndexMeta[]
  droppedColumns?: string[]
}

export interface ColumnDiff {
  columnName: string
  status: 'added' | 'removed' | 'modified' | 'unchanged'
  source?: ColumnMeta
  target?: ColumnMeta
  changes: string[]
}

export interface TableDiff {
  tableName: string
  status: 'added' | 'removed' | 'modified' | 'unchanged'
  columnDiffs: ColumnDiff[]
  syncSql: string[]
}

export interface SchemaDiffRequest {
  sourceConnectionId: string
  sourceDatabase: string
  sourceSchema?: string
  targetConnectionId: string
  targetDatabase: string
  targetSchema?: string
}

export interface SchemaDiffResult {
  sourceLabel: string
  targetLabel: string
  tables: TableDiff[]
  allSyncSql: string[]
  summary: {
    added: number
    removed: number
    modified: number
    unchanged: number
  }
}

export interface ErTableNode {
  id: string
  name: string
  schema?: string
  columns: ColumnMeta[]
  x: number
  y: number
}

export interface ErRelationEdge {
  id: string
  sourceTable: string
  sourceColumn: string
  targetTable: string
  targetColumn: string
  constraintName: string
}

export interface ErGraphData {
  database: string
  schema?: string
  tables: ErTableNode[]
  edges: ErRelationEdge[]
}

export interface AiConfig {
  enabled: boolean
  baseUrl: string
  model: string
  hasApiKey: boolean
}

export interface AiConfigInput {
  enabled: boolean
  baseUrl: string
  model: string
  apiKey?: string
  keepExistingKey?: boolean
}

export type AiAssistMode = 'generate_sql' | 'diagnose_error' | 'optimize_index'

export interface AiAssistRequest {
  mode: AiAssistMode
  prompt: string
  dbType: DbType
  schemaContext?: string
  sql?: string
  errorMessage?: string
}

export interface AiAssistResponse {
  content: string
  suggestedSql?: string
  provider: string
}

export interface AppSettings {
  theme: 'dark' | 'light'
  defaultLimit: number
  queryTimeoutMs: number
  httpServerEnabled: boolean
  httpServerPort: number
}

export interface AutocompleteSchema {
  tables: Record<string, string[]>
  databases: string[]
}

export interface HttpServerStatus {
  running: boolean
  port: number
  url?: string
}

export interface ExportedConnectionConfig {
  name: string
  dbType: DbType
  host: string
  port: number
  username: string
  defaultDb: string
  filePath: string
  envTag: EnvTag
  color: string
  readOnly: boolean
  sslConfig?: SslConfig
  sshConfig?: SshConfig
  redacted: true
}

export interface DataHarborApi {
  connections: {
    listGroups: () => Promise<ConnectionGroup[]>
    saveGroup: (name: string, id?: string) => Promise<ConnectionGroup>
    deleteGroup: (id: string) => Promise<void>
    list: () => Promise<ConnectionConfig[]>
    save: (input: ConnectionInput) => Promise<ConnectionConfig>
    delete: (id: string) => Promise<void>
    test: (input: ConnectionInput) => Promise<PingResult>
    connect: (id: string) => Promise<ConnectionStatusInfo>
    disconnect: (id: string) => Promise<void>
    capabilities: (id: string) => Promise<DriverCapabilities>
    statuses: () => Promise<ConnectionStatusInfo[]>
    exportRedacted: () => Promise<string | null>
    pickSqliteFile: () => Promise<string | null>
  }
  metadata: {
    listDatabases: (connectionId: string, refresh?: boolean) => Promise<DatabaseMeta[]>
    listObjects: (
      connectionId: string,
      database: string,
      schema?: string,
      refresh?: boolean
    ) => Promise<ObjectMeta[]>
    describeTable: (
      connectionId: string,
      target: TableRef,
      refresh?: boolean
    ) => Promise<TableSchema>
    getTableDdl: (connectionId: string, target: TableRef) => Promise<string>
    autocomplete: (connectionId: string, database: string, schema?: string) => Promise<AutocompleteSchema>
    invalidate: (connectionId: string) => Promise<void>
  }
  query: {
    execute: (connectionId: string, req: QueryRequest) => Promise<QueryResult>
    cancel: (connectionId: string, queryId: string) => Promise<boolean>
    fetchPage: (connectionId: string, req: PageRequest) => Promise<QueryResult>
    explain: (
      connectionId: string,
      sql: string,
      database?: string,
      schema?: string
    ) => Promise<ExplainResult>
    previewMutations: (
      connectionId: string,
      target: TableRef,
      mutations: CellMutation[]
    ) => Promise<string[]>
    commitMutations: (req: CommitMutationsRequest) => Promise<CommitMutationsResult>
    previewTableDdl: (connectionId: string, change: TableDesignerChange) => Promise<string[]>
    applyTableDdl: (connectionId: string, change: TableDesignerChange) => Promise<CommitMutationsResult>
  }
  export: {
    pickSavePath: (defaultName: string, format: ExportFormat) => Promise<string | null>
    run: (req: ExportRequest) => Promise<ExportResult>
  }
  tabs: {
    list: () => Promise<TabRecord[]>
    saveAll: (tabs: TabRecord[]) => Promise<void>
  }
  history: {
    list: (search?: string, limit?: number) => Promise<QueryHistoryEntry[]>
    clear: () => Promise<void>
  }
  snippets: {
    list: () => Promise<SavedSnippet[]>
    save: (snippet: Omit<SavedSnippet, 'id' | 'updatedAt'> & { id?: string }) => Promise<SavedSnippet>
    delete: (id: string) => Promise<void>
  }
  tools: {
    schemaDiff: (req: SchemaDiffRequest) => Promise<SchemaDiffResult>
    erGraph: (connectionId: string, database: string, schema?: string) => Promise<ErGraphData>
    aiGetConfig: () => Promise<AiConfig>
    aiSaveConfig: (input: AiConfigInput) => Promise<AiConfig>
    aiAssist: (req: AiAssistRequest) => Promise<AiAssistResponse>
    httpServerStatus: () => Promise<HttpServerStatus>
    httpServerToggle: (enable: boolean, port?: number) => Promise<HttpServerStatus>
  }
  settings: {
    get: () => Promise<AppSettings>
    save: (partial: Partial<AppSettings>) => Promise<AppSettings>
  }
  onConnectionStatus: (callback: (status: ConnectionStatusInfo) => void) => () => void
}
