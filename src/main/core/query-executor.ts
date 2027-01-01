import { randomUUID } from 'node:crypto'
import type {
  CellMutation,
  CommitMutationsRequest,
  CommitMutationsResult,
  ExplainResult,
  PageRequest,
  QueryHistoryEntry,
  QueryRequest,
  QueryResult,
  TableDesignerChange,
  TableRef
} from '@shared/types'
import { isReadOnlySql } from '../drivers/base'
import { ConnectionManager } from './connection-manager'

export interface HistoryRecorder {
  recordHistory(entry: Omit<QueryHistoryEntry, 'id'>): QueryHistoryEntry
}

/**
 * Pure Node.js query execution service.
 * Enforces read-only guards, tracks active queryIds for cancellation, and records history.
 */
export class QueryExecutor {
  private readonly connections: ConnectionManager
  private readonly history: HistoryRecorder

  constructor(connections: ConnectionManager, history: HistoryRecorder) {
    this.connections = connections
    this.history = history
  }

  async execute(connectionId: string, req: QueryRequest): Promise<QueryResult> {
    const config = this.connections.getConfig(connectionId)
    if (config.readOnly && !isReadOnlySql(req.sql)) {
      const errMsg = 'Blocked: This connection is marked Read-Only. Mutating SQL is disabled.'
      this.history.recordHistory({
        connectionId,
        databaseName: req.database ?? config.defaultDb ?? '',
        sqlText: req.sql,
        status: 'error',
        durationMs: 0,
        rowsAffected: 0,
        errorMsg: errMsg,
        executedAt: Date.now()
      })
      throw new Error(errMsg)
    }

    const start = Date.now()
    try {
      const driver = await this.connections.ensureConnected(connectionId)
      const result = await driver.executeQuery(req)
      this.history.recordHistory({
        connectionId,
        databaseName: req.database ?? config.defaultDb ?? '',
        sqlText: req.sql,
        status: 'success',
        durationMs: result.durationMs,
        rowsAffected: result.affectedRows ?? result.rowCount,
        errorMsg: null,
        executedAt: Date.now()
      })
      return result
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err)
      const cancelled = /cancel/i.test(msg)
      this.history.recordHistory({
        connectionId,
        databaseName: req.database ?? config.defaultDb ?? '',
        sqlText: req.sql,
        status: cancelled ? 'cancelled' : 'error',
        durationMs: Date.now() - start,
        rowsAffected: 0,
        errorMsg: msg,
        executedAt: Date.now()
      })
      throw err
    }
  }

  async cancel(connectionId: string, queryId: string): Promise<boolean> {
    const driver = this.connections.getDriver(connectionId)
    return driver.cancelQuery(queryId)
  }

  async fetchPage(connectionId: string, req: PageRequest): Promise<QueryResult> {
    const driver = await this.connections.ensureConnected(connectionId)
    return driver.fetchTablePage(req)
  }

  async explain(
    connectionId: string,
    sql: string,
    database?: string,
    schema?: string
  ): Promise<ExplainResult> {
    const driver = await this.connections.ensureConnected(connectionId)
    return driver.explainQuery(randomUUID(), sql, database, schema)
  }

  async previewMutations(
    connectionId: string,
    target: TableRef,
    mutations: CellMutation[]
  ): Promise<string[]> {
    const driver = await this.connections.ensureConnected(connectionId)
    const schema = await this.connections.describeTable(connectionId, target, true)
    return driver.buildMutationSql(mutations, schema)
  }

  async commitMutations(req: CommitMutationsRequest): Promise<CommitMutationsResult> {
    const config = this.connections.getConfig(req.connectionId)
    if (config.readOnly) {
      throw new Error('Blocked: This connection is marked Read-Only. Inline edits cannot be committed.')
    }
    const start = Date.now()
    const driver = await this.connections.ensureConnected(req.connectionId)
    const schema = await this.connections.describeTable(req.connectionId, req.target, true)
    const statements = driver.buildMutationSql(req.mutations, schema)
    if (statements.length === 0) {
      return { statements: [], affectedRows: 0, durationMs: 0 }
    }
    const affectedRows = await driver.executeInTransaction(
      statements,
      req.target.database,
      req.target.schema
    )
    this.history.recordHistory({
      connectionId: req.connectionId,
      databaseName: req.target.database,
      sqlText: statements.join('\n'),
      status: 'success',
      durationMs: Date.now() - start,
      rowsAffected: affectedRows,
      errorMsg: null,
      executedAt: Date.now()
    })
    return {
      statements,
      affectedRows,
      durationMs: Date.now() - start
    }
  }

  async previewTableDdl(connectionId: string, change: TableDesignerChange): Promise<string[]> {
    const driver = await this.connections.ensureConnected(connectionId)
    const currentSchema = change.isNewTable
      ? undefined
      : await this.connections.describeTable(connectionId, change.target, true)
    return driver.buildTableDdl(change, currentSchema)
  }

  async applyTableDdl(
    connectionId: string,
    change: TableDesignerChange
  ): Promise<CommitMutationsResult> {
    const config = this.connections.getConfig(connectionId)
    if (config.readOnly) {
      throw new Error('Blocked: This connection is marked Read-Only. DDL changes are disabled.')
    }
    const start = Date.now()
    const driver = await this.connections.ensureConnected(connectionId)
    const statements = await this.previewTableDdl(connectionId, change)
    if (statements.length === 0) {
      return { statements: [], affectedRows: 0, durationMs: 0 }
    }
    const affectedRows = await driver.executeInTransaction(
      statements,
      change.target.database,
      change.target.schema
    )
    this.history.recordHistory({
      connectionId,
      databaseName: change.target.database,
      sqlText: statements.join('\n'),
      status: 'success',
      durationMs: Date.now() - start,
      rowsAffected: affectedRows,
      errorMsg: null,
      executedAt: Date.now()
    })
    return {
      statements,
      affectedRows,
      durationMs: Date.now() - start
    }
  }
}
