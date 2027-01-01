import type {
  AutocompleteSchema,
  DatabaseMeta,
  ObjectMeta,
  TableRef,
  TableSchema
} from '@shared/types'

/**
 * In-memory lazy metadata cache for object explorer and SQL autocomplete.
 * Pure Node.js module.
 */
export class MetadataCache {
  private readonly databases = new Map<string, DatabaseMeta[]>()
  private readonly objects = new Map<string, ObjectMeta[]>()
  private readonly schemas = new Map<string, TableSchema>()

  private objKey(connId: string, db: string, schema?: string): string {
    return `${connId}::${db}::${schema ?? ''}`
  }

  private tblKey(connId: string, ref: TableRef): string {
    return `${connId}::${ref.database}::${ref.schema ?? ''}::${ref.table}`
  }

  getDatabases(connId: string): DatabaseMeta[] | undefined {
    return this.databases.get(connId)
  }

  setDatabases(connId: string, dbs: DatabaseMeta[]): void {
    this.databases.set(connId, dbs)
  }

  getObjects(connId: string, db: string, schema?: string): ObjectMeta[] | undefined {
    return this.objects.get(this.objKey(connId, db, schema))
  }

  setObjects(connId: string, db: string, schema: string | undefined, items: ObjectMeta[]): void {
    this.objects.set(this.objKey(connId, db, schema), items)
  }

  getTableSchema(connId: string, ref: TableRef): TableSchema | undefined {
    return this.schemas.get(this.tblKey(connId, ref))
  }

  setTableSchema(connId: string, ref: TableRef, schema: TableSchema): void {
    this.schemas.set(this.tblKey(connId, ref), schema)
  }

  /** O027: Single-table granular metadata cache invalidation */
  invalidateTable(connId: string, ref: TableRef): void {
    this.schemas.delete(this.tblKey(connId, ref))
  }

  invalidateConnection(connId: string): void {
    this.databases.delete(connId)
    for (const key of Array.from(this.objects.keys())) {
      if (key.startsWith(`${connId}::`)) this.objects.delete(key)
    }
    for (const key of Array.from(this.schemas.keys())) {
      if (key.startsWith(`${connId}::`)) this.schemas.delete(key)
    }
  }

  buildAutocompleteSchema(connId: string, db: string, schema?: string): AutocompleteSchema {
    const dbs = (this.databases.get(connId) ?? []).map((d) => d.name)
    const objs = this.objects.get(this.objKey(connId, db, schema)) ?? []
    const tables: Record<string, string[]> = {}
    const foreignKeys: NonNullable<AutocompleteSchema['foreignKeys']> = []
    for (const obj of objs) {
      const ref: TableRef = { database: db, schema: obj.schema ?? schema, table: obj.name }
      const cachedSchema = this.schemas.get(this.tblKey(connId, ref))
      tables[obj.name] = cachedSchema ? cachedSchema.columns.map((c) => c.name) : []
      if (cachedSchema) {
        for (const fk of cachedSchema.foreignKeys) {
          foreignKeys.push({
            table: obj.name,
            column: fk.column,
            refTable: fk.referencedTable,
            refColumn: fk.referencedColumn
          })
        }
      }
    }
    return { databases: dbs, tables, foreignKeys }
  }
}
