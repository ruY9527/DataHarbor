# DataHarbor 100 项现有功能深度优化规划（O001–O100）

> 基于已落地的 **F001–F400** 全部功能与当前代码库现状，从**交互质感、跨模块联动、容错体验、效率闭环**四个维度系统规划 **10 大板块 × 10 项 = 100 项优化**。每一项均精准绑定现有模块与功能编号。

---

## 一、顶栏导航、布局与标签页体验优化（O001–O010）

- [x] **O001** 顶栏工具入口分组收拢菜单 (`TopBar.tsx`)
- [x] **O002** 三栏与上下编辑器拖拽调宽并记忆 (`App.tsx`)
- [x] **O003** 标签页右键完整管理菜单 (`App.tsx` / F290)
- [x] **O004** 标签页拖拽重排与环境色条 (`App.tsx` / F290)
- [x] **O005** 状态栏实时显示临时写窗口倒计时 (`StatusBar.tsx` / F113)
- [x] **O006** 状态栏常驻手动事务未提交红点 (`StatusBar.tsx` / F050/F130)
- [x] **O007** 演示隐私模式全局视觉遮蔽生效 (`ObjectExplorer` / F185)
- [x] **O008** 工作区切换未保存变更保护 (`FeatureHubModal` / F092)
- [x] **O009** Toast 通知去重与长错误点击展开 (`App.tsx`)
- [x] **O010** 全局快捷键统一说明卡（`?`） (`Modals.tsx` / F094)

---

## 二、连接管理、驱动稳定性与安全护栏优化（O011–O020）

- [x] **O011** 连接弹窗按引擎动态裁剪表单字段 (`ConnectionModal` / F001–F008)
- [x] **O012** 连接测试失败智能排障指引 (`ConnectionModal` / `ConnectionManager`)
- [x] **O013** 连接心跳断线指数退避自动重连 (`connection-manager.ts`)
- [x] **O014** SSH 多跳与 `~/.ssh/config` 弹窗一键填入 (`ConnectionModal` / F012)
- [x] **O015** HTTP / SOCKS5 代理配置直通连接弹窗 (`ConnectionModal` / F013)
- [x] **O016** AWS RDS IAM 鉴权直通连接弹窗 (`ConnectionModal` / F015)
- [x] **O017** 危险 SQL 确认弹窗改为内置模态框 (`workbench.ts` / F016/F111)
- [x] **O018** 应用锁屏快捷键（`Ctrl+Shift+L`）与顶栏锁按钮 (`App.tsx` / F018)
- [x] **O019** 审计日志多维筛选与点击查看完整详情 (`FeatureHubModal` / F019/F119)
- [x] **O020** `.dhbundle` 加密包导入冲突合并策略弹窗 (`FeatureHubModal` / F020/F120)

---

## 三、对象浏览器与元数据缓存优化（O021–O030）

- [x] **O021** 对象树顶部内置实时过滤搜索框 (`ObjectExplorer`)
- [x] **O022** 收藏夹置顶折叠区直连对象树 (`ObjectExplorer` / F027)
- [x] **O023** 表右键菜单一键直达高频纯功能 (`ObjectExplorer` / F221/F222/F229/F029)
- [x] **O024** 扩展对象分组直接渲染在对象树 (`ObjectExplorer` / F021–F025)
- [x] **O025** Redis Key 命名空间折叠树直入对象树 (`ObjectExplorer` / F001/F101)
- [x] **O026** 表节点悬停元数据速览卡 (`ObjectExplorer` / F028/F129)
- [x] **O027** 单表级精准元数据缓存失效 (`metadata-cache.ts`)
- [x] **O028** 全局搜索（`Ctrl+P`）全键盘上下选择直达 (`FeatureHubModal` / F026)
- [x] **O029** 对象树节点右键按驱动能力动态裁剪 (`ObjectExplorer` / F010/F110)
- [x] **O030** 对象树表右键「用此表打开 Query Builder / Data Profiling」 (`ObjectExplorer` / F066/F300)

---

## 四、SQL 编辑器智能与编码手感优化（O031–O040）

- [x] **O031** 参数化查询升级为内置多字段填参弹窗 (`workbench.ts` / F032/F128)
- [x] **O032** 输入防抖实时 SQL Linter 诊断徽章 (`SqlEditorPane` / F034/F121)
- [x] **O033** 编辑器工具栏一键「展开 `SELECT *`」与「粘贴转 `IN`」 (`SqlEditorPane` / F201/F202)
- [x] **O034** 区分「执行当前光标单句」与「执行全部语句」 (`SqlEditorPane` / F031)
- [x] **O035** 本地 `.sql` 标签页显示路径与未保存 `*` 标 (`SqlEditorPane` / `App.tsx` / F037)
- [x] **O036** 编辑器工具栏下拉查看与恢复历史快照 (`SqlEditorPane` / F038/F127)
- [x] **O037** 自定义字号/字体实时响应编辑器 (`SqlEditorPane` / F093)
- [x] **O038** SQL 报错行号自动高亮定位 (`SqlEditorPane`)
- [x] **O039** 表名悬停字段速查浮卡 (`SqlEditorPane` / F389)
- [x] **O040** 自动补全推荐 `JOIN ON` 外键条件 (`SqlEditorPane` / F033)

---

## 五、结果网格与行内编辑体验优化（O041–O050）

- [x] **O041** 结果网格一键切换「行列转置视图」 (`ResultGrid` / F212)
- [x] **O042** 右侧滑出「单行 Record Inspector」编辑抽屉 (`ResultGrid` / F042/F043/F123)
- [x] **O043** 网格底部选区实时聚合统计条 (`ResultGrid` / F047/F124)
- [x] **O044** 统一的多格式复制下拉菜单（全 8 种格式） (`ResultGrid` / F060/F125/F394/F395)
- [x] **O045** 列头右键菜单（固定列 / 隐藏列 / 单位格式化） (`ResultGrid` / F211/F213/F338)
- [x] **O046** 右键「复制当前行生成新行（Duplicate Row）」 (`ResultGrid` / F216)
- [x] **O047** 脱敏单元格点击临时明文查看（15 秒自动重掩码） (`ResultGrid` / F017/F112)
- [x] **O048** 多结果集固定（Pin）与一键 Grid Diff (`ResultGrid` / F048/F122)
- [x] **O049** 可编辑表右键「批量设为 NULL / 查找替换」 (`ResultGrid` / F049/F215)
- [x] **O050** 表数据页同样开启 `Find in grid` 高亮搜索 (`ResultGrid` / F214)

---

## 六、数据导入导出、备份与同步优化（O051–O060）

- [x] **O051** 导入向导交互式字段映射与清洗规则配置 (`FeatureHubModal` / F051/F131)
- [x] **O052** 大 SQL 脚本流式执行实时进度推送 (`data-pipeline.ts` / F052/F132)
- [x] **O053** Export 弹窗支持多表多 Sheet `.xlsx` 导出 (`Modals.tsx` / F053/F133)
- [x] **O054** 逻辑备份弹窗细化选项（选表/仅结构/仅数据/Gzip） (`FeatureHubModal` / F055)
- [x] **O055** 跨库数据同步可视化表单接入 FeatureHub (`FeatureHubModal` / F056/F134)
- [x] **O056** Mock 数据生成器先预览 5 行再批量入库 (`FeatureHubModal` / F057/F135)
- [x] **O057** 定时任务调度器补齐新建表单与可视化 Cron 生成 (`FeatureHubModal` / F059/F268)
- [x] **O058** 剪贴板一键建表自动推断数值/布尔/日期列类型 (`pro-tools-service.ts` / F241)
- [x] **O059** HTTP JSON API 导入支持自定义 Header 与 JSONPath (`pro-tools-service.ts` / F247)
- [x] **O060** 双轨迁移（Up/Down）直通 SchemaDiff 面板 (`SchemaDiffTab.tsx` / F058)

---

## 七、可视化分析、图表与建模优化（O061–O070）

- [x] **O061** 图表一键导出高清 `.svg` / `.png` (`AnalyticsTab` / F061)
- [x] **O062** 图表交互 Tooltip 与柱状图点击下钻 (`AnalyticsTab` / F061/F260)
- [x] **O063** SQL Dashboard 卡片真实渲染与定时自动刷新 (`AnalyticsTab` / F062/F136)
- [x] **O064** Data Profiling 表名改为下拉选择 + 迷你分布条 (`AnalyticsTab` / F066)
- [x] **O065** Pivot Table 补齐行合计/列合计与导出 CSV (`AnalyticsTab` / F068)
- [x] **O066** Schema Docs 一键保存为本地 `.md` / `.html` 文件 (`AnalyticsTab` / F065)
- [x] **O067** Visual Query Builder 支持多表 `JOIN` 与 `GROUP BY` 聚合 (`QueryBuilderTab` / F300)
- [x] **O068** ER 关系图叠加虚拟外键虚线与 DBML 导出 (`ErDiagramTab` / F063/F295/F393)
- [x] **O069** 离线 DDL → ER 图直接可视化渲染画布 (`LabSuiteTab` / F399)
- [x] **O070** GIS 地图预览自动缩放适配经纬度边界与悬停详情 (`AnalyticsTab` / F067)

---

## 八、运维监控、诊断与压测优化（O071–O080）

- [x] **O071** Ops 性能指标实时滚动折线图 (`OpsMonitorTab` / F072/F138)
- [x] **O072** 活动会话慢查询标红与一键 EXPLAIN (`OpsMonitorTab` / F071)
- [x] **O073** 慢查询聚合点击一键送入 SQL 编辑器或 AI 调优 (`OpsMonitorTab` / F073/F084)
- [x] **O074** 索引体检建议 DDL 一键打开执行 (`OpsMonitorTab` / F075)
- [x] **O075** 压测器 A/B 基线保存与提速百分比对比 (`OpsMonitorTab` / F080/F139)
- [x] **O076** 全局统一带搜索的表名自动补全输入框 (`Ops/Gov/Pro/Lab`)
- [x] **O077** 自增溢出预警红/黄/绿可视化进度条 (`ProStudioTab` / F266)
- [x] **O078** 僵尸表与缺失审计列支持勾选批量生成脚本 (`LabSuiteTab` / F344/F350)
- [x] **O079** 用户权限面板可视化 `GRANT` / `REVOKE` 生成器 (`OpsMonitorTab` / F078)
- [x] **O080** 服务器参数 Diff 表格化红绿高亮展示 (`OpsMonitorTab` / F077/F140)

---

## 九、AI 助手与 MCP Server 体验优化（O081–O090）

- [x] **O081** Settings 弹窗 AI Provider 预设一键填充 (`Modals.tsx` / F081)
- [x] **O082** AI 弹窗集成 Schema RAG 自动召回开关与命中徽章 (`Modals.tsx` / F082)
- [x] **O083** AI 弹窗「发送前预览脱敏 Prompt」审核闭环 (`Modals.tsx` / F089/F144)
- [x] **O084** 结果区报错点「AI 修复」自动带入 SQL 与错误信息 (`ResultGrid` → `Modals.tsx` / F083/F141)
- [x] **O085** AI 弹窗支持多轮追问历史与一键插入编辑器 (`Modals.tsx` / F085)
- [x] **O086** AI 弹窗补全全部 8 种专家模式快捷标签 (`Modals.tsx` / F084–F090)
- [x] **O087** AI 设置新增「测试连通性」按钮 (`Modals.tsx` / F081)
- [x] **O088** MCP Server 一键复制 Cursor / Claude / Antigravity 配置 (`CloudNativeTab` / F200)
- [x] **O089** MCP Server 实时调用计数器与最近调用列表 (`mcp-server.ts` / `CloudNativeTab` / F200)
- [x] **O090** 内网 Web 版精简工作台升级为表格渲染 + CSV 下载 (`http-server.ts` / F145)

---

## 十、治理、云原生、协作与实验室闭环优化（O091–O100）

- [x] **O091** PII 扫描结果一键导入为结果网格脱敏规则 (`GovernanceTab` → `ResultGrid` / F152→F017)
- [x] **O092** DQ 规则列表支持单条启停与删除 (`GovernanceTab` / F151)
- [x] **O093** 业务术语表点击一键插入 SQL 编辑器 (`GovernanceTab` / F155)
- [x] **O094** SQL Notebook 支持删除/上下移 Cell 与「运行全部 Cell」 (`NotebookTab` / F181)
- [x] **O095** SQL Runbook 支持多步骤编排与逐条状态灯 (`NotebookTab` / F184)
- [x] **O096** Docker 发现卡片增加「启动 / 停止」与「添加并直连」 (`CloudNativeTab` / F161)
- [x] **O097** 应用窗口全局拖拽本地 CSV/JSON/SQLite 文件即时建连 (`App.tsx` / F180)
- [x] **O098** SQL Lab 单元测试支持增删多条用例组成回归套件 (`LabSuiteTab` / F301)
- [x] **O099** 全库搜数结果点击直达目标表并自动带入 `WHERE` 过滤 (`ProStudioTab` → `ResultGrid` / F291)
- [x] **O100** 最短 `JOIN` 寻路与数据对比支持下拉选表并一键打开执行 (`ProStudioTab` / F231/F298)
