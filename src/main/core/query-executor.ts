import { randomUUID } from 'node:crypto'
import type {
  CellMutation,
  CommitMutationsRequest,
  CommitMutationsResult,
  ExplainResult,
  MultiQueryResult,
  PageRequest,
  QueryHistoryEntry,
  QueryRequest,
  QueryResult,
  SqlValue,
  TableDesignerChange,
  TableRef,
  TransactionSessionState
} from '@shared/types'
import { bindSqlParameters, formatSqlLiteral, isReadOnlySql, qualifyTable, quoteIdent, splitSqlStatements } from '../drivers/base'
import { ConnectionManager } from './connection-manager'
import type { TempWriteWindowManager } from './v3-enhancements'

export interface HistoryRecorder {
  recordHistory(entry: Omit<QueryHistoryEntry, 'id'>): QueryHistoryEntry
}

/**
 * Pure Node.js query execution service.
 * Enforces read-only guards (respecting F113 timed temp write windows), tracks active queryIds, and records history.
 */
export class QueryExecutor {
  private readonly connections: ConnectionManager
  private readonly history: HistoryRecorder
  private readonly tempWriteWindows?: TempWriteWindowManager
  private readonly txStates = new Map<string, TransactionSessionState>()

  constructor(
    connections: ConnectionManager,
    history: HistoryRecorder,
    tempWriteWindows?: TempWriteWindowManager
  ) {
    this.connections = connections
    this.history = history
    this.tempWriteWindows = tempWriteWindows
  }

  private isWriteBlocked(connectionId: string, readOnly: boolean): boolean {
    if (!readOnly) return false
    if (this.tempWriteWindows?.isTemporarilyWritable(connectionId)) return false
    return true
  }

  /** F041: Execute multiple statements separated by semicolons/DELIMITER and return each result set */
  async executeMulti(connectionId: string, req: QueryRequest): Promise<MultiQueryResult> {
    const startAll = Date.now()
    const boundSql = bindSqlParameters(req.sql, req.params)
    const statements = splitSqlStatements(boundSql)
    if (statements.length <= 1) {
      const single = await this.execute(connectionId, { ...req, sql: boundSql })
      return { results: [single], totalDurationMs: single.durationMs }
    }
    const results: QueryResult[] = []
    for (let i = 0; i < statements.length; i++) {
      const res = await this.execute(connectionId, {
        ...req,
        queryId: `${req.queryId}-${i}`,
        sql: statements[i]
      })
      results.push(res)
    }
    return { results, totalDurationMs: Date.now() - startAll }
  }

  /** F050: Interactive manual transaction state machine */
  getTransactionState(connectionId: string): TransactionSessionState {
    return (
      this.txStates.get(connectionId) ?? {
        connectionId,
        active: false,
        savepoints: [],
        pendingStatements: 0
      }
    )
  }

  async runTransactionAction(
    connectionId: string,
    action: 'begin' | 'commit' | 'rollback' | 'savepoint' | 'rollback_to',
    savepointName?: string
  ): Promise<TransactionSessionState> {
    const driver = await this.connections.ensureConnected(connectionId)
    const state = this.getTransactionState(connectionId)
    const safeSp = (savepointName || `sp_${state.savepoints.length + 1}`).replace(/[^a-zA-Z0-9_]/g, '_')

    if (action === 'begin') {
      await driver.executeQuery({ queryId: `tx-${randomUUID().slice(0, 6)}`, sql: 'BEGIN' })
      const next = { connectionId, active: true, savepoints: [], pendingStatements: 0 }
      this.txStates.set(connectionId, next)
      return next
    }
    if (action === 'commit') {
      await driver.executeQuery({ queryId: `tx-${randomUUID().slice(0, 6)}`, sql: 'COMMIT' })
      const next = { connectionId, active: false, savepoints: [], pendingStatements: 0 }
      this.txStates.set(connectionId, next)
      return next
    }
    if (action === 'rollback') {
      await driver.executeQuery({ queryId: `tx-${randomUUID().slice(0, 6)}`, sql: 'ROLLBACK' })
      const next = { connectionId, active: false, savepoints: [], pendingStatements: 0 }
      this.txStates.set(connectionId, next)
      return next
    }
    if (action === 'savepoint') {
      await driver.executeQuery({ queryId: `tx-${randomUUID().slice(0, 6)}`, sql: `SAVEPOINT ${safeSp}` })
      const next = { ...state, active: true, savepoints: [...state.savepoints, safeSp] }
      this.txStates.set(connectionId, next)
      return next
    }
    await driver.executeQuery({ queryId: `tx-${randomUUID().slice(0, 6)}`, sql: `ROLLBACK TO SAVEPOINT ${safeSp}` })
    return state
  }

  /** F045: Preview referenced row for a foreign key cell */
  async previewForeignKeyRow(
    connectionId: string,
    target: TableRef,
    column: string,
    value: SqlValue
  ): Promise<Record<string, SqlValue> | null> {
    if (value === null || value === undefined) return null
    const driver = await this.connections.ensureConnected(connectionId)
    const tbl = qualifyTable(target, driver.type)
    const col = quoteIdent(column, driver.type)
    const res = await driver.executeQuery({
      queryId: `fk-${randomUUID().slice(0, 6)}`,
      database: target.database,
      schema: target.schema,
      sql: `SELECT * FROM ${tbl} WHERE ${col} = ${formatSqlLiteral(value)} LIMIT 1`
    })
    return res.rows[0] ?? null
  }

  async execute(connectionId: string, req: QueryRequest): Promise<QueryResult> {
    const config = this.connections.getConfig(connectionId)
    const boundSql = bindSqlParameters(req.sql, req.params)
    const effectiveReq: QueryRequest = { ...req, sql: boundSql }
    if (this.isWriteBlocked(connectionId, config.readOnly) && !isReadOnlySql(boundSql)) {
      const errMsg = 'Blocked: This connection is marked Read-Only. Mutating SQL is disabled.'
      this.history.recordHistory({
        connectionId,
        databaseName: req.database ?? config.defaultDb ?? '',
        sqlText: boundSql,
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
      const result = await driver.executeQuery(effectiveReq)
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
    if (this.isWriteBlocked(req.connectionId, config.readOnly)) {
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
