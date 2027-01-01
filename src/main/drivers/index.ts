import type { DbType } from '@shared/types'
import type { DbDriver } from './base'
import { MySqlDriver } from './mysql'
import { PostgresDriver } from './postgres'
import { SqliteDriver } from './sqlite'

export function createDriver(dbType: DbType): DbDriver {
  switch (dbType) {
    case 'sqlite':
      return new SqliteDriver()
    case 'mysql':
      return new MySqlDriver()
    case 'postgres':
      return new PostgresDriver()
    default: {
      const exhaustive: never = dbType
      throw new Error(`Unsupported database type: ${String(exhaustive)}`)
    }
  }
}

export type { DbDriver } from './base'
