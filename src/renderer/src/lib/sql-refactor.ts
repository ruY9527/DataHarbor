import type { DbType, SqlValue, TableSchema } from '@shared/types'

/** F201: Expand `SELECT *` into explicit column names */
export function expandSelectStar(sql: string, columns: string[], alias?: string): string {
  if (columns.length === 0) return sql
  const prefix = alias ? `${alias}.` : ''
  const colList = columns.map((c) => `${prefix}${c}`).join(', ')
  return sql.replace(/\bSELECT\s+(?:[a-zA-Z_][a-zA-Z0-9_]*\.)?\*/i, `SELECT ${colList}`)
}

/** F202: Convert clipboard newline/tab/comma values into SQL `IN (...)` list */
export function clipboardLinesToSqlIn(raw: string): string {
  const tokens = Array.from(
    new Set(
      raw
        .split(/[\r\n\t,;]+/)
        .map((s) => s.trim())
        .filter(Boolean)
    )
  )
  if (tokens.length === 0) return '()'
  const allNumeric = tokens.every((t) => /^-?\d+(\.\d+)?$/.test(t))
  const formatted = allNumeric
    ? tokens.join(', ')
    : tokens.map((t) => `'${t.replace(/'/g, "''")}'`).join(', ')
  return `(${formatted})`
}

/** F203: Toggle between nested subquery and top-level CTE (`WITH`) */
export function toggleSubqueryCte(sql: string): string {
  const cteMatch = sql.match(/^\s*WITH\s+([a-zA-Z_]\w*)\s+AS\s*\(([\s\S]+?)\)\s+(SELECT[\s\S]+)$/i)
  if (cteMatch) {
    const [, name, body, mainSql] = cteMatch
    return mainSql.replace(new RegExp(`\\b${name}\\b`, 'g'), `(${body.trim()}) AS ${name}`)
  }
  const subMatch = sql.match(/FROM\s*\((SELECT[\s\S]+?)\)\s*(?:AS\s+)?([a-zA-Z_]\w*)/i)
  if (subMatch) {
    const [full, inner, alias] = subMatch
    return `WITH ${alias} AS (\n  ${inner.trim()}\n)\n${sql.replace(full, `FROM ${alias}`)}`
  }
  return `WITH cte_1 AS (\n  ${sql.trim().replace(/;+$/, '')}\n)\nSELECT * FROM cte_1;`
}

/** F204: Rename SQL table/column alias across entire query */
export function renameSqlAlias(sql: string, oldAlias: string, newAlias: string): string {
  const o = oldAlias.trim()
  const n = newAlias.trim()
  if (!o || !n || o === n) return sql
  return sql
    .replace(new RegExp(`\\b${o}\\.`, 'g'), `${n}.`)
    .replace(new RegExp(`\\b(AS\\s+)${o}\\b`, 'gi'), `$1${n}`)
    .replace(new RegExp(`\\b(FROM|JOIN)(\\s+[` + '`"' + `\\w.]+\\s+)${o}\\b`, 'gi'), `$1$2${n}`)
}

/** F205: Convert implicit comma join `FROM a, b WHERE a.id = b.aid` to explicit `INNER JOIN` */
export function commaJoinToInnerJoin(sql: string): string {
  const m = sql.match(
    /FROM\s+([a-zA-Z_][\w.]*(?:\s+(?:AS\s+)?\w+)?)\s*,\s*([a-zA-Z_][\w.]*(?:\s+(?:AS\s+)?\w+)?)\s+WHERE\s+([\w.]+\s*=\s*[\w.]+)/i
  )
  if (!m) return sql
  const [full, leftTbl, rightTbl, onCond] = m
  return sql.replace(full, `FROM ${leftTbl}\nINNER JOIN ${rightTbl} ON ${onCond}`)
}

/** F206: Normalize SQL keyword case */
export function normalizeSqlCase(sql: string, mode: 'upper' | 'lower'): string {
  const keywords =
    /\b(select|from|where|inner|left|right|full|outer|join|on|group|by|order|having|limit|offset|insert|into|values|update|set|delete|create|table|view|alter|drop|as|and|or|not|in|is|null|distinct|union|all|with|case|when|then|else|end)\b/gi
  return sql.replace(keywords, (w) => (mode === 'upper' ? w.toUpperCase() : w.toLowerCase()))
}

/** F209: Wrap SELECT as CREATE VIEW / CTAS / INSERT INTO ... SELECT */
export function wrapSqlAs(
  sql: string,
  kind: 'view' | 'ctas' | 'insert_select',
  targetName: string
): string {
  const clean = sql.trim().replace(/;+$/, '')
  const name = targetName.trim() || 'new_object'
  if (kind === 'view') return `CREATE OR REPLACE VIEW ${name} AS\n${clean};`
  if (kind === 'ctas') return `CREATE TABLE ${name} AS\n${clean};`
  return `INSERT INTO ${name}\n${clean};`
}

/** F210: Merge multiple single-row INSERT statements into one multi-row INSERT */
export function mergeMultiInserts(sql: string): string {
  const lines = sql
    .split(/;\s*\r?\n?/)
    .map((l) => l.trim())
    .filter(Boolean)
  let header = ''
  const tuples: string[] = []
  for (const line of lines) {
    const m = line.match(/^(INSERT\s+INTO\s+[\s\S]+?\bVALUES)\s*(\([\s\S]+\))$/i)
    if (!m) return sql
    if (!header) header = m[1]
    tuples.push(m[2])
  }
  if (tuples.length <= 1) return sql
  return `${header}\n  ${tuples.join(',\n  ')};`
}

/** F217: Decode 10/13-digit Unix timestamps & 64-bit Snowflake IDs */
export function decodeTimestampOrSnowflake(val: SqlValue): string | null {
  if (val === null || val === undefined) return null
  const s = String(val).trim()
  if (/^\d{10}$/.test(s)) {
    const ms = Number(s) * 1000
    if (ms > 946684800000 && ms < 4102444800000) {
      return `Unix(s): ${new Date(ms).toISOString()}`
    }
  }
  if (/^\d{13}$/.test(s)) {
    const ms = Number(s)
    if (ms > 946684800000 && ms < 4102444800000) {
      return `Unix(ms): ${new Date(ms).toISOString()}`
    }
  }
  if (/^\d{18,19}$/.test(s)) {
    try {
      const id = BigInt(s)
      const twitterEpoch = 1288834974657n
      const ms = Number((id >> 22n) + twitterEpoch)
      if (ms > 1288834974657 && ms < 4102444800000) {
        return `Snowflake: ${new Date(ms).toISOString()}`
      }
    } catch {
      return null
    }
  }
  return null
}

/** F242: Reverse-parse SQL INSERT dump into structured rows without connecting to a DB */
export function parseInsertsToRows(sql: string): { columns: string[]; rows: Record<string, SqlValue>[] } {
  const rows: Record<string, SqlValue>[] = []
  let columns: string[] = []
  const re = /INSERT\s+INTO\s+\S+\s*\(([^)]+)\)\s*VALUES\s*\(([^;]+)\)/gi
  let match: RegExpExecArray | null
  while ((match = re.exec(sql)) !== null) {
    const cols = match[1].split(',').map((c) => c.trim().replace(/^[`"\[]|[`"\]]$/g, ''))
    if (columns.length === 0) columns = cols
    const rawVals = match[2].split(',').map((v) => v.trim())
    const row: Record<string, SqlValue> = {}
    cols.forEach((c, i) => {
      const v = rawVals[i] ?? 'NULL'
      if (/^null$/i.test(v)) row[c] = null
      else if (/^'.*'$/.test(v)) row[c] = v.slice(1, -1).replace(/''/g, "'")
      else if (/^-?\d+(\.\d+)?$/.test(v)) row[c] = Number(v)
      else row[c] = v
    })
    rows.push(row)
  }
  return { columns, rows }
}

/** F271: Convert SQL to language string literal */
export function sqlToCodeString(sql: string, lang: 'typescript' | 'java' | 'python' | 'go'): string {
  const clean = sql.trim()
  if (lang === 'typescript') return `const sql = \`\n${clean.replace(/`/g, '\\`')}\n\`;`
  if (lang === 'python') return `sql = """\n${clean}\n"""`
  if (lang === 'go') return `sql := \`\n${clean}\n\``
  return `String sql = """\n${clean}\n""";`
}

/** F272: Hydrate ORM parameterized log (`?` + Parameters line) into runnable SQL */
export function hydrateOrmLogSql(logText: string): string {
  const lines = logText.split(/\r?\n/).map((l) => l.trim()).filter(Boolean)
  const sqlLine = lines.find((l) => /(SELECT|INSERT|UPDATE|DELETE|WITH)\b/i.test(l)) ?? lines[0] ?? ''
  const paramLine = lines.find((l) => /(Parameters|Params|Bindings)\s*:/i.test(l)) ?? ''
  const cleanSql = sqlLine.replace(/^.*?(?=(SELECT|INSERT|UPDATE|DELETE|WITH)\b)/i, '')
  if (!paramLine) return cleanSql
  const rawParams = paramLine.replace(/^.*?(?:Parameters|Params|Bindings)\s*:\s*/i, '').replace(/^\[|\]$/g, '')
  const vals = rawParams.split(',').map((p) => {
    const t = p.trim()
    const typed = t.match(/^(.*)\((String|Integer|Long|Boolean|Timestamp|Double|BigDecimal)\)$/i)
    if (typed) {
      const val = typed[1].trim()
      const kind = typed[2].toLowerCase()
      if (val === 'null') return 'NULL'
      if (kind === 'integer' || kind === 'long' || kind === 'double' || kind === 'bigdecimal') return val
      if (kind === 'boolean') return val.toUpperCase()
      return `'${val.replace(/'/g, "''")}'`
    }
    if (/^-?\d+(\.\d+)?$/.test(t) || /^null$/i.test(t)) return t
    return `'${t.replace(/^['"]|['"]$/g, '').replace(/'/g, "''")}'`
  })
  let idx = 0
  return cleanSql.replace(/\?/g, () => vals[idx++] ?? '?')
}

/** F273: Infer CREATE TABLE DDL from a JSON sample object or array */
export function inferDdlFromJson(jsonText: string, tableName: string, dialect: DbType): string {
  const parsed = JSON.parse(jsonText)
  const sample = (Array.isArray(parsed) ? parsed[0] : parsed) as Record<string, unknown>
  if (!sample || typeof sample !== 'object') throw new Error('JSON must be an object or array of objects.')
  const q = (id: string): string => (dialect === 'mysql' || dialect === 'mariadb' ? `\`${id}\`` : `"${id}"`)
  const cols = Object.entries(sample).map(([k, v]) => {
    let type = 'TEXT'
    if (typeof v === 'number') type = Number.isInteger(v) ? 'BIGINT' : 'DECIMAL(18,4)'
    else if (typeof v === 'boolean') type = 'BOOLEAN'
    else if (v && typeof v === 'object') type = dialect === 'postgres' ? 'JSONB' : 'JSON'
    else if (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}/.test(v)) type = 'TIMESTAMP'
    else if (typeof v === 'string' && v.length < 120) type = 'VARCHAR(255)'
    return `  ${q(k)} ${type}`
  })
  return `CREATE TABLE ${q(tableName || 'imported_json')} (\n${cols.join(',\n')}\n);`
}

/** F274-F277: Generate OpenAPI / GraphQL / Protobuf / Zod+React from TableSchema */
export function generateSchemaArtifact(
  schema: TableSchema,
  kind: 'openapi' | 'graphql' | 'protobuf' | 'zod_react'
): string {
  const cls = schema.ref.table
    .split(/[^a-zA-Z0-9]+/)
    .filter(Boolean)
    .map((s) => s[0].toUpperCase() + s.slice(1).toLowerCase())
    .join('')

  if (kind === 'openapi') {
    const props = schema.columns
      .map((c) => {
        const t = /(int|serial)/i.test(c.dataType)
          ? 'integer'
          : /(dec|num|float|double)/i.test(c.dataType)
            ? 'number'
            : /bool/i.test(c.dataType)
              ? 'boolean'
              : 'string'
        return `        ${c.name}:\n          type: ${t}`
      })
      .join('\n')
    return `components:\n  schemas:\n    ${cls}:\n      type: object\n      properties:\n${props}\n`
  }
  if (kind === 'graphql') {
    const fields = schema.columns
      .map((c) => {
        const t = /(int|serial)/i.test(c.dataType)
          ? 'Int'
          : /(dec|num|float|double)/i.test(c.dataType)
            ? 'Float'
            : /bool/i.test(c.dataType)
              ? 'Boolean'
              : 'String'
        return `  ${c.name}: ${t}${c.nullable ? '' : '!'}`
      })
      .join('\n')
    return `type ${cls} {\n${fields}\n}\n`
  }
  if (kind === 'protobuf') {
    const fields = schema.columns
      .map((c, idx) => {
        const t = /(int|serial)/i.test(c.dataType)
          ? 'int64'
          : /(dec|num|float|double)/i.test(c.dataType)
            ? 'double'
            : /bool/i.test(c.dataType)
              ? 'bool'
              : 'string'
        return `  ${t} ${c.name} = ${idx + 1};`
      })
      .join('\n')
    return `syntax = "proto3";\n\nmessage ${cls} {\n${fields}\n}\n`
  }
  const zodFields = schema.columns
    .map((c) => {
      const zt = /(int|dec|num|float|double)/i.test(c.dataType)
        ? 'z.number()'
        : /bool/i.test(c.dataType)
          ? 'z.boolean()'
          : 'z.string()'
      return `  ${c.name}: ${zt}${c.nullable ? '.nullable().optional()' : ''},`
    })
    .join('\n')
  return `import { z } from 'zod';\n\nexport const ${cls}Schema = z.object({\n${zodFields}\n});\nexport type ${cls}Input = z.infer<typeof ${cls}Schema>;\n`
}

/** F278: Convert rows to MSW frontend mock handler */
export function rowsToMswMock(tableName: string, rows: Record<string, SqlValue>[]): string {
  return `import { http, HttpResponse } from 'msw';\n\nexport const ${tableName}Handlers = [\n  http.get('/api/${tableName}', () => HttpResponse.json(${JSON.stringify(rows.slice(0, 50), null, 2)}))\n];\n`
}

/** F280: Developer built-in codec toolbox */
export function devCodecTransform(
  input: string,
  op: 'b64_enc' | 'b64_dec' | 'url_enc' | 'url_dec' | 'jwt_dec' | 'uuid_v4' | 'ts_to_iso'
): string {
  if (op === 'b64_enc') return btoa(unescape(encodeURIComponent(input)))
  if (op === 'b64_dec') return decodeURIComponent(escape(atob(input.trim())))
  if (op === 'url_enc') return encodeURIComponent(input)
  if (op === 'url_dec') return decodeURIComponent(input)
  if (op === 'jwt_dec') {
    const parts = input.trim().split('.')
    if (parts.length < 2) throw new Error('Invalid JWT token.')
    const pad = (s: string) => s + '='.repeat((4 - (s.length % 4)) % 4)
    const header = JSON.parse(atob(pad(parts[0].replace(/-/g, '+').replace(/_/g, '/'))))
    const payload = JSON.parse(atob(pad(parts[1].replace(/-/g, '+').replace(/_/g, '/'))))
    return JSON.stringify({ header, payload }, null, 2)
  }
  if (op === 'uuid_v4') {
    return typeof crypto !== 'undefined' && 'randomUUID' in crypto
      ? crypto.randomUUID()
      : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
          const r = (Math.random() * 16) | 0
          return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16)
        })
  }
  const num = Number(input.trim())
  if (!Number.isFinite(num)) return new Date(input.trim()).getTime().toString()
  const ms = num < 1e12 ? num * 1000 : num
  return new Date(ms).toISOString()
}

/** F293: Line-by-line SQL text diff */
export function diffSqlTexts(left: string, right: string): { line: number; status: 'same' | 'changed'; left: string; right: string }[] {
  const l = left.split(/\r?\n/)
  const r = right.split(/\r?\n/)
  const max = Math.max(l.length, r.length)
  const out: { line: number; status: 'same' | 'changed'; left: string; right: string }[] = []
  for (let i = 0; i < max; i++) {
    const a = l[i] ?? ''
    const b = r[i] ?? ''
    out.push({ line: i + 1, status: a === b ? 'same' : 'changed', left: a, right: b })
  }
  return out
}

/** O033 alias for clipboardLinesToSqlIn */
export function convertLinesToInClause(raw: string): string {
  return `IN ${clipboardLinesToSqlIn(raw)}`
}

/** O045: Format cell value in human-friendly units */
export function formatCellUnit(
  val: SqlValue,
  unit: 'bytes' | 'currency_cents' | 'duration_ms'
): string {
  const num = Number(val)
  if (!Number.isFinite(num)) return String(val ?? '')
  if (unit === 'bytes') {
    if (num >= 1024 ** 3) return `${(num / 1024 ** 3).toFixed(2)} GB`
    if (num >= 1024 ** 2) return `${(num / 1024 ** 2).toFixed(2)} MB`
    if (num >= 1024) return `${(num / 1024).toFixed(1)} KB`
    return `${num} B`
  }
  if (unit === 'duration_ms') {
    if (num >= 60000) return `${Math.floor(num / 60000)}m ${((num % 60000) / 1000).toFixed(1)}s`
    if (num >= 1000) return `${(num / 1000).toFixed(2)}s`
    return `${num}ms`
  }
  return `¥${(num / 100).toFixed(2)}`
}
