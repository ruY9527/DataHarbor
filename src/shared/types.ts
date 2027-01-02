import type { CanvasDataset, CanvasProject, CanvasThemeId } from './canvas-types'

export type DbType =
  // 1. Relational & Enterprise / Domestic (14)
  | 'mysql'
  | 'mariadb'
  | 'postgres'
  | 'mssql'
  | 'oracle'
  | 'db2'
  | 'hana'
  | 'firebird'
  | 'dameng'
  | 'kingbase'
  | 'opengauss'
  | 'gaussdb'
  | 'oceanbase'
  | 'polardb'
  // 2. Distributed NewSQL & Serverless (12)
  | 'tidb'
  | 'cockroachdb'
  | 'yugabytedb'
  | 'vitess'
  | 'planetscale'
  | 'supabase'
  | 'neon'
  | 'alloydb'
  | 'aurora_mysql'
  | 'aurora_pg'
  | 'citus'
  | 'dolt'
  // 3. Embedded & Edge (7)
  | 'sqlite'
  | 'sqlcipher'
  | 'duckdb'
  | 'turso'
  | 'cloudflare_d1'
  | 'rqlite'
  | 'spatialite'
  // 4. Analytical & Data Warehouses (10)
  | 'clickhouse'
  | 'starrocks'
  | 'doris'
  | 'singlestore'
  | 'greenplum'
  | 'redshift'
  | 'trino'
  | 'presto'
  | 'bigquery'
  | 'snowflake'
  // 5. Key-Value & Memory Cache (6)
  | 'redis'
  | 'valkey'
  | 'dragonfly'
  | 'keydb'
  | 'upstash_redis'
  | 'memcached'
  // 6. Document & Wide-Column NoSQL (5)
  | 'mongodb'
  | 'couchdb'
  | 'cassandra'
  | 'scylladb'
  | 'dynamodb'
  // 7. Full-Text Search (3)
  | 'elasticsearch'
  | 'opensearch'
  | 'meilisearch'
  // 8. Time-Series & Streaming (5)
  | 'timescaledb'
  | 'questdb'
  | 'influxdb'
  | 'tdengine'
  | 'risingwave'
  // 9. Graph & AI Vector (6)
  | 'neo4j'
  | 'surrealdb'
  | 'qdrant'
  | 'milvus'
  | 'chromadb'
  | 'weaviate'

export type ConnectionMode = 'standard' | 'uri' | 'socket' | 'file' | 'http' | 'cluster' | 'pooler'
export type AuthMode = 'password' | 'token' | 'apikey' | 'iam_aws' | 'gcp_sa' | 'mtls' | 'kerberos' | 'ntlm' | 'acl' | 'none'

export type EnvTag = 'local' | 'dev' | 'staging' | 'prod'

export type ThemePreset = 'dark' | 'light' | 'nord' | 'tokyo-night' | 'github-light'
export type AppLocale = 'zh-CN' | 'en-US' | 'ja-JP'
export type KeymapPreset = 'default' | 'navicat' | 'datagrip'

/** F010: Expanded driver capability matrix */
export interface DriverCapabilities {
  hasSchemas: boolean
  supportsTransactions: boolean
  supportsCancelQuery: boolean
  supportsExplainJson: boolean
  supportsExplainAnalyze?: boolean
  supportsViews?: boolean
  supportsRoutines?: boolean
  supportsTriggers?: boolean
  supportsEvents?: boolean
  supportsSequences?: boolean
  supportsSavepoints?: boolean
  supportsSessions?: boolean
  isKeyValue?: boolean
  isDocument?: boolean
  supportsStreamingCursor?: boolean
}

export interface SslConfig {
  enabled: boolean
  mode?: 'require' | 'verify-ca' | 'verify-full'
  rejectUnauthorized?: boolean
  ca?: string
  cert?: string
  key?: string
}

export interface SshJumpHost {
  host: string
  port: number
  username: string
  authType: 'password' | 'privateKey' | 'agent'
  privateKeyPath?: string
}

export interface SshConfig {
  enabled: boolean
  host: string
  port: number
  username: string
  authType: 'password' | 'privateKey' | 'agent'
  privateKeyPath?: string
  jumpHosts?: SshJumpHost[]
  useAgent?: boolean
}

/** F013: HTTP / SOCKS5 proxy config */
export interface ProxyConfig {
  enabled: boolean
  type: 'http' | 'socks5'
  host: string
  port: number
  username?: string
}

/** F015: Cloud IAM / Dynamic Token auth */
export interface IamAuthConfig {
  enabled: boolean
  provider: 'aws_rds' | 'gcp_cloudsql' | 'azure_ad' | 'custom_token'
  region?: string
  accessKeyId?: string
  tokenEndpoint?: string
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
  proxyConfig?: ProxyConfig
  iamConfig?: IamAuthConfig
  connectionMode?: ConnectionMode
  authMode?: AuthMode
  socketPath?: string
  httpEndpoint?: string
  clusterNodes?: string
  extraOptions?: Record<string, string>
  hasPassword?: boolean
  hasSshSecret?: boolean
  hasApiToken?: boolean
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
  proxyConfig?: ProxyConfig
  iamConfig?: IamAuthConfig
  connectionMode?: ConnectionMode
  authMode?: AuthMode
  socketPath?: string
  httpEndpoint?: string
  clusterNodes?: string
  extraOptions?: Record<string, string>
  password?: string
  sshPassword?: string
  sshPassphrase?: string
  proxyPassword?: string
  iamSecretKey?: string
  apiToken?: string
  serviceAccountJson?: string
  clientKeyPem?: string
  keepExistingSecrets?: boolean
}

export interface ConnectionSecret {
  password?: string
  sshPassword?: string
  sshPassphrase?: string
  proxyPassword?: string
  iamSecretKey?: string
  apiToken?: string
  serviceAccountJson?: string
  clientKeyPem?: string
}

export interface ConnectionStatusInfo {
  connectionId: string
  connected: boolean
  version?: string
  latencyMs?: number
  lastError?: string
  troubleshootingHint?: string
  reconnecting?: boolean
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

export type DbObjectType =
  | 'table'
  | 'view'
  | 'materialized_view'
  | 'procedure'
  | 'function'
  | 'trigger'
  | 'event'
  | 'sequence'
  | 'type'
  | 'collection'
  | 'key'

export interface ObjectMeta {
  name: string
  type: DbObjectType
  schema?: string
  rowCountEstimate?: number
  comment?: string
  definition?: string
  extra?: Record<string, SqlValue>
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
  generatedExpression?: string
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
  params?: Record<string, SqlValue>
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
  /** G051: Additional result sets when multiple SQL statements are executed together */
  extraResults?: QueryResult[]
}

/** F041: Multi-statement execution result */
export interface MultiQueryResult {
  results: QueryResult[]
  totalDurationMs: number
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

export type TabType =
  | 'sql'
  | 'table'
  | 'ddl'
  | 'designer'
  | 'er'
  | 'diff'
  | 'ops'
  | 'dashboard'
  | 'redis'
  | 'analytics'
  | 'governance'
  | 'notebook'
  | 'cloud'
  | 'pro'
  | 'qbuilder'
  | 'lab'
  | 'frontier'
  | 'canvas'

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
  filePath?: string
  pinned?: boolean
  dirty?: boolean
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

export type ExportFormat = 'csv' | 'json' | 'sql' | 'xlsx' | 'ndjson' | 'parquet_json'

export interface ExportRequest {
  connectionId: string
  target?: TableRef
  sql?: string
  database?: string
  schema?: string
  format: ExportFormat
  filePath: string
  batchSize?: number
  extraTables?: string[]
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
  actualRows?: number | null
  actualTimeMs?: number | null
  warning?: string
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
  foreignKeys?: ForeignKeyMeta[]
  checkConstraints?: { name: string; expression: string }[]
  tableComment?: string
  partitionClause?: string
  engine?: string
  charset?: string
  collation?: string
  autoIncrementStart?: number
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
  group?: string
}

export interface ErRelationEdge {
  id: string
  sourceTable: string
  sourceColumn: string
  targetTable: string
  targetColumn: string
  constraintName: string
  virtual?: boolean
}

export interface ErGraphData {
  database: string
  schema?: string
  tables: ErTableNode[]
  edges: ErRelationEdge[]
}

export type AiProviderType = 'openai' | 'gemini' | 'claude' | 'deepseek' | 'ollama' | 'custom'

export interface AiConfig {
  enabled: boolean
  provider: AiProviderType
  baseUrl: string
  model: string
  hasApiKey: boolean
  schemaOnlyGuard: boolean
  previewPromptBeforeSend: boolean
}

export interface AiConfigInput {
  enabled: boolean
  provider?: AiProviderType
  baseUrl: string
  model: string
  apiKey?: string
  keepExistingKey?: boolean
  schemaOnlyGuard?: boolean
  previewPromptBeforeSend?: boolean
}

export type AiAssistMode =
  | 'generate_sql'
  | 'diagnose_error'
  | 'optimize_index'
  | 'ask_data'
  | 'generate_comments'
  | 'review_change'
  | 'generate_mock_sql'
  | 'chat'

export interface AiAssistRequest {
  mode: AiAssistMode
  prompt: string
  dbType: DbType
  schemaContext?: string
  sql?: string
  errorMessage?: string
  explainText?: string
  conversationHistory?: { role: 'user' | 'assistant'; content: string }[]
  previewOnly?: boolean
}

export interface AiAssistResponse {
  content: string
  suggestedSql?: string
  provider: string
  redactedPromptPreview?: string
  riskLevel?: 'low' | 'medium' | 'high'
}

/** F017: Sensitive field masking rule */
export interface MaskingRule {
  id: string
  name: string
  columnPattern: string
  strategy: 'full' | 'partial' | 'email' | 'phone' | 'hash'
  enabled: boolean
}

export interface AppSettings {
  theme: ThemePreset
  locale: AppLocale
  density: 'compact' | 'comfortable'
  fontFamily: string
  fontSize: number
  keymapPreset: KeymapPreset
  vimMode: boolean
  defaultLimit: number
  queryTimeoutMs: number
  httpServerEnabled: boolean
  httpServerPort: number
  httpServerAuthToken?: string
  httpServerReadOnly?: boolean
  lockTimeoutMinutes: number
  maskingRules: MaskingRule[]
  sqlWorkspaceDir?: string
  presentationMode?: boolean
  colorBlindFriendly?: boolean
  mcpServerEnabled?: boolean
  mcpServerPort?: number
  sidebarWidth?: number
  editorHeightPct?: number
}

export interface AutocompleteSchema {
  tables: Record<string, string[]>
  databases: string[]
  foreignKeys?: { table: string; column: string; refTable: string; refColumn: string }[]
}

export interface HttpServerStatus {
  running: boolean
  port: number
  url?: string
  authEnabled?: boolean
  readOnly?: boolean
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

/** F014: SSL Certificate Info */
export interface SslCertificateInfo {
  subject: string
  issuer: string
  validFrom: string
  validTo: string
  fingerprint256: string
  daysRemaining: number
  expired: boolean
}

/** F012: Discovered ~/.ssh/config host */
export interface DiscoveredSshHost {
  alias: string
  hostName: string
  port: number
  user: string
  identityFile?: string
  proxyJump?: string
}

/** F016: Dangerous SQL analysis */
export interface DangerousSqlCheck {
  isDangerous: boolean
  riskLevel: 'safe' | 'warn' | 'critical'
  reasons: string[]
  affectedTables: string[]
  requiresTableConfirmation: boolean
}

/** F018: App Lock state */
export interface AppLockState {
  hasMasterPassword: boolean
  locked: boolean
}

/** F019: Audit log entry */
export interface AuditLogEntry {
  id: string
  connectionId: string | null
  connectionName: string
  action: string
  detail: string
  status: 'ok' | 'blocked' | 'error'
  durationMs: number
  createdAt: number
}

/** F026: Global object search item */
export interface GlobalSearchItem {
  connectionId: string
  connectionName: string
  database: string
  schema?: string
  objectName: string
  objectType: DbObjectType | 'column'
  parentTable?: string
  comment?: string
}

/** F027: Favorite database object */
export interface FavoriteObject {
  id: string
  connectionId: string
  database: string
  schema?: string
  objectName: string
  objectType: DbObjectType
  tag?: string
  createdAt: number
}

/** F028: Table storage stats */
export interface TableStorageStats {
  database: string
  table: string
  rowCount: number
  dataSizeBytes: number
  indexSizeBytes: number
  totalSizeBytes: number
  engine?: string
  charset?: string
  collation?: string
  autoIncrement?: number | null
  updatedAt?: string | null
}

/** F029: Code generation targets */
export type CodeGenLanguage =
  | 'sql_select'
  | 'sql_insert'
  | 'sql_update'
  | 'sql_delete'
  | 'typescript'
  | 'prisma'
  | 'drizzle'
  | 'go'
  | 'java'
  | 'python_pydantic'
  | 'python_sqlalchemy'

/** F030: Dependency info */
export interface ObjectDependency {
  sourceName: string
  sourceType: DbObjectType
  targetName: string
  targetType: DbObjectType
  relation: 'foreign_key' | 'view_ref' | 'trigger_on'
  detail?: string
}

/** F034: SQL lint diagnostic */
export interface SqlLintIssue {
  line: number
  column: number
  severity: 'error' | 'warning' | 'info'
  rule: string
  message: string
}

/** F038: Editor local snapshot */
export interface TabSnapshot {
  id: string
  tabId: string
  title: string
  sqlContent: string
  createdAt: number
}

/** F050: Transaction state */
export interface TransactionSessionState {
  connectionId: string
  active: boolean
  savepoints: string[]
  pendingStatements: number
}

/** F051: Streaming import */
export interface ImportPreviewResult {
  filePath: string
  format: 'csv' | 'tsv' | 'json' | 'ndjson'
  delimiter: string
  columns: string[]
  sampleRows: Record<string, SqlValue>[]
  inferredTypes: Record<string, string>
  estimatedTotalRows: number
}

export interface ImportRequest {
  connectionId: string
  target: TableRef
  filePath: string
  format: 'csv' | 'tsv' | 'json' | 'ndjson'
  delimiter?: string
  columnMapping: Record<string, string>
  batchSize?: number
  skipErrors?: boolean
  transforms?: { trim?: boolean; emptyToNull?: boolean }
}

export interface ImportResult {
  rowsImported: number
  rowsFailed: number
  errorSamples: string[]
  durationMs: number
}

/** F052: Streaming SQL script runner */
export interface ScriptRunRequest {
  connectionId: string
  filePath: string
  database?: string
  schema?: string
  skipErrors?: boolean
  startOffset?: number
}

export interface ScriptRunResult {
  statementsExecuted: number
  statementsFailed: number
  lastByteOffset: number
  errors: string[]
  durationMs: number
}

export interface ScriptProgressEvent {
  filePath: string
  statementsExecuted: number
  statementsFailed: number
  bytesRead: number
  totalBytes: number
  percent: number
}

/** F055: Backup & Restore */
export interface BackupRequest {
  connectionId: string
  database: string
  filePath: string
  tables?: string[]
  schemaOnly?: boolean
  dataOnly?: boolean
  compressGzip?: boolean
}

export interface BackupResult {
  filePath: string
  method: string
  bytesWritten: number
  durationMs: number
}

/** F056: Cross-DB Data Sync */
export interface DataSyncRequest {
  sourceConnectionId: string
  sourceTarget: TableRef
  targetConnectionId: string
  targetTarget: TableRef
  mode: 'overwrite' | 'upsert' | 'incremental'
  incrementalColumn?: string
  batchSize?: number
}

export interface DataSyncResult {
  rowsSynced: number
  durationMs: number
  mode: string
}

/** F057: Mock Data Generator */
export interface MockDataRequest {
  connectionId: string
  target: TableRef
  rowCount: number
  columnGenerators?: Record<string, string>
  previewOnly?: boolean
}

export interface MockDataResult {
  rowsInserted: number
  durationMs: number
  previewRows?: Record<string, SqlValue>[]
}

/** F058: Migration pair */
export interface MigrationScriptPair {
  name: string
  style: 'flyway' | 'prisma' | 'goose'
  upFilename: string
  downFilename: string
  upSql: string
  downSql: string
}

/** F059: Scheduled local job */
export interface ScheduledJob {
  id: string
  name: string
  connectionId: string
  database: string
  jobType: 'backup' | 'export_sql'
  cronExpr: string
  targetPath: string
  sql?: string
  retentionCount: number
  enabled: boolean
  lastRunAt?: number | null
  lastStatus?: string | null
  createdAt: number
}

/** F062: SQL Dashboard */
export interface DashboardCard {
  id: string
  title: string
  connectionId: string
  database: string
  sql: string
  chartType: 'table' | 'bar' | 'line' | 'area' | 'pie' | 'scatter' | 'kpi'
  xKey?: string
  yKey?: string
  refreshSeconds?: number
}

export interface DashboardConfig {
  id: string
  name: string
  cards: DashboardCard[]
  updatedAt: number
}

/** F066: Data Profiling */
export interface ColumnProfile {
  columnName: string
  dataType: string
  totalCount: number
  nullCount: number
  nullRate: number
  distinctCount: number
  minValue: SqlValue
  maxValue: SqlValue
  avgValue?: number | null
  topValues: { value: string; count: number }[]
}

/** F071-F080: Ops & Monitoring */
export interface ActiveSessionInfo {
  id: string
  user: string
  host: string
  database: string
  command: string
  timeSeconds: number
  state: string
  sql: string
}

export interface PerformanceMetricsSnapshot {
  timestamp: number
  activeConnections: number
  qps: number
  tps: number
  bufferHitRatio: number
  lockWaits: number
  uptimeSeconds: number
  rawStats: Record<string, SqlValue>
}

export interface SlowQueryDigest {
  digest: string
  sampleSql: string
  execCount: number
  avgMs: number
  maxMs: number
  totalMs: number
  rowsExaminedAvg: number
}

export interface LockWaitNode {
  blockedPid: string
  blockingPid: string
  blockedSql: string
  blockingSql: string
  lockType: string
  waitSeconds: number
}

export interface IndexHealthIssue {
  table: string
  severity: 'warn' | 'critical' | 'info'
  category: 'duplicate' | 'redundant_prefix' | 'unused' | 'missing_pk' | 'unindexed_fk'
  detail: string
  suggestedDdl?: string
}

export interface TableBloatInfo {
  database: string
  table: string
  dataBytes: number
  freeBytes: number
  bloatRatio: number
  deadTuples?: number
  suggestedAction: string
}

export interface ServerVariableItem {
  name: string
  value: string
  category?: string
}

export interface ServerVariableDiff {
  name: string
  sourceValue: string | null
  targetValue: string | null
}

export interface DbUserPrivilege {
  user: string
  host?: string
  roles: string[]
  privileges: string[]
  isSuperuser: boolean
}

export interface ReplicationStatus {
  role: 'primary' | 'replica' | 'standalone'
  lagSeconds: number | null
  position: string
  details: Record<string, SqlValue>
}

export interface BenchmarkRequest {
  connectionId: string
  sql: string
  database?: string
  schema?: string
  concurrency: number
  iterations: number
}

export interface BenchmarkResult {
  totalRuns: number
  succeeded: number
  failed: number
  totalMs: number
  qps: number
  minMs: number
  avgMs: number
  p50Ms: number
  p95Ms: number
  p99Ms: number
  maxMs: number
}

/** F092: Workspace snapshot */
export interface WorkspaceSnapshot {
  id: string
  name: string
  tabs: TabRecord[]
  activeTabId: string | null
  updatedAt: number
}

/** F095: Git SQL repo status */
export interface GitStatusResult {
  isRepo: boolean
  branch: string
  ahead: number
  behind: number
  files: { path: string; status: string }[]
  lastOutput?: string
}

/** F097: Plugin manifest */
export interface PluginManifest {
  id: string
  name: string
  version: string
  description: string
  kind: 'exporter' | 'codegen' | 'formatter' | 'theme' | 'driver'
  entryPath: string
  enabled: boolean
}

/** F099: Diagnostic bundle & update info */
export interface DiagnosticBundleResult {
  filePath: string
  sizeBytes: number
  includedItems: string[]
}

export interface UpdateCheckResult {
  currentVersion: string
  latestVersion: string
  updateAvailable: boolean
  releaseNotes: string
}

/** F101-F200: Phase 7-8 Domain Types */
export interface RedisNamespaceNode {
  name: string
  fullPrefix: string
  keyCount: number
  children: RedisNamespaceNode[]
  keys: string[]
}

export interface TempWriteWindowState {
  connectionId: string
  unlockedUntil: number | null
  remainingSeconds: number
}

export interface AuditChainVerifyResult {
  valid: boolean
  checkedCount: number
  brokenIds: string[]
}

export interface QueryParamPreset {
  id: string
  name: string
  params: Record<string, SqlValue>
  updatedAt: number
}

export interface ExplainDiffResult {
  leftSummary: string
  rightSummary: string
  differences: string[]
}

export interface DataQualityRule {
  id: string
  name: string
  connectionId: string
  database: string
  table: string
  column?: string
  ruleType: 'not_null_rate' | 'unique' | 'min_value' | 'row_count_min' | 'custom_sql'
  threshold: number
  customSql?: string
  enabled: boolean
}

export interface DataQualityReportItem {
  ruleId: string
  ruleName: string
  passed: boolean
  actualValue: number
  threshold: number
  detail: string
}

export interface PiiScanFinding {
  table: string
  column: string
  dataType: string
  category: 'phone' | 'email' | 'id_card' | 'bank_card' | 'secret' | 'address' | 'name'
  level: 'L1' | 'L2' | 'L3' | 'L4'
  confidence: number
}

export interface ColumnLineageEdge {
  sourceTable: string
  sourceColumn: string
  targetObject: string
  targetColumn: string
  via: string
}

export interface BusinessMetricTerm {
  id: string
  name: string
  domain: string
  definition: string
  sqlExpression: string
  updatedAt: number
}

export interface ColdArchiveSuggestion {
  table: string
  dateColumn: string
  estimatedOldRows: number
  archiveSql: string
}

export interface SchemaLintFinding {
  table: string
  column?: string
  severity: 'error' | 'warning' | 'info'
  rule: string
  message: string
}

export interface SqlSecurityFinding {
  severity: 'critical' | 'warn' | 'info'
  rule: string
  message: string
  line?: number
}

export interface GdprPlanResult {
  identifier: string
  matchedTables: string[]
  statements: string[]
}

export interface DockerDbContainer {
  id: string
  name: string
  image: string
  dbType: DbType
  hostPort: number
  status: string
}

export interface K8sServiceTarget {
  namespace: string
  name: string
  clusterIp: string
  port: number
  dbType: DbType
}

export interface OrmMigrationRecord {
  tool: 'prisma' | 'drizzle' | 'flyway' | 'alembic' | 'unknown'
  version: string
  name: string
  appliedAt: string
  success: boolean
}

export interface EnvImportedConnection {
  sourceFile: string
  envKey: string
  parsed: Partial<ConnectionInput>
}

export interface MockApiStatus {
  running: boolean
  port: number
  url?: string
  table?: string
}

export interface FederatedJoinRequest {
  leftConnectionId: string
  leftDatabase: string
  leftSql: string
  leftAlias: string
  rightConnectionId: string
  rightDatabase: string
  rightSql: string
  rightAlias: string
  joinSql: string
}

export interface NotebookCell {
  id: string
  kind: 'markdown' | 'sql'
  content: string
  lastOutputSummary?: string
}

export interface SqlNotebook {
  id: string
  title: string
  connectionId: string | null
  database: string
  cells: NotebookCell[]
  updatedAt: number
}

export interface RunbookStep {
  id: string
  title: string
  kind: 'check' | 'backup' | 'sql' | 'verify'
  sql?: string
}

export interface SqlRunbook {
  id: string
  name: string
  description: string
  steps: RunbookStep[]
  updatedAt: number
}

export interface AppPerfStats {
  rssMb: number
  heapUsedMb: number
  activeDrivers: number
  uptimeSeconds: number
  platform: string
  portableMode: boolean
}

export interface McpCallRecord {
  tool: string
  summary: string
  status: 'ok' | 'blocked' | 'error'
  timestamp: number
}

export interface McpServerStatus {
  running: boolean
  port: number
  url?: string
  readOnlyEnforced: boolean
  toolCount: number
  callCount?: number
  recentCalls?: McpCallRecord[]
}

export type ImportConflictStrategy = 'skip' | 'overwrite' | 'keep_both'

/** F201-F300: Pro Pure Feature Types */
export interface TableDataDiffResult {
  onlyInSource: Record<string, SqlValue>[]
  onlyInTarget: Record<string, SqlValue>[]
  modified: { pk: string; source: Record<string, SqlValue>; target: Record<string, SqlValue>; changedCols: string[] }[]
  syncSql: string[]
}

export interface DuplicateGroupResult {
  groups: { keyValue: string; count: number }[]
  deleteSql: string[]
}

export interface OrphanRecordResult {
  orphanCount: number
  sampleRows: Record<string, SqlValue>[]
  cleanupSql: string
}

export interface ReconcileResult {
  matchedCount: number
  mismatched: { key: string; leftAmount: number; rightAmount: number; diff: number }[]
}

export interface NumericBinItem {
  bucket: string
  count: number
  ratioPct: number
}

export interface AutoIncOverflowItem {
  table: string
  column: string
  dataType: string
  currentValue: number
  maxValue: number
  usedPct: number
}

export interface DbDataSearchMatch {
  table: string
  column: string
  matchCount: number
  sampleRows: Record<string, SqlValue>[]
}

export interface VirtualFkCandidate {
  sourceTable: string
  sourceColumn: string
  targetTable: string
  targetColumn: string
  confidence: number
}

export interface ShortestJoinResult {
  pathTables: string[]
  joinSql: string
}

export interface TableSnapshotDiffResult {
  snapshotId: string
  addedRows: number
  removedRows: number
  rollbackSql: string[]
}

/** F301-F400: v4 Lab Pure Feature Types */
export interface SqlUnitTestCase {
  id: string
  name: string
  sql: string
  expectedMinRows?: number
  expectedMaxRows?: number
  expectedFirstCell?: SqlValue
}

export interface SqlUnitTestResult {
  id: string
  name: string
  passed: boolean
  rowCount: number
  durationMs: number
  detail: string
}

export interface BoundaryProbeItem {
  label: string
  value: SqlValue
  ok: boolean
  rowCount?: number
  error?: string
}

export interface BroadcastQueryItem {
  connectionId: string
  connectionName: string
  ok: boolean
  rowCount: number
  durationMs: number
  sample?: Record<string, SqlValue>
  error?: string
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
    parseUri: (uri: string) => Promise<Partial<ConnectionInput>>
    inspectSsl: (host: string, port: number) => Promise<SslCertificateInfo>
    discoverSshConfig: () => Promise<DiscoveredSshHost[]>
    exportEncryptedBundle: (passphrase: string) => Promise<string | null>
    importEncryptedBundle: (
      passphrase: string,
      strategy?: ImportConflictStrategy
    ) => Promise<{ imported: number; skipped?: number }>
  }
  security: {
    checkDangerousSql: (connectionId: string, sql: string) => Promise<DangerousSqlCheck>
    lockStatus: () => Promise<AppLockState>
    setMasterPassword: (password: string | null) => Promise<AppLockState>
    verifyMasterPassword: (password: string) => Promise<boolean>
    listAuditLogs: (search?: string, limit?: number) => Promise<AuditLogEntry[]>
    recordAudit: (entry: Omit<AuditLogEntry, 'id' | 'createdAt'>) => Promise<AuditLogEntry>
    exportAuditLogs: () => Promise<string | null>
  }
  metadata: {
    listDatabases: (connectionId: string, refresh?: boolean) => Promise<DatabaseMeta[]>
    listObjects: (
      connectionId: string,
      database: string,
      schema?: string,
      refresh?: boolean
    ) => Promise<ObjectMeta[]>
    listExtendedObjects: (
      connectionId: string,
      database: string,
      schema?: string
    ) => Promise<ObjectMeta[]>
    describeTable: (
      connectionId: string,
      target: TableRef,
      refresh?: boolean
    ) => Promise<TableSchema>
    getTableDdl: (connectionId: string, target: TableRef) => Promise<string>
    autocomplete: (connectionId: string, database: string, schema?: string) => Promise<AutocompleteSchema>
    invalidate: (connectionId: string) => Promise<void>
    invalidateTable: (connectionId: string, target: TableRef) => Promise<void>
    globalSearch: (query: string) => Promise<GlobalSearchItem[]>
    listFavorites: () => Promise<FavoriteObject[]>
    toggleFavorite: (fav: Omit<FavoriteObject, 'id' | 'createdAt'>) => Promise<FavoriteObject[]>
    storageStats: (connectionId: string, database: string) => Promise<TableStorageStats[]>
    generateCode: (
      connectionId: string,
      target: TableRef,
      lang: CodeGenLanguage
    ) => Promise<string>
    dependencies: (connectionId: string, target: TableRef) => Promise<ObjectDependency[]>
    sqliteAdmin: (
      connectionId: string,
      action: 'pragmas' | 'vacuum' | 'integrity_check' | 'wal_checkpoint' | 'fts5_list'
    ) => Promise<QueryResult>
    callRoutine: (
      connectionId: string,
      database: string,
      routineName: string,
      args: SqlValue[]
    ) => Promise<QueryResult>
  }
  query: {
    execute: (connectionId: string, req: QueryRequest) => Promise<QueryResult>
    executeMulti: (connectionId: string, req: QueryRequest) => Promise<MultiQueryResult>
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
    convertDialect: (sql: string, from: DbType, to: DbType) => Promise<string>
    lint: (sql: string, dialect: DbType) => Promise<SqlLintIssue[]>
    txAction: (
      connectionId: string,
      action: 'begin' | 'commit' | 'rollback' | 'savepoint' | 'rollback_to',
      savepointName?: string
    ) => Promise<TransactionSessionState>
    txState: (connectionId: string) => Promise<TransactionSessionState>
    fkPreview: (
      connectionId: string,
      target: TableRef,
      column: string,
      value: SqlValue
    ) => Promise<Record<string, SqlValue> | null>
  }
  files: {
    openSql: () => Promise<{ filePath: string; content: string } | null>
    saveSql: (content: string, filePath?: string) => Promise<string | null>
    saveText: (content: string, defaultName: string, ext?: string) => Promise<string | null>
    mountFolder: () => Promise<string | null>
    listSqlFolder: (dirPath: string) => Promise<{ name: string; path: string }[]>
    listSnapshots: (tabId: string) => Promise<TabSnapshot[]>
    saveSnapshot: (tabId: string, title: string, sqlContent: string) => Promise<TabSnapshot>
  }
  export: {
    pickSavePath: (defaultName: string, format: ExportFormat) => Promise<string | null>
    run: (req: ExportRequest) => Promise<ExportResult>
    pickImportFile: () => Promise<string | null>
    previewImport: (filePath: string) => Promise<ImportPreviewResult>
    runImport: (req: ImportRequest) => Promise<ImportResult>
    runScriptStream: (req: ScriptRunRequest) => Promise<ScriptRunResult>
    runBackup: (req: BackupRequest) => Promise<BackupResult>
    runRestore: (connectionId: string, database: string, filePath: string) => Promise<ScriptRunResult>
    runDataSync: (req: DataSyncRequest) => Promise<DataSyncResult>
    runMockData: (req: MockDataRequest) => Promise<MockDataResult>
    generateMigration: (
      req: SchemaDiffRequest,
      name: string,
      style: 'flyway' | 'prisma' | 'goose'
    ) => Promise<MigrationScriptPair>
    listScheduledJobs: () => Promise<ScheduledJob[]>
    saveScheduledJob: (job: Omit<ScheduledJob, 'id' | 'createdAt'> & { id?: string }) => Promise<ScheduledJob>
    deleteScheduledJob: (id: string) => Promise<void>
    runScheduledJobNow: (id: string) => Promise<string>
  }
  analytics: {
    listDashboards: () => Promise<DashboardConfig[]>
    saveDashboard: (dash: Omit<DashboardConfig, 'id' | 'updatedAt'> & { id?: string }) => Promise<DashboardConfig>
    deleteDashboard: (id: string) => Promise<void>
    generateDocs: (
      connectionId: string,
      database: string,
      format: 'markdown' | 'html',
      schema?: string
    ) => Promise<string>
    profileTable: (connectionId: string, target: TableRef) => Promise<ColumnProfile[]>
  }
  ops: {
    listSessions: (connectionId: string) => Promise<ActiveSessionInfo[]>
    killSession: (connectionId: string, sessionId: string) => Promise<boolean>
    metrics: (connectionId: string) => Promise<PerformanceMetricsSnapshot>
    slowQueries: (connectionId: string) => Promise<SlowQueryDigest[]>
    locks: (connectionId: string) => Promise<LockWaitNode[]>
    indexHealth: (connectionId: string, database: string, schema?: string) => Promise<IndexHealthIssue[]>
    tableBloat: (connectionId: string, database: string) => Promise<TableBloatInfo[]>
    optimizeTable: (connectionId: string, target: TableRef) => Promise<string>
    serverVars: (connectionId: string) => Promise<ServerVariableItem[]>
    serverVarsDiff: (sourceId: string, targetId: string) => Promise<ServerVariableDiff[]>
    usersPrivileges: (connectionId: string) => Promise<DbUserPrivilege[]>
    replication: (connectionId: string) => Promise<ReplicationStatus>
    benchmark: (req: BenchmarkRequest) => Promise<BenchmarkResult>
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
    aiTestConnection: () => Promise<{ ok: boolean; latencyMs: number; model: string; provider: string; error?: string }>
    aiSchemaRag: (
      connectionId: string,
      database: string,
      question: string,
      schema?: string
    ) => Promise<{ matchedTables: string[]; schemaContext: string }>
    httpServerStatus: () => Promise<HttpServerStatus>
    httpServerToggle: (enable: boolean, port?: number) => Promise<HttpServerStatus>
  }
  ecosystem: {
    listWorkspaces: () => Promise<WorkspaceSnapshot[]>
    saveWorkspace: (ws: Omit<WorkspaceSnapshot, 'id' | 'updatedAt'> & { id?: string }) => Promise<WorkspaceSnapshot>
    deleteWorkspace: (id: string) => Promise<void>
    gitStatus: (dirPath: string) => Promise<GitStatusResult>
    gitAction: (dirPath: string, action: 'pull' | 'push' | 'commit' | 'diff', message?: string) => Promise<string>
    listPlugins: () => Promise<PluginManifest[]>
    togglePlugin: (id: string, enabled: boolean) => Promise<PluginManifest[]>
    scanPlugins: () => Promise<PluginManifest[]>
    exportDiagnosticBundle: () => Promise<DiagnosticBundleResult | null>
    checkUpdate: () => Promise<UpdateCheckResult>
  }
  settings: {
    get: () => Promise<AppSettings>
    save: (partial: Partial<AppSettings>) => Promise<AppSettings>
  }
  v3: {
    redisNamespaceTree: (connectionId: string, database: string, delimiter?: string) => Promise<RedisNamespaceNode[]>
    tempWriteWindow: (connectionId: string, minutes: number) => Promise<TempWriteWindowState>
    verifyAuditChain: () => Promise<AuditChainVerifyResult>
    listParamPresets: () => Promise<QueryParamPreset[]>
    saveParamPreset: (preset: Omit<QueryParamPreset, 'id' | 'updatedAt'> & { id?: string }) => Promise<QueryParamPreset>
    generateVarAlignSql: (sourceId: string, targetId: string) => Promise<string>
    diffExplain: (leftText: string, rightText: string) => Promise<ExplainDiffResult>
    exportHtmlSnapshot: (title: string, columns: string[], rows: Record<string, SqlValue>[]) => Promise<string | null>
  }
  governance: {
    listDqRules: () => Promise<DataQualityRule[]>
    saveDqRule: (rule: Omit<DataQualityRule, 'id'> & { id?: string }) => Promise<DataQualityRule>
    deleteDqRule: (id: string) => Promise<void>
    runDqChecks: (connectionId: string) => Promise<DataQualityReportItem[]>
    scanPii: (connectionId: string, database: string, schema?: string) => Promise<PiiScanFinding[]>
    runMaskingDump: (connectionId: string, database: string, filePath: string) => Promise<BackupResult>
    columnLineage: (connectionId: string, database: string, schema?: string) => Promise<ColumnLineageEdge[]>
    listGlossary: () => Promise<BusinessMetricTerm[]>
    saveGlossary: (term: Omit<BusinessMetricTerm, 'id' | 'updatedAt'> & { id?: string }) => Promise<BusinessMetricTerm>
    coldArchiveSuggestions: (connectionId: string, database: string) => Promise<ColdArchiveSuggestion[]>
    sendApprovalWebhook: (webhookUrl: string, title: string, sql: string) => Promise<string>
    lintSchemaDesign: (connectionId: string, database: string, schema?: string) => Promise<SchemaLintFinding[]>
    auditSqlSecurity: (sql: string) => Promise<SqlSecurityFinding[]>
    generateGdprPlan: (connectionId: string, database: string, identifierColumn: string, identifierValue: string) => Promise<GdprPlanResult>
  }
  cloud: {
    discoverDocker: () => Promise<DockerDbContainer[]>
    controlDocker: (containerId: string, action: 'start' | 'stop') => Promise<string>
    listK8sServices: (namespace?: string) => Promise<K8sServiceTarget[]>
    inspectOrmMigrations: (connectionId: string, database: string) => Promise<OrmMigrationRecord[]>
    createShadowDb: (connectionId: string, database: string) => Promise<{ filePath: string; tablesCreated: number }>
    mockApiStatus: () => Promise<MockApiStatus>
    toggleMockApi: (enable: boolean, connectionId?: string, target?: TableRef, port?: number) => Promise<MockApiStatus>
    scanEnvFolder: (dirPath?: string) => Promise<EnvImportedConnection[]>
    dragQueryFile: (filePath: string) => Promise<ConnectionConfig>
    runFederatedJoin: (req: FederatedJoinRequest) => Promise<QueryResult>
  }
  collab: {
    listNotebooks: () => Promise<SqlNotebook[]>
    saveNotebook: (nb: Omit<SqlNotebook, 'id' | 'updatedAt'> & { id?: string }) => Promise<SqlNotebook>
    deleteNotebook: (id: string) => Promise<void>
    listRunbooks: () => Promise<SqlRunbook[]>
    saveRunbook: (rb: Omit<SqlRunbook, 'id' | 'updatedAt'> & { id?: string }) => Promise<SqlRunbook>
  }
  native: {
    detachWindow: (tabTitle: string) => Promise<boolean>
    appPerf: () => Promise<AppPerfStats>
    mcpStatus: () => Promise<McpServerStatus>
    toggleMcp: (enable: boolean, port?: number) => Promise<McpServerStatus>
    onSystemLock: (callback: () => void) => () => void
  }
  pro: {
    cloneTable: (connectionId: string, source: TableRef, newTableName: string, copyData: boolean) => Promise<string>
    truncateTable: (connectionId: string, target: TableRef, resetAutoInc: boolean) => Promise<string>
    randomSample: (connectionId: string, target: TableRef, sampleSize: number) => Promise<QueryResult>
    dataDiff: (
      sourceConnId: string,
      sourceRef: TableRef,
      targetConnId: string,
      targetRef: TableRef,
      pkColumn: string
    ) => Promise<TableDataDiffResult>
    findDuplicates: (connectionId: string, target: TableRef, keyColumns: string[], pkColumn: string) => Promise<DuplicateGroupResult>
    findOrphans: (
      connectionId: string,
      childTarget: TableRef,
      childFkCol: string,
      parentTable: string,
      parentPkCol: string
    ) => Promise<OrphanRecordResult>
    cleanWhitespaceSql: (connectionId: string, target: TableRef, column: string) => Promise<string>
    reconcileTables: (
      connectionId: string,
      database: string,
      leftTable: string,
      rightTable: string,
      joinKey: string,
      leftAmountCol: string,
      rightAmountCol: string
    ) => Promise<ReconcileResult>
    binColumn: (connectionId: string, target: TableRef, column: string, bins: number) => Promise<NumericBinItem[]>
    clipboardCreateTable: (connectionId: string, database: string, tableName: string, rawText: string) => Promise<{ rowsInserted: number; ddl: string }>
    exportSqlitePackage: (connectionId: string, database: string, tables: string[]) => Promise<{ filePath: string; tablesExported: number } | null>
    importHttpApi: (
      connectionId: string,
      database: string,
      tableName: string,
      url: string,
      options?: { headers?: Record<string, string>; jsonPath?: string }
    ) => Promise<{ rowsInserted: number; ddl: string }>
    scanAutoIncOverflow: (connectionId: string, database: string) => Promise<AutoIncOverflowItem[]>
    generateUtf8mb4Migration: (connectionId: string, database: string) => Promise<string>
    listPgExtensions: (connectionId: string, database: string) => Promise<{ name: string; version: string; comment: string }[]>
    redisPrefixBatch: (connectionId: string, database: string, prefix: string, action: 'preview' | 'delete' | 'ttl', ttlSeconds?: number) => Promise<{ matched: number; sampleKeys: string[] }>
    redisKeyStats: (connectionId: string, database: string) => Promise<Record<string, number>>
    searchDbData: (connectionId: string, database: string, keyword: string) => Promise<DbDataSearchMatch[]>
    inferVirtualFks: (connectionId: string, database: string, schema?: string) => Promise<VirtualFkCandidate[]>
    findShortestJoinPath: (connectionId: string, database: string, fromTable: string, toTable: string, schema?: string) => Promise<ShortestJoinResult>
    captureTableSnapshot: (connectionId: string, target: TableRef) => Promise<{ snapshotId: string; rowCount: number }>
    diffTableSnapshot: (connectionId: string, target: TableRef, snapshotId: string) => Promise<TableSnapshotDiffResult>
    generateDailyReport: () => Promise<string>
  }
  v4: {
    runUnitTests: (connectionId: string, database: string, tests: SqlUnitTestCase[]) => Promise<SqlUnitTestResult[]>
    checkIdempotency: (connectionId: string, database: string, sql: string) => Promise<{ idempotent: boolean; detail: string }>
    probeBoundaries: (connectionId: string, database: string, sql: string, paramName: string) => Promise<BoundaryProbeItem[]>
    uniqueConflicts: (connectionId: string, target: TableRef, columns: string[]) => Promise<{ conflictGroups: number; sampleRows: Record<string, SqlValue>[] }>
    narrowingCheck: (connectionId: string, target: TableRef, column: string, maxLen: number) => Promise<{ violatingRows: number; maxObservedLen: number }>
    notNullCheck: (connectionId: string, target: TableRef, column: string, defaultVal: string) => Promise<{ nullCount: number; backfillSql: string }>
    verticalSplitDdl: (connectionId: string, target: TableRef, coldColumns: string[]) => Promise<string>
    horizontalShardDdl: (connectionId: string, target: TableRef, shardCount: number) => Promise<string>
    softDeleteDdl: (connectionId: string, target: TableRef) => Promise<string>
    scanMissingAuditCols: (connectionId: string, database: string) => Promise<{ table: string; missing: string[]; alterSql: string }[]>
    onlineOscCmd: (connectionId: string, target: TableRef, alterClause: string, tool: 'gh-ost' | 'pt-osc') => Promise<string>
    scanZombieTables: (connectionId: string, database: string) => Promise<{ table: string; rowCount: number; reason: string }[]>
    auditWeakAccounts: (connectionId: string) => Promise<{ account: string; risk: string }[]>
    scanBrokenViews: (connectionId: string, database: string) => Promise<{ view: string; error: string }[]>
    scanIdleLeaks: (connectionId: string) => Promise<{ host: string; user: string; idleCount: number; maxSleepSec: number }[]>
    checkCaseSensitivity: (connectionId: string, database: string) => Promise<{ table: string; issue: string }[]>
    checkPgXid: (connectionId: string) => Promise<{ database: string; xidAge: number; pctOfLimit: number }[]>
    broadcastQuery: (connectionIds: string[], sql: string) => Promise<BroadcastQueryItem[]>
    mergeSqliteFiles: (fileA: string, fileB: string, outFile: string) => Promise<{ tablesMerged: number; rowsMerged: number }>
    exportDdlTree: (connectionId: string, database: string) => Promise<{ dirPath: string; filesWritten: number } | null>
  }
  v5: {
    vectorSearch: (records: { id: string; label?: string; text?: string; vector: number[] }[], query: number[], metric: 'cosine' | 'l2' | 'ip', topK: number) => Promise<{ id: string; label?: string; text?: string; score: number }[]>
    tuneVectorIndex: (params: { indexType: 'hnsw' | 'ivfflat'; dimensions: number; vectorCount: number; m?: number; efConstruction?: number; efSearch?: number; nlist?: number; nprobe?: number }) => Promise<{ estimatedRamMb: number; estimatedRecallPct: number; estimatedLatencyMs: number; ddlPgVector: string }>
    projectVectors2d: (records: { id: string; label?: string; vector: number[] }[]) => Promise<{ id: string; label?: string; x: number; y: number }[]>
    chunkDocument: (text: string, strategy: 'fixed' | 'recursive' | 'markdown' | 'semantic', chunkSize?: number, overlap?: number) => Promise<{ index: number; text: string; approxTokens: number }[]>
    hybridSearchRrf: (bm25Ids: string[], vectorIds: string[], k?: number) => Promise<{ id: string; rrfScore: number; bm25Rank: number | null; vectorRank: number | null }[]>
    simulateQuantization: (vectors: number[][], mode: 'fp16' | 'sq8' | 'binary') => Promise<{ compressionRatio: number; avgCosinePreserved: number; ramSavedPct: number }>
    generateDebeziumConfig: (params: { dbType: 'mysql' | 'postgres' | 'mongodb'; name: string; host: string; port: number; database: string; tables: string[]; topicPrefix: string }) => Promise<string>
    simulateStreamWindows: (events: { ts: number; key: string; value: number }[], windowType: 'tumbling' | 'sliding' | 'session', sizeSec?: number) => Promise<{ windowStart: number; windowEnd: number; key: string; count: number; sum: number }[]>
    checkSchemaCompatibility: (oldFields: { name: string; type: string; required?: boolean }[], newFields: { name: string; type: string; required?: boolean }[], mode: 'BACKWARD' | 'FORWARD' | 'FULL') => Promise<{ compatible: boolean; issues: string[] }>
    detectStreamIdempotency: (events: { id: string; seq: number }[]) => Promise<{ duplicateIds: string[]; outOfOrderSeqs: number[]; dedupTableDdl: string }>
    inspectColumnarFile: (filePath: string) => Promise<{ fileName: string; format: string; sizeBytes: number; magicHeader: string; footerLengthBytes?: number; summary: string }>
    parseIcebergMetadata: (jsonStr: string) => Promise<{ formatVersion: number; tableUuid: string; currentSnapshotId: string | null; snapshots: { id: string; timestampMs: number; parentId?: string; operation?: string }[]; partitionSpecs: { specId: number; fields: string[] }[] }>
    simulateLakehouseOps: (req: { fileSizesMb: number[]; targetSizeMb: number; rowGroups?: { id: number; min: number; max: number }[]; filterVal?: number; storageFiles?: string[]; manifestFiles?: string[] }) => Promise<{ smallFilesCount: number; smallFilesPct: number; compactedFileCount: number; estimatedSpeedup: number; pushdownSkippedGroups: number; pushdownSkipRatePct: number; orphanFiles: string[] }>
    csfleTransform: (value: string, keySeed: string, mode: 'encrypt' | 'decrypt') => Promise<string>
    generateBlindIndex: (value: string, hmacSecret: string, table?: string, col?: string) => Promise<{ blindIndexHex: string; lookupSql: string }>
    simulateDifferentialPrivacy: (trueValue: number, sensitivity: number, epsilon: number, mechanism?: 'laplace' | 'gaussian') => Promise<{ noisyValue: number; noiseDelta: number; scale: number }>
    auditKAnonymity: (rows: Record<string, SqlValue>[], quasiIdentifiers: string[], sensitiveCol?: string) => Promise<{ minK: number; minL: number; riskyGroups: { key: string; k: number; l: number }[] }>
    buildMerkleTree: (rows: Record<string, SqlValue>[]) => Promise<{ root: string; leafCount: number; firstLeafHash: string; firstLeafProof: string[] }>
    verifyLedgerChain: (entries: { id: string; payload: string; prevHash: string; rowHash: string }[]) => Promise<{ valid: boolean; tamperedIds: string[] }>
    watermarkNumericRows: (values: number[], recipientId: string) => Promise<{ watermarked: number[]; fingerprintHex: string }>
    homomorphicSumDemo: (values: number[]) => Promise<{ plainSum: number; ciphertexts: string[]; encryptedProductMod: string; decryptedSum: number }>
    createDbBranch: (connectionId: string, branchName: string) => Promise<{ branchName: string; branchPath: string }>
    listDbBranches: (connectionId: string) => Promise<{ name: string; path: string; sizeBytes: number; mtimeMs: number }[]>
  }
  v6: {
    xinchuangTranspile: (sql: string, sourceDialect: string, targetDialect: string) => Promise<{ targetSql: string; typeMappings: { source: string; target: string; risk: string; note: string }[]; sequenceAlignSql: string; rollbackSql: string; charsetAdvice: string }>
    xinchuangScan: (sql: string, sourceDialect: string, targetDialect: string) => Promise<{ compatibilityScore: number; estimatedMinutes: number; issues: { line: number; severity: string; token: string; suggestion: string }[] }>
    xinchuangSmCrypto: (algorithm: 'SM3' | 'SM4', action: 'encrypt' | 'decrypt' | 'hash', text: string, secretKey?: string) => Promise<{ output: string; gmsslSnippet: string }>
    agentExplore: (question: string, initialSql: string, schemaHint: string, maxTurns?: number) => Promise<{ finalSql: string; turns: { turn: number; thought: string; sql: string; status: string }[]; readabilityScore: number; semanticCommentDdl: string[]; nlAlertSql: string }>
    agentAttribution: (baselineRows: Record<string, number | string>[], currentRows: Record<string, number | string>[], dimensionCols: string[], metricCol: string) => Promise<{ totalBaseline: number; totalCurrent: number; totalDelta: number; factors: { dimension: string; value: string; baseline: number; current: number; delta: number; contributionPct: number }[] }>
    agentReport: (title: string, format: 'markdown' | 'html' | 'slides', summary: string, metrics: { label: string; value: string; delta?: string }[], sqlSnippets: string[]) => Promise<{ content: string; insights: string[]; followUpQuestions: string[] }>
    chaosRun: (scenario: 'load_ramp' | 'deadlock_abba' | 'repl_lag' | 'index_invalidation' | 'long_tx' | 'golden_5min', params: { concurrency?: number; targetTable?: string; rowCount?: number }) => Promise<{ summary: string; metrics: Record<string, string | number>; scriptSql: string; steps: string[] }>
    chaosPostmortem: (incidentTitle: string, severity: 'SEV-1' | 'SEV-2' | 'SEV-3', timeline: string[], slowSqls: string[]) => Promise<string>
    lowcodeSpec: (tableName: string, columns: { name: string; dataType: string; nullable?: boolean; isPrimaryKey?: boolean; fkRef?: string }[]) => Promise<{ tableName: string; fields: { name: string; label: string; widget: string; required: boolean; validationRegex?: string; fkRef?: string }[]; approvalStates: string[]; opsViewJson: string }>
    lowcodeActionSql: (tableName: string, pkCol: string, action: 'insert' | 'update' | 'batch_status' | 'approve' | 'reject', ids: (string | number)[], payload: Record<string, string | number | boolean | null>) => Promise<string>
    lineageParse: (sqlScripts: string) => Promise<{ edges: { sourceTable: string; sourceColumn: string; targetTable: string; targetColumn: string; transform: string }[]; tables: string[]; mermaid: string; namingIssues: string[]; redundantPairs: { tableA: string; tableB: string; jaccard: number }[] }>
    contractValidate: (contractYaml: string, actualColumns: { name: string; dataType: string; nullable: boolean }[]) => Promise<{ valid: boolean; breakingChanges: string[]; warnings: string[]; checkedFields: number }>
    synthGenerate: (template: 'ecommerce' | 'fintech' | 'iot' | 'adversarial', rowCount?: number, maskSecret?: string) => Promise<{ rows: Record<string, string | number | boolean | null>[]; ddlSql: string; insertSql: string }>
    synthKsEval: (sourceValues: number[], synthValues: number[]) => Promise<{ ksStatistic: number; fidelityScore: number; verdict: string }>
    proxyStart: (listenPort: number, targetHost: string, targetPort: number, protocol: 'mysql' | 'postgres' | 'redis') => Promise<{ running: boolean; listenPort: number; target: string }>
    proxyStop: () => Promise<{ running: boolean }>
    proxyStatus: () => Promise<{ running: boolean; config: { listenPort: number; targetHost: string; targetPort: number; protocol: string } | null; capturedCount: number; recent: { id: string; ts: number; client: string; protocol: string; sql: string; fingerprint: string; bytes: number; durationMs: number }[] }>
    proxyAnalyze: (packets: { sql: string; durationMs: number }[], speedMultiplier?: number) => Promise<{ pareto: { fingerprint: string; count: number; totalMs: number; avgMs: number; isNPlusOne: boolean }[]; nPlusOneAlerts: string[]; dhcapJson: string; shadowReplaySummary: { speedMultiplier: number; oldP95Ms: number; newP95Ms: number; speedupPct: number } }>
    offlineMerge: (pkCol: string, baseRows: Record<string, unknown>[], localRows: Record<string, unknown>[], remoteRows: Record<string, unknown>[]) => Promise<{ merged: Record<string, unknown>[]; conflicts: { pk: string; field: string; base: unknown; local: unknown; remote: unknown }[]; deltaPatch: { op: string; pk: string; fields?: Record<string, unknown> }[]; rollbackSql: string[] }>
    crdtSim: (crdtType: 'lww_register' | 'pn_counter' | 'or_set', replicaA: Record<string, unknown>, replicaB: Record<string, unknown>) => Promise<{ converged: unknown; explanation: string }>
    gisTransform: (points: { lng: number; lat: number }[], fromCrs: 'WGS84' | 'GCJ02' | 'BD09', toCrs: 'WGS84' | 'GCJ02' | 'BD09' | 'EPSG3857') => Promise<{ lng: number; lat: number; geohash: string; wkt: string }[]>
    gisGeofenceSql: (dialect: 'postgis' | 'mysql' | 'spatialite', tableName: string, geomCol: string, fenceType: 'circle' | 'polygon', points: { lng: number; lat: number }[], radiusMeters?: number) => Promise<{ querySql: string; indexDdl: string; makeValidSql: string }>
    gisTrajectory: (points: { lng: number; lat: number; ts?: number }[]) => Promise<{ totalDistanceKm: number; avgSpeedKmh: number; driftIndices: number[]; stayPoints: { lng: number; lat: number; count: number }[]; geohashHeat: { hash: string; count: number }[] }>
    workflowRun: (nodes: { id: string; type: 'trigger' | 'sql' | 'transform' | 'condition' | 'webhook'; label: string; config?: Record<string, string> }[], edges: { from: string; to: string }[]) => Promise<{ ok: boolean; executionOrder: string[]; logs: { nodeId: string; label: string; status: string; output: string; durationMs: number }[]; webhookPayload?: string }>
    ecosystemBuild: (kind: 'plugin_scaffold' | 'cli_ci' | 'team_bundle' | 'e2e_sync' | 'deep_link' | 'event_hook', options: { name?: string; secret?: string; connectionId?: string; table?: string }) => Promise<{ title: string; content: string; metadata: Record<string, string> }>
  }
  coreObjects: {
    getDefinition: (connectionId: string, database: string, objType: DbObjectType, objName: string, schema?: string) => Promise<{ ddl: string; parameters: { name: string; dataType: string; mode: 'IN' | 'OUT' | 'INOUT' }[]; returnType?: string; metadata?: Record<string, string> }>
    runRoutine: (connectionId: string, database: string, objType: 'function' | 'procedure', objName: string, args: SqlValue[], schema?: string) => Promise<QueryResult>
    manageObject: (connectionId: string, database: string, action: 'drop' | 'refresh_mview' | 'enable_event' | 'disable_event' | 'alter_sequence', objType: DbObjectType, objName: string, options?: { schema?: string; restartValue?: number }) => Promise<{ sql: string; message: string }>
    manageDatabase: (connectionId: string, action: 'create_db' | 'drop_db' | 'create_schema' | 'drop_schema', name: string, options?: { database?: string; charset?: string; collation?: string; owner?: string }) => Promise<{ sql: string; message: string }>
    listUsers: (connectionId: string) => Promise<{ name: string; host?: string; isSuperuser?: boolean; locked?: boolean; plugin?: string; grants?: string[] }[]>
    executeDcl: (connectionId: string, sql: string) => Promise<{ sql: string; message: string }>
  }
  canvas: {
    list: () => Promise<CanvasProject[]>
    save: (project: CanvasProject) => Promise<CanvasProject>
    delete: (id: string) => Promise<void>
    exportHtml: (project: CanvasProject) => Promise<{ filePath: string; sizeBytes: number } | null>
    exportPdf: (project: CanvasProject) => Promise<{ filePath: string; sizeBytes: number } | null>
    exportFile: (project: CanvasProject) => Promise<{ filePath: string } | null>
    importFile: () => Promise<CanvasProject | null>
    aiGenerate: (prompt: string, dataset: CanvasDataset, themeId: CanvasThemeId) => Promise<CanvasProject>
    aiBeautify: (project: CanvasProject) => Promise<{ project: CanvasProject; executiveSummary: string }>
    lanShare: (project: CanvasProject) => Promise<{ url: string; lanUrl: string; token: string }>
  }
  onConnectionStatus: (callback: (status: ConnectionStatusInfo) => void) => () => void
  onScriptProgress?: (callback: (ev: ScriptProgressEvent) => void) => () => void
}
