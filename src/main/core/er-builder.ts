import type { ErGraphData, ErRelationEdge, ErTableNode } from '@shared/types'
import { ConnectionManager } from './connection-manager'

/**
 * Pure Node.js ER graph builder for React Flow visualization.
 */
export class ErGraphBuilder {
  private readonly connections: ConnectionManager

  constructor(connections: ConnectionManager) {
    this.connections = connections
  }

  async build(connectionId: string, database: string, schema?: string): Promise<ErGraphData> {
    const objs = await this.connections.listObjects(connectionId, database, schema, true)
    const tableObjs = objs.filter((o) => o.type === 'table').slice(0, 60)

    const tables: ErTableNode[] = []
    const edges: ErRelationEdge[] = []
    const colsPerRow = Math.max(1, Math.ceil(Math.sqrt(tableObjs.length)))

    for (let i = 0; i < tableObjs.length; i++) {
      const obj = tableObjs[i]
      const desc = await this.connections.describeTable(
        connectionId,
        { database, schema: obj.schema ?? schema, table: obj.name },
        false
      )
      const colIdx = i % colsPerRow
      const rowIdx = Math.floor(i / colsPerRow)
      tables.push({
        id: obj.name,
        name: obj.name,
        schema: obj.schema ?? schema,
        columns: desc.columns,
        x: colIdx * 310 + 40,
        y: rowIdx * 280 + 40
      })

      for (const fk of desc.foreignKeys) {
        edges.push({
          id: `${obj.name}.${fk.column}->${fk.referencedTable}.${fk.referencedColumn}`,
          sourceTable: obj.name,
          sourceColumn: fk.column,
          targetTable: fk.referencedTable,
          targetColumn: fk.referencedColumn,
          constraintName: fk.name
        })
      }
    }

    return { database, schema, tables, edges }
  }
}
