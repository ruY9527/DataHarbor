import React, { useEffect, useId, useMemo } from 'react'
import { useWorkbenchStore } from '../../stores/workbench'

interface TableSelectProps {
  value: string
  onChange: (value: string) => void
  placeholder?: string
  className?: string
  connectionId?: string | null
  database?: string
}

/**
 * O076: Shared searchable table-name autocomplete input backed by MetadataCache / workbench store.
 */
export const TableSelect: React.FC<TableSelectProps> = ({
  value,
  onChange,
  placeholder = 'Select or type table...',
  className = 'h-7 px-2 text-xs dh-input',
  connectionId,
  database
}) => {
  const listId = useId()
  const { activeConnectionId, activeDatabase, objectsByKey, loadObjects } = useWorkbenchStore()
  const connId = connectionId ?? activeConnectionId
  const db = database ?? activeDatabase

  useEffect(() => {
    if (connId && db && !objectsByKey[`${connId}::${db}::`]) {
      void loadObjects(connId, db).catch(() => undefined)
    }
  }, [connId, db, objectsByKey, loadObjects])

  const tables = useMemo(() => {
    if (!connId || !db) return []
    const objs = objectsByKey[`${connId}::${db}::`] ?? []
    return objs.filter((o) => o.type === 'table' || o.type === 'view').map((o) => o.name)
  }, [connId, db, objectsByKey])

  return (
    <>
      <input
        list={listId}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className={className}
      />
      <datalist id={listId}>
        {tables.map((t) => (
          <option key={t} value={t} />
        ))}
      </datalist>
    </>
  )
}
