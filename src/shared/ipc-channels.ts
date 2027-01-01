export const IPC_CHANNELS = {
  // Connections
  CONN_LIST_GROUPS: 'conn:listGroups',
  CONN_SAVE_GROUP: 'conn:saveGroup',
  CONN_DELETE_GROUP: 'conn:deleteGroup',
  CONN_LIST: 'conn:list',
  CONN_SAVE: 'conn:save',
  CONN_DELETE: 'conn:delete',
  CONN_TEST: 'conn:test',
  CONN_CONNECT: 'conn:connect',
  CONN_DISCONNECT: 'conn:disconnect',
  CONN_CAPABILITIES: 'conn:capabilities',
  CONN_STATUSES: 'conn:statuses',
  CONN_EXPORT_REDACTED: 'conn:exportRedacted',
  CONN_PICK_SQLITE_FILE: 'conn:pickSqliteFile',
  CONN_STATUS_CHANGED: 'conn:statusChanged',

  // Metadata
  META_LIST_DATABASES: 'meta:listDatabases',
  META_LIST_OBJECTS: 'meta:listObjects',
  META_DESCRIBE_TABLE: 'meta:describeTable',
  META_GET_TABLE_DDL: 'meta:getTableDdl',
  META_AUTOCOMPLETE: 'meta:autocomplete',
  META_INVALIDATE: 'meta:invalidate',

  // Query & Mutations
  QUERY_EXECUTE: 'query:execute',
  QUERY_CANCEL: 'query:cancel',
  QUERY_FETCH_PAGE: 'query:fetchPage',
  QUERY_EXPLAIN: 'query:explain',
  QUERY_PREVIEW_MUTATIONS: 'query:previewMutations',
  QUERY_COMMIT_MUTATIONS: 'query:commitMutations',
  QUERY_PREVIEW_TABLE_DDL: 'query:previewTableDdl',
  QUERY_APPLY_TABLE_DDL: 'query:applyTableDdl',

  // Export
  EXPORT_PICK_SAVE_PATH: 'export:pickSavePath',
  EXPORT_RUN: 'export:run',

  // Tabs
  TABS_LIST: 'tabs:list',
  TABS_SAVE_ALL: 'tabs:saveAll',

  // History
  HISTORY_LIST: 'history:list',
  HISTORY_CLEAR: 'history:clear',

  // Snippets
  SNIPPETS_LIST: 'snippets:list',
  SNIPPETS_SAVE: 'snippets:save',
  SNIPPETS_DELETE: 'snippets:delete',

  // Phase 3 Tools
  TOOLS_SCHEMA_DIFF: 'tools:schemaDiff',
  TOOLS_ER_GRAPH: 'tools:erGraph',
  TOOLS_AI_GET_CONFIG: 'tools:aiGetConfig',
  TOOLS_AI_SAVE_CONFIG: 'tools:aiSaveConfig',
  TOOLS_AI_ASSIST: 'tools:aiAssist',
  TOOLS_HTTP_STATUS: 'tools:httpStatus',
  TOOLS_HTTP_TOGGLE: 'tools:httpToggle',

  // Settings
  SETTINGS_GET: 'settings:get',
  SETTINGS_SAVE: 'settings:save'
} as const

export type IpcChannel = (typeof IPC_CHANNELS)[keyof typeof IPC_CHANNELS]
