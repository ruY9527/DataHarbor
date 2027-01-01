import crypto from 'node:crypto'
import { existsSync, readFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import tls from 'node:tls'
import type {
  ConnectionInput,
  DangerousSqlCheck,
  DbType,
  DiscoveredSshHost,
  EnvTag,
  IamAuthConfig,
  SslCertificateInfo
} from '@shared/types'
import { splitSqlStatements } from '../drivers/base'

const DEFAULT_PORTS: Record<DbType, number> = {
  mysql: 3306,
  mariadb: 3306,
  tidb: 4000,
  postgres: 5432,
  sqlite: 0,
  duckdb: 0,
  redis: 6379,
  clickhouse: 8123,
  mongodb: 27017,
  mssql: 1433,
  oracle: 1521,
  elasticsearch: 9200,
  neo4j: 7687,
  influxdb: 8086,
  cassandra: 9042,
  supabase: 5432,
  neon: 5432,
  turso: 0,
  bigquery: 443,
  snowflake: 443
}

/** F011: Parse standard database URIs & JDBC URLs into ConnectionInput */
export function parseConnectionUri(rawUri: string): Partial<ConnectionInput> {
  const trimmed = rawUri.trim()
  if (!trimmed) throw new Error('Connection URI is empty.')

  const normalized = trimmed.replace(/^jdbc:/i, '')

  if (/^(sqlite|file):\/\//i.test(normalized)) {
    const filePath = decodeURIComponent(normalized.replace(/^(sqlite|file):\/\//i, ''))
    return {
      dbType: 'sqlite',
      filePath,
      name: filePath.split(/[\\/]/).pop() || 'SQLite'
    }
  }

  let parsed: URL
  try {
    parsed = new URL(normalized)
  } catch {
    throw new Error('Invalid connection URI format.')
  }

  const proto = parsed.protocol.replace(/:$/, '').toLowerCase()
  const protoMap: Record<string, DbType> = {
    mysql: 'mysql',
    mysql2: 'mysql',
    mariadb: 'mariadb',
    tidb: 'tidb',
    postgres: 'postgres',
    postgresql: 'postgres',
    redis: 'redis',
    rediss: 'redis',
    clickhouse: 'clickhouse',
    mongodb: 'mongodb',
    'mongodb+srv': 'mongodb',
    mssql: 'mssql',
    sqlserver: 'mssql',
    oracle: 'oracle',
    duckdb: 'duckdb'
  }
  const dbType = protoMap[proto]
  if (!dbType) {
    throw new Error(`Unsupported URI protocol: ${proto}`)
  }

  const sslEnabled =
    proto === 'rediss' ||
    parsed.searchParams.get('ssl') === 'true' ||
    parsed.searchParams.get('sslmode') === 'require' ||
    parsed.searchParams.get('sslmode') === 'verify-full'

  const host = parsed.hostname || '127.0.0.1'
  const port = parsed.port ? Number(parsed.port) : DEFAULT_PORTS[dbType]
  const defaultDb = decodeURIComponent(parsed.pathname.replace(/^\//, ''))

  return {
    name: `${host}${defaultDb ? `/${defaultDb}` : ''}`,
    dbType,
    host,
    port,
    username: decodeURIComponent(parsed.username || ''),
    password: decodeURIComponent(parsed.password || ''),
    defaultDb,
    sslConfig: sslEnabled ? { enabled: true, rejectUnauthorized: false } : undefined
  }
}

/** F012: Discover SSH hosts from ~/.ssh/config */
export function discoverSshConfigHosts(): DiscoveredSshHost[] {
  const cfgPath = join(homedir(), '.ssh', 'config')
  if (!existsSync(cfgPath)) return []
  const lines = readFileSync(cfgPath, 'utf8').split(/\r?\n/)
  const hosts: DiscoveredSshHost[] = []
  let current: DiscoveredSshHost | null = null

  for (const rawLine of lines) {
    const line = rawLine.replace(/#.*$/, '').trim()
    if (!line) continue
    const match = line.match(/^(\S+)\s+(.+)$/)
    if (!match) continue
    const key = match[1].toLowerCase()
    const val = match[2].trim()

    if (key === 'host') {
      if (current && current.hostName && !current.alias.includes('*')) {
        hosts.push(current)
      }
      current = { alias: val.split(/\s+/)[0], hostName: '', port: 22, user: 'root' }
    } else if (current) {
      if (key === 'hostname') current.hostName = val
      else if (key === 'port') current.port = Number(val) || 22
      else if (key === 'user') current.user = val
      else if (key === 'identityfile') current.identityFile = val.replace(/^~/, homedir())
      else if (key === 'proxyjump') current.proxyJump = val
    }
  }
  if (current && current.hostName && !current.alias.includes('*')) {
    hosts.push(current)
  }
  return hosts
}

/** F014: Inspect remote TLS certificate */
export function inspectSslCertificate(host: string, port: number): Promise<SslCertificateInfo> {
  return new Promise((resolve, reject) => {
    const sock = tls.connect(
      { host, port, servername: host, rejectUnauthorized: false, timeout: 8000 },
      () => {
        const cert = sock.getPeerCertificate()
        sock.end()
        if (!cert || !cert.valid_to) {
          reject(new Error('No peer TLS certificate presented by server.'))
          return
        }
        const validToDate = new Date(cert.valid_to)
        const daysRemaining = Math.floor((validToDate.getTime() - Date.now()) / (1000 * 60 * 60 * 24))
        const toStr = (v: string | string[] | undefined): string =>
          Array.isArray(v) ? v.join(', ') : v || ''
        resolve({
          subject: toStr(cert.subject?.CN) || JSON.stringify(cert.subject || {}),
          issuer: toStr(cert.issuer?.CN) || JSON.stringify(cert.issuer || {}),
          validFrom: cert.valid_from || '',
          validTo: cert.valid_to || '',
          fingerprint256: cert.fingerprint256 || '',
          daysRemaining,
          expired: daysRemaining < 0
        })
      }
    )
    sock.on('error', (err) => reject(err))
    sock.on('timeout', () => {
      sock.destroy()
      reject(new Error('TLS inspection timed out.'))
    })
  })
}

/** F015: Generate AWS RDS IAM SigV4 authentication token */
export function generateAwsRdsIamToken(
  host: string,
  port: number,
  username: string,
  iam: IamAuthConfig,
  secretAccessKey: string
): string {
  const region = iam.region || 'us-east-1'
  const accessKeyId = iam.accessKeyId || ''
  const now = new Date()
  const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, '')
  const dateStamp = amzDate.slice(0, 8)
  const credentialScope = `${dateStamp}/${region}/rds-db/aws4_request`
  const query = [
    `Action=connect`,
    `DBUser=${encodeURIComponent(username)}`,
    `X-Amz-Algorithm=AWS4-HMAC-SHA256`,
    `X-Amz-Credential=${encodeURIComponent(`${accessKeyId}/${credentialScope}`)}`,
    `X-Amz-Date=${amzDate}`,
    `X-Amz-Expires=900`,
    `X-Amz-SignedHeaders=host`
  ].join('&')

  const canonicalRequest = [
    'GET',
    '/',
    query,
    `host:${host}:${port}\n`,
    'host',
    crypto.createHash('sha256').update('').digest('hex')
  ].join('\n')

  const stringToSign = [
    'AWS4-HMAC-SHA256',
    amzDate,
    credentialScope,
    crypto.createHash('sha256').update(canonicalRequest).digest('hex')
  ].join('\n')

  const hmac = (key: Buffer | string, data: string): Buffer =>
    crypto.createHmac('sha256', key).update(data).digest()

  const kDate = hmac(`AWS4${secretAccessKey}`, dateStamp)
  const kRegion = hmac(kDate, region)
  const kService = hmac(kRegion, 'rds-db')
  const kSigning = hmac(kService, 'aws4_request')
  const signature = crypto.createHmac('sha256', kSigning).update(stringToSign).digest('hex')
  return `${host}:${port}/?${query}&X-Amz-Signature=${signature}`
}

/** F016: Dangerous SQL & Production Write Guard */
export function checkDangerousSql(sql: string, envTag: EnvTag, readOnly: boolean): DangerousSqlCheck {
  const reasons: string[] = []
  const affectedTables = new Set<string>()
  let riskLevel: DangerousSqlCheck['riskLevel'] = 'safe'
  const stmts = splitSqlStatements(sql)

  for (const rawStmt of stmts) {
    const stmt = rawStmt
      .replace(/--.*$/gm, '')
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .trim()
    if (!stmt) continue

    const dropMatch = stmt.match(/^\s*DROP\s+(?:TABLE|DATABASE|SCHEMA|VIEW|INDEX)\s+(?:IF\s+EXISTS\s+)?([`"\[\]\w.]+)/i)
    if (dropMatch) {
      reasons.push(`Destructive DROP statement detected on ${dropMatch[1]}`)
      affectedTables.add(dropMatch[1].replace(/[`"\[\]]/g, ''))
      riskLevel = 'critical'
    }

    const truncMatch = stmt.match(/^\s*TRUNCATE\s+(?:TABLE\s+)?([`"\[\]\w.]+)/i)
    if (truncMatch) {
      reasons.push(`Destructive TRUNCATE statement detected on ${truncMatch[1]}`)
      affectedTables.add(truncMatch[1].replace(/[`"\[\]]/g, ''))
      riskLevel = 'critical'
    }

    const delMatch = stmt.match(/^\s*DELETE\s+FROM\s+([`"\[\]\w.]+)/i)
    if (delMatch) {
      affectedTables.add(delMatch[1].replace(/[`"\[\]]/g, ''))
      if (!/\bWHERE\b/i.test(stmt)) {
        reasons.push(`DELETE without WHERE clause on ${delMatch[1]}`)
        riskLevel = 'critical'
      } else if (/\bWHERE\s+1\s*=\s*1\b/i.test(stmt)) {
        reasons.push(`DELETE with tautology WHERE 1=1 on ${delMatch[1]}`)
        riskLevel = 'critical'
      } else if (envTag === 'prod') {
        reasons.push(`DELETE on production environment (${delMatch[1]})`)
        if (riskLevel === 'safe') riskLevel = 'warn'
      }
    }

    const updMatch = stmt.match(/^\s*UPDATE\s+([`"\[\]\w.]+)/i)
    if (updMatch) {
      affectedTables.add(updMatch[1].replace(/[`"\[\]]/g, ''))
      if (!/\bWHERE\b/i.test(stmt)) {
        reasons.push(`UPDATE without WHERE clause on ${updMatch[1]}`)
        riskLevel = 'critical'
      } else if (envTag === 'prod') {
        reasons.push(`UPDATE on production environment (${updMatch[1]})`)
        if (riskLevel === 'safe') riskLevel = 'warn'
      }
    }

    const alterMatch = stmt.match(/^\s*ALTER\s+TABLE\s+([`"\[\]\w.]+)/i)
    if (alterMatch && envTag === 'prod') {
      affectedTables.add(alterMatch[1].replace(/[`"\[\]]/g, ''))
      reasons.push(`Schema ALTER TABLE on production (${alterMatch[1]})`)
      if (riskLevel === 'safe') riskLevel = 'warn'
    }
  }

  if (readOnly && reasons.length > 0) {
    reasons.unshift('Connection is marked Read-Only.')
    riskLevel = 'critical'
  }

  return {
    isDangerous: riskLevel !== 'safe',
    riskLevel,
    reasons,
    affectedTables: Array.from(affectedTables),
    requiresTableConfirmation: riskLevel === 'critical' || (envTag === 'prod' && reasons.length > 0)
  }
}

/** F018: Master password hashing & timing-safe verification */
export function hashMasterPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex')
  const derived = crypto.scryptSync(password, salt, 32).toString('hex')
  return `scrypt:${salt}:${derived}`
}

export function verifyMasterPassword(password: string, stored: string): boolean {
  const parts = stored.split(':')
  if (parts.length !== 3 || parts[0] !== 'scrypt') return false
  const [, salt, hex] = parts
  const expected = Buffer.from(hex, 'hex')
  const actual = crypto.scryptSync(password, salt, 32)
  if (expected.length !== actual.length) return false
  return crypto.timingSafeEqual(expected, actual)
}

/** F020: AES-256-GCM Encrypted Connection Bundle (.dhbundle) */
export function encryptConnectionBundle(payload: unknown, passphrase: string): string {
  if (!passphrase || passphrase.length < 4) {
    throw new Error('Passphrase must be at least 4 characters.')
  }
  const salt = crypto.randomBytes(16)
  const iv = crypto.randomBytes(12)
  const key = crypto.scryptSync(passphrase, salt, 32)
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv)
  const plaintext = Buffer.from(JSON.stringify(payload), 'utf8')
  const ciphertext = Buffer.concat([cipher.update(plaintext), cipher.final()])
  const authTag = cipher.getAuthTag()
  return JSON.stringify(
    {
      format: 'dataharbor-encrypted-bundle',
      version: 1,
      kdf: 'scrypt',
      cipher: 'aes-256-gcm',
      salt: salt.toString('base64'),
      iv: iv.toString('base64'),
      tag: authTag.toString('base64'),
      data: ciphertext.toString('base64')
    },
    null,
    2
  )
}

export function decryptConnectionBundle<T>(rawJson: string, passphrase: string): T {
  const parsed = JSON.parse(rawJson) as {
    format?: string
    salt: string
    iv: string
    tag: string
    data: string
  }
  if (parsed.format !== 'dataharbor-encrypted-bundle') {
    throw new Error('Unsupported bundle format.')
  }
  const key = crypto.scryptSync(passphrase, Buffer.from(parsed.salt, 'base64'), 32)
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, Buffer.from(parsed.iv, 'base64'))
  decipher.setAuthTag(Buffer.from(parsed.tag, 'base64'))
  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(parsed.data, 'base64')),
    decipher.final()
  ])
  return JSON.parse(decrypted.toString('utf8')) as T
}
