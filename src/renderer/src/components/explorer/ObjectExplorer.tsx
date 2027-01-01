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
  KeyRound,
  Search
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
  const [filterText, setFilterText] = useState('')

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

  const renderObject = (conn: ConnectionConfig, dbName: string, obj: ObjectMeta): React.ReactNode => {
    const tblKey = `tbl:${conn.id}:${dbName}:${obj.schema ?? ''}:${obj.name}`
    const isOpen = Boolean(expanded[tblKey])
    const schemaKey = `${conn.id}::${dbName}::${obj.schema ?? ''}::${obj.name}`
    const schema = columnsByKey[schemaKey]
    const displayName = obj.schema ? `${obj.schema}.${obj.name}` : obj.name

    return (
      <div key={`${obj.schema ?? ''}.${obj.name}`}>
        <div
          className="group flex items-center gap-1.5 px-1.5 py-1 text-xs rounded-md cursor-pointer hover:bg-slate-500/10"
          onClick={() => void handleToggleTable(conn, dbName, obj)}
          onDoubleClick={() =>
            void openTableTab(conn.id, { database: dbName, schema: obj.schema, table: obj.name })
          }
          title="Double-click to open data grid"
        >
          {isOpen ? (
            <ChevronDown className="w-3 h-3 dh-subtle shrink-0" />
          ) : (
            <ChevronRight className="w-3 h-3 dh-subtle shrink-0" />
          )}
          {obj.type === 'view' ? (
            <Eye className="w-3.5 h-3.5 text-violet-400 shrink-0" />
          ) : (
            <Table2 className="w-3.5 h-3.5 text-teal-400 shrink-0" />
          )}
          <span className="truncate flex-1">{displayName}</span>

          <div
            className="hidden group-hover:flex items-center gap-0.5 shrink-0"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              onClick={() =>
                void openDdlTab(conn.id, { database: dbName, schema: obj.schema, table: obj.name })
              }
              className="p-0.5 rounded hover:bg-slate-500/20 dh-muted cursor-pointer"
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
                className="p-0.5 rounded hover:bg-slate-500/20 dh-muted cursor-pointer"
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
              className="p-0.5 rounded hover:bg-slate-500/20 dh-muted cursor-pointer"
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
                className="flex items-center gap-1.5 px-1 py-0.5 text-[11px] dh-muted"
              >
                {col.isPrimaryKey ? (
                  <KeyRound className="w-2.5 h-2.5 text-amber-400 shrink-0" />
                ) : (
                  <Columns3 className="w-2.5 h-2.5 dh-subtle shrink-0" />
                )}
                <span className="truncate">{col.name}</span>
                <span className="ml-auto text-[10px] dh-subtle shrink-0 font-mono">
                  {col.dataType}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    )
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
            'group flex items-center gap-1.5 px-2 py-1.5 text-xs rounded-md cursor-pointer hover:bg-slate-500/10',
            activeConnectionId === conn.id && 'bg-blue-500/12'
          )}
          onClick={() => void handleToggleConn(conn)}
        >
          {isOpen ? (
            <ChevronDown className="w-3.5 h-3.5 shrink-0 dh-subtle" />
          ) : (
            <ChevronRight className="w-3.5 h-3.5 shrink-0 dh-subtle" />
          )}
          <span
            className="w-2 h-2 rounded-full shrink-0"
            style={{ backgroundColor: conn.color }}
          />
          <Database
            className={cn(
              'w-3.5 h-3.5 shrink-0',
              isConnected ? 'text-emerald-400' : 'dh-subtle'
            )}
          />
          <span className="truncate font-medium flex-1">{conn.name}</span>
          {conn.readOnly && <Lock className="w-3 h-3 text-amber-400 shrink-0" />}
          <span className="text-[10px] uppercase dh-subtle group-hover:hidden font-mono">
            {conn.dbType}
          </span>

          <div
            className="hidden group-hover:flex items-center gap-0.5 shrink-0"
            onClick={(e) => e.stopPropagation()}
          >
            {isConnected ? (
              <button
                onClick={() => void disconnect(conn.id)}
                className="p-0.5 rounded hover:bg-slate-500/20 dh-muted cursor-pointer"
                title="Disconnect"
              >
                <Unplug className="w-3 h-3" />
              </button>
            ) : (
              <button
                onClick={() => void connect(conn.id).catch(() => undefined)}
                className="p-0.5 rounded hover:bg-slate-500/20 text-emerald-400 cursor-pointer"
                title="Connect"
              >
                <Plug className="w-3 h-3" />
              </button>
            )}
            <button
              onClick={() => setModal('connection', conn)}
              className="p-0.5 rounded hover:bg-slate-500/20 dh-muted cursor-pointer"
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
              className="p-0.5 rounded hover:bg-rose-500/20 text-rose-400 cursor-pointer"
              title="Delete Connection"
            >
              <Trash2 className="w-3 h-3" />
            </button>
          </div>
        </div>

        {isOpen && isConnected && (
          <div className="ml-4 border-l dh-border pl-1.5 mt-0.5 space-y-0.5">
            {dbs.map((db) => {
              const dbKey = `db:${conn.id}:${db.name}`
              const dbOpen = Boolean(expanded[dbKey])
              const objs = objectsByKey[`${conn.id}::${db.name}::`] ?? []
              const tables = objs.filter((o) => o.type === 'table')
              const views = objs.filter((o) => o.type === 'view')

              return (
                <div key={db.name}>
                  <div
                    className="group flex items-center gap-1.5 px-1.5 py-1 text-xs rounded-md cursor-pointer hover:bg-slate-500/10"
                    onClick={() => void handleToggleDb(conn, db.name)}
                  >
                    {dbOpen ? (
                      <ChevronDown className="w-3 h-3 dh-subtle shrink-0" />
                    ) : (
                      <ChevronRight className="w-3 h-3 dh-subtle shrink-0" />
                    )}
                    <Database className="w-3 h-3 text-blue-400 shrink-0" />
                    <span className="truncate flex-1">{db.name}</span>
                    <div
                      className="hidden group-hover:flex items-center gap-0.5"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <button
                        onClick={() =>
                          openDesignerTab(conn.id, { database: db.name, table: '' }, true)
                        }
                        className="p-0.5 rounded hover:bg-slate-500/20 dh-muted cursor-pointer"
                        title="New Table"
                      >
                        <Plus className="w-3 h-3" />
                      </button>
                      <button
                        onClick={() => openErTab(conn.id, db.name)}
                        className="p-0.5 rounded hover:bg-slate-500/20 dh-muted cursor-pointer"
                        title="ER Diagram"
                      >
                        <Share2 className="w-3 h-3" />
                      </button>
                      <button
                        onClick={() => void loadObjects(conn.id, db.name, undefined, true)}
                        className="p-0.5 rounded hover:bg-slate-500/20 dh-muted cursor-pointer"
                        title="Refresh"
                      >
                        <RefreshCw className="w-3 h-3" />
                      </button>
                    </div>
                  </div>

                  {dbOpen && (
                    <div className="ml-3 pl-1.5 border-l dh-border space-y-0.5">
                      {tables.map((tbl) => renderObject(conn, db.name, tbl))}
                      {views.map((v) => renderObject(conn, db.name, v))}
                      {objs.length === 0 && (
                        <div className="px-2 py-1 text-[11px] dh-subtle">No tables or views</div>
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

  const q = filterText.trim().toLowerCase()
  const filteredConnections = q
    ? connections.filter(
        (c) =>
          c.name.toLowerCase().includes(q) ||
          c.dbType.toLowerCase().includes(q) ||
          c.host.toLowerCase().includes(q)
      )
    : connections
  const ungrouped = filteredConnections.filter((c) => !c.groupId)

  return (
    <aside className="w-60 shrink-0 flex flex-col border-r dh-border dh-sidebar">
      <div className="h-9 shrink-0 flex items-center justify-between px-3 border-b dh-border">
        <span className="text-[10.5px] font-semibold uppercase tracking-[0.08em] dh-muted">
          Connections
        </span>
        <div className="flex items-center gap-0.5">
          <button
            onClick={() => setAddingGroup(!addingGroup)}
            className="h-6 w-6 dh-btn dh-muted"
            title="New Group"
          >
            <FolderPlus className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={() => setModal('connection', null)}
            className="h-6 w-6 dh-btn text-blue-500"
            title="New Connection"
          >
            <Plus className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Innovation: Live Explorer Filter */}
      <div className="px-2 pt-2 pb-1">
        <div className="relative">
          <Search className="w-3 h-3 dh-subtle absolute left-2 top-2 pointer-events-none" />
          <input
            value={filterText}
            onChange={(e) => setFilterText(e.target.value)}
            placeholder="Filter connections..."
            className="w-full h-7 pl-6 pr-2 text-[11.5px] dh-input"
          />
        </div>
      </div>

      {addingGroup && (
        <div className="p-2 border-b dh-border flex gap-1.5">
          <input
            autoFocus
            value={newGroupName}
            onChange={(e) => setNewGroupName(e.target.value)}
            placeholder="Group name..."
            className="flex-1 h-7 px-2 text-xs dh-input"
            onKeyDown={(e) => {
              if (e.key === 'Enter' && newGroupName.trim()) {
                void saveGroup(newGroupName)
                setNewGroupName('')
                setAddingGroup(false)
              } else if (e.key === 'Escape') {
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
            className="h-7 px-2.5 text-xs font-medium rounded-md bg-blue-600 hover:bg-blue-500 text-white cursor-pointer"
          >
            Add
          </button>
        </div>
      )}

      <div className="flex-1 overflow-auto p-2 space-y-1">
        {groups.map((grp) => {
          const grpKey = `grp:${grp.id}`
          const grpOpen = expanded[grpKey] ?? true
          const members = filteredConnections.filter((c) => c.groupId === grp.id)
          return (
            <div key={grp.id}>
              <div
                className="flex items-center gap-1.5 px-1.5 py-1 text-[11px] font-medium dh-muted hover:bg-slate-500/10 rounded-md cursor-pointer"
                onClick={() => toggle(grpKey)}
              >
                {grpOpen ? (
                  <ChevronDown className="w-3 h-3" />
                ) : (
                  <ChevronRight className="w-3 h-3" />
                )}
                <Folder className="w-3 h-3" />
                <span className="truncate flex-1">{grp.name}</span>
                <span className="text-[10px] dh-subtle">{members.length}</span>
              </div>
              {grpOpen && (
                <div className="ml-2 space-y-0.5">{members.map(renderConnection)}</div>
              )}
            </div>
          )
        })}

        {ungrouped.map(renderConnection)}

        {connections.length === 0 && (
          <div className="mt-10 px-4 text-center space-y-3">
            <div className="w-10 h-10 mx-auto rounded-xl dh-elevated flex items-center justify-center dh-subtle">
              <Database className="w-4 h-4" />
            </div>
            <div className="space-y-1">
              <p className="text-[12.5px] font-medium">No connections</p>
              <p className="text-[11.5px] dh-muted leading-relaxed">
                Add SQLite, MySQL, or PostgreSQL to start browsing.
              </p>
            </div>
            <button
              onClick={() => setModal('connection', null)}
              className="h-7 px-3.5 text-[12px] font-medium rounded-md bg-blue-600 hover:bg-blue-500 text-white inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" /> New Connection
            </button>
          </div>
        )}
      </div>

      {connections.length > 0 && (
        <div className="p-2 border-t dh-border">
          <button
            onClick={() => setModal('connection', null)}
            className="w-full h-7 dh-btn border dh-border dh-elevated text-xs"
          >
            <Plus className="w-3.5 h-3.5" /> New Connection
          </button>
        </div>
      )}
    </aside>
  )
}
