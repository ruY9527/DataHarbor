import type {
  ConnectionConfig,
  ConnectionSecret,
  ConnectionStatusInfo,
  DatabaseMeta,
  DriverCapabilities,
  ObjectMeta,
  PingResult,
  TableRef,
  TableSchema
} from '@shared/types'
import { createDriver, type DbDriver } from '../drivers'
import { MetadataCache } from './metadata-cache'
import { TunnelManager } from './tunnel-manager'
import { generateAwsRdsIamToken } from './security-service'

export interface ConnectionProvider {
  getConnection(id: string): ConnectionConfig | null
  getConnectionSecret(id: string): ConnectionSecret
}

type StatusListener = (status: ConnectionStatusInfo) => void

/**
 * Pure Node.js connection lifecycle manager with SSH tunnel integration,
 * health-check pings, automatic metadata cache invalidation, and status events.
 */
export class ConnectionManager {
  private readonly drivers = new Map<string, DbDriver>()
  private readonly statuses = new Map<string, ConnectionStatusInfo>()
  private readonly listeners = new Set<StatusListener>()
  private readonly provider: ConnectionProvider
  private readonly cache: MetadataCache
  private readonly tunnels: TunnelManager
  private heartbeatTimer: NodeJS.Timeout | null = null

  constructor(provider: ConnectionProvider, cache: MetadataCache, tunnels: TunnelManager) {
    this.provider = provider
    this.cache = cache
    this.tunnels = tunnels
  }

  startHeartbeat(intervalMs = 60000): void {
    if (this.heartbeatTimer) return
    this.heartbeatTimer = setInterval(() => {
      void this.pingAllActive()
    }, intervalMs)
    this.heartbeatTimer.unref()
  }

  stopHeartbeat(): void {
    if (this.heartbeatTimer) {
      clearInterval(this.heartbeatTimer)
      this.heartbeatTimer = null
    }
  }

  onStatusChange(listener: StatusListener): () => void {
    this.listeners.add(listener)
    return () => this.listeners.delete(listener)
  }

  private emitStatus(status: ConnectionStatusInfo): void {
    this.statuses.set(status.connectionId, status)
    for (const listener of this.listeners) {
      listener(status)
    }
  }

  private async pingAllActive(): Promise<void> {
    for (const [id, driver] of this.drivers.entries()) {
      try {
        const res = await driver.ping()
        this.emitStatus({
          connectionId: id,
          connected: true,
          version: res.version,
          latencyMs: res.latencyMs,
          updatedAt: Date.now()
        })
      } catch (err) {
        this.emitStatus({
          connectionId: id,
          connected: false,
          lastError: err instanceof Error ? err.message : String(err),
          updatedAt: Date.now()
        })
      }
    }
  }

  getStatuses(): ConnectionStatusInfo[] {
    return Array.from(this.statuses.values())
  }

  getDriver(connectionId: string): DbDriver {
    const driver = this.drivers.get(connectionId)
    if (!driver) {
      throw new Error('Connection is not active. Please connect first.')
    }
    return driver
  }

  getConfig(connectionId: string): ConnectionConfig {
    const config = this.provider.getConnection(connectionId)
    if (!config) {
      throw new Error('Connection configuration not found.')
    }
    return config
  }

  async ensureConnected(connectionId: string): Promise<DbDriver> {
    const existing = this.drivers.get(connectionId)
    if (existing) return existing
    await this.connect(connectionId)
    return this.getDriver(connectionId)
  }

  async testConnection(config: ConnectionConfig, secret?: ConnectionSecret): Promise<PingResult> {
    const tempId = `test-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`
    const driver = createDriver(config.dbType)
    let effectiveConfig = config
    let effectiveSecret = secret
    try {
      if (config.iamConfig?.enabled && config.iamConfig.provider === 'aws_rds' && secret?.iamSecretKey) {
        const token = generateAwsRdsIamToken(
          config.host || '127.0.0.1',
          config.port || (config.dbType === 'postgres' ? 5432 : 3306),
          config.username,
          config.iamConfig,
          secret.iamSecretKey
        )
        effectiveSecret = { ...secret, password: token }
      }
      if (config.sshConfig?.enabled && config.dbType !== 'sqlite') {
        const forwarded = await this.tunnels.openTunnel(
          tempId,
          config.sshConfig,
          config.host || '127.0.0.1',
          config.port || (config.dbType === 'postgres' ? 5432 : 3306),
          effectiveSecret
        )
        effectiveConfig = { ...config, host: forwarded.host, port: forwarded.port }
      } else if (config.proxyConfig?.enabled && config.dbType !== 'sqlite') {
        const forwarded = await this.tunnels.openProxyTunnel(
          tempId,
          config.proxyConfig,
          config.host || '127.0.0.1',
          config.port || (config.dbType === 'postgres' ? 5432 : 3306),
          effectiveSecret?.proxyPassword
        )
        effectiveConfig = { ...config, host: forwarded.host, port: forwarded.port }
      }
      await driver.connect(effectiveConfig, effectiveSecret)
      return await driver.ping()
    } finally {
      await driver.disconnect().catch(() => undefined)
      await this.tunnels.closeTunnel(tempId).catch(() => undefined)
    }
  }

  async connect(connectionId: string): Promise<ConnectionStatusInfo> {
    const config = this.getConfig(connectionId)
    const secret = this.provider.getConnectionSecret(connectionId)

    await this.disconnect(connectionId)

    const driver = createDriver(config.dbType)
    let effectiveConfig = config
    let effectiveSecret = secret
    try {
      if (config.iamConfig?.enabled && config.iamConfig.provider === 'aws_rds' && secret.iamSecretKey) {
        const token = generateAwsRdsIamToken(
          config.host || '127.0.0.1',
          config.port || (config.dbType === 'postgres' ? 5432 : 3306),
          config.username,
          config.iamConfig,
          secret.iamSecretKey
        )
        effectiveSecret = { ...secret, password: token }
      }
      if (config.sshConfig?.enabled && config.dbType !== 'sqlite') {
        const forwarded = await this.tunnels.openTunnel(
          connectionId,
          config.sshConfig,
          config.host || '127.0.0.1',
          config.port || (config.dbType === 'postgres' ? 5432 : 3306),
          effectiveSecret
        )
        effectiveConfig = { ...config, host: forwarded.host, port: forwarded.port }
      } else if (config.proxyConfig?.enabled && config.dbType !== 'sqlite') {
        const forwarded = await this.tunnels.openProxyTunnel(
          connectionId,
          config.proxyConfig,
          config.host || '127.0.0.1',
          config.port || (config.dbType === 'postgres' ? 5432 : 3306),
          effectiveSecret.proxyPassword
        )
        effectiveConfig = { ...config, host: forwarded.host, port: forwarded.port }
      }

      await driver.connect(effectiveConfig, effectiveSecret)
      const ping = await driver.ping()
      this.drivers.set(connectionId, driver)
      const status: ConnectionStatusInfo = {
        connectionId,
        connected: true,
        version: ping.version,
        latencyMs: ping.latencyMs,
        updatedAt: Date.now()
      }
      this.emitStatus(status)
      return status
    } catch (err) {
      await driver.disconnect().catch(() => undefined)
      await this.tunnels.closeTunnel(connectionId).catch(() => undefined)
      const status: ConnectionStatusInfo = {
        connectionId,
        connected: false,
        lastError: err instanceof Error ? err.message : String(err),
        updatedAt: Date.now()
      }
      this.emitStatus(status)
      throw err
    }
  }

  async disconnect(connectionId: string): Promise<void> {
    const existing = this.drivers.get(connectionId)
    this.drivers.delete(connectionId)
    this.cache.invalidateConnection(connectionId)
    if (existing) {
      await existing.disconnect().catch(() => undefined)
    }
    await this.tunnels.closeTunnel(connectionId).catch(() => undefined)
    this.emitStatus({
      connectionId,
      connected: false,
      updatedAt: Date.now()
    })
  }

  async disconnectAll(): Promise<void> {
    this.stopHeartbeat()
    const ids = Array.from(this.drivers.keys())
    await Promise.all(ids.map((id) => this.disconnect(id)))
    await this.tunnels.closeAll()
  }

  capabilities(connectionId: string): DriverCapabilities {
    const active = this.drivers.get(connectionId)
    if (active) return active.capabilities()
    const config = this.getConfig(connectionId)
    return createDriver(config.dbType).capabilities()
  }

  // ---- Metadata helpers with lazy cache ----
  async listDatabases(connectionId: string, refresh = false): Promise<DatabaseMeta[]> {
    if (!refresh) {
      const cached = this.cache.getDatabases(connectionId)
      if (cached) return cached
    }
    const driver = await this.ensureConnected(connectionId)
    const dbs = await driver.listDatabases()
    this.cache.setDatabases(connectionId, dbs)
    return dbs
  }

  async listObjects(
    connectionId: string,
    database: string,
    schema?: string,
    refresh = false
  ): Promise<ObjectMeta[]> {
    if (!refresh) {
      const cached = this.cache.getObjects(connectionId, database, schema)
      if (cached) return cached
    }
    const driver = await this.ensureConnected(connectionId)
    const items = await driver.listObjects(database, schema)
    this.cache.setObjects(connectionId, database, schema, items)
    return items
  }

  async describeTable(
    connectionId: string,
    target: TableRef,
    refresh = false
  ): Promise<TableSchema> {
    if (!refresh) {
      const cached = this.cache.getTableSchema(connectionId, target)
      if (cached) return cached
    }
    const driver = await this.ensureConnected(connectionId)
    const schema = await driver.describeTable(target)
    this.cache.setTableSchema(connectionId, target, schema)
    return schema
  }

  async getTableDdl(connectionId: string, target: TableRef): Promise<string> {
    const driver = await this.ensureConnected(connectionId)
    return driver.getTableDdl(target)
  }
}
