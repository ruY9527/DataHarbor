import http, { type IncomingMessage, type ServerResponse } from 'node:http'
import type { ConnectionConfig, HttpServerStatus, QueryRequest } from '@shared/types'
import { ConnectionManager } from './connection-manager'
import { QueryExecutor } from './query-executor'

export interface HttpServerConfigProvider {
  listConnections(): ConnectionConfig[]
}

/**
 * Optional standalone pure Node.js HTTP API wrapper around `core/` + `drivers/`.
 * Demonstrates clean Electron-free separation for future intranet Web deployment.
 */
export class StandaloneHttpServer {
  private server: http.Server | null = null
  private port = 17890
  private readonly connections: ConnectionManager
  private readonly executor: QueryExecutor
  private readonly store: HttpServerConfigProvider

  constructor(
    connections: ConnectionManager,
    executor: QueryExecutor,
    store: HttpServerConfigProvider
  ) {
    this.connections = connections
    this.executor = executor
    this.store = store
  }

  getStatus(): HttpServerStatus {
    return {
      running: Boolean(this.server),
      port: this.port,
      url: this.server ? `http://127.0.0.1:${this.port}` : undefined
    }
  }

  async start(port = 17890): Promise<HttpServerStatus> {
    if (this.server) return this.getStatus()
    this.port = port

    const server = http.createServer((req, res) => {
      void this.handleRequest(req, res)
    })

    await new Promise<void>((resolve, reject) => {
      server.once('error', reject)
      server.listen(port, '127.0.0.1', () => resolve())
    })
    this.server = server
    return this.getStatus()
  }

  async stop(): Promise<HttpServerStatus> {
    if (!this.server) return this.getStatus()
    const srv = this.server
    this.server = null
    await new Promise<void>((resolve) => srv.close(() => resolve()))
    return this.getStatus()
  }

  private sendJson(res: ServerResponse, status: number, payload: unknown): void {
    res.writeHead(status, {
      'Content-Type': 'application/json; charset=utf-8',
      'Access-Control-Allow-Origin': 'http://127.0.0.1'
    })
    res.end(JSON.stringify(payload))
  }

  private async readBody(req: IncomingMessage): Promise<Record<string, unknown>> {
    const chunks: Buffer[] = []
    for await (const chunk of req) {
      chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk))
    }
    const raw = Buffer.concat(chunks).toString('utf8')
    if (!raw) return {}
    return JSON.parse(raw) as Record<string, unknown>
  }

  private async handleRequest(req: IncomingMessage, res: ServerResponse): Promise<void> {
    const url = new URL(req.url || '/', `http://127.0.0.1:${this.port}`)
    try {
      if (req.method === 'GET' && url.pathname === '/api/health') {
        this.sendJson(res, 200, { ok: true, service: 'dataharbor-core', port: this.port })
        return
      }
      if (req.method === 'GET' && url.pathname === '/api/connections') {
        this.sendJson(res, 200, this.store.listConnections())
        return
      }
      if (req.method === 'POST' && url.pathname === '/api/query') {
        const body = await this.readBody(req)
        const connectionId = String(body.connectionId ?? '')
        const queryReq: QueryRequest = {
          queryId: String(body.queryId ?? `http-${Date.now()}`),
          sql: String(body.sql ?? ''),
          database: body.database ? String(body.database) : undefined,
          schema: body.schema ? String(body.schema) : undefined,
          limit: typeof body.limit === 'number' ? body.limit : 1000
        }
        const result = await this.executor.execute(connectionId, queryReq)
        this.sendJson(res, 200, result)
        return
      }
      this.sendJson(res, 404, { error: 'Not found' })
    } catch (err) {
      this.sendJson(res, 500, { error: err instanceof Error ? err.message : String(err) })
    }
  }
}
