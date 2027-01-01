import http, { type IncomingMessage, type ServerResponse } from 'node:http'
import type { McpCallRecord, McpServerStatus } from '@shared/types'
import { isReadOnlySql } from '../drivers/base'
import type { ConnectionManager } from './connection-manager'
import type { QueryExecutor } from './query-executor'
import type { LocalStore } from '../storage/local-store'

const MCP_TOOLS = [
  {
    name: 'list_connections',
    description: 'List configured DataHarbor database connections (secrets redacted).',
    inputSchema: { type: 'object', properties: {} }
  },
  {
    name: 'list_tables',
    description: 'List tables and views in a database.',
    inputSchema: {
      type: 'object',
      required: ['connectionId', 'database'],
      properties: {
        connectionId: { type: 'string' },
        database: { type: 'string' },
        schema: { type: 'string' }
      }
    }
  },
  {
    name: 'describe_table',
    description: 'Inspect columns, primary keys, indexes, and foreign keys of a table.',
    inputSchema: {
      type: 'object',
      required: ['connectionId', 'database', 'table'],
      properties: {
        connectionId: { type: 'string' },
        database: { type: 'string' },
        schema: { type: 'string' },
        table: { type: 'string' }
      }
    }
  },
  {
    name: 'execute_readonly_query',
    description: 'Execute a strictly READ-ONLY SELECT/SHOW/EXPLAIN query with safe row limit.',
    inputSchema: {
      type: 'object',
      required: ['connectionId', 'sql'],
      properties: {
        connectionId: { type: 'string' },
        database: { type: 'string' },
        sql: { type: 'string' },
        limit: { type: 'number' }
      }
    }
  }
]

/**
 * F200: Built-in Pure Node.js MCP Server (JSON-RPC 2.0 over HTTP /mcp).
 * Exposes DataHarbor connections & metadata safely to AI Agents (Cursor / Claude / Antigravity)
 * with mandatory Read-Only enforcement and full audit logging.
 */
export class DataHarborMcpServer {
  private server: http.Server | null = null
  private port = 17910
  private callCount = 0
  private readonly recentCalls: McpCallRecord[] = []
  private readonly connections: ConnectionManager
  private readonly executor: QueryExecutor
  private readonly store: LocalStore

  constructor(connections: ConnectionManager, executor: QueryExecutor, store: LocalStore) {
    this.connections = connections
    this.executor = executor
    this.store = store
  }

  private recordCall(tool: string, summary: string, status: McpCallRecord['status']): void {
    this.callCount++
    this.recentCalls.unshift({ tool, summary: summary.slice(0, 120), status, timestamp: Date.now() })
    if (this.recentCalls.length > 10) this.recentCalls.length = 10
  }

  getStatus(): McpServerStatus {
    return {
      running: Boolean(this.server),
      port: this.port,
      url: this.server ? `http://127.0.0.1:${this.port}/mcp` : undefined,
      readOnlyEnforced: true,
      toolCount: MCP_TOOLS.length,
      callCount: this.callCount,
      recentCalls: [...this.recentCalls]
    }
  }

  async start(port = 17910): Promise<McpServerStatus> {
    if (this.server) return this.getStatus()
    this.port = port
    const server = http.createServer((req, res) => {
      void this.handle(req, res)
    })
    await new Promise<void>((resolve, reject) => {
      server.once('error', reject)
      server.listen(port, '127.0.0.1', () => resolve())
    })
    this.server = server
    return this.getStatus()
  }

  async stop(): Promise<McpServerStatus> {
    if (!this.server) return this.getStatus()
    const srv = this.server
    this.server = null
    await new Promise<void>((resolve) => srv.close(() => resolve()))
    return this.getStatus()
  }

  private sendJson(res: ServerResponse, status: number, body: unknown): void {
    res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' })
    res.end(JSON.stringify(body))
  }

  private async handle(req: IncomingMessage, res: ServerResponse): Promise<void> {
    if (req.method === 'GET' && req.url === '/mcp/health') {
      this.sendJson(res, 200, this.getStatus())
      return
    }
    if (req.method !== 'POST' || !req.url?.startsWith('/mcp')) {
      this.sendJson(res, 404, { error: 'Use POST /mcp with JSON-RPC 2.0.' })
      return
    }
    const chunks: Buffer[] = []
    for await (const c of req) chunks.push(Buffer.isBuffer(c) ? c : Buffer.from(c))
    let rpc: { id?: string | number; method?: string; params?: Record<string, unknown> }
    try {
      rpc = JSON.parse(Buffer.concat(chunks).toString('utf8')) as typeof rpc
    } catch {
      this.sendJson(res, 400, { jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } })
      return
    }

    const id = rpc.id ?? null
    try {
      if (rpc.method === 'initialize') {
        this.sendJson(res, 200, {
          jsonrpc: '2.0',
          id,
          result: {
            protocolVersion: '2024-11-05',
            serverInfo: { name: 'dataharbor-mcp', version: '3.0.0' },
            capabilities: { tools: {} }
          }
        })
        return
      }
      if (rpc.method === 'tools/list') {
        this.sendJson(res, 200, { jsonrpc: '2.0', id, result: { tools: MCP_TOOLS } })
        return
      }
      if (rpc.method === 'tools/call') {
        const name = String(rpc.params?.name ?? '')
        const args = (rpc.params?.arguments ?? {}) as Record<string, unknown>
        const data = await this.callTool(name, args)
        this.sendJson(res, 200, {
          jsonrpc: '2.0',
          id,
          result: { content: [{ type: 'text', text: JSON.stringify(data, null, 2) }] }
        })
        return
      }
      this.sendJson(res, 200, {
        jsonrpc: '2.0',
        id,
        error: { code: -32601, message: `Method not found: ${rpc.method}` }
      })
    } catch (err) {
      this.sendJson(res, 200, {
        jsonrpc: '2.0',
        id,
        error: { code: -32000, message: err instanceof Error ? err.message : String(err) }
      })
    }
  }

  private async callTool(name: string, args: Record<string, unknown>): Promise<unknown> {
    if (name === 'list_connections') {
      this.recordCall(name, 'list_connections', 'ok')
      return this.store.listConnections().map((c) => ({
        id: c.id,
        name: c.name,
        dbType: c.dbType,
        envTag: c.envTag,
        readOnly: c.readOnly
      }))
    }
    if (name === 'list_tables') {
      this.recordCall(name, `db=${String(args.database ?? '')}`, 'ok')
      return this.connections.listObjects(
        String(args.connectionId ?? ''),
        String(args.database ?? ''),
        args.schema ? String(args.schema) : undefined
      )
    }
    if (name === 'describe_table') {
      this.recordCall(name, `${String(args.database ?? '')}.${String(args.table ?? '')}`, 'ok')
      return this.connections.describeTable(String(args.connectionId ?? ''), {
        database: String(args.database ?? ''),
        schema: args.schema ? String(args.schema) : undefined,
        table: String(args.table ?? '')
      })
    }
    if (name === 'execute_readonly_query') {
      const connectionId = String(args.connectionId ?? '')
      const sql = String(args.sql ?? '')
      if (!isReadOnlySql(sql)) {
        this.recordCall(name, `BLOCKED: ${sql}`, 'blocked')
        this.store.recordAuditLog({
          connectionId,
          connectionName: 'MCP Agent',
          action: 'mcp.query',
          detail: `Blocked mutating SQL from MCP: ${sql.slice(0, 140)}`,
          status: 'blocked',
          durationMs: 0
        })
        throw new Error('Blocked by DataHarbor MCP Safety Guard: only READ-ONLY SQL is allowed.')
      }
      const start = Date.now()
      try {
        const res = await this.executor.execute(connectionId, {
          queryId: `mcp-${Date.now()}`,
          sql,
          database: args.database ? String(args.database) : undefined,
          limit: Math.min(Number(args.limit ?? 200), 1000)
        })
        this.recordCall(name, sql, 'ok')
        this.store.recordAuditLog({
          connectionId,
          connectionName: 'MCP Agent',
          action: 'mcp.query',
          detail: sql.slice(0, 200),
          status: 'ok',
          durationMs: Date.now() - start
        })
        return { rowCount: res.rowCount, durationMs: res.durationMs, rows: res.rows }
      } catch (err) {
        this.recordCall(name, `ERR: ${sql}`, 'error')
        throw err
      }
    }
    this.recordCall(name, 'unknown tool', 'error')
    throw new Error(`Unknown MCP tool: ${name}`)
  }
}
