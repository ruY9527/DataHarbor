import React, { useState } from 'react'
import {
  ChevronRight,
  ChevronDown,
  Database,
  Table2,
  Eye,
  Columns3,
  Plus,
  RefreshCw,
  Plug,
  Unplug,
  Pencil,
  Trash2,
  FileCode2,
  Download,
  Lock,
  Folder,
  FolderPlus,
  Share2,
  Wrench,
  KeyRound
} from 'lucide-react'
import type { ConnectionConfig, ObjectMeta } from '@shared/types'
import { useWorkbenchStore } from '../../stores/workbench'
import { cn } from '../../lib/utils'

export const ObjectExplorer: React.FC = () => {
  const {
    groups,
    connections,
    statuses,
    databasesByConn,
    objectsByKey,
    columnsByKey,
    activeConnectionId,
    connect,
    disconnect,
    loadDatabases,
    loadObjects,
    loadTableSchema,
    openTableTab,
    openDdlTab,
    openDesignerTab,
    openErTab,
    openExportModal,
    deleteConnection,
    saveGroup,
    setModal,
    setActiveContext
  } = useWorkbenchStore()

  const [expanded, setExpanded] = useState<Record<string, boolean>>({})
  const [newGroupName, setNewGroupName] = useState('')
  const [addingGroup, setAddingGroup] = useState(false)

  const toggle = (key: string): boolean => {
    const next = !expanded[key]
    setExpanded((s) => ({ ...s, [key]: next }))
    return next
  }

  const handleToggleConn = async (conn: ConnectionConfig): Promise<void> => {
    const key = `conn:${conn.id}`
    const willOpen = toggle(key)
    setActiveContext(conn.id)
    if (willOpen && !statuses[conn.id]?.connected) {
      await connect(conn.id).catch(() => undefined)
    } else if (willOpen && !databasesByConn[conn.id]) {
      await loadDatabases(conn.id).catch(() => undefined)
    }
  }

  const handleToggleDb = async (conn: ConnectionConfig, dbName: string): Promise<void> => {
    const key = `db:${conn.id}:${dbName}`
    const willOpen = toggle(key)
    setActiveContext(conn.id, dbName)
    if (willOpen) {
      await loadObjects(conn.id, dbName).catch(() => undefined)
    }
  }

  const handleToggleTable = async (
    conn: ConnectionConfig,
    dbName: string,
    obj: ObjectMeta
  ): Promise<void> => {
    const key = `tbl:${conn.id}:${dbName}:${obj.schema ?? ''}:${obj.name}`
    const willOpen = toggle(key)
    if (willOpen) {
      await loadTableSchema(conn.id, {
        database: dbName,
        schema: obj.schema,
        table: obj.name
      }).catch(() => undefined)
    }
  }

  const renderConnection = (conn: ConnectionConfig): React.ReactNode => {
    const status = statuses[conn.id]
    const isConnected = Boolean(status?.connected)
    const connKey = `conn:${conn.id}`
    const isOpen = Boolean(expanded[connKey])
    const dbs = databasesByConn[conn.id] ?? []

    return (
      <div key={conn.id} className="select-none">
        <div
          className={cn(
            'group flex items-center gap-1.5 px-2 py-1 text-xs rounded cursor-pointer hover:bg-slate-200/70 dark:hover:bg-slate-800/80',
            activeConnectionId === conn.id && 'bg-sky-500/10'
          )}
          onClick={() => void handleToggleConn(conn)}
        >
          {isOpen ? (
            <ChevronDown className="w-3.5 h-3.5 shrink-0 text-slate-400" />
          ) : (
            <ChevronRight className="w-3.5 h-3.5 shrink-0 text-slate-400" />
          )}
          <span
            className="w-2 h-2 rounded-full shrink-0"
            style={{ backgroundColor: conn.color }}
          />
          <Database
            className={cn(
              'w-3.5 h-3.5 shrink-0',
              isConnected ? 'text-emerald-500' : 'text-slate-400'
            )}
          />
          <span className="truncate font-medium text-slate-800 dark:text-slate-200 flex-1">
            {conn.name}
          </span>
          {conn.readOnly && <Lock className="w-3 h-3 text-amber-500 shrink-0" />}
          <span className="text-[10px] uppercase text-slate-400 group-hover:hidden">
            {conn.dbType}
          </span>

          <div
            className="hidden group-hover:flex items-center gap-0.5 shrink-0"
            onClick={(e) => e.stopPropagation()}
          >
            {isConnected ? (
              <button
                onClick={() => void disconnect(conn.id)}
                className="p-0.5 rounded hover:bg-slate-300 dark:hover:bg-slate-700 text-slate-500"
                title="Disconnect"
              >
                <Unplug className="w-3 h-3" />
              </button>
            ) : (
              <button
                onClick={() => void connect(conn.id).catch(() => undefined)}
                className="p-0.5 rounded hover:bg-slate-300 dark:hover:bg-slate-700 text-emerald-500"
                title="Connect"
              >
                <Plug className="w-3 h-3" />
              </button>
            )}
            <button
              onClick={() => setModal('connection', conn)}
              className="p-0.5 rounded hover:bg-slate-300 dark:hover:bg-slate-700 text-slate-500"
              title="Edit Connection"
            >
              <Pencil className="w-3 h-3" />
            </button>
            <button
              onClick={() => {
                if (window.confirm(`Delete connection "${conn.name}"?`)) {
                  void deleteConnection(conn.id)
                }
              }}
              className="p-0.5 rounded hover:bg-rose-500/20 text-rose-500"
              title="Delete Connection"
            >
              <Trash2 className="w-3 h-3" />
            </button>
          </div>
        </div>

        {isOpen && isConnected && (
          <div className="ml-4 border-l border-slate-200 dark:border-slate-800 pl-1 mt-0.5 space-y-0.5">
            {dbs.map((db) => {
              const dbKey = `db:${conn.id}:${db.name}`
              const dbOpen = Boolean(expanded[dbKey])
              const objs = objectsByKey[`${conn.id}::${db.name}::`] ?? []
              const tables = objs.filter((o) => o.type === 'table')
              const views = objs.filter((o) => o.type === 'view')

              return (
                <div key={db.name}>
                  <div
                    className="group flex items-center gap-1.5 px-1.5 py-1 text-xs rounded cursor-pointer hover:bg-slate-200/70 dark:hover:bg-slate-800/80"
                    onClick={() => void handleToggleDb(conn, db.name)}
                  >
                    {dbOpen ? (
                      <ChevronDown className="w-3 h-3 text-slate-400 shrink-0" />
                    ) : (
                      <ChevronRight className="w-3 h-3 text-slate-400 shrink-0" />
                    )}
                    <Database className="w-3 h-3 text-sky-500 shrink-0" />
                    <span className="truncate flex-1 text-slate-700 dark:text-slate-300">
                      {db.name}
                    </span>
                    <div
                      className="hidden group-hover:flex items-center gap-0.5"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <button
                        onClick={() =>
                          openDesignerTab(conn.id, { database: db.name, table: '' }, true)
                        }
                        className="p-0.5 rounded hover:bg-slate-300 dark:hover:bg-slate-700 text-slate-500"
                        title="New Table"
                      >
                        <Plus className="w-3 h-3" />
                      </button>
                      <button
                        onClick={() => openErTab(conn.id, db.name)}
                        className="p-0.5 rounded hover:bg-slate-300 dark:hover:bg-slate-700 text-slate-500"
                        title="ER Diagram"
                      >
                        <Share2 className="w-3 h-3" />
                      </button>
                      <button
                        onClick={() => void loadObjects(conn.id, db.name, undefined, true)}
                        className="p-0.5 rounded hover:bg-slate-300 dark:hover:bg-slate-700 text-slate-500"
                        title="Refresh"
                      >
                        <RefreshCw className="w-3 h-3" />
                      </button>
                    </div>
                  </div>

                  {dbOpen && (
                    <div className="ml-3 pl-1 border-l border-slate-200 dark:border-slate-800 space-y-0.5">
                      {tables.map((tbl) => renderObject(conn, db.name, tbl))}
                      {views.map((v) => renderObject(conn, db.name, v))}
                      {objs.length === 0 && (
                        <div className="px-2 py-1 text-[11px] text-slate-400">No tables/views</div>
                      )}
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        )}
      </div>
    )
  }

  const renderObject = (conn: ConnectionConfig, dbName: string, obj: ObjectMeta): React.ReactNode => {
    const tblKey = `tbl:${conn.id}:${dbName}:${obj.schema ?? ''}:${obj.name}`
    const isOpen = Boolean(expanded[tblKey])
    const schemaKey = `${conn.id}::${dbName}::${obj.schema ?? ''}::${obj.name}`
    const schema = columnsByKey[schemaKey]
    const displayName = obj.schema ? `${obj.schema}.${obj.name}` : obj.name

    return (
      <div key={`${obj.schema ?? ''}.${obj.name}`}>
        <div
          className="group flex items-center gap-1.5 px-1.5 py-0.5 text-xs rounded cursor-pointer hover:bg-slate-200/70 dark:hover:bg-slate-800/80"
          onClick={() => void handleToggleTable(conn, dbName, obj)}
          onDoubleClick={() =>
            void openTableTab(conn.id, { database: dbName, schema: obj.schema, table: obj.name })
          }
          title="Double-click to open data grid"
        >
          {isOpen ? (
            <ChevronDown className="w-3 h-3 text-slate-400 shrink-0" />
          ) : (
            <ChevronRight className="w-3 h-3 text-slate-400 shrink-0" />
          )}
          {obj.type === 'view' ? (
            <Eye className="w-3 h-3 text-violet-500 shrink-0" />
          ) : (
            <Table2 className="w-3 h-3 text-teal-500 shrink-0" />
          )}
          <span className="truncate flex-1 text-slate-700 dark:text-slate-300">{displayName}</span>

          <div
            className="hidden group-hover:flex items-center gap-0.5 shrink-0"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              onClick={() =>
                void openDdlTab(conn.id, { database: dbName, schema: obj.schema, table: obj.name })
              }
              className="p-0.5 rounded hover:bg-slate-300 dark:hover:bg-slate-700 text-slate-500"
              title="View DDL"
            >
              <FileCode2 className="w-3 h-3" />
            </button>
            {obj.type === 'table' && (
              <button
                onClick={() =>
                  openDesignerTab(
                    conn.id,
                    { database: dbName, schema: obj.schema, table: obj.name },
                    false
                  )
                }
                className="p-0.5 rounded hover:bg-slate-300 dark:hover:bg-slate-700 text-slate-500"
                title="Design Table"
              >
                <Wrench className="w-3 h-3" />
              </button>
            )}
            <button
              onClick={() =>
                openExportModal({
                  connectionId: conn.id,
                  target: { database: dbName, schema: obj.schema, table: obj.name },
                  defaultName: obj.name
                })
              }
              className="p-0.5 rounded hover:bg-slate-300 dark:hover:bg-slate-700 text-slate-500"
              title="Export Table"
            >
              <Download className="w-3 h-3" />
            </button>
          </div>
        </div>

        {isOpen && schema && (
          <div className="ml-5 space-y-0.5 py-0.5">
            {schema.columns.map((col) => (
              <div
                key={col.name}
                className="flex items-center gap-1.5 px-1 py-0.5 text-[11px] text-slate-500 dark:text-slate-400"
              >
                {col.isPrimaryKey ? (
                  <KeyRound className="w-2.5 h-2.5 text-amber-500 shrink-0" />
                ) : (
                  <Columns3 className="w-2.5 h-2.5 text-slate-400 shrink-0" />
                )}
                <span className="truncate text-slate-700 dark:text-slate-300">{col.name}</span>
                <span className="ml-auto text-[10px] text-slate-400 shrink-0">{col.dataType}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    )
  }

  const ungrouped = connections.filter((c) => !c.groupId)

  return (
    <aside className="w-64 shrink-0 flex flex-col border-r border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/80">
      <div className="h-9 shrink-0 flex items-center justify-between px-2.5 border-b border-slate-200 dark:border-slate-800">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
          Explorer
        </span>
        <div className="flex items-center gap-1">
          <button
            onClick={() => setAddingGroup(!addingGroup)}
            className="h-6 w-6 inline-flex items-center justify-center rounded hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-500 cursor-pointer"
            title="New Group"
          >
            <FolderPlus className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={() => setModal('connection', null)}
            className="h-6 w-6 inline-flex items-center justify-center rounded hover:bg-slate-200 dark:hover:bg-slate-800 text-sky-600 dark:text-sky-400 cursor-pointer"
            title="New Connection"
          >
            <Plus className="w-4 h-4" />
          </button>
        </div>
      </div>

      {addingGroup && (
        <div className="p-2 border-b border-slate-200 dark:border-slate-800 flex gap-1">
          <input
            value={newGroupName}
            onChange={(e) => setNewGroupName(e.target.value)}
            placeholder="Group name..."
            className="flex-1 h-6 px-2 text-xs rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
            onKeyDown={(e) => {
              if (e.key === 'Enter' && newGroupName.trim()) {
                void saveGroup(newGroupName)
                setNewGroupName('')
                setAddingGroup(false)
              }
            }}
          />
          <button
            onClick={() => {
              if (!newGroupName.trim()) return
              void saveGroup(newGroupName)
              setNewGroupName('')
              setAddingGroup(false)
            }}
            className="h-6 px-2 text-xs rounded bg-sky-600 text-white cursor-pointer"
          >
            Add
          </button>
        </div>
      )}

      <div className="flex-1 overflow-auto p-1.5 space-y-1">
        {groups.map((grp) => {
          const grpKey = `grp:${grp.id}`
          const grpOpen = expanded[grpKey] ?? true
          const members = connections.filter((c) => c.groupId === grp.id)
          return (
            <div key={grp.id}>
              <div
                className="flex items-center gap-1.5 px-1.5 py-1 text-[11px] font-medium text-slate-500 dark:text-slate-400 hover:bg-slate-200/50 dark:hover:bg-slate-800/50 rounded cursor-pointer"
                onClick={() => toggle(grpKey)}
              >
                {grpOpen ? (
                  <ChevronDown className="w-3 h-3" />
                ) : (
                  <ChevronRight className="w-3 h-3" />
                )}
                <Folder className="w-3 h-3" />
                <span className="truncate flex-1">{grp.name}</span>
                <span className="text-[10px]">{members.length}</span>
              </div>
              {grpOpen && (
                <div className="ml-2 space-y-0.5">{members.map(renderConnection)}</div>
              )}
            </div>
          )
        })}

        {ungrouped.map(renderConnection)}

        {connections.length === 0 && (
          <div className="p-4 text-center space-y-2">
            <p className="text-xs text-slate-400">No connections yet.</p>
            <button
              onClick={() => setModal('connection', null)}
              className="h-7 px-3 text-xs rounded bg-sky-600 hover:bg-sky-500 text-white inline-flex items-center gap-1 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" /> New Connection
            </button>
          </div>
        )}
      </div>

      <div className="p-2 border-t border-slate-200 dark:border-slate-800">
        <button
          onClick={() => setModal('connection', null)}
          className="w-full h-7 text-xs rounded border border-dashed border-slate-300 dark:border-slate-700 hover:border-sky-500 text-slate-600 dark:text-slate-300 inline-flex items-center justify-center gap-1 cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" /> New Connection
        </button>
      </div>
    </aside>
  )
}
