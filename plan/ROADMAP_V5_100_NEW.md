# DataHarbor v5.0 — 100 项全新前沿功能深度规划（N001–N100）

> 面向 **DataHarbor v5.0**，严格与既有 F001–F400 及 O001–O100 零重合的 10 大全新赛道 × 10 项 = 100 项前沿能力。

## 一、AI 向量数据库与 Embedding 检索实验室（N001–N010）
- [x] **N001** 向量引擎统一接入（`pgvector` / `sqlite-vec` / Qdrant / Milvus / Chroma）
- [x] **N002** 多距离度量向量相似度检索台（Cosine / L2 / Inner Product）
- [x] **N003** HNSW / IVFFlat 索引参数调优器
- [x] **N004** 2D 向量聚类投影画布（PCA 降维散点图）
- [x] **N005** 文档分块（Chunking）策略实验室
- [x] **N006** 混合检索（BM25 + Vector RRF 融合）调试器
- [x] **N007** ANN 召回率评估器（Recall@K vs 暴力扫描）
- [x] **N008** 向量量化压缩模拟器（FP32 → FP16 / SQ8 / Binary）
- [x] **N009** 语义去重与近似文档聚类器
- [x] **N010** Embedding 模型迁移对比评估（Jaccard@K）

## 二、实时流数据与 CDC 变更捕获工作台（N011–N020）
- [x] **N011** 消息队列 Topic 实时嗅探器（Kafka / Redpanda / NATS / RabbitMQ）
- [x] **N012** 数据库 CDC 变更流时间线（Binlog / WAL）
- [x] **N013** Debezium CDC Connector 向导与 JSON 生成器
- [x] **N014** 流式窗口聚合模拟器（Tumbling / Sliding / Session）
- [x] **N015** Schema Registry 兼容性演进检测器（BACKWARD / FORWARD / FULL）
- [x] **N016** 死信队列（DLQ）分析与批量重放器
- [x] **N017** Consumer Group 消费积压（Lag）监控仪
- [x] **N018** CDC 变更事件转 Webhook 推送测试台
- [x] **N019** 流式背压与吞吐速率波形仪
- [x] **N020** 幂等消费键（Idempotency Key）去重校验器

## 三、数据湖仓一体与列式存储浏览器（N021–N030）
- [x] **N021** Parquet / ORC 列式文件底层解剖器
- [x] **N022** Apache Iceberg 元数据与 Snapshot 时间旅行浏览器
- [x] **N023** Delta Lake `_delta_log` 事务日志检视器
- [x] **N024** 对象存储（S3 / MinIO / OSS / R2）数据湖目录浏览器
- [x] **N025** Iceberg Partition Evolution 可视化器
- [x] **N026** 小文件问题（Small Files）诊断与 Compaction 模拟器
- [x] **N027** Parquet 谓词下推（Min/Max 统计剪枝）可视化
- [x] **N028** 湖仓孤儿文件（Orphan Files）与过期快照清理计算器
- [x] **N029** Apache Arrow IPC / Feather 零拷贝文件检视器
- [x] **N030** 跨存储格式转换器（CSV/JSON ↔ NDJSON/Columnar）

## 四、语义层、指标立方体与多维 OLAP 引擎（N031–N040）
- [x] **N031** dbt 项目浏览器（`models/` + `schema.yml` + DAG 图）
- [x] **N032** 语义层指标模型生成器（MetricFlow / Cube.js YAML）
- [x] **N033** 多维 OLAP 立方体交互台（Roll-up / Drill-down / Slice / Dice）
- [x] **N034** 转化漏斗分析器（Funnel Conversion Studio）
- [x] **N035** 用户留存热力矩阵（Cohort Retention Matrix）
- [x] **N036** 营销多触点归因模型模拟器
- [x] **N037** A/B 实验统计显著性计算器（Z-test / p-value / 95% CI）
- [x] **N038** 同期同比/环比（YoY / MoM / WoW）智能周期对比器
- [x] **N039** 缓慢变化维（SCD Type 1 / 2 / 3）建模与核对器
- [x] **N040** 指标口径异动根因下钻（Adtributor 维度贡献度分析）

## 五、图数据库与知识图谱深度分析台（N041–N050）
- [x] **N041** 力导向交互式知识图谱画布（Force-Directed Graph）
- [x] **N042** 实体 N-Hop 邻域渐进式展开器
- [x] **N043** 图算法工作台（PageRank & 度中心性）
- [x] **N044** 社区发现算法聚类（Louvain / Label Propagation）
- [x] **N045** 最短路径与全路径探查器（Dijkstra / BFS）
- [x] **N046** 循环依赖与资金环路检测器（Cycle Detection）
- [x] **N047** Cypher / Gremlin / GQL 跨图语法转换器
- [x] **N048** 关系表 → 知识图谱（Node/Edge）映射导入器
- [x] **N049** 图本体 Schema（Ontology）可视化设计器
- [x] **N050** RDF / Turtle / JSON-LD 与 Property Graph 双向转换器

## 六、时序物联网（IoT）与可观测性信号台（N051–N060）
- [x] **N051** 高频时序 LTTB 智能降采样引擎
- [x] **N052** 时序断点检测与多策略插值器（LOCF / Linear / Zero）
- [x] **N053** 多通道传感器波形同步对比台
- [x] **N054** FFT 快速傅里叶频谱与周期性分解器
- [x] **N055** 设备状态持续时长（State Duration / MTBF）分析器
- [x] **N056** 动态异常边界检测器（Bollinger Bands / 3σ）
- [x] **N057** PromQL / Flux / InfluxQL 表达式构建与解析器
- [x] **N058** 时序压缩编码收益测算器（Gorilla / Delta-of-Delta / ZSTD）
- [x] **N059** 连续聚合（Continuous Aggregate / Rollup）策略生成器
- [x] **N060** 时间对齐合并器（ASOF JOIN 模拟器）

## 七、零信任加密计算、差分隐私与账本审计（N061–N070）
- [x] **N061** 客户端字段级信封加密（CSFLE AES-256-GCM 透明视图）
- [x] **N062** 盲索引（Blind Index HMAC）密文等值检索生成器
- [x] **N063** 差分隐私（Differential Privacy）噪声发布模拟器
- [x] **N064** K-匿名性（K-Anonymity）与 L-多样性重识别风险审计
- [x] **N065** Merkle Tree 数据集防篡改证明生成与校验器
- [x] **N066** 不可变账本表（Immutable Ledger）哈希链校验器
- [x] **N067** 数据集数字水印（Numeric/Text Watermark）嵌入与溯源
- [x] **N068** 分布保持型合成隐私数据生成器（Gaussian Copula）
- [x] **N069** 密钥轮换（Key Rotation）无停机重加密任务生成器
- [x] **N070** 同态加密 / Paillier 密文求和演示沙盒

## 八、分布式共识、容量规划与云成本 FinOps 引擎（N071–N080）
- [x] **N071** 跨云数据库 TCO 选型与月度成本计算器
- [x] **N072** 单条 SQL 扫描字节与 Serverless 账单预估器
- [x] **N073** 12 个月存储与 IOPS 容量增长预测曲线
- [x] **N074** 分布式分片键（Shard Key）热点倾斜热力图
- [x] **N075** 一致性哈希环（Consistent Hashing Ring）扩缩容模拟器
- [x] **N076** 连接池排队论（M/M/c）容量建模器
- [x] **N077** 多活/主从故障域拓扑与 RPO/RTO 演练模拟器
- [x] **N078** 读写分离延迟敏感 SQL 识别器
- [x] **N079** 云数据库闲置资源与过度配置（Right-Sizing）诊断器
- [x] **N080** 跨区域数据出站（Egress）流量费用估算器

## 九、API 契约、事件驱动与全栈应用脚手架（N081–N090）
- [x] **N081** 数据库 → 完整 GraphQL Server Schema & Resolver 生成器
- [x] **N082** 多框架后端 CRUD 路由脚手架生成器（tRPC / FastAPI / Spring Boot / Go Gin）
- [x] **N083** OpenAPI 3.1 ↔ 数据库表双向同步器
- [x] **N084** gRPC Service + Protobuf RPC 契约生成器
- [x] **N085** 前端管理后台页面生成器（React + TanStack Table + Form）
- [x] **N086** 数据库驱动有限状态机（FSM）设计器
- [x] **N087** 多租户 SaaS 隔离策略生成器（RLS / Shared / Silo）
- [x] **N088** 事件契约（AsyncAPI 3.0）文档生成器
- [x] **N089** Webhook 签名验签（HMAC-SHA256）与重试退避调试台
- [x] **N090** 数据库驱动 Feature Flag / 配置中心脚手架

## 十、数据库 Git 分支协作与沉浸式数据体验（N091–N100）
- [x] **N091** 数据库分支工作流（Dolt / Neon 风格 Branch / Checkout / Merge）
- [x] **N092** CRDT 局域网实时多人 SQL 结对编辑器
- [x] **N093** 语音自然语言查数（Web Speech STT 语音指令台）
- [x] **N094** SQL 物理算子动画数据流可视化器
- [x] **N095** 交互式 SQL 闯关训练场（内置自动判题沙盒）
- [x] **N096** 跨方言正则表达式测试与反向样本生成器
- [x] **N097** 智能业务日历维度表生成器（节假日 / 工作日 / 财年）
- [x] **N098** 多时区与多币种汇率换算基准表工具
- [x] **N099** 无障碍数据自然语言摘要播报器（TTS Accessibility）
- [x] **N100** 硬件安全密钥（WebAuthn / FIDO2）解锁与高危审批签章
