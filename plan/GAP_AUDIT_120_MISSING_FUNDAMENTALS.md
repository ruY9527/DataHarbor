# DataHarbor 核心能力缺口深度梳理清单（共 120 项，G001–G120）

> 你说得完全正确——前面我们在“扩展功能面板”上铺得很宽，但对照 **Navicat / DataGrip / DBeaver** 这类真正能替代日常生产的数据库客户端，**最核心、最高频的底层基本功确实漏了超过 100 项**。
>
> 以下是结合当前代码逐文件核查后，梳理出的 **12 大模块 × 10 项 = 120 项真实缺口或半成品**（零水分、全部对应真实源码现状）：

---

## 一、数据库编程对象全生命周期（函数 / 存储过程 / 触发器 / 事件 / 视图）（G001–G010）
> 现状：`metadata-tools.ts` 只查了部分对象名称列表，点开既不能看完整定义、不能改、也不能带参运行。
- [x] **G001** **自定义函数（UDF / Stored Function）完整元数据**：解析并展示入参列表、参数类型、返回值类型、语言（SQL/PLpgSQL）、确定性（DETERMINISTIC）与注释
- [x] **G002** **自定义函数新建 / 编辑 / 删除器**：读取函数源码（`SHOW CREATE FUNCTION` / `pg_get_functiondef`），在独立代码 Tab 中编辑并一键应用 `CREATE OR REPLACE`
- [x] **G003** **函数与存储过程可视化带参运行弹窗**：自动解析 `IN / OUT / INOUT` 参数生成输入表单，执行 `SELECT func(...)` 或 `CALL proc(...)` 并展示返回值与结果集
- [x] **G004** **存储过程（Stored Procedure）源码查看、编辑与重建**：支持多结果集返回与 `DELIMITER` 自动处理
- [x] **G005** **触发器（Trigger）完整定义查看、新建向导与启用/禁用开关**：支持 `BEFORE/AFTER` + `INSERT/UPDATE/DELETE` 绑定表与源码编辑
- [x] **G006** **MySQL 定时事件（Event Scheduler）完整管理**：查看 `event_scheduler` 状态、新建/修改/启用/禁用/删除定时事件
- [x] **G007** **视图（View）源码编辑器与可更新性检测**：直接修改视图定义并一键保存，支持查看视图依赖的底层基表
- [x] **G008** **物化视图（Materialized View）管理**：PostgreSQL / ClickHouse / Oracle 物化视图展示、一键 `REFRESH MATERIALIZED VIEW [CONCURRENTLY]`
- [x] **G009** **序列（Sequence）完整属性面板**：查看与修改当前值、步长、最小值、最大值、缓存与循环策略（`ALTER SEQUENCE` / `setval`）
- [x] **G010** **对象浏览器中编程对象右键菜单闭环**：支持查看 DDL、编辑源码、运行、复制名称、重命名、删除、查看依赖关系

## 二、表设计器（TableDesigner）缺失的核心建表/改表能力（G011–G020）
> 现状：`TableDesigner.tsx` 目前只能改列名、类型、可空、默认值、主键和基础索引，远远不够日常改表。
- [x] **G011** **外键（Foreign Key）可视化编辑器**：添加/修改/删除外键，配置引用表、引用列、`ON DELETE` / `ON UPDATE`（CASCADE / SET NULL / RESTRICT）
- [x] **G012** **CHECK 约束与 UNIQUE 约束可视化标签页**：查看、添加、删除表级 CHECK 表达式与唯一约束
- [x] **G013** **列顺序拖拽重排**：MySQL 自动生成 `MODIFY COLUMN ... AFTER col` / `FIRST`
- [x] **G014** **表注释（Table Comment）与列注释（Column Comment）在线编辑**：修改后生成对应 `COMMENT` DDL
- [x] **G015** **表级选项配置面板**：MySQL 存储引擎（InnoDB/MyISAM）、默认字符集（utf8mb4）、排序规则（utf8mb4_0900_ai_ci）、自增起始值
- [ ] **G016** **数据类型独立长度 / 精度 / 小数位 / UNSIGNED / ZEROFILL 控件**：不用手拼 `DECIMAL(12,4) UNSIGNED`
- [x] **G017** **生成列 / 虚拟列（Generated Columns）支持**：`GENERATED ALWAYS AS (...) STORED | VIRTUAL`
- [ ] **G018** **索引高级选项**：索引类型（BTREE / HASH / FULLTEXT / GIN / GIST / BRIN）、前缀长度、排序方向（ASC/DESC）、部分索引 `WHERE` 条件
- [x] **G019** **分区表（Partitioning）可视化查看与管理**：查看 RANGE / LIST / HASH 分区列表、新增分区、清理历史分区（`TRUNCATE/DROP PARTITION`）
- [ ] **G020** **安全改列重命名与默认值清除**：区分“未修改默认值”和“显式设为 `NULL`/空字符串/表达式（如 `CURRENT_TIMESTAMP`）”

## 三、数据库级与 Schema 级日常管理操作（G021–G030）
> 现状：对象树里只能看已有数据库列表，连“右键新建数据库 / 删库 / 新建 PG Schema”都做不了。
- [x] **G021** **右键新建数据库弹窗**：支持选择字符集、排序规则、PostgreSQL Template 与 Owner
- [x] **G022** **修改数据库属性与安全删库（需二次输入库名确认）**
- [x] **G023** **PostgreSQL Schema 节点树与管理**：对象树按 `Database → Schema → Tables/Views/Functions/...` 分层展示，支持新建/重命名/删除 Schema
- [x] **G024** **系统库过滤开关**：支持一键隐藏/显示 `information_schema`、`performance_schema`、`mysql`、`sys`、`pg_catalog`
- [ ] **G025** **表空间（Tablespace）浏览器**：查看各表空间路径、大小占用与包含对象
- [ ] **G026** **数据库与表磁盘容量统计视图**：精确区分数据大小、索引大小、碎片空间（`data_free`）与预估行数
- [ ] **G027** **对象树多级局部刷新**：支持仅刷新单个表/单个 Schema/单个分组，不必整库重载
- [ ] **G028** **全局搜索结果一键定位展开对象树节点**：点搜索结果自动展开并滚动高亮左侧对应表/列/函数
- [ ] **G029** **连接卡片与数据库节点展示精确引擎版本号徽章**（如 `MySQL 8.0.36` / `PG 16.2`）
- [ ] **G030** **数据库默认字符集与时区信息一键查看**

## 四、用户、角色与细粒度权限管理（DCL）（G031–G040）
> 现状：完全没有可视化用户与权限管理模块，DBA/开发只能手写 `CREATE USER` / `GRANT`。
- [x] **G031** **数据库用户 / 角色列表浏览器**：展示 Host/账号、登录权限、超级用户标记、密码过期状态与锁定状态
- [x] **G032** **可视化新建 / 编辑 / 删除用户与角色向导**
- [ ] **G033** **用户改密与认证插件切换**（如 MySQL `caching_sha2_password` ⇄ `mysql_native_password`）
- [ ] **G034** **库级 / 表级 / 列级权限矩阵勾选器**：可视化勾选 `SELECT / INSERT / UPDATE / DELETE / ALTER / DROP / EXECUTE` 并预览 `GRANT`/`REVOKE` SQL
- [ ] **G035** **查看账号生效权限（`SHOW GRANTS` / PG 角色继承权限展开）**
- [ ] **G036** **PostgreSQL 角色成员继承关系管理（`GRANT role TO user`）**
- [ ] **G037** **PostgreSQL 行级安全策略（RLS Policy）查看与编辑器**
- [ ] **G038** **账号一键锁定 / 解锁（`ACCOUNT LOCK / UNLOCK` / `NOLOGIN`）**
- [ ] **G039** **账号资源配额配置**（最大并发连接数、每小时最大查询/更新数）
- [ ] **G040** **强制账号仅允许 SSL/TLS 连接（`REQUIRE SSL`）配置**

## 五、主流数据库专属高级对象与数据结构缺失（G041–G050）
> 现状：各数据库特有对象几乎未暴露。
- [ ] **G041** **PostgreSQL 自定义枚举（`ENUM`）查看与在线追加值（`ALTER TYPE ... ADD VALUE`）**
- [ ] **G042** **PostgreSQL `DOMAIN` 与复合类型（Composite Type）浏览器**
- [ ] **G043** **PostgreSQL 插件（`Extension`）可视化安装、升级与卸载**（如 `pgvector`、`postgis`、`pg_stat_statements`）
- [ ] **G044** **PostgreSQL 分区子表自动折叠挂载到父表下**（避免几百张按月分区表刷屏淹没对象树）
- [ ] **G045** **PostgreSQL 外部表（FDW）与逻辑复制 `Publication / Subscription` 查看**
- [ ] **G046** **MySQL `SHOW ENGINE INNODB STATUS` 结构化解析视图**（死锁详情、Buffer Pool 命中率、IO 线程）
- [ ] **G047** **SQLite `ATTACH DATABASE` 多库挂载与 `STRICT` / `WITHOUT ROWID` 表支持**
- [ ] **G048** **Redis 全数据结构专属编辑器**：Hash 键值表、List 列表增删、Set 集合、ZSet 有序集合（带 Score 排序）、Stream 消费组
- [ ] **G049** **Redis `Pub/Sub` 实时频道订阅与消息发布调试台**
- [ ] **G050** **ClickHouse 副本状态、Merge 队列、Parts 碎片与 ZooKeeper/Keeper 状态查看**

## 六、SQL 编辑器核心生产力短板（G051–G060）
> 现状：多条 SQL 同时运行会丢弃前面几条的结果，且缺少现代 IDE 级代码导航。
- [x] **G051** **多条 SQL 语句同时执行返回多个独立结果标签页**（当前 `mysql.ts`/`postgres.ts`/`sqlite.ts` 循环执行后只返回最后一条 `lastResult`！）
- [ ] **G052** **编辑器内实时语法错误波浪红线（Underline Diagnostics）**：不只在顶部按钮看 Lint，而是精确标红出错行列
- [ ] **G053** **`Ctrl+Click` 符号跳转定义**：按住 Ctrl 点击 SQL 里的表名/视图名/函数名直接打开对应表结构或函数源码
- [x] **G054** **代码折叠（Code Folding）**：支持折叠长 CTE、`CREATE TABLE`、多行注释与子查询块
- [x] **G055** **括号匹配高亮、自动闭合引号/括号与多光标列编辑（`Alt+Drag` / `Ctrl+D`）**
- [ ] **G056** **自定义 SQL 格式化偏好设置**：关键字大小写、缩进空格数、逗号前置/后置、最大行宽
- [ ] **G057** **SQL 参数化绑定变量增强**：支持记住历史参数值、选择参数类型（字符串/数字/布尔/NULL/日期）与批量预设
- [ ] **G058** **单条执行范围高亮闪动反馈**：按 `Ctrl+Enter` 时短暂高亮实际被执行的那一段 SQL，避免误执行错语句
- [ ] **G059** **超大 SQL 文件（>50MB）防卡死保护**：自动切换只读流式预览或直接“作为脚本流式执行”，不直接塞进 CodeMirror 内存
- [ ] **G060** **SQL 编辑器与当前 Tab 绑定的执行历史对比**：一键回看当前脚本上一次跑出的结果和耗时

## 七、结果网格（ResultGrid）与富数据类型编辑短板（G061–G070）
> 现状：单元格基本只按纯文本编辑，遇到二进制、JSON、日期、枚举和无主键表体验很弱。
- [ ] **G061** **`BLOB / BYTEA` 二进制单元格文件上传写入与下载另存为**（含 Hex 十六进制查看器）
- [ ] **G062** **图片单元格（PNG/JPG/WebP/SVG）点击大图预览、缩放与下载**
- [ ] **G063** **JSON / JSONB 单元格树形可视化编辑器**：支持折叠节点、校验语法并直接写回单元格
- [ ] **G064** **日期 / 时间 / 时间戳单元格弹出日历与时间选择器**（支持一键填入 `NOW()`）
- [ ] **G065** **布尔 / `ENUM` / 外键单元格下拉选择器**（编辑外键列可直接搜索引用表记录选择）
- [ ] **G066** **多列组合排序（`Shift+Click` 表头按优先级排序，带 `1/2/3` 排序角标）**
- [ ] **G067** **列宽双击边缘自适应内容长度，并按表持久化列宽与列隐藏状态**
- [ ] **G068** **无主键表安全编辑支持**：PostgreSQL 自动利用系统列 `ctid`、SQLite 利用 `rowid` 支持无主键表行内修改
- [ ] **G069** **快捷键直接操作网格**：`Ctrl+S` 提交脏改、`Esc` 撤销当前格修改、`Delete` 置为 `NULL`、方向键像 Excel 一样移动焦点
- [ ] **G070** **结果集多列拖拽分组汇总（前端 Pivot / Group By 统计面板）**

## 八、导入导出与真实备份恢复（Dump / Restore）短板（G071–G080）
> 现状：备份与导入导出偏简单，缺少真实生产常用的完整 Dump/Restore 与 Excel/映射能力。
- [ ] **G071** **完整逻辑备份（Full SQL Dump）**：一次性导出建库 + 建表 + 视图 + 函数 + 存储过程 + 触发器 + 数据，自动加外键检查开关与事务包裹
- [ ] **G072** **大 `.sql` 脚本带实时进度条的流式执行器**：支持逐条读取 GB 级 SQL 文件执行、报错跳过/中止策略与精确行号定位
- [ ] **G073** **真实 Excel (`.xlsx`) 导入与多表导出**（支持选 Sheet、自动推断列类型与日期格式）
- [ ] **G074** **导入字段可视化映射与清洗向导**：支持源列→目标列重映射、忽略列、去空格、空字符串转 `NULL`、日期格式解析
- [ ] **G075** **高速批量导入模式**：支持 `INSERT IGNORE` / `ON DUPLICATE KEY UPDATE` / `ON CONFLICT DO UPDATE` / PostgreSQL `COPY`
- [ ] **G076** **导出文件自动压缩与分卷**：支持 `.sql.gz` / `.csv.zip` 与按行/按 MB 拆分文件
- [ ] **G077** **SQLite 在线热备份 API**（使用 `better-sqlite3` 的 `.backup()` 防止写锁损坏文件）
- [ ] **G078** **定时备份任务真实后台调度与保留份数自动清理**（按 `retentionCount` 自动删除过期旧备份）
- [ ] **G079** **跨库表结构 + 数据一键传输向导（Data Transfer）**：直接把 MySQL 表结构和数据整库迁到 PostgreSQL / SQLite
- [ ] **G080** **导出/导入任务可取消、可暂停并记录完整传输审计日志**

## 九、14 款未真正落地的数据库驱动补实（G081–G090）
> 现状：9 款走 `ExternalPackageDriver` 空壳，5 款缺专属鉴权或原生引擎。
- [ ] **G081** **MongoDB 真实驱动落地**：集合浏览、BSON 文档树编辑、Filter/Sort/Projection 查询与 Aggregation 管道
- [ ] **G082** **SQL Server (MSSQL) 真实驱动落地**：TDS 连接、Schema/表/视图/存储过程、T-SQL `TOP`/`OFFSET FETCH` 分页
- [ ] **G083** **Oracle 真实驱动落地**：Pure-JS Thin Mode（免装 Instant Client）、Service Name / SID、Package / Synonym / Sequence
- [ ] **G084** **国产达梦（DM8）真实驱动落地**：完整模式/表/视图/函数/DDL 浏览与执行
- [ ] **G085** **Cassandra / ScyllaDB 真实驱动落地**：Keyspace / Table 浏览与 CQL 查询执行
- [ ] **G086** **DuckDB 原生引擎落地**：接入原生 DuckDB，真正支持本地 Parquet / Arrow / CSV / JSON 零拷贝 OLAP 查询
- [ ] **G087** **BigQuery 真实 GCP Service Account OAuth2 JWT 鉴权与分页查询**
- [ ] **G088** **Snowflake 真实 Key-Pair JWT / OAuth 鉴权与 SQL API 异步轮询**
- [ ] **G089** **DynamoDB 真实 AWS SigV4 请求签名与 PartiQL / Scan / Query 执行**
- [ ] **G090** **Neo4j 真实 Bolt 协议连接与 Cypher 图结果可视化渲染**

## 十、企业连接管理、安全与认证协议补齐（G091–G100）
> 现状：部分认证方式只在表单收集了凭据，驱动层未执行真实握手；缺少竞品配置迁移。
- [ ] **G091** **连接级高级参数可配**：连接超时、查询超时、连接池大小、Keep-Alive 心跳间隔、字符集、会话时区
- [ ] **G092** **多跳 SSH 跳板机（ProxyJump 链式隧道）与本地 SSH Agent（Windows OpenSSH Agent / Pageant）真实打通**
- [ ] **G093** **Kerberos / GSSAPI 真实认证握手支持**
- [ ] **G094** **Windows NTLM / Active Directory 域账号集成认证支持**
- [ ] **G095** **GCP Service Account JSON 真实签发短期 OAuth2 Access Token**（用于 Cloud SQL / BigQuery / AlloyDB）
- [ ] **G096** **Azure AD / Entra ID 令牌认证支持**（用于 Azure SQL / Azure PG / CosmosDB）
- [x] **G097** **连接只读模式数据库层强制兜底**：开启 Read-Only 时在连接建立后自动执行 `SET SESSION TRANSACTION READ ONLY`（不只靠前端/正则拦截）
- [ ] **G098** **连接测试分阶段网络诊断**：拆分显示 DNS 解析耗时、TCP 握手耗时、TLS 握手耗时、认证耗时与服务端版本号
- [ ] **G099** **一键导入 Navicat (`.ncx`) / DBeaver / DataGrip 现有连接配置**（降低用户迁移门槛）
- [ ] **G100** **连接状态断线后查询自动无感重连并提示是否重跑**

## 十一、事务控制、会话管理与锁诊断闭环（G101–G110）
> 现状：缺少“手动事务模式（AutoCommit Off）”独占物理连接，导致在 SQL 编辑器里手写 `BEGIN` 在连接池模式下可能串连接！
- [ ] **G101** **SQL Tab 独立“手动事务模式（Manual Commit）”开关**：开启后为该 Tab 锁定独占物理连接，防止连接池串会话导致 `BEGIN`/`COMMIT` 失效
- [ ] **G102** **手动事务状态栏指示器**：实时显示当前事务已执行写语句数、持续时长，并提供一键 `Commit` / `Rollback` / `Savepoint` 按钮
- [ ] **G103** **活跃会话管理实时杀进程闭环**：会话列表支持一键 `KILL QUERY`（仅停查询）或 `KILL CONNECTION`（断开会话）并按耗时/状态筛选
- [ ] **G104** **实时锁等待拓扑图**：基于 `performance_schema.data_lock_waits` / `pg_blocking_pids()` 精确展示“谁阻塞了谁”及对应 SQL
- [ ] **G105** **服务端慢查询日志 / `pg_stat_statements` Top SQL 一键拉取与转入 EXPLAIN 分析**
- [ ] **G106** **服务器系统变量（`SHOW VARIABLES` / `pg_settings`）实时搜索、高亮非默认值与在线修改**
- [ ] **G107** **MySQL 进程死锁历史（`LATEST DETECTED DEADLOCK`）结构化高亮查看**
- [ ] **G108** **事务隔离级别（Read Committed / Repeatable Read / Serializable）Tab 级快捷切换**
- [ ] **G109** **SQL 执行统计详情卡**：展示网络耗时 vs 服务端执行耗时、扫描行数、临时表/磁盘排序警告
- [ ] **G110** **查询取消（Cancel）覆盖全部长耗时操作**：包括导出、导入、表统计与全库搜索

## 十二、桌面端工程体验、国际化与真实质量保障（G111–G120）
> 现状：大量 UI 文案中英混杂、缺少真实数据库集成测试与端到端 UI 自动化测试。
- [ ] **G111** **全应用 100% 中英文双语 i18n 统一**（清理当前大量硬编码英文弹窗与中英混杂文案）
- [ ] **G112** **关闭 Tab / 退出应用前防丢失拦截弹窗**：检测到未保存 SQL、未提交表格修改或未提交手动事务时二次确认
- [ ] **G113** **内存水位保护与大结果集自动回收**：切换多个大结果集 Tab 时限制内存占用，防止 Electron 渲染进程 OOM 崩溃
- [ ] **G114** **快捷键全局自定义编辑器与冲突检测**（支持一键切换 Navicat / DataGrip / VS Code 键位方案）
- [ ] **G115** **长耗时查询/导出/备份完成系统级桌面通知（OS Notification）**
- [ ] **G116** **系统托盘驻留与多窗口独立工作区**（拖拽 Tab 脱离主窗口放到副屏独立运行）
- [ ] **G117** **绿色便携版真正“零残留”模式**：自动识别可执行文件同级 `data/` 目录存放配置与加密库，U 盘拷走不留痕
- [ ] **G118** **内置离线崩溃日志与性能诊断面板**（查看 IPC 耗时、渲染帧率与驱动连接池状态）
- [ ] **G119** **真实数据库容器集成测试套件**：针对 MySQL 5.7/8.0、PostgreSQL 14/16、Redis 7、ClickHouse、ES 跑真实 CRUD / DDL / 函数 / 事务测试
- [ ] **G120** **Electron Playwright E2E 端到端界面回归测试**：自动化点击验证建连接、展开对象树、自动补全、执行查询、行内编辑与导出全链路
