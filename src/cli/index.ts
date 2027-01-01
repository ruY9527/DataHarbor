#!/usr/bin/env node
/**
 * F100: DataHarbor Companion CLI (`dataharbor-cli`)
 * Reuses pure Node.js `src/main/core/` & `src/main/drivers/` with zero Electron dependency.
 *
 * Usage:
 *   dataharbor-cli query --uri sqlite:///path/to.db --sql "SELECT 1"
 *   dataharbor-cli export --uri mysql://user:pass@host/db --sql "SELECT * FROM users" --out users.csv --format csv
 */
import { createDriver } from '../main/drivers'
import { parseConnectionUri } from '../main/core/security-service'
import type { ConnectionConfig, ExportFormat } from '../shared/types'
import { writeFileSync } from 'node:fs'

function parseArg(args: string[], flag: string): string | undefined {
  const idx = args.indexOf(flag)
  return idx >= 0 ? args[idx + 1] : undefined
}

async function main(): Promise<void> {
  const args = process.argv.slice(2)
  const cmd = args[0]
  if (!cmd || cmd === '--help' || cmd === '-h') {
    console.log('DataHarbor CLI v2.0')
    console.log('Commands:')
    console.log('  query  --uri <conn_uri> --sql "<SQL>"')
    console.log('  export --uri <conn_uri> --sql "<SQL>" --out <path> [--format csv|json|ndjson]')
    process.exit(0)
  }

  const uri = parseArg(args, '--uri')
  const sql = parseArg(args, '--sql')
  if (!uri || !sql) {
    console.error('Error: --uri and --sql are required.')
    process.exit(1)
  }

  const parsed = parseConnectionUri(uri)
  const dbType = parsed.dbType ?? 'sqlite'
  const driver = createDriver(dbType)
  const cfg: ConnectionConfig = {
    id: 'cli-temp',
    groupId: null,
    name: parsed.name || 'CLI',
    dbType,
    host: parsed.host || '',
    port: parsed.port || 0,
    username: parsed.username || '',
    defaultDb: parsed.defaultDb || '',
    filePath: parsed.filePath || '',
    envTag: 'local',
    color: '#22c55e',
    readOnly: false,
    sslConfig: parsed.sslConfig,
    createdAt: Date.now(),
    updatedAt: Date.now()
  }

  await driver.connect(cfg, { password: parsed.password })
  try {
    const res = await driver.executeQuery({
      queryId: `cli-${Date.now()}`,
      sql,
      database: cfg.defaultDb || undefined
    })

    if (cmd === 'query') {
      console.log(JSON.stringify({ rowCount: res.rowCount, durationMs: res.durationMs, rows: res.rows }, null, 2))
    } else if (cmd === 'export') {
      const outPath = parseArg(args, '--out')
      const format = (parseArg(args, '--format') as ExportFormat) || 'json'
      if (!outPath) throw new Error('--out is required for export.')
      if (format === 'csv') {
        const cols = res.columns.map((c) => c.name)
        const lines = [cols.join(','), ...res.rows.map((r) => cols.map((c) => JSON.stringify(r[c] ?? '')).join(','))]
        writeFileSync(outPath, lines.join('\n'), 'utf8')
      } else if (format === 'ndjson') {
        writeFileSync(outPath, res.rows.map((r) => JSON.stringify(r)).join('\n'), 'utf8')
      } else {
        writeFileSync(outPath, JSON.stringify(res.rows, null, 2), 'utf8')
      }
      console.log(`Exported ${res.rowCount} rows to ${outPath}`)
    }
  } finally {
    await driver.disconnect()
  }
}

if (require.main === module) {
  void main().catch((err) => {
    console.error(err instanceof Error ? err.message : String(err))
    process.exit(1)
  })
}
