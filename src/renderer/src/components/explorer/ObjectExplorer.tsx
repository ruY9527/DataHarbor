import React, { useEffect, useState } from 'react'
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
  Search,
  Star,
  Copy,
  Shuffle,
  Code2,
  Layers,
  BarChart3
} from 'lucide-react'
import type { ConnectionConfig, FavoriteObject, ObjectMeta, RedisNamespaceNode } from '@shared/types'
import { useWorkbenchStore } from '../../stores/workbench'
import { cn } from '../../lib/utils'

/**
 * Upgraded ObjectExplorer:
 * - O007: Presentation mode masks host/username details
 * - O021: Real-time filter bar narrows connections & tables/views
 * - O022: Pinned ★ Favorites collapsible section at top
 * - O023/O029/O030: Rich capability-aware table context menu (Clone, Truncate, Random Sample, ORM CodeGen, Query Builder, Data Profiling, Favorite)
 * - O024: Extended object groups (Tables / Views / Routines / Triggers / Sequences)
 * - O025: Redis Key Namespace folding tree
 * - O026: Table hover metadata tooltip (row estimate, PKs, comment)
 */
export const ObjectExplorer: React.FC = () => {
  const {
    groups,
    connections,
    statuses,
    capabilities,
    databasesByConn,
    objectsByKey,
    columnsByKey,
    activeConnectionId,
    settings,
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
    openSqlTab,
    openQueryBuilderTab,
    openAnalyticsTab,
    deleteConnection,
    saveGroup,
    setModal,
    setActiveContext,
    pushToast
  } = useWorkbenchStore()

  const [expanded, setExpanded] = useState<Record<string, boolean>>({ favorites: true })
  const [newGroupName, setNewGroupName] = useState('')
  const [addingGroup, setAddingGroup] = useState(false)
  const [filterText, setFilterText] = useState('')
  const [favorites, setFavorites] = useState<FavoriteObject[]>([])
  const [extendedByKey, setExtendedByKey] = useState<Record<string, ObjectMeta[]>>({})
  const [redisTreeByKey, setRedisTreeByKey] = useState<Record<string, RedisNamespaceNode[]>>({})
  const [hideSystemDbs, setHideSystemDbs] = useState(false)
  const [routineRunner, setRoutineRunner] = useState<{
    connId: string
    dbName: string
    obj: ObjectMeta
    params: { name: string; dataType: string; mode: 'IN' | 'OUT' | 'INOUT' }[]
    values: string[]
    returnType?: string
    resultText?: string
  } | null>(null)
  const [newDbModal, setNewDbModal] = useState<{ connId: string; name: string; charset: string } | null>(null)
  const [dclModal, setDclModal] = useState<{
    connId: string
    users: { name: string; host?: string; isSuperuser?: boolean; locked?: boolean; plugin?: string }[]
    dclSql: string
  } | null>(null)
  const [ctxMenu, setCtxMenu] = useState<{
    conn: ConnectionConfig
    dbName: string
    obj: ObjectMeta
    x: number
    y: number
  } | null>(null)

  useEffect(() => {
    void window.api.metadata.listFavorites().then(setFavorites).catch(() => undefined)
    const close = (): void => setCtxMenu(null)
    window.addEventListener('click', close)
    return () => window.removeEventListener('click', close)
  }, [])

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
      if (conn.dbType === 'redis') {
        void window.api.v3
          .redisNamespaceTree(conn.id, dbName, ':')
          .then((nodes) => setRedisTreeByKey((m) => ({ ...m, [`${conn.id}::${dbName}`]: nodes })))
          .catch(() => undefined)
      } else {
        void window.api.metadata
          .listExtendedObjects(conn.id, dbName)
          .then((items) => setExtendedByKey((m) => ({ ...m, [`${conn.id}::${dbName}`]: items })))
          .catch(() => undefined)
      }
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

  const isFav = (connId: string, dbName: string, objName: string): boolean =>
    favorites.some(
      (f) => f.connectionId === connId && f.database === dbName && f.objectName === objName
    )

  const handleToggleFav = async (conn: ConnectionConfig, dbName: string, obj: ObjectMeta): Promise<void> => {
    const updated = await window.api.metadata.toggleFavorite({
      connectionId: conn.id,
      database: dbName,
      schema: obj.schema,
      objectName: obj.name,
      objectType: obj.type
    })
    setFavorites(updated)
  }

  const q = filterText.trim().toLowerCase()

  const renderRedisNodes = (conn: ConnectionConfig, dbName: string, nodes: RedisNamespaceNode[], depth = 0): React.ReactNode => {
    return nodes.map((node) => {
      const k = `redis:${conn.id}:${dbName}:${node.fullPrefix}`
      const open = Boolean(expanded[k])
      return (
        <div key={node.fullPrefix}>
          <div
            style={{ paddingLeft: `${depth * 10 + 4}px` }}
            className="flex items-center gap-1 py-0.5 text-[11px] rounded hover:bg-slate-500/10 cursor-pointer dh-muted"
            onClick={() => toggle(k)}
          >
            {open ? <ChevronDown className="w-2.5 h-2.5" /> : <ChevronRight className="w-2.5 h-2.5" />}
            <Folder className="w-3 h-3 text-amber-400 shrink-0" />
            <span className="truncate">{node.name}</span>
            <span className="ml-auto text-[10px] dh-subtle pr-1">{node.keyCount}</span>
          </div>
          {open && (
            <>
              {renderRedisNodes(conn, dbName, node.children, depth + 1)}
              {node.keys.map((keyName) => (
                <div
                  key={keyName}
                  style={{ paddingLeft: `${(depth + 1) * 10 + 6}px` }}
                  className="flex items-center gap-1.5 py-0.5 text-[11px] rounded hover:bg-slate-500/10 cursor-pointer"
                  onClick={() => openSqlTab(conn.id, dbName, `GET ${keyName}\nTTL ${keyName}`, `Key: ${keyName}`)}
                  title={`Click to inspect Redis key ${keyName}`}
                >
                  <KeyRound className="w-2.5 h-2.5 text-rose-400 shrink-0" />
                  <span className="truncate font-mono">{keyName}</span>
                </div>
              ))}
            </>
          )}
        </div>
      )
    })
  }

  const renderObject = (conn: ConnectionConfig, dbName: string, obj: ObjectMeta): React.ReactNode => {
    const tblKey = `tbl:${conn.id}:${dbName}:${obj.schema ?? ''}:${obj.name}`
    const isOpen = Boolean(expanded[tblKey])
    const schemaKey = `${conn.id}::${dbName}::${obj.schema ?? ''}::${obj.name}`
    const schema = columnsByKey[schemaKey]
    const displayName = obj.schema ? `${obj.schema}.${obj.name}` : obj.name
    const starred = isFav(conn.id, dbName, obj.name)

    // O026: Hover metadata summary tooltip
    const hoverInfo = [
      `${obj.type.toUpperCase()}: ${displayName}`,
      obj.rowCountEstimate !== undefined ? `Rows (est): ~${obj.rowCountEstimate.toLocaleString()}` : null,
      schema?.primaryKeyColumns.length ? `PK: ${schema.primaryKeyColumns.join(', ')}` : null,
      obj.comment || schema?.comment ? `Comment: ${obj.comment || schema?.comment}` : null,
      'Double-click to open data · Right-click for actions'
    ]
      .filter(Boolean)
      .join('\n')

    return (
      <div key={`${obj.type}.${obj.schema ?? ''}.${obj.name}`}>
        <div
          className="group flex items-center gap-1.5 px-1.5 py-1 text-xs rounded-md cursor-pointer hover:bg-slate-500/10"
          onClick={() => void handleToggleTable(conn, dbName, obj)}
          onDoubleClick={() =>
            void openTableTab(conn.id, { database: dbName, schema: obj.schema, table: obj.name })
          }
          onContextMenu={(e) => {
            e.preventDefault()
            setCtxMenu({ conn, dbName, obj, x: e.clientX, y: e.clientY })
          }}
          title={hoverInfo}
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
          {starred && <Star className="w-2.5 h-2.5 text-amber-400 fill-amber-400 shrink-0" />}

          <div
            className="hidden group-hover:flex items-center gap-0.5 shrink-0"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              onClick={() => void handleToggleFav(conn, dbName, obj)}
              className="p-0.5 rounded hover:bg-slate-500/20 dh-muted cursor-pointer"
              title={starred ? 'Remove from Favorites' : 'Add to Favorites'}
            >
              <Star className={cn('w-3 h-3', starred && 'text-amber-400 fill-amber-400')} />
            </button>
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

    // O007: Mask host/username in presentation mode
    const connTooltip = settings.presentationMode
      ? `${conn.name} (${conn.dbType}) — [Hidden in Presentation Mode]`
      : `${conn.name} (${conn.dbType}) ${conn.host ? `· ${conn.username}@${conn.host}:${conn.port}` : conn.filePath}`

    return (
      <div key={conn.id} className="select-none">
        <div
          className={cn(
            'group flex items-center gap-1.5 px-2 py-1.5 text-xs rounded-md cursor-pointer hover:bg-slate-500/10',
            activeConnectionId === conn.id && 'bg-blue-500/12'
          )}
          onClick={() => void handleToggleConn(conn)}
          title={connTooltip}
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
            {dbs
              .filter(
                (db) =>
                  !hideSystemDbs ||
                  !['information_schema', 'performance_schema', 'mysql', 'sys', 'pg_catalog'].includes(
                    db.name.toLowerCase()
                  )
              )
              .map((db) => {
              const dbKey = `db:${conn.id}:${db.name}`
              const dbOpen = Boolean(expanded[dbKey])
              const allObjs = objectsByKey[`${conn.id}::${db.name}::`] ?? []
              const objs = q ? allObjs.filter((o) => o.name.toLowerCase().includes(q)) : allObjs
              const tables = objs.filter((o) => o.type === 'table')
              const views = objs.filter((o) => o.type === 'view')
              const extObjs = (extendedByKey[`${conn.id}::${db.name}`] ?? []).filter(
                (o) => !q || o.name.toLowerCase().includes(q)
              )
              const routines = extObjs.filter((o) => o.type === 'procedure' || o.type === 'function')
              const triggers = extObjs.filter((o) => o.type === 'trigger')
              const sequences = extObjs.filter((o) => o.type === 'sequence' || o.type === 'event')
              const redisTree = redisTreeByKey[`${conn.id}::${db.name}`] ?? []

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
                      {/* O025: Redis Namespace Folding Tree */}
                      {conn.dbType === 'redis' && redisTree.length > 0 ? (
                        renderRedisNodes(conn, db.name, redisTree)
                      ) : (
                        <>
                          {tables.map((tbl) => renderObject(conn, db.name, tbl))}
                          {views.length > 0 && (
                            <div className="pt-1">
                              <div className="px-1.5 text-[10px] uppercase dh-subtle font-semibold">
                                Views ({views.length})
                              </div>
                              {views.map((v) => renderObject(conn, db.name, v))}
                            </div>
                          )}
                          {/* O024 + G001-G010: Extended Objects (Functions / Procedures / Triggers / Sequences / Events) */}
                          {routines.length > 0 && (
                            <div className="pt-1">
                              <div className="px-1.5 text-[10px] uppercase dh-subtle font-semibold">
                                Functions & Procedures ({routines.length})
                              </div>
                              {routines.map((r) => (
                                <div
                                  key={r.name}
                                  className="group flex items-center justify-between gap-1 px-2 py-0.5 text-[11px] dh-muted hover:bg-slate-500/10 rounded cursor-pointer"
                                >
                                  <span
                                    className="truncate flex-1"
                                    title="Click to inspect & edit source definition"
                                    onClick={async () => {
                                      try {
                                        const def = await window.api.coreObjects.getDefinition(conn.id, db.name, r.type, r.name, r.schema)
                                        openSqlTab(conn.id, db.name, def.ddl, `${r.name} (${r.type})`)
                                      } catch (err) {
                                        pushToast({ level: 'error', text: err instanceof Error ? err.message : String(err) })
                                      }
                                    }}
                                  >
                                    ƒ {r.name}
                                  </span>
                                  <button
                                    type="button"
                                    className="hidden group-hover:inline-flex px-1 py-0.2 rounded bg-blue-600 text-white text-[9.5px] cursor-pointer"
                                    title="Run Function / Procedure with Parameters (G003)"
                                    onClick={async (e) => {
                                      e.stopPropagation()
                                      try {
                                        const def = await window.api.coreObjects.getDefinition(conn.id, db.name, r.type, r.name, r.schema)
                                        setRoutineRunner({
                                          connId: conn.id,
                                          dbName: db.name,
                                          obj: r,
                                          params: def.parameters,
                                          values: def.parameters.map(() => ''),
                                          returnType: def.returnType
                                        })
                                      } catch (err) {
                                        pushToast({ level: 'error', text: err instanceof Error ? err.message : String(err) })
                                      }
                                    }}
                                  >
                                    ▶ Run
                                  </button>
                                </div>
                              ))}
                            </div>
                          )}
                          {triggers.length > 0 && (
                            <div className="pt-1">
                              <div className="px-1.5 text-[10px] uppercase dh-subtle font-semibold">
                                Triggers ({triggers.length})
                              </div>
                              {triggers.map((tr) => (
                                <div
                                  key={tr.name}
                                  className="px-2 py-0.5 text-[11px] dh-muted hover:bg-slate-500/10 rounded cursor-pointer truncate"
                                  title="Click to inspect & edit trigger DDL"
                                  onClick={async () => {
                                    try {
                                      const def = await window.api.coreObjects.getDefinition(conn.id, db.name, 'trigger', tr.name, tr.schema)
                                      openSqlTab(conn.id, db.name, def.ddl, `${tr.name} (trigger)`)
                                    } catch (err) {
                                      pushToast({ level: 'error', text: err instanceof Error ? err.message : String(err) })
                                    }
                                  }}
                                >
                                  ⚡ {tr.name}
                                </div>
                              ))}
                            </div>
                          )}
                          {sequences.length > 0 && (
                            <div className="pt-1">
                              <div className="px-1.5 text-[10px] uppercase dh-subtle font-semibold">
                                Sequences / Events ({sequences.length})
                              </div>
                              {sequences.map((sq) => (
                                <div
                                  key={sq.name}
                                  className="px-2 py-0.5 text-[11px] dh-muted hover:bg-slate-500/10 rounded cursor-pointer truncate"
                                  title="Click to inspect & alter sequence / event"
                                  onClick={async () => {
                                    try {
                                      const def = await window.api.coreObjects.getDefinition(conn.id, db.name, sq.type, sq.name, sq.schema)
                                      openSqlTab(conn.id, db.name, def.ddl, `${sq.name} (${sq.type})`)
                                    } catch (err) {
                                      pushToast({ level: 'error', text: err instanceof Error ? err.message : String(err) })
                                    }
                                  }}
                                >
                                  # {sq.name}
                                </div>
                              ))}
                            </div>
                          )}
                          {objs.length === 0 && extObjs.length === 0 && (
                            <div className="px-2 py-1 text-[11px] dh-subtle">
                              {q ? 'No matching objects' : 'No tables or views'}
                            </div>
                          )}
                        </>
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

  // O021: Filter connections OR keep connected ones whose tables match the filter query
  const filteredConnections = q
    ? connections.filter((c) => {
        if (
          c.name.toLowerCase().includes(q) ||
          c.dbType.toLowerCase().includes(q) ||
          c.host.toLowerCase().includes(q)
        ) {
          return true
        }
        const dbs = databasesByConn[c.id] ?? []
        return dbs.some((db) =>
          (objectsByKey[`${c.id}::${db.name}::`] ?? []).some((o) => o.name.toLowerCase().includes(q))
        )
      })
    : connections

  const ungrouped = filteredConnections.filter((c) => !c.groupId)

  // O029: Capability check for right-click context menu
  const ctxCaps = ctxMenu ? capabilities[ctxMenu.conn.id] : undefined
  const isKeyValueOrDoc = Boolean(ctxCaps?.isKeyValue || ctxCaps?.isDocument)

  return (
    <aside className="w-full h-full flex flex-col dh-sidebar overflow-hidden">
      <div className="h-9 shrink-0 flex items-center justify-between px-3 border-b dh-border">
        <span className="text-[11px] font-semibold uppercase tracking-wider dh-subtle">
          Explorer
        </span>
        <div className="flex items-center gap-0.5">
          <button
            onClick={() => setAddingGroup((v) => !v)}
            className="p-1 rounded hover:bg-slate-500/15 dh-muted hover:text-current cursor-pointer"
            title="New Connection Group"
          >
            <FolderPlus className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={() => setModal('connection', null)}
            className="p-1 rounded hover:bg-slate-500/15 dh-muted hover:text-current cursor-pointer"
            title="New Connection"
          >
            <Plus className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* O021 + G021/G024/G031: Filter + Hide System DBs + New DB + Users DCL */}
      <div className="px-2 py-2 border-b dh-border space-y-1.5">
        <div className="relative flex items-center">
          <Search className="w-3.5 h-3.5 dh-subtle absolute left-2 pointer-events-none" />
          <input
            value={filterText}
            onChange={(e) => setFilterText(e.target.value)}
            placeholder="Filter connections & tables..."
            className="w-full h-7 pl-7 pr-2 text-xs dh-input"
          />
        </div>
        <div className="flex items-center justify-between gap-1 text-[10.5px]">
          <label className="inline-flex items-center gap-1 dh-subtle cursor-pointer">
            <input type="checkbox" checked={hideSystemDbs} onChange={(e) => setHideSystemDbs(e.target.checked)} />
            Hide sys DBs
          </label>
          <div className="flex items-center gap-1">
            {activeConnectionId && (
              <>
                <button
                  type="button"
                  onClick={() => setNewDbModal({ connId: activeConnectionId, name: '', charset: 'utf8mb4' })}
                  className="px-1.5 py-0.5 rounded border dh-border dh-muted hover:text-current cursor-pointer"
                  title="Create New Database (G021)"
                >
                  +DB
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      const users = await window.api.coreObjects.listUsers(activeConnectionId)
                      setDclModal({ connId: activeConnectionId, users, dclSql: "GRANT SELECT ON *.* TO 'readonly'@'%';" })
                    } catch (err) {
                      pushToast({ level: 'error', text: err instanceof Error ? err.message : String(err) })
                    }
                  }}
                  className="px-1.5 py-0.5 rounded border dh-border dh-muted hover:text-current cursor-pointer"
                  title="Users & Privileges DCL Manager (G031-G040)"
                >
                  Users/DCL
                </button>
              </>
            )}
          </div>
        </div>
      </div>

      {/* G003: Parameterized Function / Procedure Runner Modal */}
      {routineRunner && (
        <div className="fixed inset-0 z-[90] bg-black/60 flex items-center justify-center p-4" onClick={() => setRoutineRunner(null)}>
          <div className="w-full max-w-md rounded-xl border dh-border-strong dh-surface p-4 shadow-2xl space-y-3 text-xs" onClick={(e) => e.stopPropagation()}>
            <div className="font-semibold text-sm">
              Run {routineRunner.obj.type}: <span className="font-mono text-blue-400">{routineRunner.obj.name}</span>
              {routineRunner.returnType && <span className="ml-2 text-[10px] dh-subtle">→ {routineRunner.returnType}</span>}
            </div>
            {routineRunner.params.length === 0 ? (
              <div className="dh-subtle">No input parameters detected.</div>
            ) : (
              <div className="space-y-2 max-h-48 overflow-auto">
                {routineRunner.params.map((p, i) => (
                  <label key={i} className="block space-y-1">
                    <span className="dh-muted font-mono">
                      [{p.mode}] {p.name} ({p.dataType})
                    </span>
                    <input
                      value={routineRunner.values[i] ?? ''}
                      onChange={(e) => {
                        const vals = [...routineRunner.values]
                        vals[i] = e.target.value
                        setRoutineRunner({ ...routineRunner, values: vals })
                      }}
                      placeholder="Leave empty for NULL"
                      className="w-full h-7 px-2 dh-input font-mono"
                    />
                  </label>
                ))}
              </div>
            )}
            {routineRunner.resultText && (
              <pre className="p-2 rounded border dh-border dh-elevated font-mono text-[11px] max-h-40 overflow-auto whitespace-pre-wrap">
                {routineRunner.resultText}
              </pre>
            )}
            <div className="flex justify-end gap-2">
              <button onClick={() => setRoutineRunner(null)} className="h-7 px-3 dh-btn dh-muted">Close</button>
              <button
                onClick={async () => {
                  try {
                    const parsedArgs = routineRunner.values.map((v) => (v === '' ? null : Number.isFinite(Number(v)) && v.trim() !== '' ? Number(v) : v))
                    const res = await window.api.coreObjects.runRoutine(
                      routineRunner.connId,
                      routineRunner.dbName,
                      routineRunner.obj.type === 'procedure' ? 'procedure' : 'function',
                      routineRunner.obj.name,
                      parsedArgs,
                      routineRunner.obj.schema
                    )
                    setRoutineRunner({ ...routineRunner, resultText: JSON.stringify(res.rows, null, 2) })
                  } catch (err) {
                    setRoutineRunner({ ...routineRunner, resultText: `Error: ${err instanceof Error ? err.message : String(err)}` })
                  }
                }}
                className="h-7 px-3 rounded bg-blue-600 text-white font-medium cursor-pointer"
              >
                Execute
              </button>
            </div>
          </div>
        </div>
      )}

      {/* G021: Create Database Modal */}
      {newDbModal && (
        <div className="fixed inset-0 z-[90] bg-black/60 flex items-center justify-center p-4" onClick={() => setNewDbModal(null)}>
          <div className="w-full max-w-sm rounded-xl border dh-border-strong dh-surface p-4 shadow-2xl space-y-3 text-xs" onClick={(e) => e.stopPropagation()}>
            <div className="font-semibold text-sm">Create New Database</div>
            <input
              autoFocus
              value={newDbModal.name}
              onChange={(e) => setNewDbModal({ ...newDbModal, name: e.target.value })}
              placeholder="database_name"
              className="w-full h-8 px-2.5 dh-input font-mono"
            />
            <input
              value={newDbModal.charset}
              onChange={(e) => setNewDbModal({ ...newDbModal, charset: e.target.value })}
              placeholder="utf8mb4"
              className="w-full h-8 px-2.5 dh-input font-mono"
            />
            <div className="flex justify-end gap-2">
              <button onClick={() => setNewDbModal(null)} className="h-7 px-3 dh-btn dh-muted">Cancel</button>
              <button
                onClick={async () => {
                  if (!newDbModal.name.trim()) return
                  try {
                    const res = await window.api.coreObjects.manageDatabase(newDbModal.connId, 'create_db', newDbModal.name.trim(), { charset: newDbModal.charset })
                    pushToast({ level: 'success', text: res.message })
                    await loadDatabases(newDbModal.connId)
                    setNewDbModal(null)
                  } catch (err) {
                    pushToast({ level: 'error', text: err instanceof Error ? err.message : String(err) })
                  }
                }}
                className="h-7 px-3 rounded bg-blue-600 text-white font-medium cursor-pointer"
              >
                Create
              </button>
            </div>
          </div>
        </div>
      )}

      {/* G031-G040: Users & Privileges DCL Modal */}
      {dclModal && (
        <div className="fixed inset-0 z-[90] bg-black/60 flex items-center justify-center p-4" onClick={() => setDclModal(null)}>
          <div className="w-full max-w-lg rounded-xl border dh-border-strong dh-surface p-4 shadow-2xl space-y-3 text-xs" onClick={(e) => e.stopPropagation()}>
            <div className="font-semibold text-sm">Users & Privileges (DCL Manager)</div>
            <div className="max-h-40 overflow-auto border dh-border rounded divide-y divide-slate-800">
              {dclModal.users.length === 0 ? (
                <div className="p-2 dh-subtle">No user records returned (check admin privileges).</div>
              ) : (
                dclModal.users.map((u, i) => (
                  <div key={i} className="px-2.5 py-1.5 flex items-center justify-between font-mono text-[11px]">
                    <span>
                      {u.name}
                      {u.host ? `@${u.host}` : ''}
                    </span>
                    <span className="dh-subtle">
                      {u.isSuperuser ? 'SUPERUSER ' : ''}
                      {u.locked ? 'LOCKED ' : ''}
                      {u.plugin ?? ''}
                    </span>
                  </div>
                ))
              )}
            </div>
            <textarea
              rows={3}
              value={dclModal.dclSql}
              onChange={(e) => setDclModal({ ...dclModal, dclSql: e.target.value })}
              className="w-full p-2 dh-input font-mono text-[11px]"
            />
            <div className="flex justify-end gap-2">
              <button onClick={() => setDclModal(null)} className="h-7 px-3 dh-btn dh-muted">Close</button>
              <button
                onClick={async () => {
                  try {
                    const res = await window.api.coreObjects.executeDcl(dclModal.connId, dclModal.dclSql)
                    pushToast({ level: 'success', text: res.message })
                  } catch (err) {
                    pushToast({ level: 'error', text: err instanceof Error ? err.message : String(err) })
                  }
                }}
                className="h-7 px-3 rounded bg-blue-600 text-white font-medium cursor-pointer"
              >
                Execute DCL
              </button>
            </div>
          </div>
        </div>
      )}

      {addingGroup && (
        <form
          className="p-2 border-b dh-border flex gap-1.5"
          onSubmit={async (e) => {
            e.preventDefault()
            if (!newGroupName.trim()) return
            await saveGroup(newGroupName.trim())
            setNewGroupName('')
            setAddingGroup(false)
          }}
        >
          <input
            autoFocus
            value={newGroupName}
            onChange={(e) => setNewGroupName(e.target.value)}
            placeholder="Group name..."
            className="flex-1 h-7 px-2 text-xs dh-input"
          />
          <button
            type="submit"
            className="h-7 px-2.5 text-xs font-medium rounded-md bg-blue-600 hover:bg-blue-500 text-white cursor-pointer"
          >
            Add
          </button>
        </form>
      )}

      <div className="flex-1 overflow-y-auto p-2 space-y-1">
        {/* O022: Pinned Favorites Section */}
        {favorites.length > 0 && (
          <div className="pb-1 mb-1 border-b dh-border">
            <div
              className="flex items-center gap-1.5 px-1.5 py-1 text-[11px] font-semibold text-amber-400 cursor-pointer hover:bg-slate-500/8 rounded-md"
              onClick={() => toggle('favorites')}
            >
              {expanded['favorites'] ? (
                <ChevronDown className="w-3 h-3" />
              ) : (
                <ChevronRight className="w-3 h-3" />
              )}
              <Star className="w-3 h-3 fill-amber-400" />
              <span>Favorites</span>
              <span className="ml-auto text-[10px] dh-subtle">{favorites.length}</span>
            </div>
            {expanded['favorites'] && (
              <div className="ml-3 space-y-0.5 mt-0.5">
                {favorites.map((fav) => (
                  <div
                    key={fav.id}
                    onClick={() =>
                      void openTableTab(fav.connectionId, {
                        database: fav.database,
                        schema: fav.schema,
                        table: fav.objectName
                      })
                    }
                    className="flex items-center gap-1.5 px-1.5 py-1 text-xs rounded hover:bg-slate-500/10 cursor-pointer"
                    title={`${fav.database}.${fav.objectName}`}
                  >
                    <Table2 className="w-3 h-3 text-amber-400 shrink-0" />
                    <span className="truncate flex-1">{fav.objectName}</span>
                    <span className="text-[10px] dh-subtle truncate max-w-[65px]">{fav.database}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {groups.map((grp) => {
          const items = filteredConnections.filter((c) => c.groupId === grp.id)
          if (q && items.length === 0) return null
          const gKey = `grp:${grp.id}`
          const open = expanded[gKey] ?? true
          return (
            <div key={grp.id}>
              <div
                className="flex items-center gap-1.5 px-1.5 py-1 text-[11px] font-medium dh-subtle cursor-pointer hover:text-current"
                onClick={() => setExpanded((s) => ({ ...s, [gKey]: !open }))}
              >
                {open ? <ChevronDown className="w-3 h-3" /> : <ChevronRight className="w-3 h-3" />}
                <Folder className="w-3 h-3" />
                <span className="truncate">{grp.name}</span>
                <span className="ml-auto text-[10px]">{items.length}</span>
              </div>
              {open && <div className="ml-2 space-y-0.5">{items.map(renderConnection)}</div>}
            </div>
          )
        })}

        {ungrouped.map(renderConnection)}

        {connections.length === 0 && (
          <div className="text-center py-10 px-3 space-y-3">
            <div className="w-10 h-10 mx-auto rounded-xl dh-elevated border dh-border flex items-center justify-center dh-subtle">
              <Database className="w-5 h-5" />
            </div>
            <div className="space-y-1">
              <div className="text-xs font-medium">No connections yet</div>
              <p className="text-[11px] dh-subtle">
                Connect to MySQL, PostgreSQL, SQLite, Redis or drop a local CSV/SQLite file.
              </p>
            </div>
            <button
              onClick={() => setModal('connection', null)}
              className="h-7 px-3 text-xs font-medium rounded-md bg-blue-600 hover:bg-blue-500 text-white cursor-pointer"
            >
              + New Connection
            </button>
          </div>
        )}
      </div>

      {/* O023 / O029 / O030: Capability-Aware Table Right-Click Context Menu */}
      {ctxMenu && (
        <div
          style={{ left: ctxMenu.x, top: ctxMenu.y }}
          className="fixed z-[85] w-52 rounded-lg border dh-border-strong dh-surface shadow-2xl py-1 text-xs"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="px-3 py-1 text-[10px] font-mono dh-subtle truncate border-b dh-border">
            {ctxMenu.dbName}.{ctxMenu.obj.name}
          </div>
          <button
            onClick={() => {
              void openTableTab(ctxMenu.conn.id, {
                database: ctxMenu.dbName,
                schema: ctxMenu.obj.schema,
                table: ctxMenu.obj.name
              })
              setCtxMenu(null)
            }}
            className="w-full px-3 py-1.5 text-left hover:bg-slate-500/10 flex items-center gap-2 cursor-pointer"
          >
            <Table2 className="w-3.5 h-3.5 text-teal-400" /> Open Data Grid
          </button>
          <button
            onClick={() => {
              void handleToggleFav(ctxMenu.conn, ctxMenu.dbName, ctxMenu.obj)
              setCtxMenu(null)
            }}
            className="w-full px-3 py-1.5 text-left hover:bg-slate-500/10 flex items-center gap-2 cursor-pointer"
          >
            <Star className="w-3.5 h-3.5 text-amber-400" />
            {isFav(ctxMenu.conn.id, ctxMenu.dbName, ctxMenu.obj.name) ? 'Remove Favorite' : 'Add to Favorites'}
          </button>
          {!isKeyValueOrDoc && (
            <>
              <div className="my-1 border-t dh-border" />
              <button
                onClick={async () => {
                  const res = await window.api.pro.randomSample(
                    ctxMenu.conn.id,
                    { database: ctxMenu.dbName, schema: ctxMenu.obj.schema, table: ctxMenu.obj.name },
                    50
                  )
                  openSqlTab(
                    ctxMenu.conn.id,
                    ctxMenu.dbName,
                    res.executedSql,
                    `Sample: ${ctxMenu.obj.name}`
                  )
                  setCtxMenu(null)
                }}
                className="w-full px-3 py-1.5 text-left hover:bg-slate-500/10 flex items-center gap-2 cursor-pointer"
              >
                <Shuffle className="w-3.5 h-3.5 text-blue-400" /> Random Sample (50)
              </button>
              <button
                onClick={async () => {
                  const newName = `${ctxMenu.obj.name}_copy`
                  try {
                    const msg = await window.api.pro.cloneTable(
                      ctxMenu.conn.id,
                      { database: ctxMenu.dbName, schema: ctxMenu.obj.schema, table: ctxMenu.obj.name },
                      newName,
                      true
                    )
                    pushToast({ level: 'success', text: msg })
                    await loadObjects(ctxMenu.conn.id, ctxMenu.dbName, undefined, true)
                  } catch (err) {
                    pushToast({ level: 'error', text: err instanceof Error ? err.message : String(err) })
                  }
                  setCtxMenu(null)
                }}
                className="w-full px-3 py-1.5 text-left hover:bg-slate-500/10 flex items-center gap-2 cursor-pointer"
              >
                <Copy className="w-3.5 h-3.5 text-indigo-400" /> Clone Table (+ Data)
              </button>
              <button
                onClick={async () => {
                  const code = await window.api.metadata.generateCode(
                    ctxMenu.conn.id,
                    { database: ctxMenu.dbName, schema: ctxMenu.obj.schema, table: ctxMenu.obj.name },
                    'typescript'
                  )
                  openSqlTab(ctxMenu.conn.id, ctxMenu.dbName, code, `${ctxMenu.obj.name}.ts`)
                  setCtxMenu(null)
                }}
                className="w-full px-3 py-1.5 text-left hover:bg-slate-500/10 flex items-center gap-2 cursor-pointer"
              >
                <Code2 className="w-3.5 h-3.5 text-violet-400" /> Generate TypeScript Model
              </button>
              <div className="my-1 border-t dh-border" />
              {/* O030: Direct jump to Query Builder & Data Profiling with this table */}
              <button
                onClick={() => {
                  setActiveContext(ctxMenu.conn.id, ctxMenu.dbName, ctxMenu.obj.schema)
                  openQueryBuilderTab(ctxMenu.obj.name)
                  setCtxMenu(null)
                }}
                className="w-full px-3 py-1.5 text-left hover:bg-slate-500/10 flex items-center gap-2 cursor-pointer"
              >
                <Layers className="w-3.5 h-3.5 text-pink-400" /> Open in Query Builder
              </button>
              <button
                onClick={() => {
                  setActiveContext(ctxMenu.conn.id, ctxMenu.dbName, ctxMenu.obj.schema)
                  openAnalyticsTab('profile', ctxMenu.obj.name)
                  setCtxMenu(null)
                }}
                className="w-full px-3 py-1.5 text-left hover:bg-slate-500/10 flex items-center gap-2 cursor-pointer"
              >
                <BarChart3 className="w-3.5 h-3.5 text-cyan-400" /> Data Profiling
              </button>
              <div className="my-1 border-t dh-border" />
              <button
                onClick={async () => {
                  if (!window.confirm(`TRUNCATE table "${ctxMenu.obj.name}"? This deletes all rows.`)) return
                  try {
                    const msg = await window.api.pro.truncateTable(
                      ctxMenu.conn.id,
                      { database: ctxMenu.dbName, schema: ctxMenu.obj.schema, table: ctxMenu.obj.name },
                      true
                    )
                    pushToast({ level: 'success', text: msg })
                  } catch (err) {
                    pushToast({ level: 'error', text: err instanceof Error ? err.message : String(err) })
                  }
                  setCtxMenu(null)
                }}
                className="w-full px-3 py-1.5 text-left hover:bg-rose-500/15 text-rose-400 flex items-center gap-2 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" /> Truncate Table
              </button>
            </>
          )}
        </div>
      )}
    </aside>
  )
}
