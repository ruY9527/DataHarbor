import { getEngineSpec } from '@shared/db-registry'
import type { DbType } from '@shared/types'
import type { DbDriver } from './base'
import { ClickHouseDriver } from './clickhouse'
import { ElasticsearchDriver } from './elasticsearch'
import { DuckDbDriver, ExternalPackageDriver, MariaDbDriver, TiDbDriver } from './extended-drivers'
import { MemcachedDriver, UniversalHttpDriver } from './http-protocol-drivers'
import { MySqlDriver } from './mysql'
import { PostgresDriver } from './postgres'
import { RedisDriver } from './redis'
import { SqliteDriver } from './sqlite'

export function createDriver(dbType: DbType): DbDriver {
  if (dbType === 'mariadb') return new MariaDbDriver()
  if (dbType === 'tidb' || dbType === 'oceanbase' || dbType === 'starrocks' || dbType === 'doris') {
    return new TiDbDriver()
  }

  const family = getEngineSpec(dbType).protocolFamily
  switch (family) {
    case 'sqlite':
      return new SqliteDriver()
    case 'mysql':
      return new MySqlDriver()
    case 'postgres':
      return new PostgresDriver()
    case 'duckdb':
      return new DuckDbDriver()
    case 'redis':
      return new RedisDriver()
    case 'memcached':
      return new MemcachedDriver()
    case 'clickhouse':
      return new ClickHouseDriver()
    case 'elasticsearch':
      return new ElasticsearchDriver()
    case 'http_rest':
      return new UniversalHttpDriver(dbType)
    case 'external':
      return new ExternalPackageDriver(dbType)
    default: {
      const exhaustive: never = family
      throw new Error(`Unsupported protocol family: ${String(exhaustive)}`)
    }
  }
}

export type { DbDriver } from './base'
