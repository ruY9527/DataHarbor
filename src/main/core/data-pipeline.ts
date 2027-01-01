import { createReadStream, createWriteStream, existsSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { extname } from 'node:path'
import readline from 'node:readline'
import zlib from 'node:zlib'
import { randomUUID } from 'node:crypto'
import type {
  BackupRequest,
  BackupResult,
  DataSyncRequest,
  DataSyncResult,
  ImportPreviewResult,
  ImportRequest,
  ImportResult,
  MigrationScriptPair,
  MockDataRequest,
  MockDataResult,
  SchemaDiffRequest,
  ScriptProgressEvent,
  ScriptRunRequest,
  ScriptRunResult,
  SqlValue
} from '@shared/types'
import { formatSqlLiteral, qualifyTable, quoteIdent, splitSqlStatements } from '../drivers/base'
import type { ConnectionManager } from './connection-manager'
import type { SchemaDiffService } from './schema-diff'
import type { LocalStore } from '../storage/local-store'

function parseCsvLine(line: string, delimiter: string): string[] {
  const out: string[] = []
  let cur = ''
  let inQuote = false
  for (let i = 0; i < line.length; i++) {
    const ch = line[i]
    if (inQuote) {
      if (ch === '"' && line[i + 1] === '"') {
        cur += '"'
        i++
      } else if (ch === '"') {
        inQuote = false
      } else {
        cur += ch
      }
    } else if (ch === '"') {
      inQuote = true
    } else if (ch === delimiter) {
      out.push(cur)
      cur = ''
    } else {
      cur += ch
    }
  }
  out.push(cur)
  return out
}

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;')
}

function crc32(buf: Buffer): number {
  let c = 0xffffffff
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i]
    for (let k = 0; k < 8; k++) {
      c = (c >>> 1) ^ (0xedb88320 & -(c & 1))
    }
  }
  return (c ^ 0xffffffff) >>> 0
}

/** Build a minimal uncompressed/deflated ZIP archive in pure Node.js (for F053 .xlsx export) */
function createZipBuffer(entries: { name: string; content: Buffer }[]): Buffer {
  const localParts: Buffer[] = []
  const centralParts: Buffer[] = []
  let offset = 0

  for (const entry of entries) {
    const nameBuf = Buffer.from(entry.name, 'utf8')
    const compressed = zlib.deflateRawSync(entry.content)
    const crc = crc32(entry.content)

    const localHeader = Buffer.alloc(30)
    localHeader.writeUInt32LE(0x04034b50, 0)
    localHeader.writeUInt16LE(20, 4)
    localHeader.writeUInt16LE(0, 6)
    localHeader.writeUInt16LE(8, 8) // deflate
    localHeader.writeUInt16LE(0, 10)
    localHeader.writeUInt16LE(0, 12)
    localHeader.writeUInt32LE(crc, 14)
    localHeader.writeUInt32LE(compressed.length, 18)
    localHeader.writeUInt32LE(entry.content.length, 22)
    localHeader.writeUInt16LE(nameBuf.length, 26)
    localHeader.writeUInt16LE(0, 28)

    localParts.push(localHeader, nameBuf, compressed)

    const centralHeader = Buffer.alloc(46)
    centralHeader.writeUInt32LE(0x02014b50, 0)
    centralHeader.writeUInt16LE(20, 4)
    centralHeader.writeUInt16LE(20, 6)
    centralHeader.writeUInt16LE(0, 8)
    centralHeader.writeUInt16LE(8, 10)
    centralHeader.writeUInt16LE(0, 12)
    centralHeader.writeUInt16LE(0, 14)
    centralHeader.writeUInt32LE(crc, 16)
    centralHeader.writeUInt32LE(compressed.length, 20)
    centralHeader.writeUInt32LE(entry.content.length, 24)
    centralHeader.writeUInt16LE(nameBuf.length, 28)
    centralHeader.writeUInt16LE(0, 30)
    centralHeader.writeUInt16LE(0, 32)
    centralHeader.writeUInt16LE(0, 34)
    centralHeader.writeUInt16LE(0, 36)
    centralHeader.writeUInt32LE(0, 38)
    centralHeader.writeUInt32LE(offset, 42)

    centralParts.push(centralHeader, nameBuf)
    offset += localHeader.length + nameBuf.length + compressed.length
  }

  const centralDir = Buffer.concat(centralParts)
  const eocd = Buffer.alloc(22)
  eocd.writeUInt32LE(0x06054b50, 0)
  eocd.writeUInt16LE(0, 4)
  eocd.writeUInt16LE(0, 6)
  eocd.writeUInt16LE(entries.length, 8)
  eocd.writeUInt16LE(entries.length, 10)
  eocd.writeUInt32LE(centralDir.length, 12)
  eocd.writeUInt32LE(offset, 16)
  eocd.writeUInt16LE(0, 20)

  return Buffer.concat([...localParts, centralDir, eocd])
}

/** O053: Pure Node.js Multi-Sheet OOXML .xlsx generator with frozen header rows */
export function buildMultiSheetXlsxBuffer(
  sheets: { name: string; columns: string[]; rows: Record<string, SqlValue>[] }[]
): Buffer {
  const safeSheets = (sheets.length > 0 ? sheets : [{ name: 'Sheet1', columns: [], rows: [] }]).map((s, idx) => ({
    ...s,
    safeName: (s.name.replace(/[\\/?*[\]:]/g, '_').slice(0, 28) || `Sheet${idx + 1}`) + (sheets.length > 1 ? `_${idx + 1}` : '')
  }))
  const colLetter = (idx: number): string => {
    let s = ''
    let n = idx
    while (n >= 0) {
      s = String.fromCharCode((n % 26) + 65) + s
      n = Math.floor(n / 26) - 1
    }
    return s
  }

  const zipEntries: { name: string; content: Buffer }[] = []
  const sheetTags: string[] = []
  const relTags: string[] = []
  const contentTypeOverrides: string[] = [
    '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>'
  ]

  safeSheets.forEach((s, sIdx) => {
    const num = sIdx + 1
    const rowXmls: string[] = []
    const headerCells = s.columns
      .map((c, i) => `<c r="${colLetter(i)}1" t="inlineStr"><is><t>${escapeXml(c)}</t></is></c>`)
      .join('')
    rowXmls.push(`<row r="1">${headerCells}</row>`)
    s.rows.forEach((row, rIdx) => {
      const rNum = rIdx + 2
      const cells = s.columns
        .map((c, cIdx) => {
          const val = row[c]
          if (val === null || val === undefined) return ''
          if (typeof val === 'number' && Number.isFinite(val)) {
            return `<c r="${colLetter(cIdx)}${rNum}"><v>${val}</v></c>`
          }
          return `<c r="${colLetter(cIdx)}${rNum}" t="inlineStr"><is><t>${escapeXml(String(val))}</t></is></c>`
        })
        .join('')
      rowXmls.push(`<row r="${rNum}">${cells}</row>`)
    })
    const sheetXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>
  <sheetData>${rowXmls.join('')}</sheetData>
</worksheet>`
    zipEntries.push({ name: `xl/worksheets/sheet${num}.xml`, content: Buffer.from(sheetXml, 'utf8') })
    sheetTags.push(`<sheet name="${escapeXml(s.safeName.slice(0, 31))}" sheetId="${num}" r:id="rId${num}"/>`)
    relTags.push(`<Relationship Id="rId${num}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${num}.xml"/>`)
    contentTypeOverrides.push(`<Override PartName="/xl/worksheets/sheet${num}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`)
  })

  const workbookXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <sheets>${sheetTags.join('')}</sheets>
</workbook>`
  const workbookRels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  ${relTags.join('\n  ')}
</Relationships>`
  const rootRels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
</Relationships>`
  const contentTypes = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  ${contentTypeOverrides.join('\n  ')}
</Types>`

  return createZipBuffer([
    { name: '[Content_Types].xml', content: Buffer.from(contentTypes, 'utf8') },
    { name: '_rels/.rels', content: Buffer.from(rootRels, 'utf8') },
    { name: 'xl/workbook.xml', content: Buffer.from(workbookXml, 'utf8') },
    { name: 'xl/_rels/workbook.xml.rels', content: Buffer.from(workbookRels, 'utf8') },
    ...zipEntries
  ])
}

/** F053: Pure Node.js OOXML .xlsx generator with frozen header row */
export function buildXlsxBuffer(
  sheetName: string,
  columns: string[],
  rows: Record<string, SqlValue>[]
): Buffer {
  return buildMultiSheetXlsxBuffer([{ name: sheetName, columns, rows }])
}

/**
 * Pure Node.js Data Pipeline Service (F051-F059).
 */
export class DataPipelineService {
  private readonly connections: ConnectionManager
  private readonly schemaDiff: SchemaDiffService
  private readonly store: LocalStore
  private schedulerTimer: NodeJS.Timeout | null = null

  constructor(connections: ConnectionManager, schemaDiff: SchemaDiffService, store: LocalStore) {
    this.connections = connections
    this.schemaDiff = schemaDiff
    this.store = store
  }

  /** F051: Preview import file structure and infer column types */
  async previewImport(filePath: string): Promise<ImportPreviewResult> {
    if (!existsSync(filePath)) throw new Error(`File not found: ${filePath}`)
    const ext = extname(filePath).toLowerCase()
    const format: ImportPreviewResult['format'] =
      ext === '.tsv' ? 'tsv' : ext === '.json' ? 'json' : ext === '.ndjson' || ext === '.jsonl' ? 'ndjson' : 'csv'
    const delimiter = format === 'tsv' ? '\t' : ','

    let columns: string[] = []
    const sampleRows: Record<string, SqlValue>[] = []

    if (format === 'json') {
      const parsed = JSON.parse(readFileSync(filePath, 'utf8'))
      const arr = Array.isArray(parsed) ? parsed : [parsed]
      columns = Array.from(new Set(arr.slice(0, 20).flatMap((r) => Object.keys(r as object))))
      for (const r of arr.slice(0, 20)) {
        const obj: Record<string, SqlValue> = {}
        for (const c of columns) obj[c] = (r as Record<string, SqlValue>)[c] ?? null
        sampleRows.push(obj)
      }
      return {
        filePath,
        format,
        delimiter,
        columns,
        sampleRows,
        inferredTypes: this.inferTypes(columns, sampleRows),
        estimatedTotalRows: arr.length
      }
    }

    const rl = readline.createInterface({ input: createReadStream(filePath, { encoding: 'utf8' }), crlfDelay: Infinity })
    let lineNo = 0
    for await (const line of rl) {
      if (!line.trim()) continue
      lineNo++
      if (format === 'ndjson') {
        const rec = JSON.parse(line) as Record<string, SqlValue>
        if (columns.length === 0) columns = Object.keys(rec)
        if (sampleRows.length < 20) sampleRows.push(rec)
      } else {
        const cells = parseCsvLine(line, delimiter)
        if (lineNo === 1) {
          columns = cells.map((c) => c.trim())
        } else if (sampleRows.length < 20) {
          const obj: Record<string, SqlValue> = {}
          columns.forEach((col, i) => {
            obj[col] = cells[i] ?? null
          })
          sampleRows.push(obj)
        }
      }
      if (lineNo >= 25) break
    }
    rl.close()
    const stats = statSync(filePath)
    const estimatedTotalRows = Math.max(sampleRows.length, Math.round(stats.size / 80))

    return {
      filePath,
      format,
      delimiter,
      columns,
      sampleRows,
      inferredTypes: this.inferTypes(columns, sampleRows),
      estimatedTotalRows
    }
  }

  private inferTypes(columns: string[], rows: Record<string, SqlValue>[]): Record<string, string> {
    const types: Record<string, string> = {}
    for (const col of columns) {
      const vals = rows.map((r) => r[col]).filter((v) => v !== null && v !== undefined && v !== '')
      if (vals.length === 0) {
        types[col] = 'TEXT'
      } else if (vals.every((v) => /^-?\d+$/.test(String(v)))) {
        types[col] = 'INTEGER'
      } else if (vals.every((v) => /^-?\d+(\.\d+)?$/.test(String(v)))) {
        types[col] = 'DECIMAL'
      } else if (vals.every((v) => /^(true|false)$/i.test(String(v)))) {
        types[col] = 'BOOLEAN'
      } else {
        types[col] = 'VARCHAR(255)'
      }
    }
    return types
  }

  /** F051: Stream rows into target table in transactional batches */
  async runImport(req: ImportRequest): Promise<ImportResult> {
    const start = Date.now()
    const config = this.connections.getConfig(req.connectionId)
    if (config.readOnly) throw new Error('Blocked: Connection is Read-Only.')
    const driver = await this.connections.ensureConnected(req.connectionId)
    const tbl = qualifyTable(req.target, driver.type)
    const batchSize = Math.min(Math.max(req.batchSize ?? 200, 10), 2000)
    const sourceCols = Object.keys(req.columnMapping).filter((k) => req.columnMapping[k])
    const targetCols = sourceCols.map((k) => req.columnMapping[k])
    const colListSql = targetCols.map((c) => quoteIdent(c, driver.type)).join(', ')

    let rowsImported = 0
    let rowsFailed = 0
    const errorSamples: string[] = []
    let batch: string[] = []

    const flush = async (): Promise<void> => {
      if (batch.length === 0) return
      const stmts = batch
      batch = []
      try {
        await driver.executeInTransaction(stmts, req.target.database, req.target.schema)
        rowsImported += stmts.length
      } catch (err) {
        if (!req.skipErrors) throw err
        for (const s of stmts) {
          try {
            await driver.executeInTransaction([s], req.target.database, req.target.schema)
            rowsImported++
          } catch (rowErr) {
            rowsFailed++
            if (errorSamples.length < 20) {
              errorSamples.push(rowErr instanceof Error ? rowErr.message : String(rowErr))
            }
          }
        }
      }
    }

    const pushRow = async (record: Record<string, SqlValue>): Promise<void> => {
      const vals = sourceCols
        .map((sc) => {
          let v: SqlValue = record[sc] ?? null
          if (typeof v === 'string') {
            if (req.transforms?.trim) v = v.trim()
            if (req.transforms?.emptyToNull && v === '') v = null
          }
          return formatSqlLiteral(v)
        })
        .join(', ')
      batch.push(`INSERT INTO ${tbl} (${colListSql}) VALUES (${vals});`)
      if (batch.length >= batchSize) await flush()
    }

    if (req.format === 'json') {
      const parsed = JSON.parse(readFileSync(req.filePath, 'utf8'))
      const arr = (Array.isArray(parsed) ? parsed : [parsed]) as Record<string, SqlValue>[]
      for (const r of arr) await pushRow(r)
    } else {
      const delim = req.delimiter ?? (req.format === 'tsv' ? '\t' : ',')
      const rl = readline.createInterface({ input: createReadStream(req.filePath, { encoding: 'utf8' }), crlfDelay: Infinity })
      let headers: string[] = []
      let isFirst = true
      for await (const line of rl) {
        if (!line.trim()) continue
        if (req.format === 'ndjson') {
          await pushRow(JSON.parse(line) as Record<string, SqlValue>)
        } else if (isFirst) {
          headers = parseCsvLine(line, delim).map((h) => h.trim())
          isFirst = false
        } else {
          const cells = parseCsvLine(line, delim)
          const rec: Record<string, SqlValue> = {}
          headers.forEach((h, i) => {
            rec[h] = cells[i] ?? null
          })
          await pushRow(rec)
        }
      }
    }
    await flush()

    return { rowsImported, rowsFailed, errorSamples, durationMs: Date.now() - start }
  }

  /** F052 + O052: Streaming large SQL script execution with byte offset checkpointing & progress events */
  async runScriptStream(
    req: ScriptRunRequest,
    onProgress?: (ev: ScriptProgressEvent) => void
  ): Promise<ScriptRunResult> {
    const start = Date.now()
    const config = this.connections.getConfig(req.connectionId)
    if (config.readOnly) throw new Error('Blocked: Connection is Read-Only.')
    const driver = await this.connections.ensureConnected(req.connectionId)
    const totalBytes = Math.max(1, statSync(req.filePath).size)
    const stream = createReadStream(req.filePath, { encoding: 'utf8', start: req.startOffset ?? 0 })
    const rl = readline.createInterface({ input: stream, crlfDelay: Infinity })

    let buffer = ''
    let bytesRead = req.startOffset ?? 0
    let statementsExecuted = 0
    let statementsFailed = 0
    let lastEmit = 0
    const errors: string[] = []

    const emitProgress = (force = false): void => {
      if (!onProgress) return
      const now = Date.now()
      if (!force && now - lastEmit < 150) return
      lastEmit = now
      onProgress({
        filePath: req.filePath,
        statementsExecuted,
        statementsFailed,
        bytesRead: Math.min(bytesRead, totalBytes),
        totalBytes,
        percent: Math.min(100, Math.round((bytesRead / totalBytes) * 100))
      })
    }

    const execStmt = async (stmt: string): Promise<void> => {
      const trimmed = stmt.trim()
      if (!trimmed) return
      try {
        await driver.executeQuery({
          queryId: `script-${randomUUID().slice(0, 8)}`,
          sql: trimmed,
          database: req.database,
          schema: req.schema
        })
        statementsExecuted++
        emitProgress()
      } catch (err) {
        statementsFailed++
        if (errors.length < 30) errors.push(err instanceof Error ? err.message : String(err))
        emitProgress()
        if (!req.skipErrors) throw err
      }
    }

    for await (const line of rl) {
      bytesRead += Buffer.byteLength(line + '\n', 'utf8')
      if (line.trim().startsWith('--')) continue
      buffer += line + '\n'
      if (line.trimEnd().endsWith(';')) {
        const stmts = splitSqlStatements(buffer)
        buffer = ''
        for (const s of stmts) await execStmt(s)
      }
    }
    if (buffer.trim()) {
      for (const s of splitSqlStatements(buffer)) await execStmt(s)
    }
    emitProgress(true)

    return {
      statementsExecuted,
      statementsFailed,
      lastByteOffset: bytesRead,
      errors,
      durationMs: Date.now() - start
    }
  }

  /** F055: Logical Backup (pure streaming SQL dump + optional gzip) */
  async runBackup(req: BackupRequest): Promise<BackupResult> {
    const start = Date.now()
    const driver = await this.connections.ensureConnected(req.connectionId)
    const allObjects = await this.connections.listObjects(req.connectionId, req.database)
    const targetTables = allObjects
      .filter((o) => o.type === 'table')
      .map((o) => o.name)
      .filter((name) => !req.tables || req.tables.length === 0 || req.tables.includes(name))

    const outStream = createWriteStream(req.filePath)
    const gzip = req.compressGzip ? zlib.createGzip() : null
    if (gzip) gzip.pipe(outStream)
    const sink: NodeJS.WritableStream = gzip ?? outStream

    const write = async (text: string): Promise<void> => {
      if (!sink.write(text)) {
        await new Promise<void>((resolve) => sink.once('drain', resolve))
      }
    }

    await write(`-- DataHarbor Logical Backup\n-- Database: ${req.database} (${driver.type})\n-- Generated: ${new Date().toISOString()}\n\n`)

    for (const table of targetTables) {
      const ref = { database: req.database, table }
      if (!req.dataOnly) {
        const ddl = await driver.getTableDdl(ref)
        await write(`-- Table: ${table}\n${ddl.replace(/;?\s*$/, ';')}\n\n`)
      }
      if (!req.schemaOnly) {
        const tblSql = qualifyTable(ref, driver.type)
        await driver.streamQueryRows(
          { sql: `SELECT * FROM ${tblSql}`, database: req.database, batchSize: 500 },
          async (columns, rows) => {
            const colList = columns.map((c) => quoteIdent(c, driver.type)).join(', ')
            const lines = rows.map(
              (r) =>
                `INSERT INTO ${tblSql} (${colList}) VALUES (${columns.map((c) => formatSqlLiteral(r[c] ?? null)).join(', ')});`
            )
            await write(`${lines.join('\n')}\n`)
          }
        )
        await write('\n')
      }
    }

    await new Promise<void>((resolve, reject) => {
      outStream.once('finish', resolve)
      outStream.once('error', reject)
      sink.end()
    })

    const size = statSync(req.filePath).size
    return {
      filePath: req.filePath,
      method: req.compressGzip ? 'dataharbor-stream-sql-gzip' : 'dataharbor-stream-sql',
      bytesWritten: size,
      durationMs: Date.now() - start
    }
  }

  /** F056: Cross-DB / Cross-Engine Data Sync */
  async runDataSync(req: DataSyncRequest): Promise<DataSyncResult> {
    const start = Date.now()
    const targetCfg = this.connections.getConfig(req.targetConnectionId)
    if (targetCfg.readOnly) throw new Error('Blocked: Target connection is Read-Only.')
    const srcDriver = await this.connections.ensureConnected(req.sourceConnectionId)
    const dstDriver = await this.connections.ensureConnected(req.targetConnectionId)

    const srcTbl = qualifyTable(req.sourceTarget, srcDriver.type)
    const dstTbl = qualifyTable(req.targetTarget, dstDriver.type)
    const dstSchema = await this.connections.describeTable(req.targetConnectionId, req.targetTarget)

    if (req.mode === 'overwrite') {
      await dstDriver.executeInTransaction([`DELETE FROM ${dstTbl};`], req.targetTarget.database, req.targetTarget.schema)
    }

    let where = ''
    if (req.mode === 'incremental' && req.incrementalColumn) {
      const maxRes = await dstDriver.executeQuery({
        queryId: `sync-max-${randomUUID().slice(0, 6)}`,
        database: req.targetTarget.database,
        schema: req.targetTarget.schema,
        sql: `SELECT MAX(${quoteIdent(req.incrementalColumn, dstDriver.type)}) AS mv FROM ${dstTbl}`
      })
      const mv = maxRes.rows[0]?.mv
      if (mv !== null && mv !== undefined) {
        where = ` WHERE ${quoteIdent(req.incrementalColumn, srcDriver.type)} > ${formatSqlLiteral(mv)}`
      }
    }

    let rowsSynced = 0
    await srcDriver.streamQueryRows(
      {
        sql: `SELECT * FROM ${srcTbl}${where}`,
        database: req.sourceTarget.database,
        schema: req.sourceTarget.schema,
        batchSize: req.batchSize ?? 300
      },
      async (columns, rows) => {
        const colList = columns.map((c) => quoteIdent(c, dstDriver.type)).join(', ')
        const stmts = rows.map((row) => {
          const vals = columns.map((c) => formatSqlLiteral(row[c] ?? null)).join(', ')
          if (req.mode === 'upsert' && dstSchema.primaryKeyColumns.length > 0) {
            if (dstDriver.type === 'mysql' || dstDriver.type === 'mariadb' || dstDriver.type === 'tidb') {
              const updates = columns.map((c) => `${quoteIdent(c, dstDriver.type)} = VALUES(${quoteIdent(c, dstDriver.type)})`).join(', ')
              return `INSERT INTO ${dstTbl} (${colList}) VALUES (${vals}) ON DUPLICATE KEY UPDATE ${updates};`
            }
            const pkList = dstSchema.primaryKeyColumns.map((pk) => quoteIdent(pk, dstDriver.type)).join(', ')
            const updates = columns
              .filter((c) => !dstSchema.primaryKeyColumns.includes(c))
              .map((c) => `${quoteIdent(c, dstDriver.type)} = EXCLUDED.${quoteIdent(c, dstDriver.type)}`)
              .join(', ')
            return updates
              ? `INSERT INTO ${dstTbl} (${colList}) VALUES (${vals}) ON CONFLICT (${pkList}) DO UPDATE SET ${updates};`
              : `INSERT INTO ${dstTbl} (${colList}) VALUES (${vals}) ON CONFLICT (${pkList}) DO NOTHING;`
          }
          return `INSERT INTO ${dstTbl} (${colList}) VALUES (${vals});`
        })
        await dstDriver.executeInTransaction(stmts, req.targetTarget.database, req.targetTarget.schema)
        rowsSynced += rows.length
      }
    )

    return { rowsSynced, durationMs: Date.now() - start, mode: req.mode }
  }

  /** F057: Mock Data Generator */
  async runMockData(req: MockDataRequest): Promise<MockDataResult> {
    const start = Date.now()
    const cfg = this.connections.getConfig(req.connectionId)
    if (cfg.readOnly) throw new Error('Blocked: Connection is Read-Only.')
    const driver = await this.connections.ensureConnected(req.connectionId)
    const schema = await this.connections.describeTable(req.connectionId, req.target)
    const writableCols = schema.columns.filter((c) => !c.isAutoIncrement)
    const tbl = qualifyTable(req.target, driver.type)
    const colList = writableCols.map((c) => quoteIdent(c.name, driver.type)).join(', ')
    const total = Math.min(Math.max(req.rowCount, 1), 100000)

    const firstNames = ['Alice', 'Bob', 'Charlie', 'Diana', 'Ethan', 'Fiona', 'Grace', 'Henry', 'Iris', 'Jack']
    const cities = ['Shanghai', 'Beijing', 'Shenzhen', 'Tokyo', 'London', 'New York', 'Singapore', 'Berlin']
    const statuses = ['active', 'pending', 'completed', 'archived']

    const genVal = (colName: string, dataType: string, idx: number): SqlValue => {
      const n = colName.toLowerCase()
      const t = dataType.toLowerCase()
      if (n.includes('email')) return `user_${idx}_${Math.floor(Math.random() * 9999)}@example.com`
      if (n.includes('phone') || n.includes('mobile')) return `138${String(10000000 + (idx % 89999999))}`
      if (n.includes('uuid')) return randomUUID()
      if (n.includes('name')) return `${firstNames[idx % firstNames.length]}_${idx}`
      if (n.includes('city')) return cities[idx % cities.length]
      if (n.includes('status')) return statuses[idx % statuses.length]
      if (/(bool|bit)/.test(t)) return idx % 2 === 0
      if (/(int|serial)/.test(t)) return idx + 1
      if (/(dec|num|float|double|real)/.test(t)) return Number((Math.random() * 1000).toFixed(2))
      if (/(date|time)/.test(t)) return new Date(Date.now() - Math.floor(Math.random() * 86400000 * 365)).toISOString().slice(0, 19).replace('T', ' ')
      if (/(json)/.test(t)) return JSON.stringify({ index: idx, tag: statuses[idx % statuses.length] })
      return `sample_${colName}_${idx}`
    }

    // O056: Preview 5 sample mock rows before inserting
    if (req.previewOnly) {
      const previewRows: Record<string, SqlValue>[] = []
      const previewCount = Math.min(Math.max(req.rowCount, 1), 10)
      for (let i = 0; i < previewCount; i++) {
        const row: Record<string, SqlValue> = {}
        for (const c of writableCols) row[c.name] = genVal(c.name, c.dataType, i)
        previewRows.push(row)
      }
      return { rowsInserted: 0, durationMs: Date.now() - start, previewRows }
    }

    let inserted = 0
    const batchSize = 250
    for (let offset = 0; offset < total; offset += batchSize) {
      const end = Math.min(offset + batchSize, total)
      const stmts: string[] = []
      for (let i = offset; i < end; i++) {
        const vals = writableCols.map((c) => formatSqlLiteral(genVal(c.name, c.dataType, i))).join(', ')
        stmts.push(`INSERT INTO ${tbl} (${colList}) VALUES (${vals});`)
      }
      await driver.executeInTransaction(stmts, req.target.database, req.target.schema)
      inserted += stmts.length
    }
    return { rowsInserted: inserted, durationMs: Date.now() - start }
  }

  /** F058: Dual-track Migration Script Generator (Up + Down) */
  async generateMigration(
    req: SchemaDiffRequest,
    name: string,
    style: 'flyway' | 'prisma' | 'goose'
  ): Promise<MigrationScriptPair> {
    const [upDiff, downDiff] = await Promise.all([
      this.schemaDiff.compare(req),
      this.schemaDiff.compare({
        sourceConnectionId: req.targetConnectionId,
        sourceDatabase: req.targetDatabase,
        sourceSchema: req.targetSchema,
        targetConnectionId: req.sourceConnectionId,
        targetDatabase: req.sourceDatabase,
        targetSchema: req.sourceSchema
      })
    ])
    const ts = new Date().toISOString().replace(/[-:T]/g, '').slice(0, 14)
    const slug = name.trim().replace(/[^a-zA-Z0-9_]+/g, '_') || 'schema_change'
    const upFilename =
      style === 'flyway'
        ? `V${ts}__${slug}.sql`
        : style === 'prisma'
          ? `${ts}_${slug}/migration.sql`
          : `${ts}_${slug}.up.sql`
    const downFilename =
      style === 'flyway'
        ? `U${ts}__${slug}.sql`
        : style === 'prisma'
          ? `${ts}_${slug}/down.sql`
          : `${ts}_${slug}.down.sql`

    return {
      name: slug,
      style,
      upFilename,
      downFilename,
      upSql: upDiff.allSyncSql.join('\n') || '-- No forward schema changes detected.',
      downSql: downDiff.allSyncSql.join('\n') || '-- No rollback schema changes detected.'
    }
  }

  /** F059: Run a saved scheduled backup/export job immediately */
  async runScheduledJobNow(jobId: string): Promise<string> {
    const job = this.store.listScheduledJobs().find((j) => j.id === jobId)
    if (!job) throw new Error('Scheduled job not found.')
    const stamp = new Date().toISOString().replace(/[:.]/g, '-')
    const outPath = job.targetPath.replace(/(\.\w+)?$/, `_${stamp}$1`)
    try {
      if (job.jobType === 'backup') {
        const res = await this.runBackup({
          connectionId: job.connectionId,
          database: job.database,
          filePath: outPath.endsWith('.sql') || outPath.endsWith('.gz') ? outPath : `${outPath}.sql`,
          compressGzip: outPath.endsWith('.gz')
        })
        this.store.saveScheduledJob({ ...job, lastRunAt: Date.now(), lastStatus: `OK (${res.bytesWritten}B)` })
        return `Backup written to ${res.filePath}`
      }
      const driver = await this.connections.ensureConnected(job.connectionId)
      const q = await driver.executeQuery({
        queryId: `job-${randomUUID().slice(0, 6)}`,
        database: job.database,
        sql: job.sql || 'SELECT 1'
      })
      writeFileSync(outPath, JSON.stringify(q.rows, null, 2), 'utf8')
      this.store.saveScheduledJob({ ...job, lastRunAt: Date.now(), lastStatus: `OK (${q.rowCount} rows)` })
      return `Exported ${q.rowCount} rows to ${outPath}`
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err)
      this.store.saveScheduledJob({ ...job, lastRunAt: Date.now(), lastStatus: `ERR: ${msg}` })
      throw err
    }
  }

  startScheduler(): void {
    if (this.schedulerTimer) return
    this.schedulerTimer = setInterval(() => {
      const jobs = this.store.listScheduledJobs().filter((j) => j.enabled)
      for (const job of jobs) {
        // Simple hourly/daily cadence check based on cronExpr keywords or elapsed interval
        const intervalMs = job.cronExpr.includes('* * * *') ? 60 * 60 * 1000 : 24 * 60 * 60 * 1000
        if (!job.lastRunAt || Date.now() - job.lastRunAt >= intervalMs) {
          void this.runScheduledJobNow(job.id).catch(() => undefined)
        }
      }
    }, 60 * 1000)
    this.schedulerTimer.unref()
  }

  stopScheduler(): void {
    if (this.schedulerTimer) {
      clearInterval(this.schedulerTimer)
      this.schedulerTimer = null
    }
  }
}
