import type { AuthMode, ConnectionMode, DbType } from './types'

export type EngineCategory =
  | 'All'
  | 'Relational'
  | 'NewSQL & Cloud'
  | 'Embedded & Edge'
  | 'Analytical'
  | 'Key-Value'
  | 'NoSQL'
  | 'Search'
  | 'Time-Series'
  | 'Graph & Vector'

export type ProtocolFamily =
  | 'mysql'
  | 'postgres'
  | 'sqlite'
  | 'duckdb'
  | 'redis'
  | 'memcached'
  | 'clickhouse'
  | 'elasticsearch'
  | 'http_rest'
  | 'external'

export interface DbEngineSpec {
  dbType: DbType
  name: string
  subtitle: string
  category: Exclude<EngineCategory, 'All'>
  protocolFamily: ProtocolFamily
  accent: string
  defaultPort: number
  defaultUser: string
  uriSchemes: string[]
  supportedModes: ConnectionMode[]
  supportedAuth: AuthMode[]
  extraFields?: { key: string; label: string; placeholder: string }[]
}

export const ENGINE_CATEGORIES: EngineCategory[] = [
  'All',
  'Relational',
  'NewSQL & Cloud',
  'Embedded & Edge',
  'Analytical',
  'Key-Value',
  'NoSQL',
  'Search',
  'Time-Series',
  'Graph & Vector'
]

/**
 * Single Source of Truth for all 68 supported DataHarbor database engines and their
 * multi-connection & multi-authentication capability matrices.
 */
export const DB_ENGINE_REGISTRY: DbEngineSpec[] = [
  // 1. Relational & Enterprise / Domestic (14)
  {
    dbType: 'mysql',
    name: 'MySQL',
    subtitle: 'Relational · 3306',
    category: 'Relational',
    protocolFamily: 'mysql',
    accent: '#0ea5e9',
    defaultPort: 3306,
    defaultUser: 'root',
    uriSchemes: ['mysql', 'mysql2'],
    supportedModes: ['standard', 'uri', 'socket', 'cluster'],
    supportedAuth: ['password', 'iam_aws', 'mtls', 'none'],
    extraFields: [{ key: 'charset', label: 'Charset', placeholder: 'utf8mb4' }]
  },
  {
    dbType: 'mariadb',
    name: 'MariaDB',
    subtitle: 'Relational · 3306',
    category: 'Relational',
    protocolFamily: 'mysql',
    accent: '#06b6d4',
    defaultPort: 3306,
    defaultUser: 'root',
    uriSchemes: ['mariadb'],
    supportedModes: ['standard', 'uri', 'socket', 'cluster'],
    supportedAuth: ['password', 'mtls', 'none']
  },
  {
    dbType: 'postgres',
    name: 'PostgreSQL',
    subtitle: 'Schema-aware · 5432',
    category: 'Relational',
    protocolFamily: 'postgres',
    accent: '#6366f1',
    defaultPort: 5432,
    defaultUser: 'postgres',
    uriSchemes: ['postgres', 'postgresql'],
    supportedModes: ['standard', 'uri', 'socket', 'pooler', 'cluster'],
    supportedAuth: ['password', 'iam_aws', 'mtls', 'kerberos', 'none'],
    extraFields: [{ key: 'applicationName', label: 'Application Name', placeholder: 'DataHarbor' }]
  },
  {
    dbType: 'mssql',
    name: 'SQL Server',
    subtitle: 'Microsoft TDS · 1433',
    category: 'Relational',
    protocolFamily: 'external',
    accent: '#ef4444',
    defaultPort: 1433,
    defaultUser: 'sa',
    uriSchemes: ['mssql', 'sqlserver'],
    supportedModes: ['standard', 'uri', 'socket'],
    supportedAuth: ['password', 'ntlm', 'token', 'kerberos'],
    extraFields: [{ key: 'instanceName', label: 'Instance / Domain', placeholder: 'SQLEXPRESS' }]
  },
  {
    dbType: 'oracle',
    name: 'Oracle Database',
    subtitle: 'Enterprise OCI · 1521',
    category: 'Relational',
    protocolFamily: 'external',
    accent: '#f97316',
    defaultPort: 1521,
    defaultUser: 'system',
    uriSchemes: ['oracle', 'oracledb'],
    supportedModes: ['standard', 'uri', 'cluster'],
    supportedAuth: ['password', 'mtls', 'kerberos'],
    extraFields: [
      { key: 'serviceName', label: 'Service Name / SID', placeholder: 'ORCLPDB1' },
      { key: 'role', label: 'Role', placeholder: 'NORMAL / SYSDBA' }
    ]
  },
  {
    dbType: 'db2',
    name: 'IBM Db2',
    subtitle: 'Enterprise DRDA · 50000',
    category: 'Relational',
    protocolFamily: 'external',
    accent: '#2563eb',
    defaultPort: 50000,
    defaultUser: 'db2inst1',
    uriSchemes: ['db2', 'ibmdb2'],
    supportedModes: ['standard', 'uri'],
    supportedAuth: ['password', 'kerberos', 'mtls']
  },
  {
    dbType: 'hana',
    name: 'SAP HANA',
    subtitle: 'In-Memory ERP · 30015',
    category: 'Relational',
    protocolFamily: 'external',
    accent: '#0284c7',
    defaultPort: 30015,
    defaultUser: 'SYSTEM',
    uriSchemes: ['hana', 'hdbsql'],
    supportedModes: ['standard', 'uri', 'cluster'],
    supportedAuth: ['password', 'mtls', 'token'],
    extraFields: [{ key: 'tenantDb', label: 'Tenant DB', placeholder: 'HXE' }]
  },
  {
    dbType: 'firebird',
    name: 'Firebird',
    subtitle: 'Lightweight SQL · 3050',
    category: 'Relational',
    protocolFamily: 'external',
    accent: '#ea580c',
    defaultPort: 3050,
    defaultUser: 'SYSDBA',
    uriSchemes: ['firebird'],
    supportedModes: ['standard', 'file', 'uri'],
    supportedAuth: ['password']
  },
  {
    dbType: 'dameng',
    name: '达梦 (DM8)',
    subtitle: '国产企业级 · 5236',
    category: 'Relational',
    protocolFamily: 'external',
    accent: '#dc2626',
    defaultPort: 5236,
    defaultUser: 'SYSDBA',
    uriSchemes: ['dm', 'dameng'],
    supportedModes: ['standard', 'uri', 'cluster'],
    supportedAuth: ['password', 'mtls']
  },
  {
    dbType: 'kingbase',
    name: '人大金仓 (KingbaseES)',
    subtitle: '国产 PG 协议 · 54321',
    category: 'Relational',
    protocolFamily: 'postgres',
    accent: '#b91c1c',
    defaultPort: 54321,
    defaultUser: 'system',
    uriSchemes: ['kingbase', 'kdb'],
    supportedModes: ['standard', 'uri', 'cluster'],
    supportedAuth: ['password', 'mtls']
  },
  {
    dbType: 'opengauss',
    name: 'openGauss',
    subtitle: '国产开源 PG 协议 · 5432',
    category: 'Relational',
    protocolFamily: 'postgres',
    accent: '#1d4ed8',
    defaultPort: 5432,
    defaultUser: 'omm',
    uriSchemes: ['opengauss'],
    supportedModes: ['standard', 'uri', 'cluster'],
    supportedAuth: ['password', 'mtls']
  },
  {
    dbType: 'gaussdb',
    name: '华为云 GaussDB',
    subtitle: '分布式 PG 协议 · 8000',
    category: 'Relational',
    protocolFamily: 'postgres',
    accent: '#e11d48',
    defaultPort: 8000,
    defaultUser: 'root',
    uriSchemes: ['gaussdb'],
    supportedModes: ['standard', 'uri', 'cluster'],
    supportedAuth: ['password', 'mtls', 'token']
  },
  {
    dbType: 'oceanbase',
    name: 'OceanBase',
    subtitle: '分布式 MySQL 模式 · 2881',
    category: 'Relational',
    protocolFamily: 'mysql',
    accent: '#0ea5e9',
    defaultPort: 2881,
    defaultUser: 'root@sys',
    uriSchemes: ['oceanbase'],
    supportedModes: ['standard', 'uri', 'cluster'],
    supportedAuth: ['password', 'mtls'],
    extraFields: [{ key: 'tenant', label: 'Tenant#Cluster', placeholder: 'mysql_tenant#obcluster' }]
  },
  {
    dbType: 'polardb',
    name: '阿里云 PolarDB',
    subtitle: '云原生 MySQL · 3306',
    category: 'Relational',
    protocolFamily: 'mysql',
    accent: '#f97316',
    defaultPort: 3306,
    defaultUser: 'root',
    uriSchemes: ['polardb'],
    supportedModes: ['standard', 'uri', 'cluster'],
    supportedAuth: ['password', 'mtls']
  },

  // 2. Distributed NewSQL & Serverless (12)
  {
    dbType: 'tidb',
    name: 'TiDB / TiDB Cloud',
    subtitle: 'HTAP Distributed · 4000',
    category: 'NewSQL & Cloud',
    protocolFamily: 'mysql',
    accent: '#ec4899',
    defaultPort: 4000,
    defaultUser: 'root',
    uriSchemes: ['tidb'],
    supportedModes: ['standard', 'uri', 'cluster'],
    supportedAuth: ['password', 'mtls']
  },
  {
    dbType: 'cockroachdb',
    name: 'CockroachDB',
    subtitle: 'Geo-Distributed PG · 26257',
    category: 'NewSQL & Cloud',
    protocolFamily: 'postgres',
    accent: '#6366f1',
    defaultPort: 26257,
    defaultUser: 'root',
    uriSchemes: ['cockroachdb', 'cockroach'],
    supportedModes: ['standard', 'uri', 'cluster'],
    supportedAuth: ['password', 'mtls', 'token']
  },
  {
    dbType: 'yugabytedb',
    name: 'YugabyteDB (YSQL)',
    subtitle: 'Distributed PG · 5433',
    category: 'NewSQL & Cloud',
    protocolFamily: 'postgres',
    accent: '#f97316',
    defaultPort: 5433,
    defaultUser: 'yugabyte',
    uriSchemes: ['yugabytedb', 'ysql'],
    supportedModes: ['standard', 'uri', 'cluster'],
    supportedAuth: ['password', 'mtls']
  },
  {
    dbType: 'vitess',
    name: 'Vitess',
    subtitle: 'Sharded MySQL · 15306',
    category: 'NewSQL & Cloud',
    protocolFamily: 'mysql',
    accent: '#eab308',
    defaultPort: 15306,
    defaultUser: 'vt_app',
    uriSchemes: ['vitess'],
    supportedModes: ['standard', 'uri', 'cluster'],
    supportedAuth: ['password', 'mtls'],
    extraFields: [{ key: 'keyspace', label: 'Keyspace@Tablet', placeholder: 'commerce@primary' }]
  },
  {
    dbType: 'planetscale',
    name: 'PlanetScale',
    subtitle: 'Serverless Vitess · 3306',
    category: 'NewSQL & Cloud',
    protocolFamily: 'mysql',
    accent: '#64748b',
    defaultPort: 3306,
    defaultUser: '',
    uriSchemes: ['planetscale'],
    supportedModes: ['standard', 'uri'],
    supportedAuth: ['password', 'token'],
    extraFields: [{ key: 'branch', label: 'Branch', placeholder: 'main' }]
  },
  {
    dbType: 'supabase',
    name: 'Supabase',
    subtitle: 'Direct 5432 / Pooler 6543',
    category: 'NewSQL & Cloud',
    protocolFamily: 'postgres',
    accent: '#10b981',
    defaultPort: 5432,
    defaultUser: 'postgres',
    uriSchemes: ['supabase'],
    supportedModes: ['standard', 'pooler', 'uri'],
    supportedAuth: ['password', 'token']
  },
  {
    dbType: 'neon',
    name: 'Neon Serverless PG',
    subtitle: 'Branching PG · 5432',
    category: 'NewSQL & Cloud',
    protocolFamily: 'postgres',
    accent: '#22c55e',
    defaultPort: 5432,
    defaultUser: 'neondb_owner',
    uriSchemes: ['neon'],
    supportedModes: ['standard', 'pooler', 'uri'],
    supportedAuth: ['password', 'token'],
    extraFields: [{ key: 'endpointId', label: 'Endpoint / Branch ID', placeholder: 'ep-cool-rain-123456' }]
  },
  {
    dbType: 'alloydb',
    name: 'Google AlloyDB',
    subtitle: 'GCP Enterprise PG · 5432',
    category: 'NewSQL & Cloud',
    protocolFamily: 'postgres',
    accent: '#3b82f6',
    defaultPort: 5432,
    defaultUser: 'postgres',
    uriSchemes: ['alloydb'],
    supportedModes: ['standard', 'uri', 'cluster'],
    supportedAuth: ['password', 'gcp_sa', 'mtls']
  },
  {
    dbType: 'aurora_mysql',
    name: 'Amazon Aurora MySQL',
    subtitle: 'Writer / Reader · 3306',
    category: 'NewSQL & Cloud',
    protocolFamily: 'mysql',
    accent: '#f59e0b',
    defaultPort: 3306,
    defaultUser: 'admin',
    uriSchemes: ['aurora-mysql'],
    supportedModes: ['standard', 'uri', 'cluster'],
    supportedAuth: ['password', 'iam_aws', 'mtls']
  },
  {
    dbType: 'aurora_pg',
    name: 'Amazon Aurora PG',
    subtitle: 'Writer / Reader · 5432',
    category: 'NewSQL & Cloud',
    protocolFamily: 'postgres',
    accent: '#f59e0b',
    defaultPort: 5432,
    defaultUser: 'postgres',
    uriSchemes: ['aurora-pg'],
    supportedModes: ['standard', 'uri', 'cluster'],
    supportedAuth: ['password', 'iam_aws', 'mtls']
  },
  {
    dbType: 'citus',
    name: 'Citus Distributed PG',
    subtitle: 'Sharded Postgres · 5432',
    category: 'NewSQL & Cloud',
    protocolFamily: 'postgres',
    accent: '#4f46e5',
    defaultPort: 5432,
    defaultUser: 'postgres',
    uriSchemes: ['citus'],
    supportedModes: ['standard', 'uri', 'cluster'],
    supportedAuth: ['password', 'mtls']
  },
  {
    dbType: 'dolt',
    name: 'Dolt (Git SQL)',
    subtitle: 'Versioned MySQL · 3306',
    category: 'NewSQL & Cloud',
    protocolFamily: 'mysql',
    accent: '#0d9488',
    defaultPort: 3306,
    defaultUser: 'root',
    uriSchemes: ['dolt'],
    supportedModes: ['standard', 'uri'],
    supportedAuth: ['password', 'none'],
    extraFields: [{ key: 'branch', label: 'Dolt Branch', placeholder: 'main' }]
  },

  // 3. Embedded & Edge (7)
  {
    dbType: 'sqlite',
    name: 'SQLite',
    subtitle: 'Local File / :memory:',
    category: 'Embedded & Edge',
    protocolFamily: 'sqlite',
    accent: '#10b981',
    defaultPort: 0,
    defaultUser: '',
    uriSchemes: ['sqlite', 'sqlite3', 'file'],
    supportedModes: ['file', 'uri'],
    supportedAuth: ['none']
  },
  {
    dbType: 'sqlcipher',
    name: 'SQLCipher',
    subtitle: 'AES-256 Encrypted SQLite',
    category: 'Embedded & Edge',
    protocolFamily: 'sqlite',
    accent: '#059669',
    defaultPort: 0,
    defaultUser: '',
    uriSchemes: ['sqlcipher'],
    supportedModes: ['file', 'uri'],
    supportedAuth: ['password']
  },
  {
    dbType: 'duckdb',
    name: 'DuckDB',
    subtitle: 'In-Process OLAP / CSV / JSON',
    category: 'Embedded & Edge',
    protocolFamily: 'duckdb',
    accent: '#eab308',
    defaultPort: 0,
    defaultUser: '',
    uriSchemes: ['duckdb', 'md'],
    supportedModes: ['file', 'uri'],
    supportedAuth: ['none', 'token']
  },
  {
    dbType: 'turso',
    name: 'Turso / LibSQL',
    subtitle: 'Edge SQLite · HTTP / Local',
    category: 'Embedded & Edge',
    protocolFamily: 'http_rest',
    accent: '#06b6d4',
    defaultPort: 443,
    defaultUser: '',
    uriSchemes: ['libsql', 'turso'],
    supportedModes: ['http', 'file', 'uri'],
    supportedAuth: ['token', 'none']
  },
  {
    dbType: 'cloudflare_d1',
    name: 'Cloudflare D1',
    subtitle: 'Edge Serverless SQLite · REST',
    category: 'Embedded & Edge',
    protocolFamily: 'http_rest',
    accent: '#f97316',
    defaultPort: 443,
    defaultUser: '',
    uriSchemes: ['d1', 'cloudflare-d1'],
    supportedModes: ['http'],
    supportedAuth: ['token'],
    extraFields: [
      { key: 'accountId', label: 'Cloudflare Account ID', placeholder: 'acc_xxxx' },
      { key: 'databaseId', label: 'D1 Database UUID', placeholder: 'xxxxxxxx-xxxx-xxxx' }
    ]
  },
  {
    dbType: 'rqlite',
    name: 'rqlite',
    subtitle: 'Raft Distributed SQLite · 4001',
    category: 'Embedded & Edge',
    protocolFamily: 'http_rest',
    accent: '#0891b2',
    defaultPort: 4001,
    defaultUser: '',
    uriSchemes: ['rqlite'],
    supportedModes: ['http', 'cluster', 'uri'],
    supportedAuth: ['none', 'password', 'token']
  },
  {
    dbType: 'spatialite',
    name: 'SpatiaLite',
    subtitle: 'GIS Embedded SQLite',
    category: 'Embedded & Edge',
    protocolFamily: 'sqlite',
    accent: '#14b8a6',
    defaultPort: 0,
    defaultUser: '',
    uriSchemes: ['spatialite'],
    supportedModes: ['file'],
    supportedAuth: ['none']
  },

  // 4. Analytical & Data Warehouses (10)
  {
    dbType: 'clickhouse',
    name: 'ClickHouse',
    subtitle: 'Columnar OLAP · 8123',
    category: 'Analytical',
    protocolFamily: 'clickhouse',
    accent: '#f59e0b',
    defaultPort: 8123,
    defaultUser: 'default',
    uriSchemes: ['clickhouse', 'ch'],
    supportedModes: ['http', 'standard', 'uri', 'cluster'],
    supportedAuth: ['password', 'token', 'none']
  },
  {
    dbType: 'starrocks',
    name: 'StarRocks',
    subtitle: 'MPP Lakehouse · 9030',
    category: 'Analytical',
    protocolFamily: 'mysql',
    accent: '#6366f1',
    defaultPort: 9030,
    defaultUser: 'root',
    uriSchemes: ['starrocks'],
    supportedModes: ['standard', 'cluster', 'uri'],
    supportedAuth: ['password']
  },
  {
    dbType: 'doris',
    name: 'Apache Doris',
    subtitle: 'Real-Time OLAP · 9030',
    category: 'Analytical',
    protocolFamily: 'mysql',
    accent: '#3b82f6',
    defaultPort: 9030,
    defaultUser: 'root',
    uriSchemes: ['doris'],
    supportedModes: ['standard', 'cluster', 'uri'],
    supportedAuth: ['password']
  },
  {
    dbType: 'singlestore',
    name: 'SingleStore',
    subtitle: 'Real-Time HTAP · 3306',
    category: 'Analytical',
    protocolFamily: 'mysql',
    accent: '#8b5cf6',
    defaultPort: 3306,
    defaultUser: 'admin',
    uriSchemes: ['singlestore', 'memsql'],
    supportedModes: ['standard', 'uri', 'cluster'],
    supportedAuth: ['password', 'token']
  },
  {
    dbType: 'greenplum',
    name: 'Greenplum',
    subtitle: 'MPP Postgres DW · 5432',
    category: 'Analytical',
    protocolFamily: 'postgres',
    accent: '#16a34a',
    defaultPort: 5432,
    defaultUser: 'gpadmin',
    uriSchemes: ['greenplum'],
    supportedModes: ['standard', 'uri'],
    supportedAuth: ['password', 'kerberos', 'mtls']
  },
  {
    dbType: 'redshift',
    name: 'Amazon Redshift',
    subtitle: 'AWS Data Warehouse · 5439',
    category: 'Analytical',
    protocolFamily: 'postgres',
    accent: '#9333ea',
    defaultPort: 5439,
    defaultUser: 'awsuser',
    uriSchemes: ['redshift'],
    supportedModes: ['standard', 'uri'],
    supportedAuth: ['password', 'iam_aws']
  },
  {
    dbType: 'trino',
    name: 'Trino',
    subtitle: 'Federated SQL Engine · 8080',
    category: 'Analytical',
    protocolFamily: 'http_rest',
    accent: '#ec4899',
    defaultPort: 8080,
    defaultUser: 'trino',
    uriSchemes: ['trino'],
    supportedModes: ['http', 'uri'],
    supportedAuth: ['none', 'password', 'token'],
    extraFields: [
      { key: 'catalog', label: 'Catalog', placeholder: 'iceberg' },
      { key: 'schema', label: 'Schema', placeholder: 'default' }
    ]
  },
  {
    dbType: 'presto',
    name: 'PrestoDB',
    subtitle: 'Distributed Query · 8080',
    category: 'Analytical',
    protocolFamily: 'http_rest',
    accent: '#0ea5e9',
    defaultPort: 8080,
    defaultUser: 'presto',
    uriSchemes: ['presto'],
    supportedModes: ['http', 'uri'],
    supportedAuth: ['none', 'password', 'token'],
    extraFields: [{ key: 'catalog', label: 'Catalog', placeholder: 'hive' }]
  },
  {
    dbType: 'bigquery',
    name: 'Google BigQuery',
    subtitle: 'GCP Serverless DW · REST',
    category: 'Analytical',
    protocolFamily: 'http_rest',
    accent: '#2563eb',
    defaultPort: 443,
    defaultUser: '',
    uriSchemes: ['bigquery', 'bq'],
    supportedModes: ['http', 'uri'],
    supportedAuth: ['gcp_sa', 'token'],
    extraFields: [
      { key: 'projectId', label: 'GCP Project ID', placeholder: 'my-gcp-project' },
      { key: 'location', label: 'Dataset Location', placeholder: 'US' }
    ]
  },
  {
    dbType: 'snowflake',
    name: 'Snowflake',
    subtitle: 'Cloud Data Platform · REST',
    category: 'Analytical',
    protocolFamily: 'http_rest',
    accent: '#38bdf8',
    defaultPort: 443,
    defaultUser: '',
    uriSchemes: ['snowflake'],
    supportedModes: ['http', 'uri'],
    supportedAuth: ['token', 'password', 'mtls'],
    extraFields: [
      { key: 'account', label: 'Account Locator', placeholder: 'xy12345.us-east-1' },
      { key: 'warehouse', label: 'Warehouse', placeholder: 'COMPUTE_WH' },
      { key: 'role', label: 'Role', placeholder: 'ACCOUNTADMIN' }
    ]
  },

  // 5. Key-Value & Memory Cache (6)
  {
    dbType: 'redis',
    name: 'Redis',
    subtitle: 'In-Memory KV · 6379',
    category: 'Key-Value',
    protocolFamily: 'redis',
    accent: '#e11d48',
    defaultPort: 6379,
    defaultUser: '',
    uriSchemes: ['redis', 'rediss'],
    supportedModes: ['standard', 'uri', 'cluster', 'socket'],
    supportedAuth: ['none', 'password', 'acl', 'mtls'],
    extraFields: [{ key: 'sentinelMaster', label: 'Sentinel Master (opt)', placeholder: 'mymaster' }]
  },
  {
    dbType: 'valkey',
    name: 'Valkey',
    subtitle: 'Open-Source RESP · 6379',
    category: 'Key-Value',
    protocolFamily: 'redis',
    accent: '#6366f1',
    defaultPort: 6379,
    defaultUser: '',
    uriSchemes: ['valkey', 'valkeys'],
    supportedModes: ['standard', 'uri', 'cluster'],
    supportedAuth: ['none', 'password', 'acl', 'mtls']
  },
  {
    dbType: 'dragonfly',
    name: 'DragonflyDB',
    subtitle: 'Multi-Threaded RESP · 6379',
    category: 'Key-Value',
    protocolFamily: 'redis',
    accent: '#a855f7',
    defaultPort: 6379,
    defaultUser: '',
    uriSchemes: ['dragonfly'],
    supportedModes: ['standard', 'uri'],
    supportedAuth: ['none', 'password', 'acl']
  },
  {
    dbType: 'keydb',
    name: 'KeyDB',
    subtitle: 'Active-Replica RESP · 6379',
    category: 'Key-Value',
    protocolFamily: 'redis',
    accent: '#dc2626',
    defaultPort: 6379,
    defaultUser: '',
    uriSchemes: ['keydb'],
    supportedModes: ['standard', 'uri', 'cluster'],
    supportedAuth: ['none', 'password', 'acl']
  },
  {
    dbType: 'upstash_redis',
    name: 'Upstash Redis',
    subtitle: 'Serverless HTTP REST KV',
    category: 'Key-Value',
    protocolFamily: 'http_rest',
    accent: '#10b981',
    defaultPort: 443,
    defaultUser: '',
    uriSchemes: ['upstash'],
    supportedModes: ['http'],
    supportedAuth: ['token']
  },
  {
    dbType: 'memcached',
    name: 'Memcached',
    subtitle: 'Memory Object Cache · 11211',
    category: 'Key-Value',
    protocolFamily: 'memcached',
    accent: '#16a34a',
    defaultPort: 11211,
    defaultUser: '',
    uriSchemes: ['memcached'],
    supportedModes: ['standard', 'cluster'],
    supportedAuth: ['none', 'password']
  },

  // 6. Document & Wide-Column NoSQL (5)
  {
    dbType: 'mongodb',
    name: 'MongoDB / Atlas',
    subtitle: 'Document Store · 27017',
    category: 'NoSQL',
    protocolFamily: 'external',
    accent: '#22c55e',
    defaultPort: 27017,
    defaultUser: '',
    uriSchemes: ['mongodb', 'mongodb+srv'],
    supportedModes: ['standard', 'uri', 'cluster'],
    supportedAuth: ['none', 'password', 'mtls', 'iam_aws'],
    extraFields: [
      { key: 'authSource', label: 'Auth Source', placeholder: 'admin' },
      { key: 'replicaSet', label: 'Replica Set', placeholder: 'rs0' }
    ]
  },
  {
    dbType: 'couchdb',
    name: 'Apache CouchDB',
    subtitle: 'JSON Document HTTP · 5984',
    category: 'NoSQL',
    protocolFamily: 'http_rest',
    accent: '#dc2626',
    defaultPort: 5984,
    defaultUser: 'admin',
    uriSchemes: ['couchdb'],
    supportedModes: ['http', 'uri'],
    supportedAuth: ['password', 'token', 'none']
  },
  {
    dbType: 'cassandra',
    name: 'Apache Cassandra',
    subtitle: 'Wide-Column CQL · 9042',
    category: 'NoSQL',
    protocolFamily: 'external',
    accent: '#0284c7',
    defaultPort: 9042,
    defaultUser: 'cassandra',
    uriSchemes: ['cassandra'],
    supportedModes: ['cluster', 'standard', 'uri'],
    supportedAuth: ['password', 'mtls', 'none'],
    extraFields: [{ key: 'localDataCenter', label: 'Local DataCenter', placeholder: 'datacenter1' }]
  },
  {
    dbType: 'scylladb',
    name: 'ScyllaDB',
    subtitle: 'Low-Latency CQL · 9042',
    category: 'NoSQL',
    protocolFamily: 'external',
    accent: '#06b6d4',
    defaultPort: 9042,
    defaultUser: 'cassandra',
    uriSchemes: ['scylla', 'scylladb'],
    supportedModes: ['cluster', 'standard', 'uri'],
    supportedAuth: ['password', 'mtls', 'none'],
    extraFields: [{ key: 'localDataCenter', label: 'Local DataCenter', placeholder: 'AWS_US_EAST_1' }]
  },
  {
    dbType: 'dynamodb',
    name: 'Amazon DynamoDB',
    subtitle: 'AWS NoSQL KV/Doc · REST',
    category: 'NoSQL',
    protocolFamily: 'http_rest',
    accent: '#3b82f6',
    defaultPort: 443,
    defaultUser: '',
    uriSchemes: ['dynamodb'],
    supportedModes: ['http'],
    supportedAuth: ['iam_aws', 'apikey'],
    extraFields: [{ key: 'region', label: 'AWS Region', placeholder: 'us-east-1' }]
  },

  // 7. Full-Text Search (3)
  {
    dbType: 'elasticsearch',
    name: 'Elasticsearch',
    subtitle: 'Search & DSL · 9200',
    category: 'Search',
    protocolFamily: 'elasticsearch',
    accent: '#14b8a6',
    defaultPort: 9200,
    defaultUser: 'elastic',
    uriSchemes: ['elasticsearch', 'es'],
    supportedModes: ['http', 'standard', 'uri', 'cluster'],
    supportedAuth: ['none', 'password', 'apikey', 'mtls']
  },
  {
    dbType: 'opensearch',
    name: 'OpenSearch',
    subtitle: 'Open Search Engine · 9200',
    category: 'Search',
    protocolFamily: 'elasticsearch',
    accent: '#0284c7',
    defaultPort: 9200,
    defaultUser: 'admin',
    uriSchemes: ['opensearch'],
    supportedModes: ['http', 'standard', 'uri', 'cluster'],
    supportedAuth: ['password', 'iam_aws', 'apikey', 'mtls']
  },
  {
    dbType: 'meilisearch',
    name: 'Meilisearch',
    subtitle: 'Instant Search · 7700',
    category: 'Search',
    protocolFamily: 'http_rest',
    accent: '#ec4899',
    defaultPort: 7700,
    defaultUser: '',
    uriSchemes: ['meilisearch'],
    supportedModes: ['http'],
    supportedAuth: ['apikey', 'none']
  },

  // 8. Time-Series & Streaming (5)
  {
    dbType: 'timescaledb',
    name: 'TimescaleDB',
    subtitle: 'Hypertable PG · 5432',
    category: 'Time-Series',
    protocolFamily: 'postgres',
    accent: '#eab308',
    defaultPort: 5432,
    defaultUser: 'postgres',
    uriSchemes: ['timescaledb'],
    supportedModes: ['standard', 'uri', 'pooler'],
    supportedAuth: ['password', 'mtls']
  },
  {
    dbType: 'questdb',
    name: 'QuestDB',
    subtitle: 'High-Speed TS PGWire · 8812',
    category: 'Time-Series',
    protocolFamily: 'postgres',
    accent: '#ec4899',
    defaultPort: 8812,
    defaultUser: 'admin',
    uriSchemes: ['questdb'],
    supportedModes: ['standard', 'http', 'uri'],
    supportedAuth: ['password', 'none']
  },
  {
    dbType: 'influxdb',
    name: 'InfluxDB (v2/v3)',
    subtitle: 'Time Series HTTP · 8086',
    category: 'Time-Series',
    protocolFamily: 'http_rest',
    accent: '#8b5cf6',
    defaultPort: 8086,
    defaultUser: 'admin',
    uriSchemes: ['influxdb'],
    supportedModes: ['http', 'uri'],
    supportedAuth: ['token', 'password'],
    extraFields: [
      { key: 'org', label: 'Organization', placeholder: 'my-org' },
      { key: 'bucket', label: 'Bucket', placeholder: 'metrics' }
    ]
  },
  {
    dbType: 'tdengine',
    name: 'TDengine (涛思)',
    subtitle: 'IoT Time-Series · 6041',
    category: 'Time-Series',
    protocolFamily: 'http_rest',
    accent: '#2563eb',
    defaultPort: 6041,
    defaultUser: 'root',
    uriSchemes: ['taos', 'tdengine'],
    supportedModes: ['http', 'uri'],
    supportedAuth: ['password', 'token']
  },
  {
    dbType: 'risingwave',
    name: 'RisingWave',
    subtitle: 'Streaming SQL PGWire · 4566',
    category: 'Time-Series',
    protocolFamily: 'postgres',
    accent: '#06b6d4',
    defaultPort: 4566,
    defaultUser: 'root',
    uriSchemes: ['risingwave'],
    supportedModes: ['standard', 'uri'],
    supportedAuth: ['none', 'password']
  },

  // 9. Graph & AI Vector (6)
  {
    dbType: 'neo4j',
    name: 'Neo4j',
    subtitle: 'Graph Cypher · 7474 / 7687',
    category: 'Graph & Vector',
    protocolFamily: 'http_rest',
    accent: '#3b82f6',
    defaultPort: 7474,
    defaultUser: 'neo4j',
    uriSchemes: ['neo4j', 'neo4j+s', 'bolt'],
    supportedModes: ['http', 'standard', 'uri'],
    supportedAuth: ['password', 'token', 'none']
  },
  {
    dbType: 'surrealdb',
    name: 'SurrealDB',
    subtitle: 'Multi-Model SQL/Graph · 8000',
    category: 'Graph & Vector',
    protocolFamily: 'http_rest',
    accent: '#ec4899',
    defaultPort: 8000,
    defaultUser: 'root',
    uriSchemes: ['surreal', 'surrealdb'],
    supportedModes: ['http', 'uri'],
    supportedAuth: ['password', 'token'],
    extraFields: [{ key: 'namespace', label: 'Namespace', placeholder: 'test' }]
  },
  {
    dbType: 'qdrant',
    name: 'Qdrant',
    subtitle: 'AI Vector Search · 6333',
    category: 'Graph & Vector',
    protocolFamily: 'http_rest',
    accent: '#e11d48',
    defaultPort: 6333,
    defaultUser: '',
    uriSchemes: ['qdrant'],
    supportedModes: ['http', 'uri'],
    supportedAuth: ['apikey', 'none']
  },
  {
    dbType: 'milvus',
    name: 'Milvus / Zilliz',
    subtitle: 'Vector DB REST v2 · 19530',
    category: 'Graph & Vector',
    protocolFamily: 'http_rest',
    accent: '#0ea5e9',
    defaultPort: 19530,
    defaultUser: 'root',
    uriSchemes: ['milvus', 'zilliz'],
    supportedModes: ['http', 'uri'],
    supportedAuth: ['token', 'password', 'none']
  },
  {
    dbType: 'chromadb',
    name: 'ChromaDB',
    subtitle: 'AI Embedding Store · 8000',
    category: 'Graph & Vector',
    protocolFamily: 'http_rest',
    accent: '#f59e0b',
    defaultPort: 8000,
    defaultUser: '',
    uriSchemes: ['chroma', 'chromadb'],
    supportedModes: ['http'],
    supportedAuth: ['none', 'token', 'password']
  },
  {
    dbType: 'weaviate',
    name: 'Weaviate',
    subtitle: 'Vector GraphQL · 8080',
    category: 'Graph & Vector',
    protocolFamily: 'http_rest',
    accent: '#10b981',
    defaultPort: 8080,
    defaultUser: '',
    uriSchemes: ['weaviate'],
    supportedModes: ['http'],
    supportedAuth: ['apikey', 'none']
  }
]

const SPEC_MAP = new Map<DbType, DbEngineSpec>(DB_ENGINE_REGISTRY.map((s) => [s.dbType, s]))

export function getEngineSpec(dbType: DbType): DbEngineSpec {
  return SPEC_MAP.get(dbType) ?? DB_ENGINE_REGISTRY[0]
}

export const DEFAULT_DB_PORTS: Record<DbType, number> = Object.fromEntries(
  DB_ENGINE_REGISTRY.map((s) => [s.dbType, s.defaultPort])
) as Record<DbType, number>
