import { execFile } from 'node:child_process'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import http from 'node:http'
import { basename, join } from 'node:path'
import { tmpdir } from 'node:os'
import { promisify } from 'node:util'
import { randomUUID } from 'node:crypto'
import Database from 'better-sqlite3'
import type {
  ConnectionConfig,
  DbType,
  DockerDbContainer,
  EnvImportedConnection,
  FederatedJoinRequest,
  K8sServiceTarget,
  MockApiStatus,
  OrmMigrationRecord,
  QueryResult,
  SqlValue,
  TableRef
} from '@shared/types'
import { normalizeSqlValue, qualifyTable, quoteIdent } from '../drivers/base'
import { parseConnectionUri } from './security-service'
import type { ConnectionManager } from './connection-manager'
import type { LocalStore } from '../storage/local-store'

const execFileAsync = promisify(execFile)

function inferDbTypeFromImage(image: string): DbType | null {
  const s = image.toLowerCase()
  if (s.includes('mariadb')) return 'mariadb'
  if (s.includes('mysql')) return 'mysql'
  if (s.includes('postgres') || s.includes('timescale') || s.includes('postgis')) return 'postgres'
  if (s.includes('redis') || s.includes('valkey')) return 'redis'
  if (s.includes('clickhouse')) return 'clickhouse'
  if (s.includes('mongo')) return 'mongodb'
  if (s.includes('mssql') || s.includes('sqlserver')) return 'mssql'
  if (s.includes('elastic') || s.includes('opensearch')) return 'elasticsearch'
  if (s.includes('neo4j')) return 'neo4j'
  if (s.includes('tidb')) return 'tidb'
  return null
}

/**
 * Pure Node.js Cloud-Native, Container, Local File & Federated Query Service (F161-F180, F186).
 */
export class CloudNativeService {
  private readonly connections: ConnectionManager
  private readonly store: LocalStore
  private mockServer: http.Server | null = null
  private mockStatus: MockApiStatus = { running: false, port: 18900 }

  constructor(connections: ConnectionManager, store: LocalStore) {
    this.connections = connections
    this.store = store
  }

  /** F161: Discover local Docker database containers */
  async discoverDocker(): Promise<DockerDbContainer[]> {
    try {
      const { stdout } = await execFileAsync(
        'docker',
        ['ps', '-a', '--format', '{{.ID}}|{{.Names}}|{{.Image}}|{{.Ports}}|{{.Status}}'],
        { timeout: 6000 }
      )
      const out: DockerDbContainer[] = []
      for (const line of stdout.split(/\r?\n/).filter(Boolean)) {
        const [id, name, image, ports, status] = line.split('|')
        const dbType = inferDbTypeFromImage(image || '')
        if (!dbType) continue
        const portMatch = (ports || '').match(/:(\d+)->/)
        out.push({
          id: id || '',
          name: name || '',
          image: image || '',
          dbType,
          hostPort: portMatch ? Number(portMatch[1]) : 0,
          status: status || ''
        })
      }
      return out
    } catch {
      return []
    }
  }

  async controlDocker(containerId: string, action: 'start' | 'stop'): Promise<string> {
    if (!/^[a-zA-Z0-9_.-]+$/.test(containerId)) throw new Error('Invalid container ID.')
    const { stdout } = await execFileAsync('docker', [action, containerId], { timeout: 15000 })
    return `Container ${containerId} ${action}ed: ${stdout.trim()}`
  }

  /** F162: List Kubernetes database services from current kubeconfig */
  async listK8sServices(namespace = 'default'): Promise<K8sServiceTarget[]> {
    try {
      const { stdout } = await execFileAsync(
        'kubectl',
        ['get', 'svc', '-n', namespace, '-o', 'json'],
        { timeout: 8000 }
      )
      const parsed = JSON.parse(stdout) as {
        items?: {
          metadata?: { name?: string; namespace?: string }
          spec?: { clusterIP?: string; ports?: { port?: number }[] }
        }[]
      }
      const out: K8sServiceTarget[] = []
      for (const item of parsed.items ?? []) {
        const name = item.metadata?.name || ''
        const port = item.spec?.ports?.[0]?.port ?? 0
        const dbType =
          inferDbTypeFromImage(name) ??
          (port === 5432 ? 'postgres' : port === 3306 ? 'mysql' : port === 6379 ? 'redis' : null)
        if (!dbType) continue
        out.push({
          namespace: item.metadata?.namespace || namespace,
          name,
          clusterIp: item.spec?.clusterIP || '',
          port,
          dbType
        })
      }
      return out
    } catch {
      return []
    }
  }

  /** F165: Inspect ORM Migration Tables (Prisma / Drizzle / Flyway / Alembic) */
  async inspectOrmMigrations(connectionId: string, database: string): Promise<OrmMigrationRecord[]> {
    const driver = await this.connections.ensureConnected(connectionId)
    const objects = await this.connections.listObjects(connectionId, database)
    const names = new Set(objects.map((o) => o.name.toLowerCase()))
    const qid = () => `mig-${randomUUID().slice(0, 6)}`

    if (names.has('_prisma_migrations')) {
      const res = await driver.executeQuery({
        queryId: qid(),
        database,
        sql: `SELECT id, migration_name, finished_at FROM ${quoteIdent('_prisma_migrations', driver.type)} ORDER BY started_at DESC LIMIT 50`
      })
      return res.rows.map((r) => ({
        tool: 'prisma',
        version: String(r.id ?? ''),
        name: String(r.migration_name ?? ''),
        appliedAt: String(r.finished_at ?? ''),
        success: Boolean(r.finished_at)
      }))
    }
    if (names.has('flyway_schema_history')) {
      const res = await driver.executeQuery({
        queryId: qid(),
        database,
        sql: `SELECT version, description, installed_on, success FROM ${quoteIdent('flyway_schema_history', driver.type)} ORDER BY installed_rank DESC LIMIT 50`
      })
      return res.rows.map((r) => ({
        tool: 'flyway',
        version: String(r.version ?? ''),
        name: String(r.description ?? ''),
        appliedAt: String(r.installed_on ?? ''),
        success: Boolean(r.success)
      }))
    }
    if (names.has('alembic_version')) {
      const res = await driver.executeQuery({
        queryId: qid(),
        database,
        sql: `SELECT version_num FROM ${quoteIdent('alembic_version', driver.type)}`
      })
      return res.rows.map((r) => ({
        tool: 'alembic',
        version: String(r.version_num ?? ''),
        name: 'alembic_head',
        appliedAt: '',
        success: true
      }))
    }
    return []
  }

  /** F166: Create Local Offline Shadow SQLite Sandbox DB from Remote Schema */
  async createShadowDb(
    connectionId: string,
    database: string
  ): Promise<{ filePath: string; tablesCreated: number }> {
    const objects = await this.connections.listObjects(connectionId, database)
    const tables = objects.filter((o) => o.type === 'table').slice(0, 80)
    const filePath = join(tmpdir(), `dataharbor_shadow_${database.replace(/[^a-zA-Z0-9_]/g, '_')}_${Date.now()}.sqlite`)
    const db = new Database(filePath)
    let tablesCreated = 0
    try {
      for (const t of tables) {
        const desc = await this.connections.describeTable(connectionId, { database, table: t.name })
        const cols = desc.columns.map(
          (c) =>
            `"${c.name.replace(/"/g, '""')}" ${/(int|serial)/i.test(c.dataType) ? 'INTEGER' : /(dec|num|float|double|real)/i.test(c.dataType) ? 'REAL' : 'TEXT'}${c.isPrimaryKey && desc.primaryKeyColumns.length === 1 ? ' PRIMARY KEY' : ''}`
        )
        if (cols.length > 0) {
          db.exec(`CREATE TABLE IF NOT EXISTS "${t.name.replace(/"/g, '""')}" (${cols.join(', ')});`)
          tablesCreated++
        }
      }
    } finally {
      db.close()
    }
    this.store.saveConnection({
      name: `Shadow: ${database}`,
      dbType: 'sqlite',
      filePath,
      envTag: 'local'
    })
    return { filePath, tablesCreated }
  }

  /** F167: Instant Read-Only Local REST Mock API for a Table */
  getMockApiStatus(): MockApiStatus {
    return this.mockStatus
  }

  async toggleMockApi(
    enable: boolean,
    connectionId?: string,
    target?: TableRef,
    port = 18900
  ): Promise<MockApiStatus> {
    if (!enable) {
      if (this.mockServer) {
        const s = this.mockServer
        this.mockServer = null
        await new Promise<void>((resolve) => s.close(() => resolve()))
      }
      this.mockStatus = { running: false, port }
      return this.mockStatus
    }
    if (!connectionId || !target) throw new Error('Connection and table are required for Mock API.')
    if (this.mockServer) await this.toggleMockApi(false)

    const driver = await this.connections.ensureConnected(connectionId)
    const server = http.createServer(async (req, res) => {
      res.setHeader('Content-Type', 'application/json; charset=utf-8')
      res.setHeader('Access-Control-Allow-Origin', '*')
      try {
        const u = new URL(req.url || '/', `http://127.0.0.1:${port}`)
        const page = Math.max(1, Number(u.searchParams.get('page') || 1))
        const pageSize = Math.min(200, Math.max(1, Number(u.searchParams.get('pageSize') || 20)))
        const data = await driver.fetchTablePage({
          queryId: `mockapi-${Date.now()}`,
          target,
          page,
          pageSize
        })
        res.writeHead(200)
        res.end(JSON.stringify({ table: target.table, page, pageSize, count: data.rowCount, data: data.rows }))
      } catch (err) {
        res.writeHead(500)
        res.end(JSON.stringify({ error: err instanceof Error ? err.message : String(err) }))
      }
    })
    await new Promise<void>((resolve, reject) => {
      server.once('error', reject)
      server.listen(port, '127.0.0.1', () => resolve())
    })
    this.mockServer = server
    this.mockStatus = {
      running: true,
      port,
      url: `http://127.0.0.1:${port}/${target.table}?page=1&pageSize=20`,
      table: target.table
    }
    return this.mockStatus
  }

  /** F170: Scan .env / docker-compose.yml / application.yml for DB connection URIs */
  scanEnvFolder(dirPath: string): EnvImportedConnection[] {
    if (!dirPath || !existsSync(dirPath)) return []
    const found: EnvImportedConnection[] = []
    const candidates = readdirSync(dirPath).filter((f) =>
      /^(\.env(\..+)?|docker-compose\.ya?ml|application\.ya?ml)$/i.test(f)
    )
    const uriRegex = /(?:jdbc:)?(?:mysql|mariadb|postgres|postgresql|redis|rediss|mongodb|clickhouse|sqlite):\/\/[^\s'"`]+/gi

    for (const file of candidates) {
      try {
        const content = readFileSync(join(dirPath, file), 'utf8')
        for (const line of content.split(/\r?\n/)) {
          const matches = line.match(uriRegex)
          if (!matches) continue
          const keyMatch = line.match(/^\s*([A-Z0-9_.-]+)\s*[:=]/i)
          for (const uri of matches) {
            try {
              const parsed = parseConnectionUri(uri)
              found.push({
                sourceFile: file,
                envKey: keyMatch ? keyMatch[1] : 'URI',
                parsed
              })
            } catch {
              // skip invalid URI
            }
          }
        }
      } catch {
        // skip unreadable file
      }
    }
    return found
  }

  /** F180: Drag & Query Local File (instant DuckDB analytical connection) */
  dragQueryFile(filePath: string): ConnectionConfig {
    return this.store.saveConnection({
      name: `File: ${basename(filePath)}`,
      dbType: 'duckdb',
      filePath,
      envTag: 'local'
    })
  }

  /** F186: Cross-Connection Federated SQL JOIN Sandbox */
  async runFederatedJoin(req: FederatedJoinRequest): Promise<QueryResult> {
    const start = Date.now()
    const [leftDriver, rightDriver] = await Promise.all([
      this.connections.ensureConnected(req.leftConnectionId),
      this.connections.ensureConnected(req.rightConnectionId)
    ])
    const [leftRes, rightRes] = await Promise.all([
      leftDriver.executeQuery({ queryId: `fed-l-${randomUUID().slice(0, 6)}`, database: req.leftDatabase, sql: req.leftSql, limit: 2000 }),
      rightDriver.executeQuery({ queryId: `fed-r-${randomUUID().slice(0, 6)}`, database: req.rightDatabase, sql: req.rightSql, limit: 2000 })
    ])

    const mem = new Database(':memory:')
    try {
      const loadTable = (alias: string, cols: string[], rows: Record<string, SqlValue>[]): void => {
        if (cols.length === 0) {
          throw new Error(`Federated source "${alias}" returned 0 columns.`)
        }
        const safeAlias = alias.replace(/[^a-zA-Z0-9_]/g, '_') || 'tbl'
        const colDefs = cols.map((c) => `"${c.replace(/"/g, '""')}"`).join(', ')
        mem.exec(`CREATE TABLE "${safeAlias}" (${colDefs});`)
        const placeholders = cols.map(() => '?').join(', ')
        const ins = mem.prepare(`INSERT INTO "${safeAlias}" VALUES (${placeholders})`)
        const tx = mem.transaction((items: Record<string, SqlValue>[]) => {
          for (const r of items) ins.run(...cols.map((c) => r[c] ?? null))
        })
        tx(rows)
      }
      loadTable(req.leftAlias, leftRes.columns.map((c) => c.name), leftRes.rows)
      loadTable(req.rightAlias, rightRes.columns.map((c) => c.name), rightRes.rows)

      const stmt = mem.prepare(req.joinSql)
      const rawRows = stmt.all() as Record<string, unknown>[]
      const cols = stmt.columns().map((c) => ({ name: c.name }))
      const rows = rawRows.map((r) => {
        const o: Record<string, SqlValue> = {}
        for (const c of cols) o[c.name] = normalizeSqlValue(r[c.name])
        return o
      })
      return {
        queryId: `fed-${randomUUID().slice(0, 8)}`,
        columns: cols,
        rows,
        rowCount: rows.length,
        durationMs: Date.now() - start,
        executedSql: req.joinSql
      }
    } finally {
      mem.close()
    }
  }
}
