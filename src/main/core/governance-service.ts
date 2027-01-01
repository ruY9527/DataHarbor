import { createWriteStream, statSync } from 'node:fs'
import { randomUUID } from 'node:crypto'
import type {
  BackupResult,
  ColdArchiveSuggestion,
  ColumnLineageEdge,
  DataQualityReportItem,
  DataQualityRule,
  GdprPlanResult,
  PiiScanFinding,
  SchemaLintFinding,
  SqlSecurityFinding,
  SqlValue
} from '@shared/types'
import { formatSqlLiteral, qualifyTable, quoteIdent } from '../drivers/base'
import type { ConnectionManager } from './connection-manager'
import type { LocalStore } from '../storage/local-store'

/**
 * Pure Node.js Data Governance, Compliance & Data Quality Service (F151-F160).
 */
export class GovernanceService {
  private readonly connections: ConnectionManager
  private readonly store: LocalStore

  constructor(connections: ConnectionManager, store: LocalStore) {
    this.connections = connections
    this.store = store
  }

  /** F151: Run Data Quality Rules */
  async runDataQualityChecks(connectionId: string, rules: DataQualityRule[]): Promise<DataQualityReportItem[]> {
    const driver = await this.connections.ensureConnected(connectionId)
    const report: DataQualityReportItem[] = []

    for (const rule of rules.filter((r) => r.enabled && r.connectionId === connectionId)) {
      const tbl = qualifyTable({ database: rule.database, table: rule.table }, driver.type)
      try {
        let actualValue = 0
        if (rule.ruleType === 'row_count_min') {
          const res = await driver.executeQuery({
            queryId: `dq-${randomUUID().slice(0, 6)}`,
            database: rule.database,
            sql: `SELECT COUNT(*) AS v FROM ${tbl}`
          })
          actualValue = Number(res.rows[0]?.v ?? 0)
          report.push({
            ruleId: rule.id,
            ruleName: rule.name,
            passed: actualValue >= rule.threshold,
            actualValue,
            threshold: rule.threshold,
            detail: `Row count=${actualValue} (min ${rule.threshold})`
          })
        } else if (rule.ruleType === 'not_null_rate' && rule.column) {
          const col = quoteIdent(rule.column, driver.type)
          const res = await driver.executeQuery({
            queryId: `dq-${randomUUID().slice(0, 6)}`,
            database: rule.database,
            sql: `SELECT COUNT(*) AS total, COUNT(${col}) AS non_null FROM ${tbl}`
          })
          const total = Number(res.rows[0]?.total ?? 0)
          const nonNull = Number(res.rows[0]?.non_null ?? 0)
          actualValue = total > 0 ? Number(((nonNull / total) * 100).toFixed(2)) : 100
          report.push({
            ruleId: rule.id,
            ruleName: rule.name,
            passed: actualValue >= rule.threshold,
            actualValue,
            threshold: rule.threshold,
            detail: `Non-null rate=${actualValue}% (min ${rule.threshold}%)`
          })
        } else if (rule.ruleType === 'unique' && rule.column) {
          const col = quoteIdent(rule.column, driver.type)
          const res = await driver.executeQuery({
            queryId: `dq-${randomUUID().slice(0, 6)}`,
            database: rule.database,
            sql: `SELECT COUNT(${col}) - COUNT(DISTINCT ${col}) AS dups FROM ${tbl}`
          })
          actualValue = Number(res.rows[0]?.dups ?? 0)
          report.push({
            ruleId: rule.id,
            ruleName: rule.name,
            passed: actualValue <= rule.threshold,
            actualValue,
            threshold: rule.threshold,
            detail: `Duplicate values=${actualValue} (max ${rule.threshold})`
          })
        } else if (rule.ruleType === 'custom_sql' && rule.customSql) {
          const res = await driver.executeQuery({
            queryId: `dq-${randomUUID().slice(0, 6)}`,
            database: rule.database,
            sql: rule.customSql
          })
          const firstKey = res.columns[0]?.name
          actualValue = firstKey ? Number(res.rows[0]?.[firstKey] ?? 0) : 0
          report.push({
            ruleId: rule.id,
            ruleName: rule.name,
            passed: actualValue >= rule.threshold,
            actualValue,
            threshold: rule.threshold,
            detail: `Custom metric=${actualValue} (threshold ${rule.threshold})`
          })
        }
      } catch (err) {
        report.push({
          ruleId: rule.id,
          ruleName: rule.name,
          passed: false,
          actualValue: -1,
          threshold: rule.threshold,
          detail: err instanceof Error ? err.message : String(err)
        })
      }
    }
    return report
  }

  /** F152: Automated PII Sensitive Column Discovery & Classification (L1-L4) */
  async scanPii(connectionId: string, database: string, schema?: string): Promise<PiiScanFinding[]> {
    const objects = await this.connections.listObjects(connectionId, database, schema)
    const findings: PiiScanFinding[] = []
    const rules: { re: RegExp; category: PiiScanFinding['category']; level: PiiScanFinding['level']; conf: number }[] = [
      { re: /(password|passwd|secret|token|api_key|private_key)/i, category: 'secret', level: 'L4', conf: 0.98 },
      { re: /(id_card|id_number|ssn|passport|national_id)/i, category: 'id_card', level: 'L4', conf: 0.95 },
      { re: /(bank_card|card_no|credit_card|iban|cvv)/i, category: 'bank_card', level: 'L4', conf: 0.95 },
      { re: /(phone|mobile|tel|cellphone)/i, category: 'phone', level: 'L3', conf: 0.92 },
      { re: /(email|e_mail|mail_addr)/i, category: 'email', level: 'L3', conf: 0.92 },
      { re: /(address|home_addr|street|location)/i, category: 'address', level: 'L2', conf: 0.8 },
      { re: /(real_name|full_name|first_name|last_name|username)/i, category: 'name', level: 'L2', conf: 0.78 }
    ]

    for (const obj of objects.filter((o) => o.type === 'table').slice(0, 80)) {
      const desc = await this.connections.describeTable(connectionId, {
        database,
        schema: obj.schema ?? schema,
        table: obj.name
      })
      for (const col of desc.columns) {
        for (const r of rules) {
          if (r.re.test(col.name) || (col.comment && r.re.test(col.comment))) {
            findings.push({
              table: obj.name,
              column: col.name,
              dataType: col.dataType,
              category: r.category,
              level: r.level,
              confidence: r.conf
            })
            break
          }
        }
      }
    }
    return findings
  }

  /** F153: Production Masking Dump (synthesizes fake PII while exporting) */
  async runMaskingDump(connectionId: string, database: string, filePath: string): Promise<BackupResult> {
    const start = Date.now()
    const driver = await this.connections.ensureConnected(connectionId)
    const piiList = await this.scanPii(connectionId, database)
    const piiMap = new Map<string, PiiScanFinding['category']>()
    for (const f of piiList) piiMap.set(`${f.table}.${f.column}`, f.category)

    const objects = await this.connections.listObjects(connectionId, database)
    const tables = objects.filter((o) => o.type === 'table').map((o) => o.name)
    const out = createWriteStream(filePath, { encoding: 'utf8' })

    const maskVal = (cat: PiiScanFinding['category'] | undefined, val: SqlValue, rowIdx: number): SqlValue => {
      if (!cat || val === null || val === undefined) return val
      if (cat === 'phone') return `1390000${String(1000 + (rowIdx % 8999))}`
      if (cat === 'email') return `masked_${rowIdx}@example.test`
      if (cat === 'id_card') return `11010119900101${String(1000 + (rowIdx % 8999))}`
      if (cat === 'bank_card') return `622202000000${String(1000 + (rowIdx % 8999))}`
      if (cat === 'secret') return 'REDACTED_SECRET'
      if (cat === 'name') return `User_${rowIdx}`
      return `Masked_${rowIdx}`
    }

    out.write(`-- DataHarbor Masked Dump (${database})\n-- Sensitive columns anonymized: ${piiList.length}\n\n`)
    let seq = 0
    for (const table of tables) {
      const ref = { database, table }
      const ddl = await driver.getTableDdl(ref)
      out.write(`${ddl.replace(/;?\s*$/, ';')}\n`)
      const tblSql = qualifyTable(ref, driver.type)
      await driver.streamQueryRows(
        { sql: `SELECT * FROM ${tblSql}`, database, batchSize: 300 },
        (columns, rows) => {
          const colList = columns.map((c) => quoteIdent(c, driver.type)).join(', ')
          for (const row of rows) {
            seq++
            const vals = columns
              .map((c) => formatSqlLiteral(maskVal(piiMap.get(`${table}.${c}`), row[c] ?? null, seq)))
              .join(', ')
            out.write(`INSERT INTO ${tblSql} (${colList}) VALUES (${vals});\n`)
          }
        }
      )
      out.write('\n')
    }

    await new Promise<void>((resolve, reject) => {
      out.end((err?: Error | null) => (err ? reject(err) : resolve()))
    })
    return {
      filePath,
      method: 'dataharbor-masking-dump',
      bytesWritten: statSync(filePath).size,
      durationMs: Date.now() - start
    }
  }

  /** F154: Column-level Data Lineage (FK + View SQL parsing) */
  async buildColumnLineage(connectionId: string, database: string, schema?: string): Promise<ColumnLineageEdge[]> {
    const objects = await this.connections.listObjects(connectionId, database, schema)
    const edges: ColumnLineageEdge[] = []
    for (const obj of objects.slice(0, 60)) {
      if (obj.type === 'table') {
        const desc = await this.connections.describeTable(connectionId, {
          database,
          schema: obj.schema ?? schema,
          table: obj.name
        })
        for (const fk of desc.foreignKeys) {
          edges.push({
            sourceTable: fk.referencedTable,
            sourceColumn: fk.referencedColumn,
            targetObject: obj.name,
            targetColumn: fk.column,
            via: `FK:${fk.name}`
          })
        }
      } else if (obj.type === 'view') {
        try {
          const ddl = await this.connections.getTableDdl(connectionId, {
            database,
            schema: obj.schema ?? schema,
            table: obj.name
          })
          const fromMatches = Array.from(ddl.matchAll(/\b(?:FROM|JOIN)\s+[`"]?(\w+)[`"]?/gi)).map((m) => m[1])
          for (const srcTbl of Array.from(new Set(fromMatches))) {
            edges.push({
              sourceTable: srcTbl,
              sourceColumn: '*',
              targetObject: obj.name,
              targetColumn: '*',
              via: 'VIEW'
            })
          }
        } catch {
          // ignore
        }
      }
    }
    return edges
  }

  /** F156: Cold / Hot Data Archive Suggestions */
  async analyzeColdArchive(connectionId: string, database: string): Promise<ColdArchiveSuggestion[]> {
    const driver = await this.connections.ensureConnected(connectionId)
    const objects = await this.connections.listObjects(connectionId, database)
    const suggestions: ColdArchiveSuggestion[] = []
    const cutoff = new Date(Date.now() - 365 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10)

    for (const obj of objects.filter((o) => o.type === 'table').slice(0, 40)) {
      const desc = await this.connections.describeTable(connectionId, { database, table: obj.name })
      const dateCol = desc.columns.find((c) => /(created_at|create_time|event_time|order_date)/i.test(c.name))
      if (!dateCol) continue
      const tbl = qualifyTable({ database, table: obj.name }, driver.type)
      const col = quoteIdent(dateCol.name, driver.type)
      let oldCount = 0
      try {
        const res = await driver.executeQuery({
          queryId: `cold-${randomUUID().slice(0, 6)}`,
          database,
          sql: `SELECT COUNT(*) AS c FROM ${tbl} WHERE ${col} < ${formatSqlLiteral(cutoff)}`
        })
        oldCount = Number(res.rows[0]?.c ?? 0)
      } catch {
        // ignore incompatible date format
      }
      if (oldCount > 0) {
        const archiveTbl = quoteIdent(`${obj.name}_archive`, driver.type)
        suggestions.push({
          table: obj.name,
          dateColumn: dateCol.name,
          estimatedOldRows: oldCount,
          archiveSql: `INSERT INTO ${archiveTbl} SELECT * FROM ${tbl} WHERE ${col} < '${cutoff}';\nDELETE FROM ${tbl} WHERE ${col} < '${cutoff}';`
        })
      }
    }
    return suggestions
  }

  /** F157: Send Approval Ticket Payload to External Webhook (DingTalk / Feishu / Slack / Jira) */
  async sendApprovalWebhook(webhookUrl: string, title: string, sql: string): Promise<string> {
    if (!/^https?:\/\//i.test(webhookUrl)) throw new Error('Webhook URL must start with http:// or https://')
    const payload = {
      msgtype: 'markdown',
      msg_type: 'text',
      text: `[DataHarbor Change Request] ${title}\n\n${sql.slice(0, 1500)}`,
      markdown: { title, text: `### ${title}\n\`\`\`sql\n${sql.slice(0, 1500)}\n\`\`\`` }
    }
    const res = await fetch(webhookUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    })
    this.store.recordAuditLog({
      connectionId: null,
      connectionName: 'Governance',
      action: 'governance.approval_webhook',
      detail: `Sent "${title}" to webhook (HTTP ${res.status})`,
      status: res.ok ? 'ok' : 'error',
      durationMs: 0
    })
    if (!res.ok) throw new Error(`Webhook responded HTTP ${res.status}`)
    return `Approval ticket sent successfully (HTTP ${res.status}).`
  }

  /** F158: Schema Design Review Bot (snake_case, PK, comment, no FLOAT money, timestamps) */
  async lintSchemaDesign(connectionId: string, database: string, schema?: string): Promise<SchemaLintFinding[]> {
    const objects = await this.connections.listObjects(connectionId, database, schema)
    const findings: SchemaLintFinding[] = []

    for (const obj of objects.filter((o) => o.type === 'table').slice(0, 80)) {
      if (!/^[a-z][a-z0-9_]*$/.test(obj.name)) {
        findings.push({
          table: obj.name,
          severity: 'warning',
          rule: 'table-snake-case',
          message: `Table "${obj.name}" does not follow snake_case naming.`
        })
      }
      const desc = await this.connections.describeTable(connectionId, {
        database,
        schema: obj.schema ?? schema,
        table: obj.name
      })
      if (desc.primaryKeyColumns.length === 0) {
        findings.push({
          table: obj.name,
          severity: 'error',
          rule: 'require-primary-key',
          message: `Table "${obj.name}" has no PRIMARY KEY.`
        })
      }
      for (const col of desc.columns) {
        if (!/^[a-z][a-z0-9_]*$/.test(col.name)) {
          findings.push({
            table: obj.name,
            column: col.name,
            severity: 'info',
            rule: 'column-snake-case',
            message: `Column "${col.name}" does not follow snake_case.`
          })
        }
        if (/(price|amount|money|balance|fee|cost)/i.test(col.name) && /(float|double|real)/i.test(col.dataType)) {
          findings.push({
            table: obj.name,
            column: col.name,
            severity: 'error',
            rule: 'no-float-currency',
            message: `Monetary column "${col.name}" uses ${col.dataType}; use DECIMAL/NUMERIC to prevent precision loss.`
          })
        }
      }
    }
    return findings
  }

  /** F159: SQL Injection & Privilege Escalation Static Security Auditor */
  auditSqlSecurity(sql: string): SqlSecurityFinding[] {
    const findings: SqlSecurityFinding[] = []
    const lines = sql.split(/\r?\n/)
    lines.forEach((line, idx) => {
      const ln = idx + 1
      if (/\bGRANT\s+ALL\b/i.test(line)) {
        findings.push({
          severity: 'critical',
          rule: 'excessive-grant-all',
          message: 'GRANT ALL violates least-privilege principle; grant explicit minimal privileges.',
          line: ln
        })
      }
      if (/\$\{[^}]+\}|['"]\s*\+\s*\w+/i.test(line)) {
        findings.push({
          severity: 'critical',
          rule: 'string-concat-sqli',
          message: 'Possible dynamic SQL string concatenation detected; use bound parameters instead.',
          line: ln
        })
      }
      if (/IDENTIFIED\s+BY\s+'[^']+'/i.test(line)) {
        findings.push({
          severity: 'warn',
          rule: 'hardcoded-password',
          message: 'Plaintext password literal detected in SQL script.',
          line: ln
        })
      }
    })
    return findings
  }

  /** F160: GDPR Right-to-be-Forgotten Cascading Cleanup Plan */
  async generateGdprPlan(
    connectionId: string,
    database: string,
    identifierColumn: string,
    identifierValue: string
  ): Promise<GdprPlanResult> {
    const driver = await this.connections.ensureConnected(connectionId)
    const objects = await this.connections.listObjects(connectionId, database)
    const matchedTables: string[] = []
    const statements: string[] = ['BEGIN;']
    const valLit = formatSqlLiteral(identifierValue)

    for (const obj of objects.filter((o) => o.type === 'table').slice(0, 80)) {
      const desc = await this.connections.describeTable(connectionId, { database, table: obj.name })
      const col = desc.columns.find((c) => c.name.toLowerCase() === identifierColumn.toLowerCase())
      if (col) {
        matchedTables.push(obj.name)
        const tbl = qualifyTable({ database, table: obj.name }, driver.type)
        statements.push(`DELETE FROM ${tbl} WHERE ${quoteIdent(col.name, driver.type)} = ${valLit};`)
      }
    }
    statements.push('COMMIT;')
    return {
      identifier: `${identifierColumn}=${identifierValue}`,
      matchedTables,
      statements
    }
  }
}
