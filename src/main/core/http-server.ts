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
  private readonly sharedScreens = new Map<string, { html: string; token: string; createdAt: number }>()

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

  registerSharedScreen(id: string, html: string): { url: string; token: string } {
    const token = crypto.randomBytes(6).toString('hex')
    this.sharedScreens.set(id, { html, token, createdAt: Date.now() })
    return {
      url: `http://127.0.0.1:${this.port}/canvas/${encodeURIComponent(id)}?token=${token}`,
      token
    }
  }

  private async handleRequest(req: IncomingMessage, res: ServerResponse): Promise<void> {
    const parsedUrl = new URL(req.url || '/', `http://127.0.0.1:${this.port}`)
    if (req.method === 'GET' && parsedUrl.pathname.startsWith('/canvas/')) {
      const screenId = decodeURIComponent(parsedUrl.pathname.slice('/canvas/'.length))
      const token = parsedUrl.searchParams.get('token') || ''
      const entry = this.sharedScreens.get(screenId)
      if (!entry || entry.token !== token) {
        res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' })
        res.end('Canvas screen not found or invalid token.')
        return
      }
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' })
      res.end(entry.html)
      return
    }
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
      // F145 + O090: Built-in Intranet Web Workbench Lite UI with HTML table renderer + CSV download
      if (req.method === 'GET' && url.pathname === '/') {
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' })
        res.end(`<!doctype html><html><head><meta charset="utf-8"><title>DataHarbor Web Workbench</title><style>body{font-family:system-ui,-apple-system,sans-serif;background:#0f172a;color:#e2e8f0;max-width:1100px;margin:24px auto;padding:0 16px;}input,select,textarea,button{background:#1e293b;color:#f8fafc;border:1px solid #334155;border-radius:6px;padding:6px 10px;font-size:13px;}button{background:#2563eb;border:none;cursor:pointer;}button.sec{background:#334155;}table{width:100%;border-collapse:collapse;font-size:12px;margin-top:8px;}th,td{border:1px solid #334155;padding:5px 8px;text-align:left;max-width:320px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}th{background:#1e293b;position:sticky;top:0;}tr:nth-child(even){background:#131c31;}.wrap{max-height:460px;overflow:auto;border:1px solid #334155;border-radius:8px;background:#020617;padding:8px;}pre{margin:0;white-space:pre-wrap;font-size:12px;}</style></head><body><h2>DataHarbor Intranet Web Workbench</h2><div style="display:flex;gap:8px;margin-bottom:10px;flex-wrap:wrap;"><input id="tok" type="password" placeholder="Bearer Token (if enabled)" /><button onclick="loadConns()">Load Connections</button><select id="conn"></select></div><textarea id="sql" rows="4" style="width:100%;font-family:monospace;">SELECT 1 AS ok;</textarea><div style="display:flex;gap:8px;align-items:center;margin:8px 0;"><button onclick="runSql()">Run SQL</button><button class="sec" onclick="downloadCsv()">Download CSV</button><button class="sec" onclick="toggleView()">Toggle Table / JSON</button><span id="meta" style="font-size:12px;color:#94a3b8;"></span></div><div id="out" class="wrap"><pre>Ready.</pre></div><script>let lastRes=null,asJson=false;function esc(s){return String(s??'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');}function hdr(){const t=document.getElementById('tok').value;return t?{'Content-Type':'application/json','Authorization':'Bearer '+t}:{'Content-Type':'application/json'};}async function loadConns(){const r=await fetch('/api/connections',{headers:hdr()});const d=await r.json();const s=document.getElementById('conn');s.innerHTML=(Array.isArray(d)?d:[]).map(c=>'<option value="'+esc(c.id)+'">'+esc(c.name)+' ('+esc(c.dbType)+')</option>').join('');}function render(){const el=document.getElementById('out');if(!lastRes){el.innerHTML='<pre>Ready.</pre>';return;}if(asJson||!Array.isArray(lastRes.rows)||!lastRes.columns){el.innerHTML='<pre>'+esc(JSON.stringify(lastRes,null,2))+'</pre>';return;}const cols=lastRes.columns.map(c=>c.name);const thead='<thead><tr>'+cols.map(c=>'<th>'+esc(c)+'</th>').join('')+'</tr></thead>';const tbody='<tbody>'+lastRes.rows.map(r=>'<tr>'+cols.map(c=>'<td>'+(r[c]===null||r[c]===undefined?'<i style="color:#64748b">NULL</i>':esc(r[c]))+'</td>').join('')+'</tr>').join('')+'</tbody>';el.innerHTML='<table>'+thead+tbody+'</table>';}function toggleView(){asJson=!asJson;render();}function downloadCsv(){if(!lastRes||!Array.isArray(lastRes.rows)||!lastRes.columns)return;const cols=lastRes.columns.map(c=>c.name);const csvCell=v=>{if(v===null||v===undefined)return '';const s=String(v);return /[",\\r\\n]/.test(s)?'"'+s.replace(/"/g,'""')+'"':s;};const lines=[cols.map(csvCell).join(','),...lastRes.rows.map(r=>cols.map(c=>csvCell(r[c])).join(','))];const blob=new Blob([lines.join('\\n')],{type:'text/csv;charset=utf-8;'});const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download='query_result.csv';a.click();}async function runSql(){const r=await fetch('/api/query',{method:'POST',headers:hdr(),body:JSON.stringify({connectionId:document.getElementById('conn').value,sql:document.getElementById('sql').value})});lastRes=await r.json();document.getElementById('meta').textContent=lastRes.error?('Error: '+lastRes.error):(lastRes.rowCount+' rows · '+(lastRes.durationMs??0)+' ms');render();}</script></body></html>`)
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
