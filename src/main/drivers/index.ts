import type { DbType } from '@shared/types'
import type { DbDriver } from './base'
import { ClickHouseDriver } from './clickhouse'
import { ElasticsearchDriver } from './elasticsearch'
import { DuckDbDriver, ExternalPackageDriver, MariaDbDriver, TiDbDriver } from './extended-drivers'
import { MySqlDriver } from './mysql'
import { PostgresDriver } from './postgres'
import { RedisDriver } from './redis'
import { SqliteDriver } from './sqlite'

export function createDriver(dbType: DbType): DbDriver {
  switch (dbType) {
    case 'sqlite':
    case 'turso':
      return new SqliteDriver()
    case 'mysql':
      return new MySqlDriver()
    case 'mariadb':
      return new MariaDbDriver()
    case 'tidb':
      return new TiDbDriver()
    case 'postgres':
    case 'supabase':
    case 'neon':
      return new PostgresDriver()
    case 'redis':
      return new RedisDriver()
    case 'clickhouse':
      return new ClickHouseDriver()
    case 'duckdb':
      return new DuckDbDriver()
    case 'elasticsearch':
      return new ElasticsearchDriver()
    case 'mongodb':
      return new ExternalPackageDriver('mongodb')
    case 'mssql':
      return new ExternalPackageDriver('mssql')
    case 'oracle':
    case 'neo4j':
    case 'influxdb':
    case 'cassandra':
    case 'bigquery':
    case 'snowflake':
      return new ExternalPackageDriver('oracle')
    default: {
      const exhaustive: never = dbType
      throw new Error(`Unsupported database type: ${String(exhaustive)}`)
    }
  }
}

export type { DbDriver } from './base'
