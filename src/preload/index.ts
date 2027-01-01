import { contextBridge, ipcRenderer } from 'electron'
import { IPC_CHANNELS } from '@shared/ipc-channels'
import type {
  AiAssistRequest,
  AiConfigInput,
  AppSettings,
  CellMutation,
  CommitMutationsRequest,
  ConnectionInput,
  ConnectionStatusInfo,
  DataHarborApi,
  ExportFormat,
  ExportRequest,
  PageRequest,
  QueryRequest,
  SavedSnippet,
  SchemaDiffRequest,
  TabRecord,
  TableDesignerChange,
  TableRef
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
    pickSqliteFile: () => ipcRenderer.invoke(IPC_CHANNELS.CONN_PICK_SQLITE_FILE)
  },
  metadata: {
    listDatabases: (connectionId: string, refresh?: boolean) =>
      ipcRenderer.invoke(IPC_CHANNELS.META_LIST_DATABASES, connectionId, refresh),
    listObjects: (connectionId: string, database: string, schema?: string, refresh?: boolean) =>
      ipcRenderer.invoke(IPC_CHANNELS.META_LIST_OBJECTS, connectionId, database, schema, refresh),
    describeTable: (connectionId: string, target: TableRef, refresh?: boolean) =>
      ipcRenderer.invoke(IPC_CHANNELS.META_DESCRIBE_TABLE, connectionId, target, refresh),
    getTableDdl: (connectionId: string, target: TableRef) =>
      ipcRenderer.invoke(IPC_CHANNELS.META_GET_TABLE_DDL, connectionId, target),
    autocomplete: (connectionId: string, database: string, schema?: string) =>
      ipcRenderer.invoke(IPC_CHANNELS.META_AUTOCOMPLETE, connectionId, database, schema),
    invalidate: (connectionId: string) => ipcRenderer.invoke(IPC_CHANNELS.META_INVALIDATE, connectionId)
  },
  query: {
    execute: (connectionId: string, req: QueryRequest) =>
      ipcRenderer.invoke(IPC_CHANNELS.QUERY_EXECUTE, connectionId, req),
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
      ipcRenderer.invoke(IPC_CHANNELS.QUERY_APPLY_TABLE_DDL, connectionId, change)
  },
  export: {
    pickSavePath: (defaultName: string, format: ExportFormat) =>
      ipcRenderer.invoke(IPC_CHANNELS.EXPORT_PICK_SAVE_PATH, defaultName, format),
    run: (req: ExportRequest) => ipcRenderer.invoke(IPC_CHANNELS.EXPORT_RUN, req)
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
    httpServerStatus: () => ipcRenderer.invoke(IPC_CHANNELS.TOOLS_HTTP_STATUS),
    httpServerToggle: (enable: boolean, port?: number) =>
      ipcRenderer.invoke(IPC_CHANNELS.TOOLS_HTTP_TOGGLE, enable, port)
  },
  settings: {
    get: () => ipcRenderer.invoke(IPC_CHANNELS.SETTINGS_GET),
    save: (partial: Partial<AppSettings>) => ipcRenderer.invoke(IPC_CHANNELS.SETTINGS_SAVE, partial)
  },
  onConnectionStatus: (callback: (status: ConnectionStatusInfo) => void) => {
    const listener = (_event: Electron.IpcRendererEvent, status: ConnectionStatusInfo): void => {
      callback(status)
    }
    ipcRenderer.on(IPC_CHANNELS.CONN_STATUS_CHANGED, listener)
    return () => {
      ipcRenderer.removeListener(IPC_CHANNELS.CONN_STATUS_CHANGED, listener)
    }
  }
}

contextBridge.exposeInMainWorld('api', api)
