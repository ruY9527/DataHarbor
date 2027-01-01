import { randomUUID } from 'node:crypto'
import type {
  CodeGenLanguage,
  ColumnProfile,
  DbType,
  GlobalSearchItem,
  ObjectDependency,
  ObjectMeta,
  QueryResult,
  SqlLintIssue,
  SqlValue,
  TableRef,
  TableSchema,
  TableStorageStats
} from '@shared/types'
import { formatSqlLiteral, qualifyTable, quoteIdent } from '../drivers/base'
import type { ConnectionManager } from './connection-manager'
import type { LocalStore } from '../storage/local-store'

function toPascalCase(name: string): string {
  return name
    .split(/[^a-zA-Z0-9]+/)
    .filter(Boolean)
    .map((s) => s[0].toUpperCase() + s.slice(1).toLowerCase())
    .join('')
}

function toCamelCase(name: string): string {
  const p = toPascalCase(name)
  return p ? p[0].toLowerCase() + p.slice(1) : name
}

function mapSqlTypeToTs(dataType: string): string {
  const t = dataType.toLowerCase()
  if (/(int|dec|num|float|double|real|serial|money)/.test(t)) return 'number'
  if (/(bool|bit)/.test(t)) return 'boolean'
  if (/(json)/.test(t)) return 'Record<string, unknown>'
  return 'string'
}

function mapSqlTypeToGo(dataType: string): string {
  const t = dataType.toLowerCase()
  if (/(bigint)/.test(t)) return 'int64'
  if (/(int|serial)/.test(t)) return 'int'
  if (/(dec|num|float|double|real)/.test(t)) return 'float64'
  if (/(bool|bit)/.test(t)) return 'bool'
  if (/(date|time)/.test(t)) return 'time.Time'
  return 'string'
}

function mapSqlTypeToJava(dataType: string): string {
  const t = dataType.toLowerCase()
  if (/(bigint)/.test(t)) return 'Long'
  if (/(int|serial)/.test(t)) return 'Integer'
  if (/(dec|num)/.test(t)) return 'BigDecimal'
  if (/(float|double|real)/.test(t)) return 'Double'
  if (/(bool|bit)/.test(t)) return 'Boolean'
  if (/(timestamp|datetime)/.test(t)) return 'LocalDateTime'
  if (/(date)/.test(t)) return 'LocalDate'
  return 'String'
}

function mapSqlTypeToPython(dataType: string): string {
  const t = dataType.toLowerCase()
  if (/(int|serial)/.test(t)) return 'int'
  if (/(dec|num|float|double|real)/.test(t)) return 'float'
  if (/(bool|bit)/.test(t)) return 'bool'
  if (/(json)/.test(t)) return 'dict'
  return 'str'
}

/**
 * Pure Node.js service for F021-F030, F034, F040, F065, F066.
 */
export class MetadataToolsService {
  private readonly connections: ConnectionManager
  private readonly store: LocalStore

  constructor(connections: ConnectionManager, store: LocalStore) {
    this.connections = connections
    this.store = store
  }

  /** F021-F025: List routines, triggers, events, sequences, materialized views, custom types */
  async listExtendedObjects(
    connectionId: string,
    database: string,
    schema?: string
  ): Promise<ObjectMeta[]> {
    const driver = await this.connections.ensureConnected(connectionId)
    const dialect = driver.type
    const out: ObjectMeta[] = []
    const qid = () => `ext-${randomUUID().slice(0, 8)}`

    try {
      if (dialect === 'mysql' || dialect === 'mariadb' || dialect === 'tidb') {
        const dbLit = formatSqlLiteral(database)
        const routines = await driver.executeQuery({
          queryId: qid(),
          database,
          sql: `SELECT ROUTINE_NAME AS name, ROUTINE_TYPE AS rtype, ROUTINE_COMMENT AS comment FROM information_schema.ROUTINES WHERE ROUTINE_SCHEMA = ${dbLit} ORDER BY ROUTINE_NAME`
        })
        for (const r of routines.rows) {
          out.push({
            name: String(r.name),
            type: String(r.rtype).toUpperCase() === 'FUNCTION' ? 'function' : 'procedure',
            comment: r.comment ? String(r.comment) : undefined
          })
        }
        const triggers = await driver.executeQuery({
          queryId: qid(),
          database,
          sql: `SELECT TRIGGER_NAME AS name, EVENT_OBJECT_TABLE AS tbl, ACTION_TIMING AS timing, EVENT_MANIPULATION AS evt FROM information_schema.TRIGGERS WHERE TRIGGER_SCHEMA = ${dbLit}`
        })
        for (const r of triggers.rows) {
          out.push({
            name: String(r.name),
            type: 'trigger',
            comment: `${String(r.timing)} ${String(r.evt)} ON ${String(r.tbl)}`
          })
        }
        const events = await driver.executeQuery({
          queryId: qid(),
          database,
          sql: `SELECT EVENT_NAME AS name, STATUS AS status, INTERVAL_VALUE AS iv, INTERVAL_FIELD AS ivf FROM information_schema.EVENTS WHERE EVENT_SCHEMA = ${dbLit}`
        })
        for (const r of events.rows) {
          out.push({
            name: String(r.name),
            type: 'event',
            comment: `${String(r.status)} every ${String(r.iv ?? '')} ${String(r.ivf ?? '')}`.trim()
          })
        }
      } else if (dialect === 'postgres') {
        const scLit = formatSqlLiteral(schema || 'public')
        const mvs = await driver.executeQuery({
          queryId: qid(),
          database,
          sql: `SELECT matviewname AS name, definition FROM pg_matviews WHERE schemaname = ${scLit} ORDER BY matviewname`
        })
        for (const r of mvs.rows) {
          out.push({
            name: String(r.name),
            type: 'materialized_view',
            schema: schema || 'public',
            definition: r.definition ? String(r.definition) : undefined
          })
        }
        const seqs = await driver.executeQuery({
          queryId: qid(),
          database,
          sql: `SELECT sequencename AS name, last_value FROM pg_sequences WHERE schemaname = ${scLit} ORDER BY sequencename`
        })
        for (const r of seqs.rows) {
          out.push({
            name: String(r.name),
            type: 'sequence',
            schema: schema || 'public',
            comment: `last_value=${String(r.last_value ?? 'null')}`
          })
        }
        const enums = await driver.executeQuery({
          queryId: qid(),
          database,
          sql: `SELECT t.typname AS name, string_agg(e.enumlabel, ', ' ORDER BY e.enumsortorder) AS vals FROM pg_type t JOIN pg_enum e ON t.oid = e.enumtypid JOIN pg_namespace n ON n.oid = t.typnamespace WHERE n.nspname = ${scLit} GROUP BY t.typname`
        })
        for (const r of enums.rows) {
          out.push({
            name: String(r.name),
            type: 'type',
            schema: schema || 'public',
            comment: String(r.vals ?? '')
          })
        }
        const trgs = await driver.executeQuery({
          queryId: qid(),
          database,
          sql: `SELECT trigger_name AS name, event_object_table AS tbl, action_timing AS timing, event_manipulation AS evt FROM information_schema.triggers WHERE trigger_schema = ${scLit}`
        })
        for (const r of trgs.rows) {
          out.push({
            name: String(r.name),
            type: 'trigger',
            schema: schema || 'public',
            comment: `${String(r.timing)} ${String(r.evt)} ON ${String(r.tbl)}`
          })
        }
      } else if (dialect === 'sqlite' || dialect === 'duckdb') {
        const trgs = await driver.executeQuery({
          queryId: qid(),
          sql: `SELECT name, tbl_name, sql FROM sqlite_master WHERE type = 'trigger' ORDER BY name`
        })
        for (const r of trgs.rows) {
          out.push({
            name: String(r.name),
            type: 'trigger',
            comment: `ON ${String(r.tbl_name)}`,
            definition: r.sql ? String(r.sql) : undefined
          })
        }
      }
    } catch {
      // Non-fatal: some servers restrict information_schema access
    }
    return out
  }

  /** F022: Parameterized stored procedure / function call */
  async callRoutine(
    connectionId: string,
    database: string,
    routineName: string,
    args: SqlValue[]
  ): Promise<QueryResult> {
    const driver = await this.connections.ensureConnected(connectionId)
    const argList = args.map((a) => formatSqlLiteral(a)).join(', ')
    const sql =
      driver.type === 'postgres'
        ? `SELECT * FROM ${quoteIdent(routineName, 'postgres')}(${argList});`
        : `CALL ${quoteIdent(routineName, driver.type)}(${argList});`
    return driver.executeQuery({ queryId: `call-${randomUUID().slice(0, 8)}`, database, sql })
  }

  /** F026: Global fuzzy search across all active connections */
  async globalSearch(query: string): Promise<GlobalSearchItem[]> {
    const needle = query.trim().toLowerCase()
    if (!needle) return []
    const results: GlobalSearchItem[] = []
    const configs = this.store.listConnections()
    const activeIds = new Set(
      this.connections
        .getStatuses()
        .filter((s) => s.connected)
        .map((s) => s.connectionId)
    )

    for (const cfg of configs) {
      if (!activeIds.has(cfg.id)) continue
      try {
        const dbs = await this.connections.listDatabases(cfg.id)
        for (const db of dbs.slice(0, 12)) {
          const objs = await this.connections.listObjects(cfg.id, db.name)
          for (const obj of objs) {
            if (
              obj.name.toLowerCase().includes(needle) ||
              (obj.comment && obj.comment.toLowerCase().includes(needle))
            ) {
              results.push({
                connectionId: cfg.id,
                connectionName: cfg.name,
                database: db.name,
                schema: obj.schema,
                objectName: obj.name,
                objectType: obj.type,
                comment: obj.comment
              })
            }
            if (results.length >= 100) return results
          }
        }
      } catch {
        // skip unreachable connection
      }
    }
    return results
  }

  /** F028: Table storage statistics panel */
  async getStorageStats(connectionId: string, database: string): Promise<TableStorageStats[]> {
    const driver = await this.connections.ensureConnected(connectionId)
    const qid = `stats-${randomUUID().slice(0, 8)}`
    if (driver.type === 'mysql' || driver.type === 'mariadb' || driver.type === 'tidb') {
      const res = await driver.executeQuery({
        queryId: qid,
        database,
        sql: `SELECT TABLE_NAME AS tbl, TABLE_ROWS AS rc, DATA_LENGTH AS dl, INDEX_LENGTH AS il, ENGINE AS eng, TABLE_COLLATION AS coll, AUTO_INCREMENT AS ai, UPDATE_TIME AS ut FROM information_schema.TABLES WHERE TABLE_SCHEMA = ${formatSqlLiteral(database)} ORDER BY (COALESCE(DATA_LENGTH,0)+COALESCE(INDEX_LENGTH,0)) DESC`
      })
      return res.rows.map((r) => ({
        database,
        table: String(r.tbl),
        rowCount: Number(r.rc ?? 0),
        dataSizeBytes: Number(r.dl ?? 0),
        indexSizeBytes: Number(r.il ?? 0),
        totalSizeBytes: Number(r.dl ?? 0) + Number(r.il ?? 0),
        engine: r.eng ? String(r.eng) : undefined,
        collation: r.coll ? String(r.coll) : undefined,
        autoIncrement: r.ai != null ? Number(r.ai) : null,
        updatedAt: r.ut ? String(r.ut) : null
      }))
    }
    if (driver.type === 'postgres') {
      const res = await driver.executeQuery({
        queryId: qid,
        database,
        sql: `SELECT relname AS tbl, n_live_tup AS rc, pg_relation_size(relid) AS dl, pg_indexes_size(relid) AS il, pg_total_relation_size(relid) AS tl FROM pg_stat_user_tables ORDER BY pg_total_relation_size(relid) DESC`
      })
      return res.rows.map((r) => ({
        database,
        table: String(r.tbl),
        rowCount: Number(r.rc ?? 0),
        dataSizeBytes: Number(r.dl ?? 0),
        indexSizeBytes: Number(r.il ?? 0),
        totalSizeBytes: Number(r.tl ?? 0)
      }))
    }
    const objs = await driver.listObjects(database)
    const stats: TableStorageStats[] = []
    for (const o of objs.filter((x) => x.type === 'table').slice(0, 50)) {
      let count = o.rowCountEstimate ?? 0
      try {
        const cRes = await driver.executeQuery({
          queryId: `cnt-${randomUUID().slice(0, 6)}`,
          database,
          sql: `SELECT COUNT(*) AS c FROM ${quoteIdent(o.name, driver.type)}`
        })
        count = Number(cRes.rows[0]?.c ?? 0)
      } catch {
        // ignore
      }
      stats.push({
        database,
        table: o.name,
        rowCount: count,
        dataSizeBytes: 0,
        indexSizeBytes: 0,
        totalSizeBytes: 0
      })
    }
    return stats
  }

  /** F029: Right-click code generator (SQL CRUD + ORM models) */
  generateCode(schema: TableSchema, dialect: DbType, lang: CodeGenLanguage): string {
    const tbl = qualifyTable(schema.ref, dialect)
    const cols = schema.columns
    const cls = toPascalCase(schema.ref.table)

    if (lang === 'sql_select') {
      return `SELECT\n  ${cols.map((c) => quoteIdent(c.name, dialect)).join(',\n  ')}\nFROM ${tbl}\nLIMIT 100;`
    }
    if (lang === 'sql_insert') {
      const writable = cols.filter((c) => !c.isAutoIncrement)
      return `INSERT INTO ${tbl} (${writable.map((c) => quoteIdent(c.name, dialect)).join(', ')})\nVALUES (${writable.map((c) => `:${c.name}`).join(', ')});`
    }
    if (lang === 'sql_update') {
      const pk = schema.primaryKeyColumns[0] || cols[0]?.name || 'id'
      const setCols = cols.filter((c) => c.name !== pk)
      return `UPDATE ${tbl}\nSET\n  ${setCols.map((c) => `${quoteIdent(c.name, dialect)} = :${c.name}`).join(',\n  ')}\nWHERE ${quoteIdent(pk, dialect)} = :${pk};`
    }
    if (lang === 'sql_delete') {
      const pk = schema.primaryKeyColumns[0] || cols[0]?.name || 'id'
      return `DELETE FROM ${tbl}\nWHERE ${quoteIdent(pk, dialect)} = :${pk};`
    }
    if (lang === 'typescript') {
      const fields = cols.map(
        (c) => `  ${toCamelCase(c.name)}${c.nullable ? '?' : ''}: ${mapSqlTypeToTs(c.dataType)}${c.nullable ? ' | null' : ''}`
      )
      return `export interface ${cls} {\n${fields.join('\n')}\n}\n`
    }
    if (lang === 'prisma') {
      const lines = cols.map((c) => {
        const pt =
          mapSqlTypeToTs(c.dataType) === 'number'
            ? 'Int'
            : mapSqlTypeToTs(c.dataType) === 'boolean'
              ? 'Boolean'
              : 'String'
        const attrs = [c.isPrimaryKey ? '@id' : '', c.isAutoIncrement ? '@default(autoincrement())' : '']
          .filter(Boolean)
          .join(' ')
        return `  ${c.name} ${pt}${c.nullable ? '?' : ''} ${attrs}`.trimEnd()
      })
      return `model ${cls} {\n${lines.join('\n')}\n\n  @@map("${schema.ref.table}")\n}\n`
    }
    if (lang === 'drizzle') {
      const lines = cols.map((c) => {
        const fn = mapSqlTypeToTs(c.dataType) === 'number' ? 'integer' : 'text'
        return `  ${toCamelCase(c.name)}: ${fn}('${c.name}')${c.isPrimaryKey ? '.primaryKey()' : ''}${c.nullable ? '' : '.notNull()'},`
      })
      return `export const ${toCamelCase(schema.ref.table)} = pgTable('${schema.ref.table}', {\n${lines.join('\n')}\n});\n`
    }
    if (lang === 'go') {
      const lines = cols.map(
        (c) => `\t${toPascalCase(c.name)} ${mapSqlTypeToGo(c.dataType)} \`db:"${c.name}" json:"${toCamelCase(c.name)}"\``
      )
      return `type ${cls} struct {\n${lines.join('\n')}\n}\n`
    }
    if (lang === 'java') {
      const lines = cols.map(
        (c) => `    private ${mapSqlTypeToJava(c.dataType)} ${toCamelCase(c.name)};`
      )
      return `public class ${cls} {\n${lines.join('\n')}\n}\n`
    }
    if (lang === 'python_pydantic') {
      const lines = cols.map(
        (c) => `    ${c.name}: ${c.nullable ? `Optional[${mapSqlTypeToPython(c.dataType)}] = None` : mapSqlTypeToPython(c.dataType)}`
      )
      return `from typing import Optional\nfrom pydantic import BaseModel\n\nclass ${cls}(BaseModel):\n${lines.join('\n')}\n`
    }
    // python_sqlalchemy
    const lines = cols.map(
      (c) => `    ${c.name} = Column(${mapSqlTypeToPython(c.dataType) === 'int' ? 'Integer' : 'String'}${c.isPrimaryKey ? ', primary_key=True' : ''}${c.nullable ? ', nullable=True' : ', nullable=False'})`
    )
    return `class ${cls}(Base):\n    __tablename__ = "${schema.ref.table}"\n${lines.join('\n')}\n`
  }

  /** F030: Object dependency tracker (FKs + views + triggers) */
  async getDependencies(connectionId: string, target: TableRef): Promise<ObjectDependency[]> {
    const deps: ObjectDependency[] = []
    const schema = await this.connections.describeTable(connectionId, target)
    for (const fk of schema.foreignKeys) {
      deps.push({
        sourceName: target.table,
        sourceType: 'table',
        targetName: fk.referencedTable,
        targetType: 'table',
        relation: 'foreign_key',
        detail: `${fk.column} -> ${fk.referencedTable}.${fk.referencedColumn}`
      })
    }
    const objects = await this.connections.listObjects(connectionId, target.database, target.schema)
    for (const o of objects.filter((x) => x.type === 'table' && x.name !== target.table).slice(0, 40)) {
      try {
        const s = await this.connections.describeTable(connectionId, {
          database: target.database,
          schema: o.schema ?? target.schema,
          table: o.name
        })
        for (const fk of s.foreignKeys) {
          if (fk.referencedTable === target.table) {
            deps.push({
              sourceName: o.name,
              sourceType: 'table',
              targetName: target.table,
              targetType: 'table',
              relation: 'foreign_key',
              detail: `${o.name}.${fk.column} -> ${target.table}.${fk.referencedColumn}`
            })
          }
        }
      } catch {
        // ignore
      }
    }
    return deps
  }

  /** F034: Real-time SQL static linter */
  lintSql(sql: string, _dialect: DbType): SqlLintIssue[] {
    const issues: SqlLintIssue[] = []
    const lines = sql.split(/\r?\n/)
    lines.forEach((line, idx) => {
      const ln = idx + 1
      if (/\bSELECT\s+\*/i.test(line)) {
        issues.push({
          line: ln,
          column: line.search(/\*/i) + 1,
          severity: 'warning',
          rule: 'no-select-star',
          message: 'Avoid SELECT *; explicitly list required columns for performance and stability.'
        })
      }
      if (/(?:!=|<>|=)\s*NULL\b/i.test(line)) {
        issues.push({
          line: ln,
          column: 1,
          severity: 'error',
          rule: 'null-comparison',
          message: 'Comparing with NULL using = or != always yields UNKNOWN; use IS NULL or IS NOT NULL.'
        })
      }
      if (/\bLIKE\s+'%[^']*'/i.test(line)) {
        issues.push({
          line: ln,
          column: 1,
          severity: 'info',
          rule: 'leading-wildcard-like',
          message: 'Leading wildcard in LIKE prevents standard B-Tree index usage.'
        })
      }
    })
    const flat = sql.replace(/--.*$/gm, '').replace(/\/\*[\s\S]*?\*\//g, '')
    if (/^\s*(DELETE\s+FROM|UPDATE)\b/i.test(flat) && !/\bWHERE\b/i.test(flat)) {
      issues.push({
        line: 1,
        column: 1,
        severity: 'error',
        rule: 'missing-where',
        message: 'UPDATE or DELETE statement without a WHERE clause will affect every row in the table.'
      })
    }
    return issues
  }

  /** F040: Cross-dialect SQL converter (MySQL <-> PostgreSQL <-> SQLite) */
  convertDialect(sql: string, from: DbType, to: DbType): string {
    if (from === to) return sql
    let out = sql
    const toIsPg = to === 'postgres'
    const toIsMysql = to === 'mysql' || to === 'mariadb' || to === 'tidb'
    const toIsSqlite = to === 'sqlite' || to === 'duckdb'

    // Identifier quoting
    if (toIsPg || toIsSqlite) {
      out = out.replace(/`([^`]+)`/g, '"$1"')
    } else if (toIsMysql) {
      out = out.replace(/"([^"]+)"/g, '`$1`')
    }

    // Auto-increment & common functions
    if (toIsPg) {
      out = out.replace(/\bINT\s+AUTO_INCREMENT\b/gi, 'SERIAL')
      out = out.replace(/\bBIGINT\s+AUTO_INCREMENT\b/gi, 'BIGSERIAL')
      out = out.replace(/\bIFNULL\s*\(/gi, 'COALESCE(')
      out = out.replace(/\bDATETIME\b/gi, 'TIMESTAMP')
      out = out.replace(/\s+ENGINE\s*=\s*\w+/gi, '')
      out = out.replace(/\s+DEFAULT\s+CHARSET\s*=\s*\w+/gi, '')
    } else if (toIsMysql) {
      out = out.replace(/\bBIGSERIAL\b/gi, 'BIGINT AUTO_INCREMENT')
      out = out.replace(/\bSERIAL\b/gi, 'INT AUTO_INCREMENT')
      out = out.replace(/\bAUTOINCREMENT\b/gi, 'AUTO_INCREMENT')
    } else if (toIsSqlite) {
      out = out.replace(/\bBIGINT\s+AUTO_INCREMENT\b/gi, 'INTEGER AUTOINCREMENT')
      out = out.replace(/\bINT\s+AUTO_INCREMENT\b/gi, 'INTEGER AUTOINCREMENT')
      out = out.replace(/\bSERIAL\b/gi, 'INTEGER PRIMARY KEY AUTOINCREMENT')
      out = out.replace(/\s+ENGINE\s*=\s*\w+/gi, '')
      out = out.replace(/\s+DEFAULT\s+CHARSET\s*=\s*\w+/gi, '')
    }
    return out
  }

  /** F065: Generate Database Schema Documentation (Markdown / HTML) */
  async generateDocs(
    connectionId: string,
    database: string,
    format: 'markdown' | 'html',
    schema?: string
  ): Promise<string> {
    const objects = await this.connections.listObjects(connectionId, database, schema)
    const tables = objects.filter((o) => o.type === 'table').slice(0, 100)
    const schemas: TableSchema[] = []
    for (const t of tables) {
      try {
        schemas.push(
          await this.connections.describeTable(connectionId, {
            database,
            schema: t.schema ?? schema,
            table: t.name
          })
        )
      } catch {
        // skip
      }
    }

    if (format === 'markdown') {
      const parts: string[] = [
        `# Database Documentation: ${database}`,
        `> Generated by DataHarbor at ${new Date().toISOString()} | Tables: ${schemas.length}\n`
      ]
      for (const s of schemas) {
        parts.push(`## ${s.ref.table}${s.comment ? ` — ${s.comment}` : ''}\n`)
        parts.push('| Column | Type | Nullable | Default | PK | Comment |')
        parts.push('| :--- | :--- | :---: | :--- | :---: | :--- |')
        for (const c of s.columns) {
          parts.push(
            `| \`${c.name}\` | \`${c.dataType}\` | ${c.nullable ? 'YES' : 'NO'} | ${c.defaultValue ?? ''} | ${c.isPrimaryKey ? 'PK' : ''} | ${c.comment ?? ''} |`
          )
        }
        if (s.foreignKeys.length > 0) {
          parts.push('\n**Foreign Keys:**')
          for (const fk of s.foreignKeys) {
            parts.push(`- \`${fk.column}\` → \`${fk.referencedTable}.${fk.referencedColumn}\``)
          }
        }
        parts.push('')
      }
      return parts.join('\n')
    }

    const body = schemas
      .map(
        (s) => `
      <section style="margin-bottom:28px;">
        <h2>${s.ref.table}</h2>
        <table border="1" cellspacing="0" cellpadding="6" style="border-collapse:collapse;width:100%;font-size:13px;">
          <thead><tr style="background:#f1f5f9;"><th>Column</th><th>Type</th><th>Nullable</th><th>Default</th><th>PK</th><th>Comment</th></tr></thead>
          <tbody>
            ${s.columns
              .map(
                (c) =>
                  `<tr><td><code>${c.name}</code></td><td><code>${c.dataType}</code></td><td>${c.nullable ? 'YES' : 'NO'}</td><td>${c.defaultValue ?? ''}</td><td>${c.isPrimaryKey ? 'PK' : ''}</td><td>${c.comment ?? ''}</td></tr>`
              )
              .join('')}
          </tbody>
        </table>
      </section>`
      )
      .join('\n')
    return `<!doctype html><html><head><meta charset="utf-8"><title>${database} Schema Docs</title><style>body{font-family:system-ui,sans-serif;max-width:1000px;margin:32px auto;padding:0 16px;color:#0f172a;}code{background:#f1f5f9;padding:2px 4px;border-radius:4px;}</style></head><body><h1>Database Documentation: ${database}</h1><p>Generated by DataHarbor</p>${body}</body></html>`
  }

  /** F066: Column-level Data Profiling */
  async profileTable(connectionId: string, target: TableRef): Promise<ColumnProfile[]> {
    const driver = await this.connections.ensureConnected(connectionId)
    const schema = await this.connections.describeTable(connectionId, target)
    const tbl = qualifyTable(target, driver.type)
    const profiles: ColumnProfile[] = []

    const countRes = await driver.executeQuery({
      queryId: `prof-cnt-${randomUUID().slice(0, 6)}`,
      database: target.database,
      schema: target.schema,
      sql: `SELECT COUNT(*) AS c FROM ${tbl}`
    })
    const totalCount = Number(countRes.rows[0]?.c ?? 0)

    for (const col of schema.columns.slice(0, 25)) {
      const qCol = quoteIdent(col.name, driver.type)
      try {
        const statRes = await driver.executeQuery({
          queryId: `prof-col-${randomUUID().slice(0, 6)}`,
          database: target.database,
          schema: target.schema,
          sql: `SELECT COUNT(${qCol}) AS non_null, COUNT(DISTINCT ${qCol}) AS dist, MIN(${qCol}) AS mn, MAX(${qCol}) AS mx FROM ${tbl}`
        })
        const row = statRes.rows[0] ?? {}
        const nonNull = Number(row.non_null ?? 0)
        const nullCount = Math.max(0, totalCount - nonNull)

        const topRes = await driver.executeQuery({
          queryId: `prof-top-${randomUUID().slice(0, 6)}`,
          database: target.database,
          schema: target.schema,
          sql: `SELECT ${qCol} AS val, COUNT(*) AS cnt FROM ${tbl} WHERE ${qCol} IS NOT NULL GROUP BY ${qCol} ORDER BY cnt DESC LIMIT 10`
        })
        profiles.push({
          columnName: col.name,
          dataType: col.dataType,
          totalCount,
          nullCount,
          nullRate: totalCount > 0 ? Number(((nullCount / totalCount) * 100).toFixed(2)) : 0,
          distinctCount: Number(row.dist ?? 0),
          minValue: row.mn ?? null,
          maxValue: row.mx ?? null,
          topValues: topRes.rows.map((r) => ({ value: String(r.val ?? ''), count: Number(r.cnt ?? 0) }))
        })
      } catch {
        // skip unsupported column type
      }
    }
    return profiles
  }
}
