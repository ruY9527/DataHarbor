import crypto from 'node:crypto'
import http, { type IncomingMessage, type ServerResponse } from 'node:http'
import type { AppSettings, AuditLogEntry, ConnectionConfig, HttpServerStatus, QueryRequest } from '@shared/types'
import { isReadOnlySql } from '../drivers/base'
import { ConnectionManager } from './connection-manager'
import { QueryExecutor } from './query-executor'

export interface HttpServerConfigProvider {
  listConnections(): ConnectionConfig[]
  getSettings(): AppSettings
  recordAuditLog(entry: Omit<AuditLogEntry, 'id' | 'createdAt'>): AuditLogEntry
}

/**
 * F096: Standalone pure Node.js HTTP API wrapper around `core/` + `drivers/`
 * with Bearer Token Auth, Read-Only RBAC enforcement, and Audit Logging.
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
    const settings = this.store.getSettings()
    return {
      running: Boolean(this.server),
      port: this.port,
      url: this.server ? `http://127.0.0.1:${this.port}` : undefined,
      authEnabled: Boolean(settings.httpServerAuthToken),
      readOnly: Boolean(settings.httpServerReadOnly)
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
      'Access-Control-Allow-Origin': 'http://127.0.0.1',
      'Access-Control-Allow-Headers': 'Content-Type, Authorization'
    })
    res.end(JSON.stringify(payload))
  }

  private verifyAuth(req: IncomingMessage): boolean {
    const expected = this.store.getSettings().httpServerAuthToken?.trim()
    if (!expected) return true
    const header = req.headers.authorization || ''
    const token = header.startsWith('Bearer ') ? header.slice(7).trim() : ''
    if (!token || token.length !== expected.length) return false
    return crypto.timingSafeEqual(Buffer.from(token), Buffer.from(expected))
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
    if (req.method === 'OPTIONS') {
      res.writeHead(204, {
        'Access-Control-Allow-Origin': 'http://127.0.0.1',
        'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type, Authorization'
      })
      res.end()
      return
    }
    try {
      // F145: Built-in Intranet Web Workbench Lite UI
      if (req.method === 'GET' && url.pathname === '/') {
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' })
        res.end(`<!doctype html><html><head><meta charset="utf-8"><title>DataHarbor Web Workbench</title><style>body{font-family:system-ui;background:#0f172a;color:#e2e8f0;max-width:960px;margin:24px auto;padding:0 16px;}input,select,textarea,button{background:#1e293b;color:#f8fafc;border:1px solid #334155;border-radius:6px;padding:6px 10px;}button{background:#2563eb;border:none;cursor:pointer;}pre{background:#020617;padding:12px;border-radius:8px;overflow:auto;max-height:420px;}</style></head><body><h2>DataHarbor Intranet Web Workbench</h2><div style="display:flex;gap:8px;margin-bottom:10px;"><input id="tok" type="password" placeholder="Bearer Token (if enabled)" /><button onclick="loadConns()">Load Connections</button><select id="conn"></select></div><textarea id="sql" rows="4" style="width:100%;font-family:monospace;">SELECT 1 AS ok;</textarea><div style="margin:8px 0;"><button onclick="runSql()">Run SQL</button></div><pre id="out">Ready.</pre><script>async function loadConns(){const r=await fetch('/api/connections',{headers:hdr()});const d=await r.json();const s=document.getElementById('conn');s.innerHTML=(Array.isArray(d)?d:[]).map(c=>'<option value="'+c.id+'">'+c.name+' ('+c.dbType+')</option>').join('');}function hdr(){const t=document.getElementById('tok').value;return t?{'Content-Type':'application/json','Authorization':'Bearer '+t}:{'Content-Type':'application/json'};}async function runSql(){const r=await fetch('/api/query',{method:'POST',headers:hdr(),body:JSON.stringify({connectionId:document.getElementById('conn').value,sql:document.getElementById('sql').value})});document.getElementById('out').textContent=JSON.stringify(await r.json(),null,2);}</script></body></html>`)
        return
      }
      if (req.method === 'GET' && url.pathname === '/api/health') {
        this.sendJson(res, 200, { ok: true, service: 'dataharbor-core', port: this.port })
        return
      }
      if (!this.verifyAuth(req)) {
        this.sendJson(res, 401, { error: 'Unauthorized: invalid or missing Bearer token.' })
        return
      }
      if (req.method === 'GET' && url.pathname === '/api/connections') {
        this.sendJson(res, 200, this.store.listConnections())
        return
      }
      if (req.method === 'POST' && url.pathname === '/api/query') {
        const body = await this.readBody(req)
        const connectionId = String(body.connectionId ?? '')
        const sql = String(body.sql ?? '')
        if (this.store.getSettings().httpServerReadOnly && !isReadOnlySql(sql)) {
          this.store.recordAuditLog({
            connectionId,
            connectionName: 'HTTP API',
            action: 'http.query',
            detail: `Blocked mutating SQL in Web Read-Only mode: ${sql.slice(0, 120)}`,
            status: 'blocked',
            durationMs: 0
          })
          this.sendJson(res, 403, { error: 'Forbidden: HTTP Server is in Read-Only RBAC mode.' })
          return
        }
        const queryReq: QueryRequest = {
          queryId: String(body.queryId ?? `http-${Date.now()}`),
          sql,
          database: body.database ? String(body.database) : undefined,
          schema: body.schema ? String(body.schema) : undefined,
          limit: typeof body.limit === 'number' ? body.limit : 1000
        }
        const start = Date.now()
        const result = await this.executor.execute(connectionId, queryReq)
        this.store.recordAuditLog({
          connectionId,
          connectionName: 'HTTP API',
          action: 'http.query',
          detail: sql.slice(0, 200),
          status: 'ok',
          durationMs: Date.now() - start
        })
        this.sendJson(res, 200, result)
        return
      }
      this.sendJson(res, 404, { error: 'Not found' })
    } catch (err) {
      this.sendJson(res, 500, { error: err instanceof Error ? err.message : String(err) })
    }
  }
}
