import { createWriteStream, writeFileSync } from 'node:fs'
import type { ExportRequest, ExportResult, SqlValue } from '@shared/types'
import { formatSqlLiteral, qualifyTable, quoteIdent } from '../drivers/base'
import { ConnectionManager } from './connection-manager'
import { buildMultiSheetXlsxBuffer } from './data-pipeline'

function escapeCsvCell(value: SqlValue): string {
  if (value === null || value === undefined) return ''
  const str = String(value)
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`
  }
  return str
}

/**
 * Streaming export engine.
 * Streams full table / query results directly to disk without buffering in the renderer.
 */
export class ExportEngine {
  private readonly connections: ConnectionManager

  constructor(connections: ConnectionManager) {
    this.connections = connections
  }

  async run(req: ExportRequest): Promise<ExportResult> {
    const start = Date.now()
    const driver = await this.connections.ensureConnected(req.connectionId)
    const batchSize = Math.min(Math.max(req.batchSize ?? 500, 50), 5000)

    const sql = req.sql?.trim()
      ? req.sql.trim()
      : req.target
        ? `SELECT * FROM ${qualifyTable(req.target, driver.type)}`
        : ''
    if (!sql) {
      throw new Error('Either a target table or SQL query is required for export.')
    }

    const tableNameSql = req.target ? qualifyTable(req.target, driver.type) : 'exported_table'

    // F053 + O053: Native OOXML .xlsx export (supports multi-table multi-sheet)
    if (req.format === 'xlsx') {
      const sheets: { name: string; columns: string[]; rows: Record<string, SqlValue>[] }[] = []
      let totalRows = 0
      const collectOne = async (sheetName: string, querySql: string): Promise<void> => {
        let cols: string[] = []
        const collected: Record<string, SqlValue>[] = []
        const cnt = await driver.streamQueryRows(
          {
            sql: querySql,
            database: req.database ?? req.target?.database,
            schema: req.schema ?? req.target?.schema,
            batchSize
          },
          (columns, rows) => {
            if (cols.length === 0) cols = columns
            for (const r of rows) collected.push(r)
          }
        )
        totalRows += cnt
        sheets.push({ name: sheetName, columns: cols, rows: collected })
      }
      await collectOne(req.target?.table || 'Export', sql)
      const db = req.database ?? req.target?.database ?? ''
      for (const extraTable of req.extraTables ?? []) {
        if (extraTable && extraTable !== req.target?.table) {
          const extraSql = `SELECT * FROM ${qualifyTable({ database: db, schema: req.schema ?? req.target?.schema, table: extraTable }, driver.type)}`
          await collectOne(extraTable, extraSql)
        }
      }
      const xlsxBuf = buildMultiSheetXlsxBuffer(sheets)
      writeFileSync(req.filePath, xlsxBuf)
      return {
        filePath: req.filePath,
        rowsExported: totalRows,
        bytesWritten: xlsxBuf.length,
        durationMs: Date.now() - start
      }
    }

    const stream = createWriteStream(req.filePath, { encoding: 'utf8' })
    let bytesWritten = 0
    let wroteHeader = false
    let firstJsonRow = true

    const writeChunk = async (chunk: string): Promise<void> => {
      bytesWritten += Buffer.byteLength(chunk, 'utf8')
      if (!stream.write(chunk)) {
        await new Promise<void>((resolve) => stream.once('drain', resolve))
      }
    }

    try {
      if (req.format === 'json') {
        await writeChunk('[\n')
      } else if (req.format === 'sql') {
        await writeChunk(`-- DataHarbor SQL Export (${driver.type})\n`)
      }

      const rowsExported = await driver.streamQueryRows(
        {
          sql,
          database: req.database ?? req.target?.database,
          schema: req.schema ?? req.target?.schema,
          batchSize
        },
        async (columns, rows) => {
          if (req.format === 'csv') {
            if (!wroteHeader) {
              await writeChunk(`${columns.map((c) => escapeCsvCell(c)).join(',')}\n`)
              wroteHeader = true
            }
            const lines = rows.map((row) =>
              columns.map((col) => escapeCsvCell(row[col] ?? null)).join(',')
            )
            await writeChunk(`${lines.join('\n')}\n`)
          } else if (req.format === 'json') {
            const parts: string[] = []
            for (const row of rows) {
              const prefix = firstJsonRow ? '  ' : ',\n  '
              firstJsonRow = false
              parts.push(`${prefix}${JSON.stringify(row)}`)
            }
            await writeChunk(parts.join(''))
          } else if (req.format === 'ndjson' || req.format === 'parquet_json') {
            const lines = rows.map((row) => JSON.stringify(row))
            await writeChunk(`${lines.join('\n')}\n`)
          } else if (req.format === 'sql') {
            const colList = columns.map((c) => quoteIdent(c, driver.type)).join(', ')
            const lines = rows.map((row) => {
              const valList = columns.map((c) => formatSqlLiteral(row[c] ?? null)).join(', ')
              return `INSERT INTO ${tableNameSql} (${colList}) VALUES (${valList});`
            })
            await writeChunk(`${lines.join('\n')}\n`)
          }
        }
      )

      if (req.format === 'json') {
        await writeChunk('\n]\n')
      }

      await new Promise<void>((resolve, reject) => {
        stream.end((err?: Error | null) => (err ? reject(err) : resolve()))
      })

      return {
        filePath: req.filePath,
        rowsExported,
        bytesWritten,
        durationMs: Date.now() - start
      }
    } catch (err) {
      stream.destroy()
      throw err
    }
  }
}
