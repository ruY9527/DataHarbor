import { contextBridge, ipcRenderer } from 'electron'
import { IPC_CHANNELS } from '@shared/ipc-channels'
import type {
  AiAssistRequest,
  AiConfigInput,
  AppSettings,
  AuditLogEntry,
  BackupRequest,
  BenchmarkRequest,
  BusinessMetricTerm,
  CellMutation,
  CodeGenLanguage,
  CommitMutationsRequest,
  ConnectionInput,
  ConnectionStatusInfo,
  DashboardConfig,
  DataHarborApi,
  DataQualityRule,
  DataSyncRequest,
  DbType,
  ExportFormat,
  ExportRequest,
  FavoriteObject,
  FederatedJoinRequest,
  ImportConflictStrategy,
  ImportRequest,
  MockDataRequest,
  PageRequest,
  QueryParamPreset,
  QueryRequest,
  SavedSnippet,
  ScheduledJob,
  SchemaDiffRequest,
  ScriptProgressEvent,
  ScriptRunRequest,
  SqlNotebook,
  SqlRunbook,
  SqlUnitTestCase,
  SqlValue,
  TabRecord,
  TableDesignerChange,
  TableRef,
  WorkspaceSnapshot
} from '@shared/types'

const api: DataHarborApi = {
  connections: {
    listGroups: () => ipcRenderer.invoke(IPC_CHANNELS.CONN_LIST_GROUPS),
    saveGroup: (name: string, id?: string) => ipcRenderer.invoke(IPC_CHANNELS.CONN_SAVE_GROUP, name, id),
    deleteGroup: (id: string) => ipcRenderer.invoke(IPC_CHANNELS.CONN_DELETE_GROUP, id),
    list: () => ipcRenderer.invoke(IPC_CHANNELS.CONN_LIST),
    save: (input: ConnectionInput) => ipcRenderer.invoke(IPC_CHANNELS.CONN_SAVE, input),
    delete: (id: string) => ipcRenderer.invoke(IPC_CHANNELS.CONN_DELETE, id),
    test: (input: ConnectionInput) => ipcRenderer.invoke(IPC_CHANNELS.CONN_TEST, input),
    connect: (id: string) => ipcRenderer.invoke(IPC_CHANNELS.CONN_CONNECT, id),
    disconnect: (id: string) => ipcRenderer.invoke(IPC_CHANNELS.CONN_DISCONNECT, id),
    capabilities: (id: string) => ipcRenderer.invoke(IPC_CHANNELS.CONN_CAPABILITIES, id),
    statuses: () => ipcRenderer.invoke(IPC_CHANNELS.CONN_STATUSES),
    exportRedacted: () => ipcRenderer.invoke(IPC_CHANNELS.CONN_EXPORT_REDACTED),
    pickSqliteFile: () => ipcRenderer.invoke(IPC_CHANNELS.CONN_PICK_SQLITE_FILE),
    parseUri: (uri: string) => ipcRenderer.invoke(IPC_CHANNELS.CONN_PARSE_URI, uri),
    inspectSsl: (host: string, port: number) => ipcRenderer.invoke(IPC_CHANNELS.CONN_INSPECT_SSL, host, port),
    discoverSshConfig: () => ipcRenderer.invoke(IPC_CHANNELS.CONN_DISCOVER_SSH_CONFIG),
    exportEncryptedBundle: (passphrase: string) =>
      ipcRenderer.invoke(IPC_CHANNELS.CONN_EXPORT_ENCRYPTED_BUNDLE, passphrase),
    importEncryptedBundle: (passphrase: string, strategy?: ImportConflictStrategy) =>
      ipcRenderer.invoke(IPC_CHANNELS.CONN_IMPORT_ENCRYPTED_BUNDLE, passphrase, strategy)
  },
  security: {
    checkDangerousSql: (connectionId: string, sql: string) =>
      ipcRenderer.invoke(IPC_CHANNELS.SEC_CHECK_DANGEROUS_SQL, connectionId, sql),
    lockStatus: () => ipcRenderer.invoke(IPC_CHANNELS.SEC_LOCK_STATUS),
    setMasterPassword: (password: string | null) =>
      ipcRenderer.invoke(IPC_CHANNELS.SEC_SET_MASTER_PASSWORD, password),
    verifyMasterPassword: (password: string) =>
      ipcRenderer.invoke(IPC_CHANNELS.SEC_VERIFY_MASTER_PASSWORD, password),
    listAuditLogs: (search?: string, limit?: number) =>
      ipcRenderer.invoke(IPC_CHANNELS.SEC_AUDIT_LIST, search, limit),
    recordAudit: (entry: Omit<AuditLogEntry, 'id' | 'createdAt'>) =>
      ipcRenderer.invoke(IPC_CHANNELS.SEC_AUDIT_RECORD, entry),
    exportAuditLogs: () => ipcRenderer.invoke(IPC_CHANNELS.SEC_AUDIT_EXPORT)
  },
  metadata: {
    listDatabases: (connectionId: string, refresh?: boolean) =>
      ipcRenderer.invoke(IPC_CHANNELS.META_LIST_DATABASES, connectionId, refresh),
    listObjects: (connectionId: string, database: string, schema?: string, refresh?: boolean) =>
      ipcRenderer.invoke(IPC_CHANNELS.META_LIST_OBJECTS, connectionId, database, schema, refresh),
    listExtendedObjects: (connectionId: string, database: string, schema?: string) =>
      ipcRenderer.invoke(IPC_CHANNELS.META_LIST_EXTENDED_OBJECTS, connectionId, database, schema),
    describeTable: (connectionId: string, target: TableRef, refresh?: boolean) =>
      ipcRenderer.invoke(IPC_CHANNELS.META_DESCRIBE_TABLE, connectionId, target, refresh),
    getTableDdl: (connectionId: string, target: TableRef) =>
      ipcRenderer.invoke(IPC_CHANNELS.META_GET_TABLE_DDL, connectionId, target),
    autocomplete: (connectionId: string, database: string, schema?: string) =>
      ipcRenderer.invoke(IPC_CHANNELS.META_AUTOCOMPLETE, connectionId, database, schema),
    invalidate: (connectionId: string) => ipcRenderer.invoke(IPC_CHANNELS.META_INVALIDATE, connectionId),
    invalidateTable: (connectionId: string, target: TableRef) =>
      ipcRenderer.invoke(IPC_CHANNELS.META_INVALIDATE_TABLE, connectionId, target),
    globalSearch: (query: string) => ipcRenderer.invoke(IPC_CHANNELS.META_GLOBAL_SEARCH, query),
    listFavorites: () => ipcRenderer.invoke(IPC_CHANNELS.META_FAVORITES_LIST),
    toggleFavorite: (fav: Omit<FavoriteObject, 'id' | 'createdAt'>) =>
      ipcRenderer.invoke(IPC_CHANNELS.META_FAVORITES_TOGGLE, fav),
    storageStats: (connectionId: string, database: string) =>
      ipcRenderer.invoke(IPC_CHANNELS.META_STORAGE_STATS, connectionId, database),
    generateCode: (connectionId: string, target: TableRef, lang: CodeGenLanguage) =>
      ipcRenderer.invoke(IPC_CHANNELS.META_GENERATE_CODE, connectionId, target, lang),
    dependencies: (connectionId: string, target: TableRef) =>
      ipcRenderer.invoke(IPC_CHANNELS.META_DEPENDENCIES, connectionId, target),
    sqliteAdmin: (connectionId: string, action) =>
      ipcRenderer.invoke(IPC_CHANNELS.META_SQLITE_ADMIN, connectionId, action),
    callRoutine: (connectionId: string, database: string, routineName: string, args: SqlValue[]) =>
      ipcRenderer.invoke(IPC_CHANNELS.META_CALL_ROUTINE, connectionId, database, routineName, args)
  },
  query: {
    execute: (connectionId: string, req: QueryRequest) =>
      ipcRenderer.invoke(IPC_CHANNELS.QUERY_EXECUTE, connectionId, req),
    executeMulti: (connectionId: string, req: QueryRequest) =>
      ipcRenderer.invoke(IPC_CHANNELS.QUERY_EXECUTE_MULTI, connectionId, req),
    cancel: (connectionId: string, queryId: string) =>
      ipcRenderer.invoke(IPC_CHANNELS.QUERY_CANCEL, connectionId, queryId),
    fetchPage: (connectionId: string, req: PageRequest) =>
      ipcRenderer.invoke(IPC_CHANNELS.QUERY_FETCH_PAGE, connectionId, req),
    explain: (connectionId: string, sql: string, database?: string, schema?: string) =>
      ipcRenderer.invoke(IPC_CHANNELS.QUERY_EXPLAIN, connectionId, sql, database, schema),
    previewMutations: (connectionId: string, target: TableRef, mutations: CellMutation[]) =>
      ipcRenderer.invoke(IPC_CHANNELS.QUERY_PREVIEW_MUTATIONS, connectionId, target, mutations),
    commitMutations: (req: CommitMutationsRequest) =>
      ipcRenderer.invoke(IPC_CHANNELS.QUERY_COMMIT_MUTATIONS, req),
    previewTableDdl: (connectionId: string, change: TableDesignerChange) =>
      ipcRenderer.invoke(IPC_CHANNELS.QUERY_PREVIEW_TABLE_DDL, connectionId, change),
    applyTableDdl: (connectionId: string, change: TableDesignerChange) =>
      ipcRenderer.invoke(IPC_CHANNELS.QUERY_APPLY_TABLE_DDL, connectionId, change),
    convertDialect: (sql: string, from: DbType, to: DbType) =>
      ipcRenderer.invoke(IPC_CHANNELS.QUERY_CONVERT_DIALECT, sql, from, to),
    lint: (sql: string, dialect: DbType) => ipcRenderer.invoke(IPC_CHANNELS.QUERY_LINT, sql, dialect),
    txAction: (connectionId: string, action, savepointName?: string) =>
      ipcRenderer.invoke(IPC_CHANNELS.QUERY_TX_ACTION, connectionId, action, savepointName),
    txState: (connectionId: string) => ipcRenderer.invoke(IPC_CHANNELS.QUERY_TX_STATE, connectionId),
    fkPreview: (connectionId: string, target: TableRef, column: string, value: SqlValue) =>
      ipcRenderer.invoke(IPC_CHANNELS.QUERY_FK_PREVIEW, connectionId, target, column, value)
  },
  files: {
    openSql: () => ipcRenderer.invoke(IPC_CHANNELS.FILE_OPEN_SQL),
    saveSql: (content: string, filePath?: string) =>
      ipcRenderer.invoke(IPC_CHANNELS.FILE_SAVE_SQL, content, filePath),
    saveText: (content: string, defaultName: string, ext?: string) =>
      ipcRenderer.invoke(IPC_CHANNELS.FILE_SAVE_TEXT, content, defaultName, ext),
    mountFolder: () => ipcRenderer.invoke(IPC_CHANNELS.FILE_MOUNT_FOLDER),
    listSqlFolder: (dirPath: string) => ipcRenderer.invoke(IPC_CHANNELS.FILE_LIST_SQL_FOLDER, dirPath),
    listSnapshots: (tabId: string) => ipcRenderer.invoke(IPC_CHANNELS.SNAPSHOT_LIST, tabId),
    saveSnapshot: (tabId: string, title: string, sqlContent: string) =>
      ipcRenderer.invoke(IPC_CHANNELS.SNAPSHOT_SAVE, tabId, title, sqlContent)
  },
  export: {
    pickSavePath: (defaultName: string, format: ExportFormat) =>
      ipcRenderer.invoke(IPC_CHANNELS.EXPORT_PICK_SAVE_PATH, defaultName, format),
    run: (req: ExportRequest) => ipcRenderer.invoke(IPC_CHANNELS.EXPORT_RUN, req),
    pickImportFile: () => ipcRenderer.invoke(IPC_CHANNELS.IMPORT_PICK_FILE),
    previewImport: (filePath: string) => ipcRenderer.invoke(IPC_CHANNELS.IMPORT_PREVIEW, filePath),
    runImport: (req: ImportRequest) => ipcRenderer.invoke(IPC_CHANNELS.IMPORT_RUN, req),
    runScriptStream: (req: ScriptRunRequest) => ipcRenderer.invoke(IPC_CHANNELS.SCRIPT_RUN_STREAM, req),
    runBackup: (req: BackupRequest) => ipcRenderer.invoke(IPC_CHANNELS.BACKUP_RUN, req),
    runRestore: (connectionId: string, database: string, filePath: string) =>
      ipcRenderer.invoke(IPC_CHANNELS.RESTORE_RUN, connectionId, database, filePath),
    runDataSync: (req: DataSyncRequest) => ipcRenderer.invoke(IPC_CHANNELS.SYNC_DATA_RUN, req),
    runMockData: (req: MockDataRequest) => ipcRenderer.invoke(IPC_CHANNELS.MOCK_DATA_RUN, req),
    generateMigration: (req: SchemaDiffRequest, name: string, style: 'flyway' | 'prisma' | 'goose') =>
      ipcRenderer.invoke(IPC_CHANNELS.MIGRATION_GENERATE, req, name, style),
    listScheduledJobs: () => ipcRenderer.invoke(IPC_CHANNELS.SCHEDULER_LIST),
    saveScheduledJob: (job: Omit<ScheduledJob, 'id' | 'createdAt'> & { id?: string }) =>
      ipcRenderer.invoke(IPC_CHANNELS.SCHEDULER_SAVE, job),
    deleteScheduledJob: (id: string) => ipcRenderer.invoke(IPC_CHANNELS.SCHEDULER_DELETE, id),
    runScheduledJobNow: (id: string) => ipcRenderer.invoke(IPC_CHANNELS.SCHEDULER_RUN_NOW, id)
  },
  analytics: {
    listDashboards: () => ipcRenderer.invoke(IPC_CHANNELS.DASHBOARD_LIST),
    saveDashboard: (dash: Omit<DashboardConfig, 'id' | 'updatedAt'> & { id?: string }) =>
      ipcRenderer.invoke(IPC_CHANNELS.DASHBOARD_SAVE, dash),
    deleteDashboard: (id: string) => ipcRenderer.invoke(IPC_CHANNELS.DASHBOARD_DELETE, id),
    generateDocs: (connectionId: string, database: string, format: 'markdown' | 'html', schema?: string) =>
      ipcRenderer.invoke(IPC_CHANNELS.DOCS_GENERATE, connectionId, database, format, schema),
    profileTable: (connectionId: string, target: TableRef) =>
      ipcRenderer.invoke(IPC_CHANNELS.PROFILE_TABLE, connectionId, target)
  },
  ops: {
    listSessions: (connectionId: string) => ipcRenderer.invoke(IPC_CHANNELS.OPS_SESSIONS, connectionId),
    killSession: (connectionId: string, sessionId: string) =>
      ipcRenderer.invoke(IPC_CHANNELS.OPS_KILL_SESSION, connectionId, sessionId),
    metrics: (connectionId: string) => ipcRenderer.invoke(IPC_CHANNELS.OPS_METRICS, connectionId),
    slowQueries: (connectionId: string) => ipcRenderer.invoke(IPC_CHANNELS.OPS_SLOW_QUERIES, connectionId),
    locks: (connectionId: string) => ipcRenderer.invoke(IPC_CHANNELS.OPS_LOCKS, connectionId),
    indexHealth: (connectionId: string, database: string, schema?: string) =>
      ipcRenderer.invoke(IPC_CHANNELS.OPS_INDEX_HEALTH, connectionId, database, schema),
    tableBloat: (connectionId: string, database: string) =>
      ipcRenderer.invoke(IPC_CHANNELS.OPS_TABLE_BLOAT, connectionId, database),
    optimizeTable: (connectionId: string, target: TableRef) =>
      ipcRenderer.invoke(IPC_CHANNELS.OPS_OPTIMIZE_TABLE, connectionId, target),
    serverVars: (connectionId: string) => ipcRenderer.invoke(IPC_CHANNELS.OPS_SERVER_VARS, connectionId),
    serverVarsDiff: (sourceId: string, targetId: string) =>
      ipcRenderer.invoke(IPC_CHANNELS.OPS_SERVER_VARS_DIFF, sourceId, targetId),
    usersPrivileges: (connectionId: string) =>
      ipcRenderer.invoke(IPC_CHANNELS.OPS_USERS_PRIVILEGES, connectionId),
    replication: (connectionId: string) => ipcRenderer.invoke(IPC_CHANNELS.OPS_REPLICATION, connectionId),
    benchmark: (req: BenchmarkRequest) => ipcRenderer.invoke(IPC_CHANNELS.OPS_BENCHMARK, req)
  },
  tabs: {
    list: () => ipcRenderer.invoke(IPC_CHANNELS.TABS_LIST),
    saveAll: (tabs: TabRecord[]) => ipcRenderer.invoke(IPC_CHANNELS.TABS_SAVE_ALL, tabs)
  },
  history: {
    list: (search?: string, limit?: number) =>
      ipcRenderer.invoke(IPC_CHANNELS.HISTORY_LIST, search, limit),
    clear: () => ipcRenderer.invoke(IPC_CHANNELS.HISTORY_CLEAR)
  },
  snippets: {
    list: () => ipcRenderer.invoke(IPC_CHANNELS.SNIPPETS_LIST),
    save: (snippet: Omit<SavedSnippet, 'id' | 'updatedAt'> & { id?: string }) =>
      ipcRenderer.invoke(IPC_CHANNELS.SNIPPETS_SAVE, snippet),
    delete: (id: string) => ipcRenderer.invoke(IPC_CHANNELS.SNIPPETS_DELETE, id)
  },
  tools: {
    schemaDiff: (req: SchemaDiffRequest) => ipcRenderer.invoke(IPC_CHANNELS.TOOLS_SCHEMA_DIFF, req),
    erGraph: (connectionId: string, database: string, schema?: string) =>
      ipcRenderer.invoke(IPC_CHANNELS.TOOLS_ER_GRAPH, connectionId, database, schema),
    aiGetConfig: () => ipcRenderer.invoke(IPC_CHANNELS.TOOLS_AI_GET_CONFIG),
    aiSaveConfig: (input: AiConfigInput) =>
      ipcRenderer.invoke(IPC_CHANNELS.TOOLS_AI_SAVE_CONFIG, input),
    aiAssist: (req: AiAssistRequest) => ipcRenderer.invoke(IPC_CHANNELS.TOOLS_AI_ASSIST, req),
    aiTestConnection: () => ipcRenderer.invoke(IPC_CHANNELS.TOOLS_AI_TEST),
    aiSchemaRag: (connectionId: string, database: string, question: string, schema?: string) =>
      ipcRenderer.invoke(IPC_CHANNELS.TOOLS_AI_SCHEMA_RAG, connectionId, database, question, schema),
    httpServerStatus: () => ipcRenderer.invoke(IPC_CHANNELS.TOOLS_HTTP_STATUS),
    httpServerToggle: (enable: boolean, port?: number) =>
      ipcRenderer.invoke(IPC_CHANNELS.TOOLS_HTTP_TOGGLE, enable, port)
  },
  ecosystem: {
    listWorkspaces: () => ipcRenderer.invoke(IPC_CHANNELS.WORKSPACES_LIST),
    saveWorkspace: (ws: Omit<WorkspaceSnapshot, 'id' | 'updatedAt'> & { id?: string }) =>
      ipcRenderer.invoke(IPC_CHANNELS.WORKSPACES_SAVE, ws),
    deleteWorkspace: (id: string) => ipcRenderer.invoke(IPC_CHANNELS.WORKSPACES_DELETE, id),
    gitStatus: (dirPath: string) => ipcRenderer.invoke(IPC_CHANNELS.GIT_STATUS, dirPath),
    gitAction: (dirPath: string, action, message?: string) =>
      ipcRenderer.invoke(IPC_CHANNELS.GIT_ACTION, dirPath, action, message),
    listPlugins: () => ipcRenderer.invoke(IPC_CHANNELS.PLUGINS_LIST),
    togglePlugin: (id: string, enabled: boolean) =>
      ipcRenderer.invoke(IPC_CHANNELS.PLUGINS_TOGGLE, id, enabled),
    scanPlugins: () => ipcRenderer.invoke(IPC_CHANNELS.PLUGINS_SCAN),
    exportDiagnosticBundle: () => ipcRenderer.invoke(IPC_CHANNELS.DIAG_EXPORT_BUNDLE),
    checkUpdate: () => ipcRenderer.invoke(IPC_CHANNELS.APP_CHECK_UPDATE)
  },
  settings: {
    get: () => ipcRenderer.invoke(IPC_CHANNELS.SETTINGS_GET),
    save: (partial: Partial<AppSettings>) => ipcRenderer.invoke(IPC_CHANNELS.SETTINGS_SAVE, partial)
  },
  v3: {
    redisNamespaceTree: (connectionId: string, database: string, delimiter?: string) =>
      ipcRenderer.invoke(IPC_CHANNELS.V3_REDIS_TREE, connectionId, database, delimiter),
    tempWriteWindow: (connectionId: string, minutes: number) =>
      ipcRenderer.invoke(IPC_CHANNELS.V3_TEMP_WRITE_WINDOW, connectionId, minutes),
    verifyAuditChain: () => ipcRenderer.invoke(IPC_CHANNELS.V3_VERIFY_AUDIT_CHAIN),
    listParamPresets: () => ipcRenderer.invoke(IPC_CHANNELS.V3_PARAM_PRESETS_LIST),
    saveParamPreset: (preset: Omit<QueryParamPreset, 'id' | 'updatedAt'> & { id?: string }) =>
      ipcRenderer.invoke(IPC_CHANNELS.V3_PARAM_PRESETS_SAVE, preset),
    generateVarAlignSql: (sourceId: string, targetId: string) =>
      ipcRenderer.invoke(IPC_CHANNELS.V3_SERVER_VARS_ALIGN_SQL, sourceId, targetId),
    diffExplain: (leftText: string, rightText: string) =>
      ipcRenderer.invoke(IPC_CHANNELS.V3_EXPLAIN_DIFF, leftText, rightText),
    exportHtmlSnapshot: (title: string, columns: string[], rows: Record<string, SqlValue>[]) =>
      ipcRenderer.invoke(IPC_CHANNELS.V3_HTML_SNAPSHOT, title, columns, rows)
  },
  governance: {
    listDqRules: () => ipcRenderer.invoke(IPC_CHANNELS.GOV_DQ_LIST),
    saveDqRule: (rule: Omit<DataQualityRule, 'id'> & { id?: string }) =>
      ipcRenderer.invoke(IPC_CHANNELS.GOV_DQ_SAVE, rule),
    deleteDqRule: (id: string) => ipcRenderer.invoke(IPC_CHANNELS.GOV_DQ_DELETE, id),
    runDqChecks: (connectionId: string) => ipcRenderer.invoke(IPC_CHANNELS.GOV_DQ_RUN, connectionId),
    scanPii: (connectionId: string, database: string, schema?: string) =>
      ipcRenderer.invoke(IPC_CHANNELS.GOV_PII_SCAN, connectionId, database, schema),
    runMaskingDump: (connectionId: string, database: string, filePath: string) =>
      ipcRenderer.invoke(IPC_CHANNELS.GOV_MASKING_DUMP, connectionId, database, filePath),
    columnLineage: (connectionId: string, database: string, schema?: string) =>
      ipcRenderer.invoke(IPC_CHANNELS.GOV_LINEAGE, connectionId, database, schema),
    listGlossary: () => ipcRenderer.invoke(IPC_CHANNELS.GOV_GLOSSARY_LIST),
    saveGlossary: (term: Omit<BusinessMetricTerm, 'id' | 'updatedAt'> & { id?: string }) =>
      ipcRenderer.invoke(IPC_CHANNELS.GOV_GLOSSARY_SAVE, term),
    coldArchiveSuggestions: (connectionId: string, database: string) =>
      ipcRenderer.invoke(IPC_CHANNELS.GOV_COLD_ARCHIVE, connectionId, database),
    sendApprovalWebhook: (webhookUrl: string, title: string, sql: string) =>
      ipcRenderer.invoke(IPC_CHANNELS.GOV_SEND_APPROVAL, webhookUrl, title, sql),
    lintSchemaDesign: (connectionId: string, database: string, schema?: string) =>
      ipcRenderer.invoke(IPC_CHANNELS.GOV_SCHEMA_LINT, connectionId, database, schema),
    auditSqlSecurity: (sql: string) => ipcRenderer.invoke(IPC_CHANNELS.GOV_SQL_SECURITY_AUDIT, sql),
    generateGdprPlan: (connectionId: string, database: string, identifierColumn: string, identifierValue: string) =>
      ipcRenderer.invoke(IPC_CHANNELS.GOV_GDPR_PLAN, connectionId, database, identifierColumn, identifierValue)
  },
  cloud: {
    discoverDocker: () => ipcRenderer.invoke(IPC_CHANNELS.CLOUD_DOCKER_DISCOVER),
    controlDocker: (containerId: string, action: 'start' | 'stop') =>
      ipcRenderer.invoke(IPC_CHANNELS.CLOUD_DOCKER_CONTROL, containerId, action),
    listK8sServices: (namespace?: string) =>
      ipcRenderer.invoke(IPC_CHANNELS.CLOUD_K8S_SERVICES, namespace),
    inspectOrmMigrations: (connectionId: string, database: string) =>
      ipcRenderer.invoke(IPC_CHANNELS.CLOUD_ORM_MIGRATIONS, connectionId, database),
    createShadowDb: (connectionId: string, database: string) =>
      ipcRenderer.invoke(IPC_CHANNELS.CLOUD_SHADOW_DB, connectionId, database),
    mockApiStatus: () => ipcRenderer.invoke(IPC_CHANNELS.CLOUD_MOCK_API_STATUS),
    toggleMockApi: (enable: boolean, connectionId?: string, target?: TableRef, port?: number) =>
      ipcRenderer.invoke(IPC_CHANNELS.CLOUD_MOCK_API_TOGGLE, enable, connectionId, target, port),
    scanEnvFolder: (dirPath?: string) => ipcRenderer.invoke(IPC_CHANNELS.CLOUD_SCAN_ENV, dirPath),
    dragQueryFile: (filePath: string) => ipcRenderer.invoke(IPC_CHANNELS.CLOUD_DRAG_QUERY_FILE, filePath),
    runFederatedJoin: (req: FederatedJoinRequest) =>
      ipcRenderer.invoke(IPC_CHANNELS.CLOUD_FEDERATED_JOIN, req)
  },
  collab: {
    listNotebooks: () => ipcRenderer.invoke(IPC_CHANNELS.COLLAB_NOTEBOOK_LIST),
    saveNotebook: (nb: Omit<SqlNotebook, 'id' | 'updatedAt'> & { id?: string }) =>
      ipcRenderer.invoke(IPC_CHANNELS.COLLAB_NOTEBOOK_SAVE, nb),
    deleteNotebook: (id: string) => ipcRenderer.invoke(IPC_CHANNELS.COLLAB_NOTEBOOK_DELETE, id),
    listRunbooks: () => ipcRenderer.invoke(IPC_CHANNELS.COLLAB_RUNBOOK_LIST),
    saveRunbook: (rb: Omit<SqlRunbook, 'id' | 'updatedAt'> & { id?: string }) =>
      ipcRenderer.invoke(IPC_CHANNELS.COLLAB_RUNBOOK_SAVE, rb)
  },
  native: {
    detachWindow: (tabTitle: string) => ipcRenderer.invoke(IPC_CHANNELS.NATIVE_DETACH_WINDOW, tabTitle),
    appPerf: () => ipcRenderer.invoke(IPC_CHANNELS.NATIVE_APP_PERF),
    mcpStatus: () => ipcRenderer.invoke(IPC_CHANNELS.NATIVE_MCP_STATUS),
    toggleMcp: (enable: boolean, port?: number) =>
      ipcRenderer.invoke(IPC_CHANNELS.NATIVE_MCP_TOGGLE, enable, port),
    onSystemLock: (callback: () => void) => {
      const listener = (): void => callback()
      ipcRenderer.on(IPC_CHANNELS.NATIVE_SYSTEM_LOCK_EVENT, listener)
      return () => ipcRenderer.removeListener(IPC_CHANNELS.NATIVE_SYSTEM_LOCK_EVENT, listener)
    }
  },
  pro: {
    cloneTable: (connectionId: string, source: TableRef, newTableName: string, copyData: boolean) =>
      ipcRenderer.invoke(IPC_CHANNELS.PRO_CLONE_TABLE, connectionId, source, newTableName, copyData),
    truncateTable: (connectionId: string, target: TableRef, resetAutoInc: boolean) =>
      ipcRenderer.invoke(IPC_CHANNELS.PRO_TRUNCATE_TABLE, connectionId, target, resetAutoInc),
    randomSample: (connectionId: string, target: TableRef, sampleSize: number) =>
      ipcRenderer.invoke(IPC_CHANNELS.PRO_RANDOM_SAMPLE, connectionId, target, sampleSize),
    dataDiff: (sourceConnId: string, sourceRef: TableRef, targetConnId: string, targetRef: TableRef, pkColumn: string) =>
      ipcRenderer.invoke(IPC_CHANNELS.PRO_DATA_DIFF, sourceConnId, sourceRef, targetConnId, targetRef, pkColumn),
    findDuplicates: (connectionId: string, target: TableRef, keyColumns: string[], pkColumn: string) =>
      ipcRenderer.invoke(IPC_CHANNELS.PRO_FIND_DUPLICATES, connectionId, target, keyColumns, pkColumn),
    findOrphans: (connectionId: string, childTarget: TableRef, childFkCol: string, parentTable: string, parentPkCol: string) =>
      ipcRenderer.invoke(IPC_CHANNELS.PRO_FIND_ORPHANS, connectionId, childTarget, childFkCol, parentTable, parentPkCol),
    cleanWhitespaceSql: (connectionId: string, target: TableRef, column: string) =>
      ipcRenderer.invoke(IPC_CHANNELS.PRO_CLEAN_WHITESPACE_SQL, connectionId, target, column),
    reconcileTables: (connectionId: string, database: string, leftTable: string, rightTable: string, joinKey: string, leftAmountCol: string, rightAmountCol: string) =>
      ipcRenderer.invoke(IPC_CHANNELS.PRO_RECONCILE_TABLES, connectionId, database, leftTable, rightTable, joinKey, leftAmountCol, rightAmountCol),
    binColumn: (connectionId: string, target: TableRef, column: string, bins: number) =>
      ipcRenderer.invoke(IPC_CHANNELS.PRO_BIN_COLUMN, connectionId, target, column, bins),
    clipboardCreateTable: (connectionId: string, database: string, tableName: string, rawText: string) =>
      ipcRenderer.invoke(IPC_CHANNELS.PRO_CLIPBOARD_CREATE_TABLE, connectionId, database, tableName, rawText),
    exportSqlitePackage: (connectionId: string, database: string, tables: string[]) =>
      ipcRenderer.invoke(IPC_CHANNELS.PRO_EXPORT_SQLITE_PKG, connectionId, database, tables),
    importHttpApi: (
      connectionId: string,
      database: string,
      tableName: string,
      url: string,
      options?: { headers?: Record<string, string>; jsonPath?: string }
    ) => ipcRenderer.invoke(IPC_CHANNELS.PRO_IMPORT_HTTP_API, connectionId, database, tableName, url, options),
    scanAutoIncOverflow: (connectionId: string, database: string) =>
      ipcRenderer.invoke(IPC_CHANNELS.PRO_AUTOINC_OVERFLOW, connectionId, database),
    generateUtf8mb4Migration: (connectionId: string, database: string) =>
      ipcRenderer.invoke(IPC_CHANNELS.PRO_UTF8MB4_MIGRATION, connectionId, database),
    listPgExtensions: (connectionId: string, database: string) =>
      ipcRenderer.invoke(IPC_CHANNELS.PRO_PG_EXTENSIONS, connectionId, database),
    redisPrefixBatch: (connectionId: string, database: string, prefix: string, action, ttlSeconds?: number) =>
      ipcRenderer.invoke(IPC_CHANNELS.PRO_REDIS_PREFIX_BATCH, connectionId, database, prefix, action, ttlSeconds),
    redisKeyStats: (connectionId: string, database: string) =>
      ipcRenderer.invoke(IPC_CHANNELS.PRO_REDIS_KEY_STATS, connectionId, database),
    searchDbData: (connectionId: string, database: string, keyword: string) =>
      ipcRenderer.invoke(IPC_CHANNELS.PRO_SEARCH_DB_DATA, connectionId, database, keyword),
    inferVirtualFks: (connectionId: string, database: string, schema?: string) =>
      ipcRenderer.invoke(IPC_CHANNELS.PRO_INFER_VIRTUAL_FKS, connectionId, database, schema),
    findShortestJoinPath: (connectionId: string, database: string, fromTable: string, toTable: string, schema?: string) =>
      ipcRenderer.invoke(IPC_CHANNELS.PRO_SHORTEST_JOIN_PATH, connectionId, database, fromTable, toTable, schema),
    captureTableSnapshot: (connectionId: string, target: TableRef) =>
      ipcRenderer.invoke(IPC_CHANNELS.PRO_TABLE_SNAPSHOT_CAPTURE, connectionId, target),
    diffTableSnapshot: (connectionId: string, target: TableRef, snapshotId: string) =>
      ipcRenderer.invoke(IPC_CHANNELS.PRO_TABLE_SNAPSHOT_DIFF, connectionId, target, snapshotId),
    generateDailyReport: () => ipcRenderer.invoke(IPC_CHANNELS.PRO_DAILY_REPORT)
  },
  v4: {
    runUnitTests: (connectionId: string, database: string, tests: SqlUnitTestCase[]) =>
      ipcRenderer.invoke(IPC_CHANNELS.V4_RUN_UNIT_TESTS, connectionId, database, tests),
    checkIdempotency: (connectionId: string, database: string, sql: string) =>
      ipcRenderer.invoke(IPC_CHANNELS.V4_CHECK_IDEMPOTENCY, connectionId, database, sql),
    probeBoundaries: (connectionId: string, database: string, sql: string, paramName: string) =>
      ipcRenderer.invoke(IPC_CHANNELS.V4_PROBE_BOUNDARIES, connectionId, database, sql, paramName),
    uniqueConflicts: (connectionId: string, target: TableRef, columns: string[]) =>
      ipcRenderer.invoke(IPC_CHANNELS.V4_UNIQUE_CONFLICTS, connectionId, target, columns),
    narrowingCheck: (connectionId: string, target: TableRef, column: string, maxLen: number) =>
      ipcRenderer.invoke(IPC_CHANNELS.V4_NARROWING_CHECK, connectionId, target, column, maxLen),
    notNullCheck: (connectionId: string, target: TableRef, column: string, defaultVal: string) =>
      ipcRenderer.invoke(IPC_CHANNELS.V4_NOT_NULL_CHECK, connectionId, target, column, defaultVal),
    verticalSplitDdl: (connectionId: string, target: TableRef, coldColumns: string[]) =>
      ipcRenderer.invoke(IPC_CHANNELS.V4_VERTICAL_SPLIT_DDL, connectionId, target, coldColumns),
    horizontalShardDdl: (connectionId: string, target: TableRef, shardCount: number) =>
      ipcRenderer.invoke(IPC_CHANNELS.V4_HORIZONTAL_SHARD_DDL, connectionId, target, shardCount),
    softDeleteDdl: (connectionId: string, target: TableRef) =>
      ipcRenderer.invoke(IPC_CHANNELS.V4_SOFT_DELETE_DDL, connectionId, target),
    scanMissingAuditCols: (connectionId: string, database: string) =>
      ipcRenderer.invoke(IPC_CHANNELS.V4_SCAN_MISSING_AUDIT_COLS, connectionId, database),
    onlineOscCmd: (connectionId: string, target: TableRef, alterClause: string, tool: 'gh-ost' | 'pt-osc') =>
      ipcRenderer.invoke(IPC_CHANNELS.V4_ONLINE_OSC_CMD, connectionId, target, alterClause, tool),
    scanZombieTables: (connectionId: string, database: string) =>
      ipcRenderer.invoke(IPC_CHANNELS.V4_SCAN_ZOMBIE_TABLES, connectionId, database),
    auditWeakAccounts: (connectionId: string) =>
      ipcRenderer.invoke(IPC_CHANNELS.V4_AUDIT_WEAK_ACCOUNTS, connectionId),
    scanBrokenViews: (connectionId: string, database: string) =>
      ipcRenderer.invoke(IPC_CHANNELS.V4_SCAN_BROKEN_VIEWS, connectionId, database),
    scanIdleLeaks: (connectionId: string) =>
      ipcRenderer.invoke(IPC_CHANNELS.V4_SCAN_IDLE_LEAKS, connectionId),
    checkCaseSensitivity: (connectionId: string, database: string) =>
      ipcRenderer.invoke(IPC_CHANNELS.V4_CHECK_CASE_SENSITIVITY, connectionId, database),
    checkPgXid: (connectionId: string) => ipcRenderer.invoke(IPC_CHANNELS.V4_CHECK_PG_XID, connectionId),
    broadcastQuery: (connectionIds: string[], sql: string) =>
      ipcRenderer.invoke(IPC_CHANNELS.V4_BROADCAST_QUERY, connectionIds, sql),
    mergeSqliteFiles: (fileA: string, fileB: string, outFile: string) =>
      ipcRenderer.invoke(IPC_CHANNELS.V4_MERGE_SQLITE_FILES, fileA, fileB, outFile),
    exportDdlTree: (connectionId: string, database: string) =>
      ipcRenderer.invoke(IPC_CHANNELS.V4_EXPORT_DDL_TREE, connectionId, database)
  },
  v5: {
    vectorSearch: (records, query, metric, topK) =>
      ipcRenderer.invoke(IPC_CHANNELS.V5_VECTOR_SEARCH, records, query, metric, topK),
    tuneVectorIndex: (params) => ipcRenderer.invoke(IPC_CHANNELS.V5_TUNE_VECTOR_INDEX, params),
    projectVectors2d: (records) => ipcRenderer.invoke(IPC_CHANNELS.V5_PROJECT_VECTORS_2D, records),
    chunkDocument: (text, strategy, chunkSize, overlap) =>
      ipcRenderer.invoke(IPC_CHANNELS.V5_CHUNK_DOCUMENT, text, strategy, chunkSize, overlap),
    hybridSearchRrf: (bm25Ids, vectorIds, k) =>
      ipcRenderer.invoke(IPC_CHANNELS.V5_HYBRID_RRF, bm25Ids, vectorIds, k),
    simulateQuantization: (vectors, mode) =>
      ipcRenderer.invoke(IPC_CHANNELS.V5_QUANTIZE_SIM, vectors, mode),
    generateDebeziumConfig: (params) => ipcRenderer.invoke(IPC_CHANNELS.V5_DEBEZIUM_CFG, params),
    simulateStreamWindows: (events, windowType, sizeSec) =>
      ipcRenderer.invoke(IPC_CHANNELS.V5_STREAM_WINDOWS, events, windowType, sizeSec),
    checkSchemaCompatibility: (oldFields, newFields, mode) =>
      ipcRenderer.invoke(IPC_CHANNELS.V5_SCHEMA_COMPAT, oldFields, newFields, mode),
    detectStreamIdempotency: (events) => ipcRenderer.invoke(IPC_CHANNELS.V5_STREAM_IDEMPOTENCY, events),
    inspectColumnarFile: (filePath) => ipcRenderer.invoke(IPC_CHANNELS.V5_INSPECT_COLUMNAR, filePath),
    parseIcebergMetadata: (jsonStr) => ipcRenderer.invoke(IPC_CHANNELS.V5_PARSE_ICEBERG, jsonStr),
    simulateLakehouseOps: (req) => ipcRenderer.invoke(IPC_CHANNELS.V5_LAKEHOUSE_OPS, req),
    csfleTransform: (value, keySeed, mode) =>
      ipcRenderer.invoke(IPC_CHANNELS.V5_CSFLE_TRANSFORM, value, keySeed, mode),
    generateBlindIndex: (value, hmacSecret, table, col) =>
      ipcRenderer.invoke(IPC_CHANNELS.V5_BLIND_INDEX, value, hmacSecret, table, col),
    simulateDifferentialPrivacy: (trueValue, sensitivity, epsilon, mechanism) =>
      ipcRenderer.invoke(IPC_CHANNELS.V5_DIFF_PRIVACY, trueValue, sensitivity, epsilon, mechanism),
    auditKAnonymity: (rows, quasiIdentifiers, sensitiveCol) =>
      ipcRenderer.invoke(IPC_CHANNELS.V5_K_ANONYMITY, rows, quasiIdentifiers, sensitiveCol),
    buildMerkleTree: (rows) => ipcRenderer.invoke(IPC_CHANNELS.V5_MERKLE_TREE, rows),
    verifyLedgerChain: (entries) => ipcRenderer.invoke(IPC_CHANNELS.V5_LEDGER_VERIFY, entries),
    watermarkNumericRows: (values, recipientId) =>
      ipcRenderer.invoke(IPC_CHANNELS.V5_WATERMARK_ROWS, values, recipientId),
    homomorphicSumDemo: (values) => ipcRenderer.invoke(IPC_CHANNELS.V5_HOMOMORPHIC_SUM, values),
    createDbBranch: (connectionId, branchName) =>
      ipcRenderer.invoke(IPC_CHANNELS.V5_CREATE_DB_BRANCH, connectionId, branchName),
    listDbBranches: (connectionId) => ipcRenderer.invoke(IPC_CHANNELS.V5_LIST_DB_BRANCHES, connectionId)
  },
  v6: {
    xinchuangTranspile: (sql, src, tgt) => ipcRenderer.invoke(IPC_CHANNELS.V6_XINCHUANG_TRANSPILE, sql, src, tgt),
    xinchuangScan: (sql, src, tgt) => ipcRenderer.invoke(IPC_CHANNELS.V6_XINCHUANG_SCAN, sql, src, tgt),
    xinchuangSmCrypto: (alg, action, text, key) => ipcRenderer.invoke(IPC_CHANNELS.V6_XINCHUANG_SM_CRYPTO, alg, action, text, key),
    agentExplore: (q, sql, hint, maxTurns) => ipcRenderer.invoke(IPC_CHANNELS.V6_AGENT_EXPLORE, q, sql, hint, maxTurns),
    agentAttribution: (baseRows, curRows, dims, metric) => ipcRenderer.invoke(IPC_CHANNELS.V6_AGENT_ATTRIBUTION, baseRows, curRows, dims, metric),
    agentReport: (title, fmt, summary, metrics, snippets) => ipcRenderer.invoke(IPC_CHANNELS.V6_AGENT_REPORT, title, fmt, summary, metrics, snippets),
    chaosRun: (scenario, params) => ipcRenderer.invoke(IPC_CHANNELS.V6_CHAOS_RUN, scenario, params),
    chaosPostmortem: (title, sev, timeline, slowSqls) => ipcRenderer.invoke(IPC_CHANNELS.V6_CHAOS_POSTMORTEM, title, sev, timeline, slowSqls),
    lowcodeSpec: (tbl, cols) => ipcRenderer.invoke(IPC_CHANNELS.V6_LOWCODE_SPEC, tbl, cols),
    lowcodeActionSql: (tbl, pk, action, ids, payload) => ipcRenderer.invoke(IPC_CHANNELS.V6_LOWCODE_ACTION_SQL, tbl, pk, action, ids, payload),
    lineageParse: (sqlScripts) => ipcRenderer.invoke(IPC_CHANNELS.V6_LINEAGE_PARSE, sqlScripts),
    contractValidate: (yaml, cols) => ipcRenderer.invoke(IPC_CHANNELS.V6_CONTRACT_VALIDATE, yaml, cols),
    synthGenerate: (template, rowCount, salt) => ipcRenderer.invoke(IPC_CHANNELS.V6_SYNTH_GENERATE, template, rowCount, salt),
    synthKsEval: (src, synth) => ipcRenderer.invoke(IPC_CHANNELS.V6_SYNTH_KS_EVAL, src, synth),
    proxyStart: (listenPort, targetHost, targetPort, protocol) => ipcRenderer.invoke(IPC_CHANNELS.V6_PROXY_START, listenPort, targetHost, targetPort, protocol),
    proxyStop: () => ipcRenderer.invoke(IPC_CHANNELS.V6_PROXY_STOP),
    proxyStatus: () => ipcRenderer.invoke(IPC_CHANNELS.V6_PROXY_STATUS),
    proxyAnalyze: (packets, speed) => ipcRenderer.invoke(IPC_CHANNELS.V6_PROXY_ANALYZE, packets, speed),
    offlineMerge: (pk, baseRows, localRows, remoteRows) => ipcRenderer.invoke(IPC_CHANNELS.V6_OFFLINE_MERGE, pk, baseRows, localRows, remoteRows),
    crdtSim: (crdtType, a, b) => ipcRenderer.invoke(IPC_CHANNELS.V6_CRDT_SIM, crdtType, a, b),
    gisTransform: (points, fromCrs, toCrs) => ipcRenderer.invoke(IPC_CHANNELS.V6_GIS_TRANSFORM, points, fromCrs, toCrs),
    gisGeofenceSql: (dialect, tbl, col, fenceType, pts, radius) => ipcRenderer.invoke(IPC_CHANNELS.V6_GIS_GEOFENCE_SQL, dialect, tbl, col, fenceType, pts, radius),
    gisTrajectory: (points) => ipcRenderer.invoke(IPC_CHANNELS.V6_GIS_TRAJECTORY, points),
    workflowRun: (nodes, edges) => ipcRenderer.invoke(IPC_CHANNELS.V6_WORKFLOW_RUN, nodes, edges),
    ecosystemBuild: (kind, options) => ipcRenderer.invoke(IPC_CHANNELS.V6_ECOSYSTEM_BUILD, kind, options)
  },
  coreObjects: {
    getDefinition: (connectionId, database, objType, objName, schema) =>
      ipcRenderer.invoke(IPC_CHANNELS.OBJ_GET_DEFINITION, connectionId, database, objType, objName, schema),
    runRoutine: (connectionId, database, objType, objName, args, schema) =>
      ipcRenderer.invoke(IPC_CHANNELS.OBJ_RUN_ROUTINE, connectionId, database, objType, objName, args, schema),
    manageObject: (connectionId, database, action, objType, objName, options) =>
      ipcRenderer.invoke(IPC_CHANNELS.OBJ_MANAGE_ACTION, connectionId, database, action, objType, objName, options),
    manageDatabase: (connectionId, action, name, options) =>
      ipcRenderer.invoke(IPC_CHANNELS.DB_MANAGE_ACTION, connectionId, action, name, options),
    listUsers: (connectionId) => ipcRenderer.invoke(IPC_CHANNELS.DCL_LIST_USERS, connectionId),
    executeDcl: (connectionId, sql) => ipcRenderer.invoke(IPC_CHANNELS.DCL_EXECUTE, connectionId, sql)
  },
  canvas: {
    list: () => ipcRenderer.invoke(IPC_CHANNELS.CANVAS_LIST),
    save: (project) => ipcRenderer.invoke(IPC_CHANNELS.CANVAS_SAVE, project),
    delete: (id) => ipcRenderer.invoke(IPC_CHANNELS.CANVAS_DELETE, id),
    exportHtml: (project) => ipcRenderer.invoke(IPC_CHANNELS.CANVAS_EXPORT_HTML, project),
    exportPdf: (project) => ipcRenderer.invoke(IPC_CHANNELS.CANVAS_EXPORT_PDF, project),
    exportFile: (project) => ipcRenderer.invoke(IPC_CHANNELS.CANVAS_EXPORT_FILE, project),
    importFile: () => ipcRenderer.invoke(IPC_CHANNELS.CANVAS_IMPORT_FILE),
    aiGenerate: (prompt, dataset, themeId) =>
      ipcRenderer.invoke(IPC_CHANNELS.CANVAS_AI_GENERATE, prompt, dataset, themeId),
    aiBeautify: (project) => ipcRenderer.invoke(IPC_CHANNELS.CANVAS_AI_BEAUTIFY, project),
    lanShare: (project) => ipcRenderer.invoke(IPC_CHANNELS.CANVAS_LAN_SHARE, project)
  },
  onConnectionStatus: (callback: (status: ConnectionStatusInfo) => void) => {
    const listener = (_event: Electron.IpcRendererEvent, status: ConnectionStatusInfo): void => {
      callback(status)
    }
    ipcRenderer.on(IPC_CHANNELS.CONN_STATUS_CHANGED, listener)
    return () => {
      ipcRenderer.removeListener(IPC_CHANNELS.CONN_STATUS_CHANGED, listener)
    }
  },
  onScriptProgress: (callback: (ev: ScriptProgressEvent) => void) => {
    const listener = (_event: Electron.IpcRendererEvent, ev: ScriptProgressEvent): void => {
      callback(ev)
    }
    ipcRenderer.on(IPC_CHANNELS.SCRIPT_PROGRESS, listener)
    return () => {
      ipcRenderer.removeListener(IPC_CHANNELS.SCRIPT_PROGRESS, listener)
    }
  }
}

contextBridge.exposeInMainWorld('api', api)
