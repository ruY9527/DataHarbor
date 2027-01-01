import { create } from 'zustand'
import type {
  AiConfig,
  AppSettings,
  ConnectionConfig,
  ConnectionGroup,
  ConnectionInput,
  ConnectionStatusInfo,
  DatabaseMeta,
  DriverCapabilities,
  ExplainResult,
  HttpServerStatus,
  ObjectMeta,
  QueryHistoryEntry,
  QueryResult,
  SavedSnippet,
  TabRecord,
  TabType,
  TableRef,
  TableSchema
} from '@shared/types'
import { genId } from '../lib/utils'

export type BottomTab = 'messages' | 'history' | 'snippets' | 'explain'

export type ModalType =
  | null
  | 'connection'
  | 'commandPalette'
  | 'settings'
  | 'ai'
  | 'export'

export interface ExportTargetContext {
  connectionId: string
  target?: TableRef
  sql?: string
  database?: string
  schema?: string
  defaultName: string
}

export interface ToastItem {
  id: string
  level: 'info' | 'success' | 'error' | 'warn'
  text: string
}

export interface LogMessage {
  id: string
  level: 'info' | 'success' | 'error' | 'warn'
  text: string
  sql?: string
  durationMs?: number
  timestamp: number
}

export interface TabRuntime {
  result: QueryResult | null
  loading: boolean
  activeQueryId: string | null
  error: string | null
  page: number
  pageSize: number
  sortColumn?: string
  sortDirection?: 'asc' | 'desc'
  filterClause: string
  ddlText?: string
  tableSchema?: TableSchema | null
  dirtyEdits: Record<string, Record<string, string | number | boolean | null>>
  deletedRowKeys: string[]
  newRows: Record<string, string | number | boolean | null>[]
}

const DEFAULT_RUNTIME: TabRuntime = {
  result: null,
  loading: false,
  activeQueryId: null,
  error: null,
  page: 1,
  pageSize: 1000,
  filterClause: '',
  dirtyEdits: {},
  deletedRowKeys: [],
  newRows: []
}

interface WorkbenchState {
  // Connections & Metadata
  groups: ConnectionGroup[]
  connections: ConnectionConfig[]
  statuses: Record<string, ConnectionStatusInfo>
  capabilities: Record<string, DriverCapabilities>
  databasesByConn: Record<string, DatabaseMeta[]>
  objectsByKey: Record<string, ObjectMeta[]>
  columnsByKey: Record<string, TableSchema>
  activeConnectionId: string | null
  activeDatabase: string
  activeSchema?: string

  // Tabs
  tabs: TabRecord[]
  activeTabId: string | null
  tabRuntime: Record<string, TabRuntime>

  // History & Snippets
  history: QueryHistoryEntry[]
  snippets: SavedSnippet[]
  messages: LogMessage[]
  toasts: ToastItem[]
  lastExplain: ExplainResult | null

  // UI & Settings
  settings: AppSettings
  aiConfig: AiConfig
  httpStatus: HttpServerStatus
  drawerOpen: boolean
  drawerTab: BottomTab
  modal: ModalType
  editingConnection: ConnectionConfig | null
  exportContext: ExportTargetContext | null

  // Actions
  init: () => Promise<void>
  refreshConnections: () => Promise<void>
  saveConnection: (input: ConnectionInput) => Promise<ConnectionConfig>
  deleteConnection: (id: string) => Promise<void>
  saveGroup: (name: string, id?: string) => Promise<void>
  deleteGroup: (id: string) => Promise<void>
  connect: (id: string) => Promise<void>
  disconnect: (id: string) => Promise<void>
  loadDatabases: (connectionId: string, refresh?: boolean) => Promise<DatabaseMeta[]>
  loadObjects: (
    connectionId: string,
    database: string,
    schema?: string,
    refresh?: boolean
  ) => Promise<ObjectMeta[]>
  loadTableSchema: (connectionId: string, ref: TableRef, refresh?: boolean) => Promise<TableSchema>
  setActiveContext: (connectionId: string | null, database?: string, schema?: string) => void

  // Tab actions
  openSqlTab: (connectionId?: string | null, database?: string, sql?: string, title?: string) => void
  openTableTab: (connectionId: string, ref: TableRef) => Promise<void>
  openDdlTab: (connectionId: string, ref: TableRef) => Promise<void>
  openDesignerTab: (connectionId: string, ref: TableRef, isNew?: boolean) => void
  openErTab: (connectionId: string, database: string, schema?: string) => void
  openDiffTab: () => void
  closeTab: (id: string) => void
  setActiveTab: (id: string) => void
  updateTabSql: (id: string, sql: string) => void
  updateTabRuntime: (id: string, partial: Partial<TabRuntime>) => void
  persistTabs: () => void

  // Query execution
  executeTabQuery: (tabId: string, sqlOverride?: string) => Promise<void>
  cancelTabQuery: (tabId: string) => Promise<void>
  fetchTabPage: (tabId: string, page?: number, extra?: Partial<TabRuntime>) => Promise<void>
  explainTabQuery: (tabId: string, sqlOverride?: string) => Promise<void>

  // History & Snippets & Logs
  refreshHistory: (search?: string) => Promise<void>
  clearHistory: () => Promise<void>
  refreshSnippets: () => Promise<void>
  saveSnippet: (snippet: Omit<SavedSnippet, 'id' | 'updatedAt'> & { id?: string }) => Promise<void>
  deleteSnippet: (id: string) => Promise<void>
  addMessage: (msg: Omit<LogMessage, 'id' | 'timestamp'>) => void
  pushToast: (toast: Omit<ToastItem, 'id'>) => void
  dismissToast: (id: string) => void
  clearMessages: () => void

  // UI controls
  setDrawerOpen: (open: boolean) => void
  setDrawerTab: (tab: BottomTab) => void
  setModal: (modal: ModalType, connection?: ConnectionConfig | null) => void
  openExportModal: (ctx: ExportTargetContext) => void
  updateSettings: (partial: Partial<AppSettings>) => Promise<void>
  refreshAiConfig: () => Promise<void>
  refreshHttpStatus: () => Promise<void>
  toggleHttpServer: (enable: boolean, port?: number) => Promise<void>
}

let persistTimer: ReturnType<typeof setTimeout> | null = null

export const useWorkbenchStore = create<WorkbenchState>((set, get) => ({
  groups: [],
  connections: [],
  statuses: {},
  capabilities: {},
  databasesByConn: {},
  objectsByKey: {},
  columnsByKey: {},
  activeConnectionId: null,
  activeDatabase: '',
  activeSchema: undefined,

  tabs: [],
  activeTabId: null,
  tabRuntime: {},

  history: [],
  snippets: [],
  messages: [],
  toasts: [],
  lastExplain: null,

  settings: {
    theme: 'dark',
    defaultLimit: 1000,
    queryTimeoutMs: 30000,
    httpServerEnabled: false,
    httpServerPort: 17890
  },
  aiConfig: {
    enabled: false,
    baseUrl: 'https://api.openai.com/v1',
    model: 'gpt-4o-mini',
    hasApiKey: false
  },
  httpStatus: { running: false, port: 17890 },
  drawerOpen: true,
  drawerTab: 'messages',
  modal: null,
  editingConnection: null,
  exportContext: null,

  init: async () => {
    window.api.onConnectionStatus((status) => {
      set((state) => ({
        statuses: { ...state.statuses, [status.connectionId]: status }
      }))
    })

    try {
      const [
        groups,
        connections,
        statusesArr,
        tabs,
        history,
        snippets,
        settings,
        aiConfig,
        httpStatus
      ] = await Promise.all([
        window.api.connections.listGroups(),
        window.api.connections.list(),
        window.api.connections.statuses(),
        window.api.tabs.list(),
        window.api.history.list('', 200),
        window.api.snippets.list(),
        window.api.settings.get(),
        window.api.tools.aiGetConfig(),
        window.api.tools.httpServerStatus()
      ])

      const statuses: Record<string, ConnectionStatusInfo> = {}
      for (const s of statusesArr) statuses[s.connectionId] = s

      // Apply theme class
      document.documentElement.classList.toggle('dark', settings.theme === 'dark')

      const initialTabs: TabRecord[] =
        tabs.length > 0
          ? tabs
          : [
              {
                id: genId('tab'),
                connectionId: connections[0]?.id ?? null,
                databaseName: connections[0]?.defaultDb ?? '',
                title: 'query_1.sql',
                tabType: 'sql',
                sqlContent: '-- Welcome to DataHarbor\n-- Press F5 or Ctrl+Enter to execute SQL.\n',
                cursorPos: 0,
                sortOrder: 0,
                updatedAt: Date.now()
              }
            ]

      const initialRuntime: Record<string, TabRuntime> = {}
      for (const t of initialTabs) {
        initialRuntime[t.id] = { ...DEFAULT_RUNTIME, pageSize: settings.defaultLimit }
      }

      set({
        groups,
        connections,
        statuses,
        tabs: initialTabs,
        activeTabId: initialTabs[0]?.id ?? null,
        tabRuntime: initialRuntime,
        activeConnectionId: initialTabs[0]?.connectionId ?? connections[0]?.id ?? null,
        activeDatabase: initialTabs[0]?.databaseName ?? connections[0]?.defaultDb ?? '',
        history,
        snippets,
        settings,
        aiConfig,
        httpStatus
      })

      get().addMessage({
        level: 'info',
        text: `DataHarbor ready. ${connections.length} saved connection(s) loaded.`
      })
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err)
      get().addMessage({
        level: 'error',
        text: `Initialization error: ${msg}`
      })
    }
  },

  refreshConnections: async () => {
    const [groups, connections] = await Promise.all([
      window.api.connections.listGroups(),
      window.api.connections.list()
    ])
    set({ groups, connections })
  },

  saveConnection: async (input) => {
    const saved = await window.api.connections.save(input)
    await get().refreshConnections()
    get().addMessage({ level: 'success', text: `Saved connection "${saved.name}".` })
    return saved
  },

  deleteConnection: async (id) => {
    await window.api.connections.delete(id)
    await get().refreshConnections()
    set((state) => ({
      activeConnectionId: state.activeConnectionId === id ? null : state.activeConnectionId
    }))
    get().addMessage({ level: 'info', text: 'Connection deleted.' })
  },

  saveGroup: async (name, id) => {
    await window.api.connections.saveGroup(name, id)
    await get().refreshConnections()
  },

  deleteGroup: async (id) => {
    await window.api.connections.deleteGroup(id)
    await get().refreshConnections()
  },

  connect: async (id) => {
    try {
      const status = await window.api.connections.connect(id)
      const caps = await window.api.connections.capabilities(id)
      set((state) => ({
        statuses: { ...state.statuses, [id]: status },
        capabilities: { ...state.capabilities, [id]: caps },
        activeConnectionId: id
      }))
      const dbs = await get().loadDatabases(id, true)
      const conn = get().connections.find((c) => c.id === id)
      const nextDb = conn?.defaultDb || dbs[0]?.name || ''
      set({ activeDatabase: nextDb })
      get().addMessage({
        level: 'success',
        text: `Connected to "${conn?.name ?? id}" (${status.version ?? 'OK'}, ${status.latencyMs ?? 0}ms).`
      })
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err)
      get().addMessage({ level: 'error', text: `Connection failed: ${msg}` })
      throw err
    }
  },

  disconnect: async (id) => {
    await window.api.connections.disconnect(id)
    set((state) => {
      const nextDbs = { ...state.databasesByConn }
      delete nextDbs[id]
      return { databasesByConn: nextDbs }
    })
    get().addMessage({ level: 'info', text: 'Disconnected.' })
  },

  loadDatabases: async (connectionId, refresh = false) => {
    const dbs = await window.api.metadata.listDatabases(connectionId, refresh)
    set((state) => ({
      databasesByConn: { ...state.databasesByConn, [connectionId]: dbs }
    }))
    return dbs
  },

  loadObjects: async (connectionId, database, schema, refresh = false) => {
    const key = `${connectionId}::${database}::${schema ?? ''}`
    const items = await window.api.metadata.listObjects(connectionId, database, schema, refresh)
    set((state) => ({
      objectsByKey: { ...state.objectsByKey, [key]: items }
    }))
    return items
  },

  loadTableSchema: async (connectionId, ref, refresh = false) => {
    const key = `${connectionId}::${ref.database}::${ref.schema ?? ''}::${ref.table}`
    const schema = await window.api.metadata.describeTable(connectionId, ref, refresh)
    set((state) => ({
      columnsByKey: { ...state.columnsByKey, [key]: schema }
    }))
    return schema
  },

  setActiveContext: (connectionId, database, schema) => {
    set((state) => ({
      activeConnectionId: connectionId,
      activeDatabase: database !== undefined ? database : state.activeDatabase,
      activeSchema: schema !== undefined ? schema : state.activeSchema
    }))
  },

  openSqlTab: (connectionId, database, sql = '', title) => {
    const state = get()
    const count = state.tabs.filter((t) => t.tabType === 'sql').length + 1
    const connId = connectionId !== undefined ? connectionId : state.activeConnectionId
    const db = database !== undefined ? database : state.activeDatabase
    const tab: TabRecord = {
      id: genId('tab'),
      connectionId: connId,
      databaseName: db,
      schemaName: state.activeSchema,
      title: title || `query_${count}.sql`,
      tabType: 'sql',
      sqlContent: sql,
      cursorPos: 0,
      sortOrder: state.tabs.length,
      updatedAt: Date.now()
    }
    set((s) => ({
      tabs: [...s.tabs, tab],
      activeTabId: tab.id,
      tabRuntime: { ...s.tabRuntime, [tab.id]: { ...DEFAULT_RUNTIME, pageSize: s.settings.defaultLimit } }
    }))
    get().persistTabs()
  },

  openTableTab: async (connectionId, ref) => {
    const existing = get().tabs.find(
      (t) =>
        t.tabType === 'table' &&
        t.connectionId === connectionId &&
        t.databaseName === ref.database &&
        t.schemaName === ref.schema &&
        t.tableName === ref.table
    )
    if (existing) {
      set({ activeTabId: existing.id, activeConnectionId: connectionId, activeDatabase: ref.database, activeSchema: ref.schema })
      return
    }
    const tab: TabRecord = {
      id: genId('tbl'),
      connectionId,
      databaseName: ref.database,
      schemaName: ref.schema,
      tableName: ref.table,
      title: `${ref.table}`,
      tabType: 'table',
      sqlContent: '',
      cursorPos: 0,
      sortOrder: get().tabs.length,
      updatedAt: Date.now()
    }
    set((s) => ({
      tabs: [...s.tabs, tab],
      activeTabId: tab.id,
      activeConnectionId: connectionId,
      activeDatabase: ref.database,
      activeSchema: ref.schema,
      tabRuntime: {
        ...s.tabRuntime,
        [tab.id]: { ...DEFAULT_RUNTIME, pageSize: s.settings.defaultLimit, loading: true }
      }
    }))
    get().persistTabs()
    try {
      const schema = await get().loadTableSchema(connectionId, ref, true)
      get().updateTabRuntime(tab.id, { tableSchema: schema })
      await get().fetchTabPage(tab.id, 1)
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err)
      get().updateTabRuntime(tab.id, { loading: false, error: msg })
      get().addMessage({ level: 'error', text: `Failed to load table ${ref.table}: ${msg}` })
    }
  },

  openDdlTab: async (connectionId, ref) => {
    const tab: TabRecord = {
      id: genId('ddl'),
      connectionId,
      databaseName: ref.database,
      schemaName: ref.schema,
      tableName: ref.table,
      title: `${ref.table} (DDL)`,
      tabType: 'ddl',
      sqlContent: '-- Loading DDL...',
      cursorPos: 0,
      sortOrder: get().tabs.length,
      updatedAt: Date.now()
    }
    set((s) => ({
      tabs: [...s.tabs, tab],
      activeTabId: tab.id,
      tabRuntime: { ...s.tabRuntime, [tab.id]: { ...DEFAULT_RUNTIME, loading: true } }
    }))
    get().persistTabs()
    try {
      const ddl = await window.api.metadata.getTableDdl(connectionId, ref)
      get().updateTabSql(tab.id, ddl)
      get().updateTabRuntime(tab.id, { loading: false, ddlText: ddl })
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err)
      get().updateTabRuntime(tab.id, { loading: false, error: msg })
    }
  },

  openDesignerTab: (connectionId, ref, isNew = false) => {
    const tab: TabRecord = {
      id: genId('dsn'),
      connectionId,
      databaseName: ref.database,
      schemaName: ref.schema,
      tableName: isNew ? '' : ref.table,
      title: isNew ? 'New Table' : `Design: ${ref.table}`,
      tabType: 'designer',
      sqlContent: isNew ? 'new' : 'edit',
      cursorPos: 0,
      sortOrder: get().tabs.length,
      updatedAt: Date.now()
    }
    set((s) => ({
      tabs: [...s.tabs, tab],
      activeTabId: tab.id,
      tabRuntime: { ...s.tabRuntime, [tab.id]: { ...DEFAULT_RUNTIME } }
    }))
    get().persistTabs()
  },

  openErTab: (connectionId, database, schema) => {
    const tab: TabRecord = {
      id: genId('er'),
      connectionId,
      databaseName: database,
      schemaName: schema,
      title: `ER: ${database}`,
      tabType: 'er',
      sqlContent: '',
      cursorPos: 0,
      sortOrder: get().tabs.length,
      updatedAt: Date.now()
    }
    set((s) => ({
      tabs: [...s.tabs, tab],
      activeTabId: tab.id,
      tabRuntime: { ...s.tabRuntime, [tab.id]: { ...DEFAULT_RUNTIME } }
    }))
    get().persistTabs()
  },

  openDiffTab: () => {
    const tab: TabRecord = {
      id: genId('diff'),
      connectionId: get().activeConnectionId,
      databaseName: get().activeDatabase,
      title: 'Schema Diff',
      tabType: 'diff',
      sqlContent: '',
      cursorPos: 0,
      sortOrder: get().tabs.length,
      updatedAt: Date.now()
    }
    set((s) => ({
      tabs: [...s.tabs, tab],
      activeTabId: tab.id,
      tabRuntime: { ...s.tabRuntime, [tab.id]: { ...DEFAULT_RUNTIME } }
    }))
    get().persistTabs()
  },

  closeTab: (id) => {
    set((s) => {
      const idx = s.tabs.findIndex((t) => t.id === id)
      if (idx === -1) return s
      const nextTabs = s.tabs.filter((t) => t.id !== id)
      const nextRuntime = { ...s.tabRuntime }
      delete nextRuntime[id]
      let nextActive = s.activeTabId
      if (s.activeTabId === id) {
        nextActive = nextTabs[Math.min(idx, nextTabs.length - 1)]?.id ?? null
      }
      return { tabs: nextTabs, activeTabId: nextActive, tabRuntime: nextRuntime }
    })
    get().persistTabs()
  },

  setActiveTab: (id) => {
    const tab = get().tabs.find((t) => t.id === id)
    if (!tab) return
    set({
      activeTabId: id,
      activeConnectionId: tab.connectionId ?? get().activeConnectionId,
      activeDatabase: tab.databaseName || get().activeDatabase,
      activeSchema: tab.schemaName
    })
  },

  updateTabSql: (id, sql) => {
    set((s) => ({
      tabs: s.tabs.map((t) => (t.id === id ? { ...t, sqlContent: sql, updatedAt: Date.now() } : t))
    }))
    get().persistTabs()
  },

  updateTabRuntime: (id, partial) => {
    set((s) => ({
      tabRuntime: {
        ...s.tabRuntime,
        [id]: { ...(s.tabRuntime[id] ?? { ...DEFAULT_RUNTIME }), ...partial }
      }
    }))
  },

  persistTabs: () => {
    if (persistTimer) clearTimeout(persistTimer)
    persistTimer = setTimeout(() => {
      void window.api.tabs.saveAll(get().tabs)
    }, 300)
  },

  executeTabQuery: async (tabId, sqlOverride) => {
    const tab = get().tabs.find((t) => t.id === tabId)
    if (!tab) return
    const connId = tab.connectionId ?? get().activeConnectionId
    if (!connId) {
      get().addMessage({ level: 'warn', text: 'Select or connect to a database first.' })
      get().pushToast({ level: 'warn', text: 'Please create or select a database connection first.' })
      set({ modal: 'connection', editingConnection: null })
      return
    }
    const sql = (sqlOverride ?? tab.sqlContent).trim()
    if (!sql) return

    const queryId = genId('qry')
    get().updateTabRuntime(tabId, { loading: true, error: null, activeQueryId: queryId })
    try {
      const result = await window.api.query.execute(connId, {
        queryId,
        sql,
        database: tab.databaseName || get().activeDatabase || undefined,
        schema: tab.schemaName || get().activeSchema || undefined,
        limit: get().settings.defaultLimit
      })
      get().updateTabRuntime(tabId, {
        loading: false,
        activeQueryId: null,
        result,
        error: null
      })
      get().addMessage({
        level: 'success',
        text: result.message ?? `Executed in ${result.durationMs}ms.`,
        sql: result.executedSql,
        durationMs: result.durationMs
      })
      void get().refreshHistory()
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err)
      get().updateTabRuntime(tabId, { loading: false, activeQueryId: null, error: msg })
      get().addMessage({ level: 'error', text: msg, sql })
      set({ drawerOpen: true, drawerTab: 'messages' })
      void get().refreshHistory()
    }
  },

  cancelTabQuery: async (tabId) => {
    const tab = get().tabs.find((t) => t.id === tabId)
    const runtime = get().tabRuntime[tabId]
    const connId = tab?.connectionId ?? get().activeConnectionId
    if (!connId || !runtime?.activeQueryId) return
    const ok = await window.api.query.cancel(connId, runtime.activeQueryId)
    get().addMessage({
      level: ok ? 'warn' : 'error',
      text: ok ? 'Cancel signal sent to database.' : 'Failed to cancel active query.'
    })
  },

  fetchTabPage: async (tabId, pageOverride, extra) => {
    const tab = get().tabs.find((t) => t.id === tabId)
    if (!tab || !tab.connectionId || !tab.tableName) return
    const runtime = { ...(get().tabRuntime[tabId] ?? DEFAULT_RUNTIME), ...(extra ?? {}) }
    const nextPage = pageOverride ?? runtime.page
    const queryId = genId('pg')
    get().updateTabRuntime(tabId, { ...extra, loading: true, error: null, activeQueryId: queryId, page: nextPage })
    try {
      const result = await window.api.query.fetchPage(tab.connectionId, {
        queryId,
        target: { database: tab.databaseName, schema: tab.schemaName, table: tab.tableName },
        page: nextPage,
        pageSize: runtime.pageSize,
        sortColumn: runtime.sortColumn,
        sortDirection: runtime.sortDirection,
        filterClause: runtime.filterClause
      })
      get().updateTabRuntime(tabId, {
        loading: false,
        activeQueryId: null,
        result,
        page: nextPage,
        error: null,
        dirtyEdits: {},
        deletedRowKeys: [],
        newRows: []
      })
      get().addMessage({
        level: 'info',
        text: `${tab.tableName}: ${result.message ?? `${result.rowCount} rows`}`,
        sql: result.executedSql,
        durationMs: result.durationMs
      })
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err)
      get().updateTabRuntime(tabId, { loading: false, activeQueryId: null, error: msg })
      get().addMessage({ level: 'error', text: msg })
    }
  },

  explainTabQuery: async (tabId, sqlOverride) => {
    const tab = get().tabs.find((t) => t.id === tabId)
    if (!tab) return
    const connId = tab.connectionId ?? get().activeConnectionId
    const sql = (sqlOverride ?? tab.sqlContent).trim()
    if (!connId) {
      get().pushToast({ level: 'warn', text: 'Connect to a database first to run EXPLAIN.' })
      return
    }
    if (!sql) {
      get().pushToast({ level: 'warn', text: 'Enter a SQL query first.' })
      return
    }
    try {
      const plan = await window.api.query.explain(
        connId,
        sql,
        tab.databaseName || get().activeDatabase || undefined,
        tab.schemaName || get().activeSchema || undefined
      )
      set({ lastExplain: plan, drawerOpen: true, drawerTab: 'explain' })
      get().addMessage({ level: 'info', text: `EXPLAIN plan generated in ${plan.durationMs}ms.` })
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err)
      get().addMessage({ level: 'error', text: `EXPLAIN failed: ${msg}` })
      set({ drawerOpen: true, drawerTab: 'messages' })
    }
  },

  refreshHistory: async (search) => {
    const history = await window.api.history.list(search, 200)
    set({ history })
  },

  clearHistory: async () => {
    await window.api.history.clear()
    set({ history: [] })
  },

  refreshSnippets: async () => {
    const snippets = await window.api.snippets.list()
    set({ snippets })
  },

  saveSnippet: async (snippet) => {
    await window.api.snippets.save(snippet)
    await get().refreshSnippets()
  },

  deleteSnippet: async (id) => {
    await window.api.snippets.delete(id)
    await get().refreshSnippets()
  },

  addMessage: (msg) => {
    set((s) => ({
      messages: [
        { ...msg, id: genId('msg'), timestamp: Date.now() },
        ...s.messages
      ].slice(0, 300)
    }))
  },

  pushToast: (toast) => {
    const id = genId('toast')
    set((s) => ({ toasts: [...s.toasts, { ...toast, id }].slice(-4) }))
    setTimeout(() => {
      set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) }))
    }, 3200)
  },

  dismissToast: (id) => {
    set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) }))
  },

  clearMessages: () => set({ messages: [] }),
  setDrawerOpen: (open) => set({ drawerOpen: open }),
  setDrawerTab: (tab) => set({ drawerTab: tab, drawerOpen: true }),
  setModal: (modal, connection = null) => set({ modal, editingConnection: connection }),
  openExportModal: (ctx) => set({ modal: 'export', exportContext: ctx }),

  updateSettings: async (partial) => {
    const next = await window.api.settings.save(partial)
    document.documentElement.classList.toggle('dark', next.theme === 'dark')
    set({ settings: next })
  },

  refreshAiConfig: async () => {
    const aiConfig = await window.api.tools.aiGetConfig()
    set({ aiConfig })
  },

  refreshHttpStatus: async () => {
    const httpStatus = await window.api.tools.httpServerStatus()
    set({ httpStatus })
  },

  toggleHttpServer: async (enable, port) => {
    const httpStatus = await window.api.tools.httpServerToggle(enable, port)
    set({ httpStatus })
    get().addMessage({
      level: 'info',
      text: httpStatus.running
        ? `Standalone HTTP API server running at ${httpStatus.url}`
        : 'Standalone HTTP API server stopped.'
    })
  }
}))
