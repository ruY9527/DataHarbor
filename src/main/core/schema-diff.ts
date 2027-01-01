import type {
  ColumnDiff,
  SchemaDiffRequest,
  SchemaDiffResult,
  TableDiff,
  TableSchema
} from '@shared/types'
import { qualifyTable, quoteIdent } from '../drivers/base'
import { ConnectionManager } from './connection-manager'

/**
 * Pure Node.js schema comparison and sync SQL generator.
 */
export class SchemaDiffService {
  private readonly connections: ConnectionManager

  constructor(connections: ConnectionManager) {
    this.connections = connections
  }

  async compare(req: SchemaDiffRequest): Promise<SchemaDiffResult> {
    const srcConfig = this.connections.getConfig(req.sourceConnectionId)
    const tgtConfig = this.connections.getConfig(req.targetConnectionId)
    const tgtDriver = await this.connections.ensureConnected(req.targetConnectionId)

    const srcObjs = await this.connections.listObjects(
      req.sourceConnectionId,
      req.sourceDatabase,
      req.sourceSchema,
      true
    )
    const tgtObjs = await this.connections.listObjects(
      req.targetConnectionId,
      req.targetDatabase,
      req.targetSchema,
      true
    )

    const srcTables = new Set(srcObjs.filter((o) => o.type === 'table').map((o) => o.name))
    const tgtTables = new Set(tgtObjs.filter((o) => o.type === 'table').map((o) => o.name))
    const allNames = Array.from(new Set([...srcTables, ...tgtTables])).sort()

    const tables: TableDiff[] = []
    const allSyncSql: string[] = []
    const summary = { added: 0, removed: 0, modified: 0, unchanged: 0 }

    for (const tableName of allNames) {
      const inSrc = srcTables.has(tableName)
      const inTgt = tgtTables.has(tableName)

      if (inSrc && !inTgt) {
        const srcSchema = await this.connections.describeTable(
          req.sourceConnectionId,
          { database: req.sourceDatabase, schema: req.sourceSchema, table: tableName },
          true
        )
        const createSql = tgtDriver.buildTableDdl({
          target: { database: req.targetDatabase, schema: req.targetSchema, table: tableName },
          isNewTable: true,
          columns: srcSchema.columns,
          indexes: srcSchema.indexes
        })
        tables.push({
          tableName,
          status: 'added',
          columnDiffs: srcSchema.columns.map((c) => ({
            columnName: c.name,
            status: 'added',
            source: c,
            changes: ['Missing in target']
          })),
          syncSql: createSql
        })
        allSyncSql.push(...createSql)
        summary.added++
        continue
      }

      if (!inSrc && inTgt) {
        const dropSql = `DROP TABLE ${qualifyTable(
          { database: req.targetDatabase, schema: req.targetSchema, table: tableName },
          tgtConfig.dbType
        )};`
        tables.push({
          tableName,
          status: 'removed',
          columnDiffs: [],
          syncSql: [`-- Review before executing:\n-- ${dropSql}`]
        })
        summary.removed++
        continue
      }

      const srcSchema = await this.connections.describeTable(
        req.sourceConnectionId,
        { database: req.sourceDatabase, schema: req.sourceSchema, table: tableName },
        true
      )
      const tgtSchema = await this.connections.describeTable(
        req.targetConnectionId,
        { database: req.targetDatabase, schema: req.targetSchema, table: tableName },
        true
      )

      const { columnDiffs, syncSql } = diffColumns(srcSchema, tgtSchema, tgtConfig.dbType)
      const hasChanges = columnDiffs.some((c) => c.status !== 'unchanged')
      if (hasChanges) {
        summary.modified++
        allSyncSql.push(...syncSql)
      } else {
        summary.unchanged++
      }
      tables.push({
        tableName,
        status: hasChanges ? 'modified' : 'unchanged',
        columnDiffs,
        syncSql
      })
    }

    return {
      sourceLabel: `${srcConfig.name} / ${req.sourceDatabase}${req.sourceSchema ? `.${req.sourceSchema}` : ''}`,
      targetLabel: `${tgtConfig.name} / ${req.targetDatabase}${req.targetSchema ? `.${req.targetSchema}` : ''}`,
      tables,
      allSyncSql,
      summary
    }
  }
}

function diffColumns(
  src: TableSchema,
  tgt: TableSchema,
  tgtDialect: 'mysql' | 'sqlite' | 'postgres'
): { columnDiffs: ColumnDiff[]; syncSql: string[] } {
  const srcMap = new Map(src.columns.map((c) => [c.name, c]))
  const tgtMap = new Map(tgt.columns.map((c) => [c.name, c]))
  const allCols = Array.from(new Set([...srcMap.keys(), ...tgtMap.keys()]))
  const tbl = qualifyTable(tgt.ref, tgtDialect)

  const columnDiffs: ColumnDiff[] = []
  const syncSql: string[] = []

  for (const colName of allCols) {
    const s = srcMap.get(colName)
    const t = tgtMap.get(colName)
    if (s && !t) {
      columnDiffs.push({
        columnName: colName,
        status: 'added',
        source: s,
        changes: [`Add column (${s.dataType})`]
      })
      const nullSql = s.nullable ? '' : ' NOT NULL'
      syncSql.push(
        `ALTER TABLE ${tbl} ADD COLUMN ${quoteIdent(s.name, tgtDialect)} ${s.dataType}${nullSql};`
      )
    } else if (!s && t) {
      columnDiffs.push({
        columnName: colName,
        status: 'removed',
        target: t,
        changes: [`Extra column in target (${t.dataType})`]
      })
      syncSql.push(`-- Review: ALTER TABLE ${tbl} DROP COLUMN ${quoteIdent(t.name, tgtDialect)};`)
    } else if (s && t) {
      const changes: string[] = []
      if (s.dataType.toLowerCase() !== t.dataType.toLowerCase()) {
        changes.push(`type: ${t.dataType} -> ${s.dataType}`)
      }
      if (s.nullable !== t.nullable) {
        changes.push(`nullable: ${t.nullable} -> ${s.nullable}`)
      }
      if ((s.defaultValue ?? '') !== (t.defaultValue ?? '')) {
        changes.push(`default: ${t.defaultValue ?? 'NULL'} -> ${s.defaultValue ?? 'NULL'}`)
      }
      if (changes.length > 0) {
        columnDiffs.push({
          columnName: colName,
          status: 'modified',
          source: s,
          target: t,
          changes
        })
        if (tgtDialect === 'mysql') {
          syncSql.push(
            `ALTER TABLE ${tbl} MODIFY COLUMN ${quoteIdent(s.name, tgtDialect)} ${s.dataType} ${s.nullable ? 'NULL' : 'NOT NULL'};`
          )
        } else if (tgtDialect === 'postgres') {
          syncSql.push(
            `ALTER TABLE ${tbl} ALTER COLUMN ${quoteIdent(s.name, tgtDialect)} TYPE ${s.dataType};`
          )
        } else {
          syncSql.push(`-- SQLite manual rebuild required for column ${s.name}: ${changes.join(', ')}`)
        }
      } else {
        columnDiffs.push({
          columnName: colName,
          status: 'unchanged',
          source: s,
          target: t,
          changes: []
        })
      }
    }
  }

  return { columnDiffs, syncSql }
}
