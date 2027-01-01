import type { DbType } from '@shared/types'
import type { DbDriver } from './base'
import { ClickHouseDriver } from './clickhouse'
import { DuckDbDriver, ExternalPackageDriver, MariaDbDriver, TiDbDriver } from './extended-drivers'
import { MySqlDriver } from './mysql'
import { PostgresDriver } from './postgres'
import { RedisDriver } from './redis'
import { SqliteDriver } from './sqlite'

export function createDriver(dbType: DbType): DbDriver {
  switch (dbType) {
    case 'sqlite':
      return new SqliteDriver()
    case 'mysql':
      return new MySqlDriver()
    case 'mariadb':
      return new MariaDbDriver()
    case 'tidb':
      return new TiDbDriver()
    case 'postgres':
      return new PostgresDriver()
    case 'redis':
      return new RedisDriver()
    case 'clickhouse':
      return new ClickHouseDriver()
    case 'duckdb':
      return new DuckDbDriver()
    case 'mongodb':
      return new ExternalPackageDriver('mongodb')
    case 'mssql':
      return new ExternalPackageDriver('mssql')
    case 'oracle':
      return new ExternalPackageDriver('oracle')
    default: {
      const exhaustive: never = dbType
      throw new Error(`Unsupported database type: ${String(exhaustive)}`)
    }
  }
}

export type { DbDriver } from './base'
