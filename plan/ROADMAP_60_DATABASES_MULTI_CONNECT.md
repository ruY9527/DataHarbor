# DataHarbor 68 种数据库引擎扩展与 12 种多连接方式实施清单

> 严格遵循协议族驱动架构（Protocol-Family Driver Architecture），覆盖 **9 大类共 68 种数据库** + **12 种统一连接与鉴权方式**，所有敏感凭据经 `safeStorage` 加密。

## 一、12 种统一连接与鉴权方式（M01–M12）
- [x] **M01** Standard TCP (Host + Port + Extra Options)
- [x] **M02** Connection URI / DSN 一键双向解析与表单同步
- [x] **M03** Unix Domain Socket / Windows Named Pipe
- [x] **M04** Local File / `:memory:` / SQLCipher 加密文件
- [x] **M05** HTTP / HTTPS REST Endpoint & Custom Headers
- [x] **M06** Cluster / Multi-Seed / Redis Sentinel / Mongo ReplicaSet / Read-Write Split
- [x] **M07** SSH Tunnel & Multi-Hop ProxyJump（含 `~/.ssh/config` 与 Agent）
- [x] **M08** HTTP / SOCKS5 Proxy + CIDR Bypass
- [x] **M09** TLS / SSL & mTLS 双向证书（CA / Client Cert / Client Key）
- [x] **M10** Cloud IAM / Token / GCP Service Account / AWS SigV4 / Bearer API Key
- [x] **M11** Enterprise Auth（Oracle SID/Service/TNS、MSSQL NTLM/AAD、Redis ACL、Kerberos）
- [x] **M12** Serverless / Pooler 专用模式（PgBouncer / Supabase 6543 / Neon Branch）

## 二、68 种数据库引擎全量接入
- [x] **关系型与国产信创（14 种）**: `mysql`, `mariadb`, `postgres`, `mssql`, `oracle`, `db2`, `hana`, `firebird`, `dameng`, `kingbase`, `opengauss`, `gaussdb`, `oceanbase`, `polardb`
- [x] **分布式 SQL 与 Serverless（12 种）**: `tidb`, `cockroachdb`, `yugabytedb`, `vitess`, `planetscale`, `supabase`, `neon`, `alloydb`, `aurora_mysql`, `aurora_pg`, `citus`, `dolt`
- [x] **嵌入式与边缘数据库（7 种）**: `sqlite`, `sqlcipher`, `duckdb`, `turso`, `cloudflare_d1`, `rqlite`, `spatialite`
- [x] **列式分析与数据仓库（10 种）**: `clickhouse`, `starrocks`, `doris`, `singlestore`, `greenplum`, `redshift`, `trino`, `presto`, `bigquery`, `snowflake`
- [x] **键值存储与内存缓存（6 种）**: `redis`, `valkey`, `dragonfly`, `keydb`, `upstash_redis`, `memcached`
- [x] **文档与宽列 NoSQL（5 种）**: `mongodb`, `couchdb`, `cassandra`, `scylladb`, `dynamodb`
- [x] **全文搜索引擎（3 种）**: `elasticsearch`, `opensearch`, `meilisearch`
- [x] **时序与流式数据库（5 种）**: `timescaledb`, `questdb`, `influxdb`, `tdengine`, `risingwave`
- [x] **图数据库与 AI 向量数据库（6 种）**: `neo4j`, `surrealdb`, `qdrant`, `milvus`, `chromadb`, `weaviate`
