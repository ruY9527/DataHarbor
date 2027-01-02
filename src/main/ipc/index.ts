import { app, BrowserWindow, dialog, ipcMain } from 'electron'
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import type { CanvasDataset, CanvasProject, CanvasThemeId } from '@shared/canvas-types'
import { DEFAULT_DB_PORTS } from '@shared/db-registry'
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
  ConnectionConfig,
  ConnectionInput,
  DashboardConfig,
  DataQualityRule,
  DataSyncRequest,
  DbType,
  ExportFormat,
  ExportRequest,
  ExportedConnectionConfig,
  FavoriteObject,
  FederatedJoinRequest,
  ImportRequest,
  MockDataRequest,
  PageRequest,
  QueryParamPreset,
  QueryRequest,
  SavedSnippet,
  ScheduledJob,
  SchemaDiffRequest,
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
import type { LocalStore } from '../storage/local-store'
import { diagnoseConnectionError } from '../core/connection-manager'
import type { ConnectionManager } from '../core/connection-manager'
import type { MetadataCache } from '../core/metadata-cache'
import type { QueryExecutor } from '../core/query-executor'
import type { ExportEngine } from '../core/export-engine'
import type { SchemaDiffService } from '../core/schema-diff'
import type { ErGraphBuilder } from '../core/er-builder'
import type { AiAssistantService } from '../core/ai-assistant'
import type { StandaloneHttpServer } from '../core/http-server'
import type { MetadataToolsService } from '../core/metadata-tools'
import type { OpsService } from '../core/ops-service'
import type { DataPipelineService } from '../core/data-pipeline'
import type { EcosystemService } from '../core/ecosystem-service'
import type { GovernanceService } from '../core/governance-service'
import type { CloudNativeService } from '../core/cloud-native-service'
import type { DataHarborMcpServer } from '../core/mcp-server'
import type { ProToolsService } from '../core/pro-tools-service'
import type { V4LabService } from '../core/v4-lab-service'
import type { V5FrontierService } from '../core/v5-frontier-service'
import type { V6EnterpriseService, XinchuangDialect } from '../core/v6-enterprise-service'
import type { CanvasService } from '../core/canvas-service'
import {
  buildOfflineHtmlSnapshot,
  buildRedisNamespaceTree,
  diffExplainPlans,
  generateServerVarAlignSql,
  TempWriteWindowManager,
  verifyAuditHashChain
} from '../core/v3-enhancements'
import {
  checkDangerousSql,
  decryptConnectionBundle,
  discoverSshConfigHosts,
  encryptConnectionBundle,
  hashMasterPassword,
  inspectSslCertificate,
  parseConnectionUri,
  verifyMasterPassword
} from '../core/security-service'
import { runSqliteAdminAction } from '../drivers/extended-drivers'

export interface AppContext {
  store: LocalStore
  cache: MetadataCache
  connections: ConnectionManager
  executor: QueryExecutor
  exporter: ExportEngine
  schemaDiff: SchemaDiffService
  erBuilder: ErGraphBuilder
  ai: AiAssistantService
  httpServer: StandaloneHttpServer
  metaTools: MetadataToolsService
  ops: OpsService
  pipeline: DataPipelineService
  ecosystem: EcosystemService
  governance: GovernanceService
  cloudNative: CloudNativeService
  mcpServer: DataHarborMcpServer
  tempWriteWindows: TempWriteWindowManager
  proTools: ProToolsService
  v4Lab: V4LabService
  v5Frontier: V5FrontierService
  v6Enterprise: V6EnterpriseService
  canvas: CanvasService
  portableMode: boolean
  getWindow: () => BrowserWindow | null
}

function buildTempConfig(input: ConnectionInput, existing?: ConnectionConfig | null): ConnectionConfig {
  const now = Date.now()
  return {
    id: input.id ?? 'temp-test',
    groupId: input.groupId ?? existing?.groupId ?? null,
    name: input.name || 'Test',
    dbType: input.dbType,
    connectionMode: input.connectionMode ?? existing?.connectionMode,
    authMode: input.authMode ?? existing?.authMode,
    host: input.host ?? existing?.host ?? '',
    port: input.port ?? existing?.port ?? DEFAULT_DB_PORTS[input.dbType] ?? 0,
    username: input.username ?? existing?.username ?? '',
    defaultDb: input.defaultDb ?? existing?.defaultDb ?? '',
    filePath: input.filePath ?? existing?.filePath ?? '',
    socketPath: input.socketPath ?? existing?.socketPath,
    httpEndpoint: input.httpEndpoint ?? existing?.httpEndpoint,
    clusterNodes: input.clusterNodes ?? existing?.clusterNodes,
    extraOptions: input.extraOptions ?? existing?.extraOptions,
    envTag: input.envTag ?? existing?.envTag ?? 'local',
    color: input.color ?? existing?.color ?? '#22c55e',
    readOnly: Boolean(input.readOnly),
    sslConfig: input.sslConfig ?? existing?.sslConfig,
    sshConfig: input.sshConfig ?? existing?.sshConfig,
    proxyConfig: input.proxyConfig ?? existing?.proxyConfig,
    iamConfig: input.iamConfig ?? existing?.iamConfig,
    createdAt: existing?.createdAt ?? now,
    updatedAt: now
  }
}

export function registerIpcHandlers(ctx: AppContext): void {
  // Broadcast connection status changes to renderer
  ctx.connections.onStatusChange((status) => {
    const win = ctx.getWindow()
    if (win && !win.isDestroyed()) {
      win.webContents.send(IPC_CHANNELS.CONN_STATUS_CHANGED, status)
    }
  })

  // ---- Connections ----
  ipcMain.handle(IPC_CHANNELS.CONN_LIST_GROUPS, () => ctx.store.listGroups())
  ipcMain.handle(IPC_CHANNELS.CONN_SAVE_GROUP, (_e, name: string, id?: string) =>
    ctx.store.saveGroup(name, id)
  )
  ipcMain.handle(IPC_CHANNELS.CONN_DELETE_GROUP, (_e, id: string) => ctx.store.deleteGroup(id))
  ipcMain.handle(IPC_CHANNELS.CONN_LIST, () => ctx.store.listConnections())
  ipcMain.handle(IPC_CHANNELS.CONN_SAVE, (_e, input: ConnectionInput) =>
    ctx.store.saveConnection(input)
  )
  ipcMain.handle(IPC_CHANNELS.CONN_DELETE, async (_e, id: string) => {
    await ctx.connections.disconnect(id)
    ctx.store.deleteConnection(id)
  })
  ipcMain.handle(IPC_CHANNELS.CONN_TEST, async (_e, input: ConnectionInput) => {
    const existing = input.id ? ctx.store.getConnection(input.id) : null
    const storedSecret =
      input.id && input.keepExistingSecrets ? ctx.store.getConnectionSecret(input.id) : {}
    const config = buildTempConfig(input, existing)
    try {
      return await ctx.connections.testConnection(config, {
        password: input.password || storedSecret.password,
        sshPassword: input.sshPassword || storedSecret.sshPassword,
        sshPassphrase: input.sshPassphrase || storedSecret.sshPassphrase,
        proxyPassword: input.proxyPassword || storedSecret.proxyPassword,
        iamSecretKey: input.iamSecretKey || storedSecret.iamSecretKey,
        apiToken: input.apiToken || storedSecret.apiToken,
        serviceAccountJson: input.serviceAccountJson || storedSecret.serviceAccountJson,
        clientKeyPem: input.clientKeyPem || storedSecret.clientKeyPem
      })
    } catch (err) {
      const raw = err instanceof Error ? err.message : String(err)
      const hint = diagnoseConnectionError(raw, config.dbType)
      throw new Error(`${raw}\n💡 Hint: ${hint}`)
    }
  })
  ipcMain.handle(IPC_CHANNELS.CONN_CONNECT, (_e, id: string) => ctx.connections.connect(id))
  ipcMain.handle(IPC_CHANNELS.CONN_DISCONNECT, (_e, id: string) => ctx.connections.disconnect(id))
  ipcMain.handle(IPC_CHANNELS.CONN_CAPABILITIES, (_e, id: string) =>
    ctx.connections.capabilities(id)
  )
  ipcMain.handle(IPC_CHANNELS.CONN_STATUSES, () => ctx.connections.getStatuses())

  ipcMain.handle(IPC_CHANNELS.CONN_PICK_SQLITE_FILE, async () => {
    const win = ctx.getWindow()
    const res = await dialog.showOpenDialog(win ?? undefined!, {
      title: 'Select or Create SQLite Database File',
      properties: ['openFile', 'promptToCreate'],
      filters: [
        { name: 'SQLite Database', extensions: ['db', 'sqlite', 'sqlite3', 'db3'] },
        { name: 'All Files', extensions: ['*'] }
      ]
    })
    return res.canceled ? null : res.filePaths[0] ?? null
  })

  ipcMain.handle(IPC_CHANNELS.CONN_EXPORT_REDACTED, async () => {
    const win = ctx.getWindow()
    const res = await dialog.showSaveDialog(win ?? undefined!, {
      title: 'Export Redacted Connections Config',
      defaultPath: 'dataharbor-connections-redacted.json',
      filters: [{ name: 'JSON', extensions: ['json'] }]
    })
    if (res.canceled || !res.filePath) return null
    const redacted: ExportedConnectionConfig[] = ctx.store.listConnections().map((c) => ({
      name: c.name,
      dbType: c.dbType,
      host: c.host,
      port: c.port,
      username: c.username,
      defaultDb: c.defaultDb,
      filePath: c.filePath,
      envTag: c.envTag,
      color: c.color,
      readOnly: c.readOnly,
      sslConfig: c.sslConfig,
      sshConfig: c.sshConfig,
      redacted: true
    }))
    writeFileSync(res.filePath, JSON.stringify(redacted, null, 2), 'utf8')
    return res.filePath
  })

  // ---- Metadata ----
  ipcMain.handle(IPC_CHANNELS.META_LIST_DATABASES, (_e, connectionId: string, refresh?: boolean) =>
    ctx.connections.listDatabases(connectionId, refresh)
  )
  ipcMain.handle(
    IPC_CHANNELS.META_LIST_OBJECTS,
    (_e, connectionId: string, database: string, schema?: string, refresh?: boolean) =>
      ctx.connections.listObjects(connectionId, database, schema, refresh)
  )
  ipcMain.handle(
    IPC_CHANNELS.META_DESCRIBE_TABLE,
    (_e, connectionId: string, target: TableRef, refresh?: boolean) =>
      ctx.connections.describeTable(connectionId, target, refresh)
  )
  ipcMain.handle(
    IPC_CHANNELS.META_GET_TABLE_DDL,
    (_e, connectionId: string, target: TableRef) =>
      ctx.connections.getTableDdl(connectionId, target)
  )
  ipcMain.handle(
    IPC_CHANNELS.META_AUTOCOMPLETE,
    (_e, connectionId: string, database: string, schema?: string) =>
      ctx.cache.buildAutocompleteSchema(connectionId, database, schema)
  )
  ipcMain.handle(IPC_CHANNELS.META_INVALIDATE, (_e, connectionId: string) =>
    ctx.cache.invalidateConnection(connectionId)
  )
  ipcMain.handle(IPC_CHANNELS.META_INVALIDATE_TABLE, (_e, connectionId: string, target: TableRef) =>
    ctx.connections.invalidateTable(connectionId, target)
  )

  // ---- Query & Mutations ----
  ipcMain.handle(IPC_CHANNELS.QUERY_EXECUTE, (_e, connectionId: string, req: QueryRequest) =>
    ctx.executor.execute(connectionId, req)
  )
  ipcMain.handle(IPC_CHANNELS.QUERY_CANCEL, (_e, connectionId: string, queryId: string) =>
    ctx.executor.cancel(connectionId, queryId)
  )
  ipcMain.handle(IPC_CHANNELS.QUERY_FETCH_PAGE, (_e, connectionId: string, req: PageRequest) =>
    ctx.executor.fetchPage(connectionId, req)
  )
  ipcMain.handle(
    IPC_CHANNELS.QUERY_EXPLAIN,
    (_e, connectionId: string, sql: string, database?: string, schema?: string) =>
      ctx.executor.explain(connectionId, sql, database, schema)
  )
  ipcMain.handle(
    IPC_CHANNELS.QUERY_PREVIEW_MUTATIONS,
    (_e, connectionId: string, target: TableRef, mutations: CellMutation[]) =>
      ctx.executor.previewMutations(connectionId, target, mutations)
  )
  ipcMain.handle(IPC_CHANNELS.QUERY_COMMIT_MUTATIONS, (_e, req: CommitMutationsRequest) =>
    ctx.executor.commitMutations(req)
  )
  ipcMain.handle(
    IPC_CHANNELS.QUERY_PREVIEW_TABLE_DDL,
    (_e, connectionId: string, change: TableDesignerChange) =>
      ctx.executor.previewTableDdl(connectionId, change)
  )
  ipcMain.handle(
    IPC_CHANNELS.QUERY_APPLY_TABLE_DDL,
    (_e, connectionId: string, change: TableDesignerChange) =>
      ctx.executor.applyTableDdl(connectionId, change)
  )

  // ---- Export ----
  ipcMain.handle(
    IPC_CHANNELS.EXPORT_PICK_SAVE_PATH,
    async (_e, defaultName: string, format: ExportFormat) => {
      const win = ctx.getWindow()
      const ext = format === 'parquet_json' ? 'ndjson' : format
      const res = await dialog.showSaveDialog(win ?? undefined!, {
        title: `Export as ${format.toUpperCase()}`,
        defaultPath: `${defaultName}.${ext}`,
        filters: [{ name: format.toUpperCase(), extensions: [ext] }]
      })
      return res.canceled ? null : res.filePath ?? null
    }
  )
  ipcMain.handle(IPC_CHANNELS.EXPORT_RUN, (_e, req: ExportRequest) => ctx.exporter.run(req))

  // ---- Tabs ----
  ipcMain.handle(IPC_CHANNELS.TABS_LIST, () => ctx.store.listTabs())
  ipcMain.handle(IPC_CHANNELS.TABS_SAVE_ALL, (_e, tabs: TabRecord[]) => ctx.store.saveAllTabs(tabs))

  // ---- History ----
  ipcMain.handle(IPC_CHANNELS.HISTORY_LIST, (_e, search?: string, limit?: number) =>
    ctx.store.listHistory(search, limit)
  )
  ipcMain.handle(IPC_CHANNELS.HISTORY_CLEAR, () => ctx.store.clearHistory())

  // ---- Snippets ----
  ipcMain.handle(IPC_CHANNELS.SNIPPETS_LIST, () => ctx.store.listSnippets())
  ipcMain.handle(
    IPC_CHANNELS.SNIPPETS_SAVE,
    (_e, snippet: Omit<SavedSnippet, 'id' | 'updatedAt'> & { id?: string }) =>
      ctx.store.saveSnippet(snippet)
  )
  ipcMain.handle(IPC_CHANNELS.SNIPPETS_DELETE, (_e, id: string) => ctx.store.deleteSnippet(id))

  // ---- Phase 3 Tools ----
  ipcMain.handle(IPC_CHANNELS.TOOLS_SCHEMA_DIFF, (_e, req: SchemaDiffRequest) =>
    ctx.schemaDiff.compare(req)
  )
  ipcMain.handle(
    IPC_CHANNELS.TOOLS_ER_GRAPH,
    (_e, connectionId: string, database: string, schema?: string) =>
      ctx.erBuilder.build(connectionId, database, schema)
  )
  ipcMain.handle(IPC_CHANNELS.TOOLS_AI_GET_CONFIG, () => ctx.store.getAiConfig())
  ipcMain.handle(IPC_CHANNELS.TOOLS_AI_SAVE_CONFIG, (_e, input: AiConfigInput) =>
    ctx.store.saveAiConfig(input)
  )
  ipcMain.handle(IPC_CHANNELS.TOOLS_AI_ASSIST, (_e, req: AiAssistRequest) => ctx.ai.assist(req))
  ipcMain.handle(IPC_CHANNELS.TOOLS_AI_TEST, () => ctx.ai.testConnection())
  ipcMain.handle(IPC_CHANNELS.TOOLS_HTTP_STATUS, () => ctx.httpServer.getStatus())
  ipcMain.handle(IPC_CHANNELS.TOOLS_HTTP_TOGGLE, async (_e, enable: boolean, port?: number) => {
    const targetPort = port ?? ctx.store.getSettings().httpServerPort
    if (enable) {
      ctx.store.saveSettings({ httpServerEnabled: true, httpServerPort: targetPort })
      return ctx.httpServer.start(targetPort)
    }
    ctx.store.saveSettings({ httpServerEnabled: false })
    return ctx.httpServer.stop()
  })

  // ---- Settings ----
  ipcMain.handle(IPC_CHANNELS.SETTINGS_GET, () => ctx.store.getSettings())
  ipcMain.handle(IPC_CHANNELS.SETTINGS_SAVE, (_e, partial: Partial<AppSettings>) =>
    ctx.store.saveSettings(partial)
  )

  // ---- F011-F020: URI, SSL, SSH Config, Encrypted Bundle, Security & Audit ----
  ipcMain.handle(IPC_CHANNELS.CONN_PARSE_URI, (_e, uri: string) => parseConnectionUri(uri))
  ipcMain.handle(IPC_CHANNELS.CONN_INSPECT_SSL, (_e, host: string, port: number) =>
    inspectSslCertificate(host, port)
  )
  ipcMain.handle(IPC_CHANNELS.CONN_DISCOVER_SSH_CONFIG, () => discoverSshConfigHosts())
  ipcMain.handle(IPC_CHANNELS.CONN_EXPORT_ENCRYPTED_BUNDLE, async (_e, passphrase: string) => {
    const win = ctx.getWindow()
    const res = await dialog.showSaveDialog(win ?? undefined!, {
      title: 'Export Encrypted Connection Bundle',
      defaultPath: 'dataharbor-bundle.dhbundle',
      filters: [{ name: 'DataHarbor Bundle', extensions: ['dhbundle'] }]
    })
    if (res.canceled || !res.filePath) return null
    const conns = ctx.store.listConnections().map((c) => ({
      config: c,
      secret: ctx.store.getConnectionSecret(c.id)
    }))
    const encrypted = encryptConnectionBundle({ connections: conns }, passphrase)
    writeFileSync(res.filePath, encrypted, 'utf8')
    return res.filePath
  })
  ipcMain.handle(
    IPC_CHANNELS.CONN_IMPORT_ENCRYPTED_BUNDLE,
    async (_e, passphrase: string, strategy: 'skip' | 'overwrite' | 'keep_both' = 'keep_both') => {
      const win = ctx.getWindow()
      const res = await dialog.showOpenDialog(win ?? undefined!, {
        title: 'Import Encrypted Connection Bundle',
        properties: ['openFile'],
        filters: [{ name: 'DataHarbor Bundle', extensions: ['dhbundle', 'json'] }]
      })
      if (res.canceled || !res.filePaths[0]) return { imported: 0, skipped: 0 }
      const raw = readFileSync(res.filePaths[0], 'utf8')
      const bundle = decryptConnectionBundle<{
        connections: {
          config: ConnectionConfig
          secret?: {
            password?: string
            sshPassword?: string
            sshPassphrase?: string
            proxyPassword?: string
            iamSecretKey?: string
          }
        }[]
      }>(raw, passphrase)
      const existingByName = new Map(ctx.store.listConnections().map((c) => [c.name, c]))
      let imported = 0
      let skipped = 0
      for (const item of bundle.connections ?? []) {
        const dup = existingByName.get(item.config.name)
        if (dup && strategy === 'skip') {
          skipped++
          continue
        }
        const targetId = dup && strategy === 'overwrite' ? dup.id : undefined
        const targetName = dup && strategy === 'keep_both' ? `${item.config.name} (Imported)` : item.config.name
        ctx.store.saveConnection({
          id: targetId,
          name: targetName,
          dbType: item.config.dbType,
          host: item.config.host,
          port: item.config.port,
          username: item.config.username,
          defaultDb: item.config.defaultDb,
          filePath: item.config.filePath,
          envTag: item.config.envTag,
          color: item.config.color,
          readOnly: item.config.readOnly,
          sslConfig: item.config.sslConfig,
          sshConfig: item.config.sshConfig,
          proxyConfig: item.config.proxyConfig,
          iamConfig: item.config.iamConfig,
          password: item.secret?.password,
          sshPassword: item.secret?.sshPassword,
          sshPassphrase: item.secret?.sshPassphrase,
          proxyPassword: item.secret?.proxyPassword,
          iamSecretKey: item.secret?.iamSecretKey
        })
        imported++
      }
      return { imported, skipped }
    }
  )

  ipcMain.handle(IPC_CHANNELS.SEC_CHECK_DANGEROUS_SQL, (_e, connectionId: string, sql: string) => {
    const cfg = ctx.store.getConnection(connectionId)
    return checkDangerousSql(sql, cfg?.envTag ?? 'local', Boolean(cfg?.readOnly))
  })
  ipcMain.handle(IPC_CHANNELS.SEC_LOCK_STATUS, () => ({
    hasMasterPassword: Boolean(ctx.store.getMasterPasswordHash()),
    locked: false
  }))
  ipcMain.handle(IPC_CHANNELS.SEC_SET_MASTER_PASSWORD, (_e, password: string | null) => {
    ctx.store.setMasterPasswordHash(password ? hashMasterPassword(password) : null)
    return { hasMasterPassword: Boolean(password), locked: false }
  })
  ipcMain.handle(IPC_CHANNELS.SEC_VERIFY_MASTER_PASSWORD, (_e, password: string) => {
    const stored = ctx.store.getMasterPasswordHash()
    if (!stored) return true
    return verifyMasterPassword(password, stored)
  })
  ipcMain.handle(IPC_CHANNELS.SEC_AUDIT_LIST, (_e, search?: string, limit?: number) =>
    ctx.store.listAuditLogs(search, limit)
  )
  ipcMain.handle(IPC_CHANNELS.SEC_AUDIT_RECORD, (_e, entry: Omit<AuditLogEntry, 'id' | 'createdAt'>) =>
    ctx.store.recordAuditLog(entry)
  )
  ipcMain.handle(IPC_CHANNELS.SEC_AUDIT_EXPORT, async () => {
    const win = ctx.getWindow()
    const res = await dialog.showSaveDialog(win ?? undefined!, {
      title: 'Export Audit Logs CSV',
      defaultPath: 'dataharbor-audit-logs.csv',
      filters: [{ name: 'CSV', extensions: ['csv'] }]
    })
    if (res.canceled || !res.filePath) return null
    const logs = ctx.store.listAuditLogs(undefined, 2000)
    const lines = [
      'id,createdAt,connectionName,action,status,durationMs,detail',
      ...logs.map((l) =>
        [
          l.id,
          new Date(l.createdAt).toISOString(),
          JSON.stringify(l.connectionName),
          JSON.stringify(l.action),
          l.status,
          l.durationMs,
          JSON.stringify(l.detail)
        ].join(',')
      )
    ]
    writeFileSync(res.filePath, lines.join('\n'), 'utf8')
    return res.filePath
  })

  // ---- F009, F021-F030: Extended Metadata, Global Search, Favorites, Stats, Codegen, Deps ----
  ipcMain.handle(
    IPC_CHANNELS.META_LIST_EXTENDED_OBJECTS,
    (_e, connectionId: string, database: string, schema?: string) =>
      ctx.metaTools.listExtendedObjects(connectionId, database, schema)
  )
  ipcMain.handle(IPC_CHANNELS.META_GLOBAL_SEARCH, (_e, query: string) =>
    ctx.metaTools.globalSearch(query)
  )
  ipcMain.handle(IPC_CHANNELS.META_FAVORITES_LIST, () => ctx.store.listFavorites())
  ipcMain.handle(
    IPC_CHANNELS.META_FAVORITES_TOGGLE,
    (_e, fav: Omit<FavoriteObject, 'id' | 'createdAt'>) => ctx.store.toggleFavorite(fav)
  )
  ipcMain.handle(IPC_CHANNELS.META_STORAGE_STATS, (_e, connectionId: string, database: string) =>
    ctx.metaTools.getStorageStats(connectionId, database)
  )
  ipcMain.handle(
    IPC_CHANNELS.META_GENERATE_CODE,
    async (_e, connectionId: string, target: TableRef, lang: CodeGenLanguage) => {
      const cfg = ctx.connections.getConfig(connectionId)
      const schema = await ctx.connections.describeTable(connectionId, target)
      return ctx.metaTools.generateCode(schema, cfg.dbType, lang)
    }
  )
  ipcMain.handle(IPC_CHANNELS.META_DEPENDENCIES, (_e, connectionId: string, target: TableRef) =>
    ctx.metaTools.getDependencies(connectionId, target)
  )
  ipcMain.handle(
    IPC_CHANNELS.META_SQLITE_ADMIN,
    (_e, connectionId: string, action: 'pragmas' | 'vacuum' | 'integrity_check' | 'wal_checkpoint' | 'fts5_list') => {
      const cfg = ctx.connections.getConfig(connectionId)
      if (cfg.dbType !== 'sqlite') throw new Error('SQLite Admin panel is only available for SQLite connections.')
      return runSqliteAdminAction(cfg.filePath, action)
    }
  )
  ipcMain.handle(
    IPC_CHANNELS.META_CALL_ROUTINE,
    (_e, connectionId: string, database: string, routineName: string, args: SqlValue[]) =>
      ctx.metaTools.callRoutine(connectionId, database, routineName, args)
  )

  // ---- F031-F050: Multi-Query, Linter, Dialect Convert, Tx Control, FK Preview, Files & Snapshots ----
  ipcMain.handle(IPC_CHANNELS.QUERY_EXECUTE_MULTI, (_e, connectionId: string, req: QueryRequest) =>
    ctx.executor.executeMulti(connectionId, req)
  )
  ipcMain.handle(IPC_CHANNELS.QUERY_CONVERT_DIALECT, (_e, sql: string, from: DbType, to: DbType) =>
    ctx.metaTools.convertDialect(sql, from, to)
  )
  ipcMain.handle(IPC_CHANNELS.QUERY_LINT, (_e, sql: string, dialect: DbType) =>
    ctx.metaTools.lintSql(sql, dialect)
  )
  ipcMain.handle(
    IPC_CHANNELS.QUERY_TX_ACTION,
    (
      _e,
      connectionId: string,
      action: 'begin' | 'commit' | 'rollback' | 'savepoint' | 'rollback_to',
      savepointName?: string
    ) => ctx.executor.runTransactionAction(connectionId, action, savepointName)
  )
  ipcMain.handle(IPC_CHANNELS.QUERY_TX_STATE, (_e, connectionId: string) =>
    ctx.executor.getTransactionState(connectionId)
  )
  ipcMain.handle(
    IPC_CHANNELS.QUERY_FK_PREVIEW,
    (_e, connectionId: string, target: TableRef, column: string, value: SqlValue) =>
      ctx.executor.previewForeignKeyRow(connectionId, target, column, value)
  )

  ipcMain.handle(IPC_CHANNELS.FILE_OPEN_SQL, async () => {
    const win = ctx.getWindow()
    const res = await dialog.showOpenDialog(win ?? undefined!, {
      title: 'Open Local SQL File',
      properties: ['openFile'],
      filters: [{ name: 'SQL Files', extensions: ['sql', 'txt'] }]
    })
    if (res.canceled || !res.filePaths[0]) return null
    return { filePath: res.filePaths[0], content: readFileSync(res.filePaths[0], 'utf8') }
  })
  ipcMain.handle(IPC_CHANNELS.FILE_SAVE_SQL, async (_e, content: string, filePath?: string) => {
    let targetPath = filePath
    if (!targetPath) {
      const win = ctx.getWindow()
      const res = await dialog.showSaveDialog(win ?? undefined!, {
        title: 'Save SQL File',
        defaultPath: 'query.sql',
        filters: [{ name: 'SQL Files', extensions: ['sql'] }]
      })
      if (res.canceled || !res.filePath) return null
      targetPath = res.filePath
    }
    writeFileSync(targetPath, content, 'utf8')
    return targetPath
  })
  ipcMain.handle(
    IPC_CHANNELS.FILE_SAVE_TEXT,
    async (_e, content: string, defaultName: string, ext = 'md') => {
      const win = ctx.getWindow()
      const res = await dialog.showSaveDialog(win ?? undefined!, {
        title: `Save ${defaultName}`,
        defaultPath: defaultName,
        filters: [{ name: ext.toUpperCase(), extensions: [ext] }]
      })
      if (res.canceled || !res.filePath) return null
      writeFileSync(res.filePath, content, 'utf8')
      return res.filePath
    }
  )
  ipcMain.handle(IPC_CHANNELS.FILE_MOUNT_FOLDER, async () => {
    const win = ctx.getWindow()
    const res = await dialog.showOpenDialog(win ?? undefined!, {
      title: 'Mount SQL Workspace Folder',
      properties: ['openDirectory']
    })
    if (res.canceled || !res.filePaths[0]) return null
    ctx.store.saveSettings({ sqlWorkspaceDir: res.filePaths[0] })
    return res.filePaths[0]
  })
  ipcMain.handle(IPC_CHANNELS.FILE_LIST_SQL_FOLDER, (_e, dirPath: string) => {
    if (!dirPath || !existsSync(dirPath)) return []
    return readdirSync(dirPath)
      .filter((f) => f.toLowerCase().endsWith('.sql'))
      .map((name) => ({ name, path: join(dirPath, name) }))
  })
  ipcMain.handle(IPC_CHANNELS.SNAPSHOT_LIST, (_e, tabId: string) => ctx.store.listSnapshots(tabId))
  ipcMain.handle(IPC_CHANNELS.SNAPSHOT_SAVE, (_e, tabId: string, title: string, sqlContent: string) =>
    ctx.store.saveSnapshot(tabId, title, sqlContent)
  )

  // ---- F051-F059: Import, Script Stream, Backup, Restore, Sync, Mock, Migration, Scheduler ----
  ipcMain.handle(IPC_CHANNELS.IMPORT_PICK_FILE, async () => {
    const win = ctx.getWindow()
    const res = await dialog.showOpenDialog(win ?? undefined!, {
      title: 'Select Data File to Import',
      properties: ['openFile'],
      filters: [{ name: 'Data Files', extensions: ['csv', 'tsv', 'json', 'ndjson', 'jsonl', 'sql'] }]
    })
    return res.canceled ? null : res.filePaths[0] ?? null
  })
  ipcMain.handle(IPC_CHANNELS.IMPORT_PREVIEW, (_e, filePath: string) =>
    ctx.pipeline.previewImport(filePath)
  )
  ipcMain.handle(IPC_CHANNELS.IMPORT_RUN, (_e, req: ImportRequest) => ctx.pipeline.runImport(req))
  ipcMain.handle(IPC_CHANNELS.SCRIPT_RUN_STREAM, (_e, req: ScriptRunRequest) =>
    ctx.pipeline.runScriptStream(req, (progress) => {
      const win = ctx.getWindow()
      if (win && !win.isDestroyed()) {
        win.webContents.send(IPC_CHANNELS.SCRIPT_PROGRESS, progress)
      }
    })
  )
  ipcMain.handle(IPC_CHANNELS.BACKUP_RUN, (_e, req: BackupRequest) => ctx.pipeline.runBackup(req))
  ipcMain.handle(
    IPC_CHANNELS.RESTORE_RUN,
    (_e, connectionId: string, database: string, filePath: string) =>
      ctx.pipeline.runScriptStream({ connectionId, database, filePath, skipErrors: true })
  )
  ipcMain.handle(IPC_CHANNELS.SYNC_DATA_RUN, (_e, req: DataSyncRequest) =>
    ctx.pipeline.runDataSync(req)
  )
  ipcMain.handle(IPC_CHANNELS.MOCK_DATA_RUN, (_e, req: MockDataRequest) =>
    ctx.pipeline.runMockData(req)
  )
  ipcMain.handle(
    IPC_CHANNELS.MIGRATION_GENERATE,
    (_e, req: SchemaDiffRequest, name: string, style: 'flyway' | 'prisma' | 'goose') =>
      ctx.pipeline.generateMigration(req, name, style)
  )
  ipcMain.handle(IPC_CHANNELS.SCHEDULER_LIST, () => ctx.store.listScheduledJobs())
  ipcMain.handle(
    IPC_CHANNELS.SCHEDULER_SAVE,
    (_e, job: Omit<ScheduledJob, 'id' | 'createdAt'> & { id?: string }) =>
      ctx.store.saveScheduledJob(job)
  )
  ipcMain.handle(IPC_CHANNELS.SCHEDULER_DELETE, (_e, id: string) =>
    ctx.store.deleteScheduledJob(id)
  )
  ipcMain.handle(IPC_CHANNELS.SCHEDULER_RUN_NOW, (_e, id: string) =>
    ctx.pipeline.runScheduledJobNow(id)
  )

  // ---- F061-F070: Dashboards, Docs & Profiling ----
  ipcMain.handle(IPC_CHANNELS.DASHBOARD_LIST, () => ctx.store.listDashboards())
  ipcMain.handle(
    IPC_CHANNELS.DASHBOARD_SAVE,
    (_e, dash: Omit<DashboardConfig, 'id' | 'updatedAt'> & { id?: string }) =>
      ctx.store.saveDashboard(dash)
  )
  ipcMain.handle(IPC_CHANNELS.DASHBOARD_DELETE, (_e, id: string) => ctx.store.deleteDashboard(id))
  ipcMain.handle(
    IPC_CHANNELS.DOCS_GENERATE,
    (_e, connectionId: string, database: string, format: 'markdown' | 'html', schema?: string) =>
      ctx.metaTools.generateDocs(connectionId, database, format, schema)
  )
  ipcMain.handle(IPC_CHANNELS.PROFILE_TABLE, (_e, connectionId: string, target: TableRef) =>
    ctx.metaTools.profileTable(connectionId, target)
  )

  // ---- F071-F080: Ops & Diagnostics ----
  ipcMain.handle(IPC_CHANNELS.OPS_SESSIONS, (_e, connectionId: string) =>
    ctx.ops.listSessions(connectionId)
  )
  ipcMain.handle(IPC_CHANNELS.OPS_KILL_SESSION, (_e, connectionId: string, sessionId: string) =>
    ctx.ops.killSession(connectionId, sessionId)
  )
  ipcMain.handle(IPC_CHANNELS.OPS_METRICS, (_e, connectionId: string) =>
    ctx.ops.getMetrics(connectionId)
  )
  ipcMain.handle(IPC_CHANNELS.OPS_SLOW_QUERIES, (_e, connectionId: string) =>
    ctx.ops.getSlowQueries(connectionId)
  )
  ipcMain.handle(IPC_CHANNELS.OPS_LOCKS, (_e, connectionId: string) =>
    ctx.ops.getLocks(connectionId)
  )
  ipcMain.handle(
    IPC_CHANNELS.OPS_INDEX_HEALTH,
    (_e, connectionId: string, database: string, schema?: string) =>
      ctx.ops.checkIndexHealth(connectionId, database, schema)
  )
  ipcMain.handle(IPC_CHANNELS.OPS_TABLE_BLOAT, (_e, connectionId: string, database: string) =>
    ctx.ops.checkTableBloat(connectionId, database)
  )
  ipcMain.handle(IPC_CHANNELS.OPS_OPTIMIZE_TABLE, (_e, connectionId: string, target: TableRef) =>
    ctx.ops.optimizeTable(connectionId, target)
  )
  ipcMain.handle(IPC_CHANNELS.OPS_SERVER_VARS, (_e, connectionId: string) =>
    ctx.ops.listServerVars(connectionId)
  )
  ipcMain.handle(IPC_CHANNELS.OPS_SERVER_VARS_DIFF, (_e, sourceId: string, targetId: string) =>
    ctx.ops.diffServerVars(sourceId, targetId)
  )
  ipcMain.handle(IPC_CHANNELS.OPS_USERS_PRIVILEGES, (_e, connectionId: string) =>
    ctx.ops.listUsersAndPrivileges(connectionId)
  )
  ipcMain.handle(IPC_CHANNELS.OPS_REPLICATION, (_e, connectionId: string) =>
    ctx.ops.getReplicationStatus(connectionId)
  )
  ipcMain.handle(IPC_CHANNELS.OPS_BENCHMARK, (_e, req: BenchmarkRequest) =>
    ctx.ops.runBenchmark(req)
  )

  // ---- F082: AI Schema RAG ----
  ipcMain.handle(
    IPC_CHANNELS.TOOLS_AI_SCHEMA_RAG,
    (_e, connectionId: string, database: string, question: string, schema?: string) =>
      ctx.ai.retrieveRelevantSchema(ctx.connections, connectionId, database, question, schema)
  )

  // ---- F092-F099: Workspaces, Git, Plugins, Diagnostics, Update ----
  ipcMain.handle(IPC_CHANNELS.WORKSPACES_LIST, () => ctx.store.listWorkspaces())
  ipcMain.handle(
    IPC_CHANNELS.WORKSPACES_SAVE,
    (_e, ws: Omit<WorkspaceSnapshot, 'id' | 'updatedAt'> & { id?: string }) =>
      ctx.store.saveWorkspace(ws)
  )
  ipcMain.handle(IPC_CHANNELS.WORKSPACES_DELETE, (_e, id: string) =>
    ctx.store.deleteWorkspace(id)
  )
  ipcMain.handle(IPC_CHANNELS.GIT_STATUS, (_e, dirPath: string) =>
    ctx.ecosystem.gitStatus(dirPath)
  )
  ipcMain.handle(
    IPC_CHANNELS.GIT_ACTION,
    (_e, dirPath: string, action: 'pull' | 'push' | 'commit' | 'diff', message?: string) =>
      ctx.ecosystem.gitAction(dirPath, action, message)
  )
  ipcMain.handle(IPC_CHANNELS.PLUGINS_LIST, () => ctx.ecosystem.listPlugins())
  ipcMain.handle(IPC_CHANNELS.PLUGINS_TOGGLE, (_e, id: string, enabled: boolean) =>
    ctx.ecosystem.togglePlugin(id, enabled)
  )
  ipcMain.handle(IPC_CHANNELS.PLUGINS_SCAN, () => ctx.ecosystem.scanPlugins())
  ipcMain.handle(IPC_CHANNELS.DIAG_EXPORT_BUNDLE, async () => {
    const win = ctx.getWindow()
    const res = await dialog.showSaveDialog(win ?? undefined!, {
      title: 'Export Redacted Diagnostic Bundle',
      defaultPath: 'dataharbor-diagnostics.json',
      filters: [{ name: 'JSON', extensions: ['json'] }]
    })
    if (res.canceled || !res.filePath) return null
    return ctx.ecosystem.exportDiagnosticBundle(res.filePath, app.getVersion())
  })
  ipcMain.handle(IPC_CHANNELS.APP_CHECK_UPDATE, () =>
    ctx.ecosystem.checkUpdate(app.getVersion())
  )

  // ---- F101-F150: v3 Enhancements ----
  ipcMain.handle(
    IPC_CHANNELS.V3_REDIS_TREE,
    async (_e, connectionId: string, database: string, delimiter = ':') => {
      const objs = await ctx.connections.listObjects(connectionId, database)
      return buildRedisNamespaceTree(objs.map((o) => o.name), delimiter)
    }
  )
  ipcMain.handle(IPC_CHANNELS.V3_TEMP_WRITE_WINDOW, (_e, connectionId: string, minutes: number) =>
    ctx.tempWriteWindows.unlock(connectionId, minutes)
  )
  ipcMain.handle(IPC_CHANNELS.V3_VERIFY_AUDIT_CHAIN, () =>
    verifyAuditHashChain(ctx.store.listAuditLogsWithHash(2000))
  )
  ipcMain.handle(IPC_CHANNELS.V3_PARAM_PRESETS_LIST, () => ctx.store.listParamPresets())
  ipcMain.handle(
    IPC_CHANNELS.V3_PARAM_PRESETS_SAVE,
    (_e, preset: Omit<QueryParamPreset, 'id' | 'updatedAt'> & { id?: string }) =>
      ctx.store.saveParamPreset(preset)
  )
  ipcMain.handle(IPC_CHANNELS.V3_SERVER_VARS_ALIGN_SQL, async (_e, sourceId: string, targetId: string) => {
    const diffs = await ctx.ops.diffServerVars(sourceId, targetId)
    const cfg = ctx.connections.getConfig(targetId)
    return generateServerVarAlignSql(diffs, cfg.dbType)
  })
  ipcMain.handle(IPC_CHANNELS.V3_EXPLAIN_DIFF, (_e, leftText: string, rightText: string) =>
    diffExplainPlans(leftText, rightText)
  )
  ipcMain.handle(
    IPC_CHANNELS.V3_HTML_SNAPSHOT,
    async (_e, title: string, columns: string[], rows: Record<string, SqlValue>[]) => {
      const win = ctx.getWindow()
      const res = await dialog.showSaveDialog(win ?? undefined!, {
        title: 'Save Read-Only HTML Snapshot',
        defaultPath: `${title.replace(/[^a-zA-Z0-9_-]/g, '_') || 'snapshot'}.html`,
        filters: [{ name: 'HTML', extensions: ['html'] }]
      })
      if (res.canceled || !res.filePath) return null
      writeFileSync(res.filePath, buildOfflineHtmlSnapshot(title, columns, rows), 'utf8')
      return res.filePath
    }
  )

  // ---- F151-F160: Governance ----
  ipcMain.handle(IPC_CHANNELS.GOV_DQ_LIST, () => ctx.store.listDqRules())
  ipcMain.handle(IPC_CHANNELS.GOV_DQ_SAVE, (_e, rule: Omit<DataQualityRule, 'id'> & { id?: string }) =>
    ctx.store.saveDqRule(rule)
  )
  ipcMain.handle(IPC_CHANNELS.GOV_DQ_RUN, (_e, connectionId: string) =>
    ctx.governance.runDataQualityChecks(connectionId, ctx.store.listDqRules())
  )
  ipcMain.handle(IPC_CHANNELS.GOV_PII_SCAN, (_e, connectionId: string, database: string, schema?: string) =>
    ctx.governance.scanPii(connectionId, database, schema)
  )
  ipcMain.handle(IPC_CHANNELS.GOV_MASKING_DUMP, async (_e, connectionId: string, database: string, filePath?: string) => {
    let out = filePath
    if (!out) {
      const win = ctx.getWindow()
      const res = await dialog.showSaveDialog(win ?? undefined!, {
        title: 'Save Masked Production Dump',
        defaultPath: `${database}_masked.sql`,
        filters: [{ name: 'SQL', extensions: ['sql'] }]
      })
      if (res.canceled || !res.filePath) throw new Error('Cancelled')
      out = res.filePath
    }
    return ctx.governance.runMaskingDump(connectionId, database, out)
  })
  ipcMain.handle(IPC_CHANNELS.GOV_DQ_DELETE, (_e, id: string) => ctx.store.deleteDqRule(id))
  ipcMain.handle(IPC_CHANNELS.GOV_LINEAGE, (_e, connectionId: string, database: string, schema?: string) =>
    ctx.governance.buildColumnLineage(connectionId, database, schema)
  )
  ipcMain.handle(IPC_CHANNELS.GOV_GLOSSARY_LIST, () => ctx.store.listGlossary())
  ipcMain.handle(
    IPC_CHANNELS.GOV_GLOSSARY_SAVE,
    (_e, term: Omit<BusinessMetricTerm, 'id' | 'updatedAt'> & { id?: string }) =>
      ctx.store.saveGlossary(term)
  )
  ipcMain.handle(IPC_CHANNELS.GOV_COLD_ARCHIVE, (_e, connectionId: string, database: string) =>
    ctx.governance.analyzeColdArchive(connectionId, database)
  )
  ipcMain.handle(IPC_CHANNELS.GOV_SEND_APPROVAL, (_e, webhookUrl: string, title: string, sql: string) =>
    ctx.governance.sendApprovalWebhook(webhookUrl, title, sql)
  )
  ipcMain.handle(IPC_CHANNELS.GOV_SCHEMA_LINT, (_e, connectionId: string, database: string, schema?: string) =>
    ctx.governance.lintSchemaDesign(connectionId, database, schema)
  )
  ipcMain.handle(IPC_CHANNELS.GOV_SQL_SECURITY_AUDIT, (_e, sql: string) =>
    ctx.governance.auditSqlSecurity(sql)
  )
  ipcMain.handle(
    IPC_CHANNELS.GOV_GDPR_PLAN,
    (_e, connectionId: string, database: string, identifierColumn: string, identifierValue: string) =>
      ctx.governance.generateGdprPlan(connectionId, database, identifierColumn, identifierValue)
  )

  // ---- F161-F180, F186: Cloud Native, Local Files & Federated Join ----
  ipcMain.handle(IPC_CHANNELS.CLOUD_DOCKER_DISCOVER, () => ctx.cloudNative.discoverDocker())
  ipcMain.handle(IPC_CHANNELS.CLOUD_DOCKER_CONTROL, (_e, containerId: string, action: 'start' | 'stop') =>
    ctx.cloudNative.controlDocker(containerId, action)
  )
  ipcMain.handle(IPC_CHANNELS.CLOUD_K8S_SERVICES, (_e, namespace?: string) =>
    ctx.cloudNative.listK8sServices(namespace)
  )
  ipcMain.handle(IPC_CHANNELS.CLOUD_ORM_MIGRATIONS, (_e, connectionId: string, database: string) =>
    ctx.cloudNative.inspectOrmMigrations(connectionId, database)
  )
  ipcMain.handle(IPC_CHANNELS.CLOUD_SHADOW_DB, (_e, connectionId: string, database: string) =>
    ctx.cloudNative.createShadowDb(connectionId, database)
  )
  ipcMain.handle(IPC_CHANNELS.CLOUD_MOCK_API_STATUS, () => ctx.cloudNative.getMockApiStatus())
  ipcMain.handle(
    IPC_CHANNELS.CLOUD_MOCK_API_TOGGLE,
    (_e, enable: boolean, connectionId?: string, target?: TableRef, port?: number) =>
      ctx.cloudNative.toggleMockApi(enable, connectionId, target, port)
  )
  ipcMain.handle(IPC_CHANNELS.CLOUD_SCAN_ENV, async (_e, dirPath?: string) => {
    let dir = dirPath
    if (!dir) {
      const win = ctx.getWindow()
      const res = await dialog.showOpenDialog(win ?? undefined!, {
        title: 'Select Project Folder to Scan .env / docker-compose.yml',
        properties: ['openDirectory']
      })
      if (res.canceled || !res.filePaths[0]) return []
      dir = res.filePaths[0]
    }
    return ctx.cloudNative.scanEnvFolder(dir)
  })
  ipcMain.handle(IPC_CHANNELS.CLOUD_DRAG_QUERY_FILE, (_e, filePath: string) =>
    ctx.cloudNative.dragQueryFile(filePath)
  )
  ipcMain.handle(IPC_CHANNELS.CLOUD_FEDERATED_JOIN, (_e, req: FederatedJoinRequest) =>
    ctx.cloudNative.runFederatedJoin(req)
  )

  // ---- F181-F190: Collaboration (Notebooks & Runbooks) ----
  ipcMain.handle(IPC_CHANNELS.COLLAB_NOTEBOOK_LIST, () => ctx.store.listNotebooks())
  ipcMain.handle(
    IPC_CHANNELS.COLLAB_NOTEBOOK_SAVE,
    (_e, nb: Omit<SqlNotebook, 'id' | 'updatedAt'> & { id?: string }) => ctx.store.saveNotebook(nb)
  )
  ipcMain.handle(IPC_CHANNELS.COLLAB_NOTEBOOK_DELETE, (_e, id: string) =>
    ctx.store.deleteNotebook(id)
  )
  ipcMain.handle(IPC_CHANNELS.COLLAB_RUNBOOK_LIST, () => ctx.store.listRunbooks())
  ipcMain.handle(
    IPC_CHANNELS.COLLAB_RUNBOOK_SAVE,
    (_e, rb: Omit<SqlRunbook, 'id' | 'updatedAt'> & { id?: string }) => ctx.store.saveRunbook(rb)
  )

  // ---- F191-F200: Desktop Native, Self-Perf & MCP Server ----
  ipcMain.handle(IPC_CHANNELS.NATIVE_DETACH_WINDOW, (_e, tabTitle: string) => {
    const win = new BrowserWindow({
      width: 1100,
      height: 760,
      title: `DataHarbor — ${tabTitle}`,
      backgroundColor: '#0c0e12',
      autoHideMenuBar: true,
      webPreferences: {
        preload: join(__dirname, '../preload/index.js'),
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true
      }
    })
    if (process.env['ELECTRON_RENDERER_URL']) {
      void win.loadURL(process.env['ELECTRON_RENDERER_URL'])
    } else {
      void win.loadFile(join(__dirname, '../renderer/index.html'))
    }
    return true
  })
  ipcMain.handle(IPC_CHANNELS.NATIVE_APP_PERF, () => {
    const mem = process.memoryUsage()
    return {
      rssMb: Math.round(mem.rss / 1024 / 1024),
      heapUsedMb: Math.round(mem.heapUsed / 1024 / 1024),
      activeDrivers: ctx.connections.getStatuses().filter((s) => s.connected).length,
      uptimeSeconds: Math.round(process.uptime()),
      platform: `${process.platform}/${process.arch}`,
      portableMode: ctx.portableMode
    }
  })
  ipcMain.handle(IPC_CHANNELS.NATIVE_MCP_STATUS, () => ctx.mcpServer.getStatus())
  ipcMain.handle(IPC_CHANNELS.NATIVE_MCP_TOGGLE, async (_e, enable: boolean, port?: number) => {
    const targetPort = port ?? ctx.store.getSettings().mcpServerPort ?? 17910
    if (enable) {
      ctx.store.saveSettings({ mcpServerEnabled: true, mcpServerPort: targetPort })
      return ctx.mcpServer.start(targetPort)
    }
    ctx.store.saveSettings({ mcpServerEnabled: false })
    return ctx.mcpServer.stop()
  })

  // ---- F201-F300: Pro Pure Features ----
  ipcMain.handle(
    IPC_CHANNELS.PRO_CLONE_TABLE,
    (_e, connectionId: string, source: TableRef, newTableName: string, copyData: boolean) =>
      ctx.proTools.cloneTable(connectionId, source, newTableName, copyData)
  )
  ipcMain.handle(
    IPC_CHANNELS.PRO_TRUNCATE_TABLE,
    (_e, connectionId: string, target: TableRef, resetAutoInc: boolean) =>
      ctx.proTools.truncateTable(connectionId, target, resetAutoInc)
  )
  ipcMain.handle(
    IPC_CHANNELS.PRO_RANDOM_SAMPLE,
    (_e, connectionId: string, target: TableRef, sampleSize: number) =>
      ctx.proTools.randomSample(connectionId, target, sampleSize)
  )
  ipcMain.handle(
    IPC_CHANNELS.PRO_DATA_DIFF,
    (_e, sourceConnId: string, sourceRef: TableRef, targetConnId: string, targetRef: TableRef, pkColumn: string) =>
      ctx.proTools.diffTableData(sourceConnId, sourceRef, targetConnId, targetRef, pkColumn)
  )
  ipcMain.handle(
    IPC_CHANNELS.PRO_FIND_DUPLICATES,
    (_e, connectionId: string, target: TableRef, keyColumns: string[], pkColumn: string) =>
      ctx.proTools.findDuplicates(connectionId, target, keyColumns, pkColumn)
  )
  ipcMain.handle(
    IPC_CHANNELS.PRO_FIND_ORPHANS,
    (_e, connectionId: string, childTarget: TableRef, childFkCol: string, parentTable: string, parentPkCol: string) =>
      ctx.proTools.findOrphans(connectionId, childTarget, childFkCol, parentTable, parentPkCol)
  )
  ipcMain.handle(
    IPC_CHANNELS.PRO_CLEAN_WHITESPACE_SQL,
    (_e, connectionId: string, target: TableRef, column: string) =>
      ctx.proTools.cleanWhitespaceSql(connectionId, target, column)
  )
  ipcMain.handle(
    IPC_CHANNELS.PRO_RECONCILE_TABLES,
    (
      _e,
      connectionId: string,
      database: string,
      leftTable: string,
      rightTable: string,
      joinKey: string,
      leftAmountCol: string,
      rightAmountCol: string
    ) => ctx.proTools.reconcileTables(connectionId, database, leftTable, rightTable, joinKey, leftAmountCol, rightAmountCol)
  )
  ipcMain.handle(
    IPC_CHANNELS.PRO_BIN_COLUMN,
    (_e, connectionId: string, target: TableRef, column: string, bins: number) =>
      ctx.proTools.binColumn(connectionId, target, column, bins)
  )
  ipcMain.handle(
    IPC_CHANNELS.PRO_CLIPBOARD_CREATE_TABLE,
    (_e, connectionId: string, database: string, tableName: string, rawText: string) =>
      ctx.proTools.clipboardCreateTable(connectionId, database, tableName, rawText)
  )
  ipcMain.handle(
    IPC_CHANNELS.PRO_EXPORT_SQLITE_PKG,
    async (_e, connectionId: string, database: string, tables: string[]) => {
      const win = ctx.getWindow()
      const res = await dialog.showSaveDialog(win ?? undefined!, {
        title: 'Export Portable SQLite Package',
        defaultPath: `${database}_bundle.sqlite`,
        filters: [{ name: 'SQLite', extensions: ['sqlite', 'db'] }]
      })
      if (res.canceled || !res.filePath) return null
      return ctx.proTools.exportTablesToSqlite(connectionId, database, tables, res.filePath)
    }
  )
  ipcMain.handle(
    IPC_CHANNELS.PRO_IMPORT_HTTP_API,
    (
      _e,
      connectionId: string,
      database: string,
      tableName: string,
      url: string,
      options?: { headers?: Record<string, string>; jsonPath?: string }
    ) => ctx.proTools.importHttpApi(connectionId, database, tableName, url, options)
  )
  ipcMain.handle(IPC_CHANNELS.PRO_AUTOINC_OVERFLOW, (_e, connectionId: string, database: string) =>
    ctx.proTools.scanAutoIncOverflow(connectionId, database)
  )
  ipcMain.handle(IPC_CHANNELS.PRO_UTF8MB4_MIGRATION, (_e, connectionId: string, database: string) =>
    ctx.proTools.generateUtf8mb4Migration(connectionId, database)
  )
  ipcMain.handle(IPC_CHANNELS.PRO_PG_EXTENSIONS, (_e, connectionId: string, database: string) =>
    ctx.proTools.listPgExtensions(connectionId, database)
  )
  ipcMain.handle(
    IPC_CHANNELS.PRO_REDIS_PREFIX_BATCH,
    (_e, connectionId: string, database: string, prefix: string, action: 'preview' | 'delete' | 'ttl', ttlSeconds?: number) =>
      ctx.proTools.redisPrefixBatch(connectionId, database, prefix, action, ttlSeconds)
  )
  ipcMain.handle(IPC_CHANNELS.PRO_REDIS_KEY_STATS, (_e, connectionId: string, database: string) =>
    ctx.proTools.redisKeyStats(connectionId, database)
  )
  ipcMain.handle(
    IPC_CHANNELS.PRO_SEARCH_DB_DATA,
    (_e, connectionId: string, database: string, keyword: string) =>
      ctx.proTools.searchDbData(connectionId, database, keyword)
  )
  ipcMain.handle(
    IPC_CHANNELS.PRO_INFER_VIRTUAL_FKS,
    (_e, connectionId: string, database: string, schema?: string) =>
      ctx.proTools.inferVirtualFks(connectionId, database, schema)
  )
  ipcMain.handle(
    IPC_CHANNELS.PRO_SHORTEST_JOIN_PATH,
    (_e, connectionId: string, database: string, fromTable: string, toTable: string, schema?: string) =>
      ctx.proTools.findShortestJoinPath(connectionId, database, fromTable, toTable, schema)
  )
  ipcMain.handle(
    IPC_CHANNELS.PRO_TABLE_SNAPSHOT_CAPTURE,
    (_e, connectionId: string, target: TableRef) =>
      ctx.proTools.captureTableSnapshot(connectionId, target)
  )
  ipcMain.handle(
    IPC_CHANNELS.PRO_TABLE_SNAPSHOT_DIFF,
    (_e, connectionId: string, target: TableRef, snapshotId: string) =>
      ctx.proTools.diffTableSnapshot(connectionId, target, snapshotId)
  )
  ipcMain.handle(IPC_CHANNELS.PRO_DAILY_REPORT, () => ctx.proTools.generateDailyReport())

  // ---- F301-F400: v4 Lab Pure Features ----
  ipcMain.handle(
    IPC_CHANNELS.V4_RUN_UNIT_TESTS,
    (_e, connectionId: string, database: string, tests: SqlUnitTestCase[]) =>
      ctx.v4Lab.runUnitTests(connectionId, database, tests)
  )
  ipcMain.handle(
    IPC_CHANNELS.V4_CHECK_IDEMPOTENCY,
    (_e, connectionId: string, database: string, sql: string) =>
      ctx.v4Lab.checkIdempotency(connectionId, database, sql)
  )
  ipcMain.handle(
    IPC_CHANNELS.V4_PROBE_BOUNDARIES,
    (_e, connectionId: string, database: string, sql: string, paramName: string) =>
      ctx.v4Lab.probeBoundaries(connectionId, database, sql, paramName)
  )
  ipcMain.handle(
    IPC_CHANNELS.V4_UNIQUE_CONFLICTS,
    (_e, connectionId: string, target: TableRef, columns: string[]) =>
      ctx.v4Lab.uniqueConflicts(connectionId, target, columns)
  )
  ipcMain.handle(
    IPC_CHANNELS.V4_NARROWING_CHECK,
    (_e, connectionId: string, target: TableRef, column: string, maxLen: number) =>
      ctx.v4Lab.narrowingCheck(connectionId, target, column, maxLen)
  )
  ipcMain.handle(
    IPC_CHANNELS.V4_NOT_NULL_CHECK,
    (_e, connectionId: string, target: TableRef, column: string, defaultVal: string) =>
      ctx.v4Lab.notNullCheck(connectionId, target, column, defaultVal)
  )
  ipcMain.handle(
    IPC_CHANNELS.V4_VERTICAL_SPLIT_DDL,
    (_e, connectionId: string, target: TableRef, coldColumns: string[]) =>
      ctx.v4Lab.verticalSplitDdl(connectionId, target, coldColumns)
  )
  ipcMain.handle(
    IPC_CHANNELS.V4_HORIZONTAL_SHARD_DDL,
    (_e, connectionId: string, target: TableRef, shardCount: number) =>
      ctx.v4Lab.horizontalShardDdl(connectionId, target, shardCount)
  )
  ipcMain.handle(
    IPC_CHANNELS.V4_SOFT_DELETE_DDL,
    (_e, connectionId: string, target: TableRef) => ctx.v4Lab.softDeleteDdl(connectionId, target)
  )
  ipcMain.handle(
    IPC_CHANNELS.V4_SCAN_MISSING_AUDIT_COLS,
    (_e, connectionId: string, database: string) =>
      ctx.v4Lab.scanMissingAuditCols(connectionId, database)
  )
  ipcMain.handle(
    IPC_CHANNELS.V4_ONLINE_OSC_CMD,
    (_e, connectionId: string, target: TableRef, alterClause: string, tool: 'gh-ost' | 'pt-osc') =>
      ctx.v4Lab.onlineOscCmd(connectionId, target, alterClause, tool)
  )
  ipcMain.handle(
    IPC_CHANNELS.V4_SCAN_ZOMBIE_TABLES,
    (_e, connectionId: string, database: string) => ctx.v4Lab.scanZombieTables(connectionId, database)
  )
  ipcMain.handle(IPC_CHANNELS.V4_AUDIT_WEAK_ACCOUNTS, (_e, connectionId: string) =>
    ctx.v4Lab.auditWeakAccounts(connectionId)
  )
  ipcMain.handle(
    IPC_CHANNELS.V4_SCAN_BROKEN_VIEWS,
    (_e, connectionId: string, database: string) => ctx.v4Lab.scanBrokenViews(connectionId, database)
  )
  ipcMain.handle(IPC_CHANNELS.V4_SCAN_IDLE_LEAKS, (_e, connectionId: string) =>
    ctx.v4Lab.scanIdleLeaks(connectionId)
  )
  ipcMain.handle(
    IPC_CHANNELS.V4_CHECK_CASE_SENSITIVITY,
    (_e, connectionId: string, database: string) =>
      ctx.v4Lab.checkCaseSensitivity(connectionId, database)
  )
  ipcMain.handle(IPC_CHANNELS.V4_CHECK_PG_XID, (_e, connectionId: string) =>
    ctx.v4Lab.checkPgXid(connectionId)
  )
  ipcMain.handle(IPC_CHANNELS.V4_BROADCAST_QUERY, (_e, connectionIds: string[], sql: string) =>
    ctx.v4Lab.broadcastQuery(connectionIds, sql)
  )
  ipcMain.handle(
    IPC_CHANNELS.V4_MERGE_SQLITE_FILES,
    (_e, fileA: string, fileB: string, outFile: string) =>
      ctx.v4Lab.mergeSqliteFiles(fileA, fileB, outFile)
  )
  ipcMain.handle(IPC_CHANNELS.V4_EXPORT_DDL_TREE, async (_e, connectionId: string, database: string) => {
    const win = ctx.getWindow()
    const res = await dialog.showOpenDialog(win ?? undefined!, {
      title: 'Select Output Folder for Git-Friendly DDL Tree',
      properties: ['openDirectory', 'createDirectory']
    })
    if (res.canceled || !res.filePaths[0]) return null
    return ctx.v4Lab.exportDdlTree(connectionId, database, res.filePaths[0])
  })

  // ---- v5 Frontier Suite (N001-N100) ----
  ipcMain.handle(IPC_CHANNELS.V5_VECTOR_SEARCH, (_e, records, query, metric, topK) =>
    ctx.v5Frontier.vectorSearch(records, query, metric, topK)
  )
  ipcMain.handle(IPC_CHANNELS.V5_TUNE_VECTOR_INDEX, (_e, params) =>
    ctx.v5Frontier.tuneVectorIndex(params)
  )
  ipcMain.handle(IPC_CHANNELS.V5_PROJECT_VECTORS_2D, (_e, records) =>
    ctx.v5Frontier.projectVectors2d(records)
  )
  ipcMain.handle(IPC_CHANNELS.V5_CHUNK_DOCUMENT, (_e, text, strategy, chunkSize, overlap) =>
    ctx.v5Frontier.chunkDocument(text, strategy, chunkSize, overlap)
  )
  ipcMain.handle(IPC_CHANNELS.V5_HYBRID_RRF, (_e, bm25Ids, vectorIds, k) =>
    ctx.v5Frontier.hybridSearchRrf(bm25Ids, vectorIds, k)
  )
  ipcMain.handle(IPC_CHANNELS.V5_QUANTIZE_SIM, (_e, vectors, mode) =>
    ctx.v5Frontier.simulateQuantization(vectors, mode)
  )
  ipcMain.handle(IPC_CHANNELS.V5_DEBEZIUM_CFG, (_e, params) =>
    ctx.v5Frontier.generateDebeziumConfig(params)
  )
  ipcMain.handle(IPC_CHANNELS.V5_STREAM_WINDOWS, (_e, events, windowType, sizeSec) =>
    ctx.v5Frontier.simulateStreamWindows(events, windowType, sizeSec)
  )
  ipcMain.handle(IPC_CHANNELS.V5_SCHEMA_COMPAT, (_e, oldFields, newFields, mode) =>
    ctx.v5Frontier.checkSchemaCompatibility(oldFields, newFields, mode)
  )
  ipcMain.handle(IPC_CHANNELS.V5_STREAM_IDEMPOTENCY, (_e, events) =>
    ctx.v5Frontier.detectStreamIdempotency(events)
  )
  ipcMain.handle(IPC_CHANNELS.V5_INSPECT_COLUMNAR, (_e, filePath: string) =>
    ctx.v5Frontier.inspectColumnarFile(filePath)
  )
  ipcMain.handle(IPC_CHANNELS.V5_PARSE_ICEBERG, (_e, jsonStr: string) =>
    ctx.v5Frontier.parseIcebergMetadata(jsonStr)
  )
  ipcMain.handle(IPC_CHANNELS.V5_LAKEHOUSE_OPS, (_e, req) =>
    ctx.v5Frontier.simulateLakehouseOps(req)
  )
  ipcMain.handle(IPC_CHANNELS.V5_CSFLE_TRANSFORM, (_e, value: string, keySeed: string, mode: 'encrypt' | 'decrypt') =>
    ctx.v5Frontier.csfleTransform(value, keySeed, mode)
  )
  ipcMain.handle(IPC_CHANNELS.V5_BLIND_INDEX, (_e, value: string, hmacSecret: string, table?: string, col?: string) =>
    ctx.v5Frontier.generateBlindIndex(value, hmacSecret, table, col)
  )
  ipcMain.handle(IPC_CHANNELS.V5_DIFF_PRIVACY, (_e, trueValue: number, sensitivity: number, epsilon: number, mechanism?: 'laplace' | 'gaussian') =>
    ctx.v5Frontier.simulateDifferentialPrivacy(trueValue, sensitivity, epsilon, mechanism)
  )
  ipcMain.handle(IPC_CHANNELS.V5_K_ANONYMITY, (_e, rows, quasiIdentifiers, sensitiveCol) =>
    ctx.v5Frontier.auditKAnonymity(rows, quasiIdentifiers, sensitiveCol)
  )
  ipcMain.handle(IPC_CHANNELS.V5_MERKLE_TREE, (_e, rows) => ctx.v5Frontier.buildMerkleTree(rows))
  ipcMain.handle(IPC_CHANNELS.V5_LEDGER_VERIFY, (_e, entries) => ctx.v5Frontier.verifyLedgerChain(entries))
  ipcMain.handle(IPC_CHANNELS.V5_WATERMARK_ROWS, (_e, values: number[], recipientId: string) =>
    ctx.v5Frontier.watermarkNumericRows(values, recipientId)
  )
  ipcMain.handle(IPC_CHANNELS.V5_HOMOMORPHIC_SUM, (_e, values: number[]) =>
    ctx.v5Frontier.homomorphicSumDemo(values)
  )
  ipcMain.handle(IPC_CHANNELS.V5_CREATE_DB_BRANCH, (_e, connectionId: string, branchName: string) =>
    ctx.v5Frontier.createDbBranch(connectionId, branchName)
  )
  ipcMain.handle(IPC_CHANNELS.V5_LIST_DB_BRANCHES, (_e, connectionId: string) =>
    ctx.v5Frontier.listDbBranches(connectionId)
  )

  // ---- v6 Enterprise Platform (V601-V700) ----
  ipcMain.handle(IPC_CHANNELS.V6_XINCHUANG_TRANSPILE, (_e, sql: string, src: XinchuangDialect, tgt: XinchuangDialect) =>
    ctx.v6Enterprise.transpileXinchuangDdl(sql, src, tgt)
  )
  ipcMain.handle(IPC_CHANNELS.V6_XINCHUANG_SCAN, (_e, sql: string, src: XinchuangDialect, tgt: XinchuangDialect) =>
    ctx.v6Enterprise.scanXinchuangCompatibility(sql, src, tgt)
  )
  ipcMain.handle(IPC_CHANNELS.V6_XINCHUANG_SM_CRYPTO, (_e, alg, action, text, key) =>
    ctx.v6Enterprise.smCryptoTransform(alg, action, text, key)
  )
  ipcMain.handle(IPC_CHANNELS.V6_AGENT_EXPLORE, (_e, q, sql, hint, maxTurns) =>
    ctx.v6Enterprise.runReflectiveSqlAgent(q, sql, hint, maxTurns)
  )
  ipcMain.handle(IPC_CHANNELS.V6_AGENT_ATTRIBUTION, (_e, baseRows, curRows, dims, metric) =>
    ctx.v6Enterprise.computeAttributionTree(baseRows, curRows, dims, metric)
  )
  ipcMain.handle(IPC_CHANNELS.V6_AGENT_REPORT, (_e, title, fmt, summary, metrics, snippets) =>
    ctx.v6Enterprise.generateBusinessReport(title, fmt, summary, metrics, snippets)
  )
  ipcMain.handle(IPC_CHANNELS.V6_CHAOS_RUN, (_e, scenario, params) =>
    ctx.v6Enterprise.runChaosScenario(scenario, params)
  )
  ipcMain.handle(IPC_CHANNELS.V6_CHAOS_POSTMORTEM, (_e, title, sev, timeline, slowSqls) =>
    ctx.v6Enterprise.generatePostmortem(title, sev, timeline, slowSqls)
  )
  ipcMain.handle(IPC_CHANNELS.V6_LOWCODE_SPEC, (_e, tbl, cols) =>
    ctx.v6Enterprise.buildLowCodeAdminSpec(tbl, cols)
  )
  ipcMain.handle(IPC_CHANNELS.V6_LOWCODE_ACTION_SQL, (_e, tbl, pk, action, ids, payload) =>
    ctx.v6Enterprise.buildLowCodeActionSql(tbl, pk, action, ids, payload)
  )
  ipcMain.handle(IPC_CHANNELS.V6_LINEAGE_PARSE, (_e, sqlScripts: string) =>
    ctx.v6Enterprise.parseColumnLineage(sqlScripts)
  )
  ipcMain.handle(IPC_CHANNELS.V6_CONTRACT_VALIDATE, (_e, yaml, cols) =>
    ctx.v6Enterprise.validateDataContract(yaml, cols)
  )
  ipcMain.handle(IPC_CHANNELS.V6_SYNTH_GENERATE, (_e, template, rowCount, salt) =>
    ctx.v6Enterprise.generateSyntheticDataset(template, rowCount, salt)
  )
  ipcMain.handle(IPC_CHANNELS.V6_SYNTH_KS_EVAL, (_e, src, synth) =>
    ctx.v6Enterprise.evaluateKsFidelity(src, synth)
  )
  ipcMain.handle(IPC_CHANNELS.V6_PROXY_START, (_e, listenPort, targetHost, targetPort, protocol) =>
    ctx.v6Enterprise.startSqlProxy(listenPort, targetHost, targetPort, protocol)
  )
  ipcMain.handle(IPC_CHANNELS.V6_PROXY_STOP, () => ctx.v6Enterprise.stopSqlProxy())
  ipcMain.handle(IPC_CHANNELS.V6_PROXY_STATUS, () => ctx.v6Enterprise.getSqlProxyStatus())
  ipcMain.handle(IPC_CHANNELS.V6_PROXY_ANALYZE, (_e, packets, speed) =>
    ctx.v6Enterprise.analyzeCapturedTraffic(packets, speed)
  )
  ipcMain.handle(IPC_CHANNELS.V6_OFFLINE_MERGE, (_e, pk, baseRows, localRows, remoteRows) =>
    ctx.v6Enterprise.threeWayMergeRows(pk, baseRows, localRows, remoteRows)
  )
  ipcMain.handle(IPC_CHANNELS.V6_CRDT_SIM, (_e, crdtType, a, b) =>
    ctx.v6Enterprise.simulateCrdtMerge(crdtType, a, b)
  )
  ipcMain.handle(IPC_CHANNELS.V6_GIS_TRANSFORM, (_e, points, fromCrs, toCrs) =>
    ctx.v6Enterprise.transformCoordinates(points, fromCrs, toCrs)
  )
  ipcMain.handle(IPC_CHANNELS.V6_GIS_GEOFENCE_SQL, (_e, dialect, tbl, col, fenceType, pts, radius) =>
    ctx.v6Enterprise.buildGeofenceSql(dialect, tbl, col, fenceType, pts, radius)
  )
  ipcMain.handle(IPC_CHANNELS.V6_GIS_TRAJECTORY, (_e, points) =>
    ctx.v6Enterprise.analyzeTrajectory(points)
  )
  ipcMain.handle(IPC_CHANNELS.V6_WORKFLOW_RUN, (_e, nodes, edges) =>
    ctx.v6Enterprise.runWorkflowDag(nodes, edges)
  )
  ipcMain.handle(IPC_CHANNELS.V6_ECOSYSTEM_BUILD, (_e, kind, options) =>
    ctx.v6Enterprise.buildEcosystemArtifact(kind, options)
  )

  // ---- Core Objects, DB/Schema & DCL Management (G001-G040) ----
  ipcMain.handle(IPC_CHANNELS.OBJ_GET_DEFINITION, (_e, connectionId, database, objType, objName, schema) =>
    ctx.metaTools.getObjectDefinition(connectionId, database, objType, objName, schema)
  )
  ipcMain.handle(IPC_CHANNELS.OBJ_RUN_ROUTINE, (_e, connectionId, database, objType, objName, args, schema) =>
    ctx.metaTools.executeRoutine(connectionId, database, objType, objName, args, schema)
  )
  ipcMain.handle(IPC_CHANNELS.OBJ_MANAGE_ACTION, (_e, connectionId, database, action, objType, objName, options) =>
    ctx.metaTools.manageObject(connectionId, database, action, objType, objName, options)
  )
  ipcMain.handle(IPC_CHANNELS.DB_MANAGE_ACTION, (_e, connectionId, action, name, options) =>
    ctx.metaTools.manageDatabase(connectionId, action, name, options)
  )
  ipcMain.handle(IPC_CHANNELS.DCL_LIST_USERS, (_e, connectionId) => ctx.metaTools.listUsers(connectionId))
  ipcMain.handle(IPC_CHANNELS.DCL_EXECUTE, (_e, connectionId, sql) => ctx.metaTools.executeDcl(connectionId, sql))

  // ---- DataHarbor Canvas Studio ----
  ipcMain.handle(IPC_CHANNELS.CANVAS_LIST, () => ctx.canvas.listProjects())
  ipcMain.handle(IPC_CHANNELS.CANVAS_SAVE, (_e, project: CanvasProject) => ctx.canvas.saveProject(project))
  ipcMain.handle(IPC_CHANNELS.CANVAS_DELETE, (_e, id: string) => ctx.canvas.deleteProject(id))
  ipcMain.handle(IPC_CHANNELS.CANVAS_EXPORT_HTML, async (_e, project: CanvasProject) => {
    const win = ctx.getWindow()
    const safeName = (project.name || 'dataharbor-screen').replace(/[^a-zA-Z0-9\u4e00-\u9fa5_-]/g, '_')
    const res = await dialog.showSaveDialog(win ?? undefined!, {
      title: 'Export Standalone Offline Interactive HTML Screen',
      defaultPath: `${safeName}.html`,
      filters: [{ name: 'Interactive HTML Screen', extensions: ['html'] }]
    })
    if (res.canceled || !res.filePath) return null
    const html = ctx.canvas.buildStandaloneInteractiveHtml(project)
    writeFileSync(res.filePath, html, 'utf8')
    return { filePath: res.filePath, sizeBytes: Buffer.byteLength(html, 'utf8') }
  })
  ipcMain.handle(IPC_CHANNELS.CANVAS_EXPORT_PDF, async (_e, project: CanvasProject) => {
    const win = ctx.getWindow()
    const safeName = (project.name || 'dataharbor-report').replace(/[^a-zA-Z0-9\u4e00-\u9fa5_-]/g, '_')
    const res = await dialog.showSaveDialog(win ?? undefined!, {
      title: 'Export Vector Multi-Page PDF Report',
      defaultPath: `${safeName}.pdf`,
      filters: [{ name: 'PDF Document', extensions: ['pdf'] }]
    })
    if (res.canceled || !res.filePath) return null
    const html = ctx.canvas.buildStandaloneInteractiveHtml(project)
    const printWin = new BrowserWindow({
      show: false,
      width: project.width,
      height: project.height,
      webPreferences: { contextIsolation: true, nodeIntegration: false }
    })
    try {
      await printWin.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(html)}`)
      const pdfBuf = await printWin.webContents.printToPDF({
        printBackground: true,
        landscape: project.mode === 'screen',
        pageSize: 'A4'
      })
      writeFileSync(res.filePath, pdfBuf)
      return { filePath: res.filePath, sizeBytes: pdfBuf.length }
    } finally {
      printWin.destroy()
    }
  })
  ipcMain.handle(IPC_CHANNELS.CANVAS_EXPORT_FILE, async (_e, project: CanvasProject) => {
    const win = ctx.getWindow()
    const safeName = (project.name || 'dataharbor-canvas').replace(/[^a-zA-Z0-9\u4e00-\u9fa5_-]/g, '_')
    const res = await dialog.showSaveDialog(win ?? undefined!, {
      title: 'Save .dhcanvas Project File',
      defaultPath: `${safeName}.dhcanvas`,
      filters: [{ name: 'DataHarbor Canvas Project', extensions: ['dhcanvas', 'json'] }]
    })
    if (res.canceled || !res.filePath) return null
    writeFileSync(res.filePath, JSON.stringify(project, null, 2), 'utf8')
    return { filePath: res.filePath }
  })
  ipcMain.handle(IPC_CHANNELS.CANVAS_IMPORT_FILE, async () => {
    const win = ctx.getWindow()
    const res = await dialog.showOpenDialog(win ?? undefined!, {
      title: 'Open .dhcanvas Project File',
      properties: ['openFile'],
      filters: [{ name: 'DataHarbor Canvas Project', extensions: ['dhcanvas', 'json'] }]
    })
    if (res.canceled || !res.filePaths[0]) return null
    return JSON.parse(readFileSync(res.filePaths[0], 'utf8')) as CanvasProject
  })
  ipcMain.handle(IPC_CHANNELS.CANVAS_AI_GENERATE, (_e, prompt: string, dataset: CanvasDataset, themeId: CanvasThemeId) =>
    ctx.canvas.generateAiLayout(prompt, dataset, themeId)
  )
  ipcMain.handle(IPC_CHANNELS.CANVAS_AI_BEAUTIFY, (_e, project: CanvasProject) =>
    ctx.canvas.aiBeautifyAndSummarize(project)
  )
  ipcMain.handle(IPC_CHANNELS.CANVAS_LAN_SHARE, async (_e, project: CanvasProject) => {
    const status = ctx.httpServer.getStatus()
    if (!status.running) {
      await ctx.httpServer.start(ctx.store.getSettings().httpServerPort || 17890)
    }
    const html = ctx.canvas.buildStandaloneInteractiveHtml(project)
    const reg = ctx.httpServer.registerSharedScreen(project.id || 'live', html)
    const lanIp = ctx.canvas.getLanIpv4()
    return {
      ...reg,
      lanUrl: reg.url.replace('127.0.0.1', lanIp)
    }
  })
}
