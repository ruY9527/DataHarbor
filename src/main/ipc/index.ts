import { app, dialog, ipcMain, type BrowserWindow } from 'electron'
import { writeFileSync } from 'node:fs'
import { IPC_CHANNELS } from '@shared/ipc-channels'
import type {
  AiAssistRequest,
  AiConfigInput,
  AppSettings,
  CellMutation,
  CommitMutationsRequest,
  ConnectionConfig,
  ConnectionInput,
  ExportFormat,
  ExportRequest,
  ExportedConnectionConfig,
  PageRequest,
  QueryRequest,
  SavedSnippet,
  SchemaDiffRequest,
  TabRecord,
  TableDesignerChange,
  TableRef
} from '@shared/types'
import type { LocalStore } from '../storage/local-store'
import type { ConnectionManager } from '../core/connection-manager'
import type { MetadataCache } from '../core/metadata-cache'
import type { QueryExecutor } from '../core/query-executor'
import type { ExportEngine } from '../core/export-engine'
import type { SchemaDiffService } from '../core/schema-diff'
import type { ErGraphBuilder } from '../core/er-builder'
import type { AiAssistantService } from '../core/ai-assistant'
import type { StandaloneHttpServer } from '../core/http-server'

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
  getWindow: () => BrowserWindow | null
}

function buildTempConfig(input: ConnectionInput, existing?: ConnectionConfig | null): ConnectionConfig {
  const now = Date.now()
  return {
    id: input.id ?? 'temp-test',
    groupId: input.groupId ?? existing?.groupId ?? null,
    name: input.name || 'Test',
    dbType: input.dbType,
    host: input.host ?? existing?.host ?? '',
    port:
      input.port ??
      existing?.port ??
      (input.dbType === 'postgres' ? 5432 : input.dbType === 'mysql' ? 3306 : 0),
    username: input.username ?? existing?.username ?? '',
    defaultDb: input.defaultDb ?? existing?.defaultDb ?? '',
    filePath: input.filePath ?? existing?.filePath ?? '',
    envTag: input.envTag ?? existing?.envTag ?? 'local',
    color: input.color ?? existing?.color ?? '#22c55e',
    readOnly: Boolean(input.readOnly),
    sslConfig: input.sslConfig ?? existing?.sslConfig,
    sshConfig: input.sshConfig ?? existing?.sshConfig,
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
    return ctx.connections.testConnection(config, {
      password: input.password || storedSecret.password,
      sshPassword: input.sshPassword || storedSecret.sshPassword,
      sshPassphrase: input.sshPassphrase || storedSecret.sshPassphrase
    })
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
      const res = await dialog.showSaveDialog(win ?? undefined!, {
        title: `Export as ${format.toUpperCase()}`,
        defaultPath: `${defaultName}.${format}`,
        filters: [{ name: format.toUpperCase(), extensions: [format] }]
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

  // Suppress unused import warnings in case electron app helpers are checked
  void app
}
