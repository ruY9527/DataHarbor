# DataHarbor 项目总体规划文档

> 定位：基于 **Electron + Node.js + TypeScript** 的轻量级、现代、跨平台桌面数据库管理工具（类 Navicat）。
> 版本：v1.0
> 项目路径：`E:\thesis-code\gemini_env\other_action_solution\DataHarbor`

---

## 1. 项目愿景与产品定位

**DataHarbor**（数据港湾）是一款面向开发者的多数据库连接与查询工作台，核心目标：

- **开箱即用，无额外后端服务**：纯桌面端架构，Electron 主进程直接通过 Node.js 驱动连接数据库（与桌面版 Navicat 一致），双击即用，无需部署服务端。
- **开发丝滑，迭代极快**：全栈单一语言 **TypeScript**，开发阶段通过 `pnpm dev` 启动热更新调试（前端 HMR + 主进程自动重启 + Chrome DevTools），仅在分发时打包 `.exe` / `.dmg`。
- **聚焦高频核心场景**：不盲目追求一次性复刻 Navicat 全部功能，先将 **连接管理、元数据浏览、SQL 编辑执行、结果网格与安全改数** 做到极致。
- **架构预留扩展性**：通过统一的 `DbDriver` 抽象层隔离方言差异，先支持 **MySQL + SQLite**（随后接入 **PostgreSQL**），并在架构上预留未来扩展 Web 服务端版或 AI SQL 助手的口子。

---

## 2. 技术选型

| 层级 | 选型 | 理由 |
| :--- | :--- | :--- |
| **桌面框架** | **Electron** | 主进程内置 Node.js，原生支持 TCP Socket 连接数据库和本地文件读写 |
| **工程构建** | **`electron-vite` + TypeScript** | 统一的 `main / preload / renderer` 构建管线，开箱支持 HMR 与快速重启 |
| **包管理器** | **`pnpm`** | 依赖安装快、磁盘占用低、workspace 友好 |
| **前端框架** | **React 19 + TypeScript** | 生态成熟，复杂工作台 UI 与组件选择最丰富 |
| **状态管理** | **Zustand** | 轻量、无样板代码，适合多标签页、连接树、编辑器会话状态 |
| **样式与组件** | **Tailwind CSS + shadcn/ui** | 现代质感，方便实现深色/浅色主题与高密度桌面端 UI |
| **SQL 编辑器** | **CodeMirror 6**（首选）或 Monaco Editor | 轻量、启动快、语法高亮与自定义补全扩展性好 |
| **数据网格** | **TanStack Table + TanStack Virtual** | 虚拟滚动处理大结果集不卡顿，支持列宽拖拽、排序、固定列、行内编辑 |
| **数据库驱动** | `mysql2` / `better-sqlite3` / `pg` | Node.js 生态最成熟、稳定的驱动方案 |
| **本地元数据存储** | **SQLite**（`better-sqlite3`） | 保存连接配置、分组、标签页恢复、查询历史与 SQL 片段 |
| **凭据安全** | Electron **`safeStorage`**（系统加密） | 调用操作系统钥匙串/DPAPI 加密密码与 SSH 私钥，不存明文 |
| **SSH 隧道（二期）** | `ssh2` | 独立本地端口转发模块，与具体数据库驱动解耦 |
| **图标** | `lucide-react` | 风格统一、轻量清晰的现代图标集 |

---

## 3. 架构设计

### 3.1 总体分层架构

```mermaid
flowchart TD
    subgraph Renderer["渲染进程 (React + TS)"]
        UI1["对象浏览器 (连接/库/表/视图)"]
        UI2["多标签工作区 (SQL编辑器 / 数据网格 / 表设计器)"]
        UI3["底部抽屉 (执行日志 / SQL预览 / 消息)"]
        UI4["命令面板 (Ctrl+K)"]
    end

    subgraph Preload["Preload 安全桥接层 (contextBridge)"]
        Bridge["window.api 强类型 IPC 接口"]
    end

    subgraph Main["主进程 (Node.js + TS)"]
        IPC["IPC Handlers (按模块路由)"]
        CM["ConnectionManager (连接池与会话隔离)"]
        QE["QueryExecutor (异步执行 / 超时 / 取消)"]
        MC["MetadataCache (Schema/表/列缓存)"]
        Vault["VaultService (safeStorage 加密)"]
        Store["LocalStore (app.db 元数据持久化)"]
        Export["ExportEngine (流式导出 CSV/JSON/SQL)"]
        Tunnel["TunnelManager (二期: SSH 隧道)"]
    end

    subgraph Drivers["数据库适配层 (DbDriver 接口)"]
        D1["MySQLDriver (mysql2)"]
        D2["SQLiteDriver (better-sqlite3)"]
        D3["PostgresDriver (pg, 二期)"]
    end

    Renderer <--> Bridge
    Bridge <--> IPC
    IPC --> CM & QE & MC & Vault & Store & Export
    CM --> Tunnel
    CM --> Drivers
    QE --> Drivers
    D1 --> DB1[("MySQL / MariaDB")]
    D2 --> DB2[("SQLite 文件")]
    D3 --> DB3[("PostgreSQL")]
```

### 3.2 核心设计原则

1. **严格进程安全隔离**：开启 `contextIsolation: true`，关闭 `nodeIntegration`，渲染进程**绝不**直接引入 Node/数据库模块，所有操作经 `preload` 暴露的强类型 `window.api` 调用。
2. **统一驱动契约 (`DbDriver`)**：上层 UI 与核心服务不写方言分支，所有 MySQL / SQLite / PostgreSQL 的差异都封装在对应 Driver 内部。
3. **未来可选 Web 扩展性**：将 `src/main/core` 与 `src/main/drivers` 保持为**不依赖 Electron API 的纯 Node.js 模块**（加密、弹窗等通过接口注入）。将来若需要 Web 版，只需把这一层包上 Fastify/Express HTTP 接口即可。

---

## 4. 核心接口契约 (`DbDriver`)

```ts
export type DbType = 'mysql' | 'sqlite' | 'postgres'

export interface DriverCapabilities {
  hasSchemas: boolean           // PostgreSQL 为 true，MySQL/SQLite 为 false
  supportsTransactions: boolean
  supportsCancelQuery: boolean  // 是否支持驱动级中断正在执行的 SQL
  supportsExplainJson: boolean
}

export interface DbDriver {
  readonly type: DbType
  capabilities(): DriverCapabilities

  // 连接生命周期
  connect(config: ConnectionConfig, secret?: ConnectionSecret): Promise<void>
  ping(): Promise<{ version: string; latencyMs: number }>
  disconnect(): Promise<void>

  // 元数据自省（按需懒加载）
  listDatabases(): Promise<DatabaseMeta[]>
  listObjects(db: string, schema?: string): Promise<ObjectMeta[]>
  describeTable(target: TableRef): Promise<TableSchema>
  getTableDdl(target: TableRef): Promise<string>

  // 查询执行与取消
  executeQuery(req: QueryRequest): Promise<QueryResult>
  cancelQuery(queryId: string): Promise<boolean>

  // 安全分页读表
  fetchTablePage(req: PageRequest): Promise<QueryResult>

  // 变更 SQL 生成（先预览，后事务提交）
  buildMutationSql(mutations: CellMutation[], schema: TableSchema): string[]
}
```

---

## 5. UI 工作台布局规划

采用经典的 **三栏 + 底部抽屉** IDE 布局：

```text
+-------------------------------------------------------------------+
| 顶栏: [连接切换] [当前库/Schema] [执行 F5] [停止] [事务] [Ctrl+K] |
+---------------+---------------------------------------------------+
| 对象浏览器    | 标签页: [users (数据)] [query_1.sql*] [orders DDL] |
|               +---------------------------------------------------+
| ▾ Prod-MySQL  |                                                   |
|   ▾ app_db    |  SQL 编辑器 (CodeMirror 6)                        |
|     ▸ Tables  |  -- 语法高亮、选中执行、库表字段补全              |
|     ▸ Views   |                                                   |
| ▾ dev.sqlite  +---------------------------------------------------+
|               |  结果网格 (TanStack Table + Virtual)              |
| [+ 新建连接]  |  [过滤] [排序] [新增] [删除] [预览SQL] [导出]     |
|               +---------------------------------------------------+
|               | 底部抽屉: [消息/耗时] [SQL 执行日志] [执行计划]   |
+---------------+---------------------------------------------------+
| 状态栏: 已连接 | 18ms | 1,000 行 (1/12 页) | UTF-8 | 只读模式     |
+-------------------------------------------------------------------+
```

### 核心体验细节
- **环境色标与只读保护**：支持给连接标记颜色（如生产红、测试黄、本地绿）及只读开关，顶栏与状态栏醒目提示，防止误删生产数据。
- **Dirty Cell 可视化编辑**：表格单元格修改后高亮标记，点击 **「预览 SQL」** 弹出生成的 `INSERT / UPDATE / DELETE` 语句，确认后在事务内提交。
- **无主键表保护**：表无主键时禁用直接行内改数，避免生成误伤多行的 `UPDATE / DELETE`。
- **快捷键体系**：`F5` / `Ctrl+Enter` 执行当前/选中 SQL，`Ctrl+K` 命令面板，`Ctrl+N` 新建查询标签，`Ctrl+S` 保存/提交变更。

---

## 6. 关键工程难点与方案

| 难点 | 解决方案 |
| :--- | :--- |
| **大结果集卡死 / OOM** | 对 `SELECT` 默认附带安全分页（如 `LIMIT 1000`，可配置关闭）；前端使用虚拟滚动只渲染可视区 DOM；全量导出由主进程**流式写盘**，不经过渲染进程内存。 |
| **长耗时查询阻塞与取消** | 为每个执行生成 `queryId`，查询在异步连接中运行；点击「停止」时调用服务端取消指令（如 MySQL `KILL QUERY <threadId>` / PG `pg_cancel_backend`）。 |
| **SQL 智能补全** | 连接后异步拉取库/表清单写入 `MetadataCache`；输入 `FROM` 或 `别名.` 时按需加载字段名，避免首次连接拉取全量字段拖慢速度。 |
| **凭据安全** | SQLite 元数据库**不存明文密码**；密码与 SSH 私钥口令经 Electron `safeStorage` 加密后存储，导出连接配置时默认脱敏。 |
| **SSH 隧道解耦（二期）** | `TunnelManager` 使用 `ssh2` 建立本地随机端口转发，数据库驱动只需连接 `127.0.0.1:<localPort>`。 |
| **连接稳定性与断线重连** | 连接池定期心跳检测；断开后自动重连并向前端状态栏推送状态变化。 |

---

## 7. 本地持久化元数据表设计（`app.db`）

应用数据存放于 Electron `app.getPath('userData')/dataharbor.db`：

1. **`connection_groups`**：连接分组
   - `id`, `name`, `sort_order`, `created_at`
2. **`connections`**：连接配置
   - `id`, `group_id`, `name`, `db_type`, `host`, `port`, `username`, `default_db`, `file_path`（SQLite 用）, `env_tag`, `color`, `read_only`, `ssl_config_json`, `ssh_config_json`, `encrypted_password`（safeStorage 密文）, `created_at`, `updated_at`
3. **`query_tabs`**：多标签页持久化与崩溃恢复
   - `id`, `connection_id`, `database_name`, `title`, `tab_type`, `sql_content`, `cursor_pos`, `sort_order`, `updated_at`
4. **`query_history`**：执行历史记录
   - `id`, `connection_id`, `database_name`, `sql_text`, `status`, `duration_ms`, `rows_affected`, `error_msg`, `executed_at`
5. **`saved_snippets`**：常用 SQL 片段库
   - `id`, `name`, `db_type`, `sql_text`, `tags`, `updated_at`

---

## 8. 目录结构规划

```text
DataHarbor/
├── plan/
│   └── DATAHARBOR_PLAN.md      # 本规划文档
├── src/
│   ├── shared/                 # 主进程与渲染进程共享的类型、常量、IPC 频道名
│   │   ├── types.ts
│   │   └── ipc-channels.ts
│   ├── main/                   # Electron 主进程 (Node.js + TS)
│   │   ├── index.ts            # 应用入口与窗口生命周期
│   │   ├── ipc/                # IPC 处理器（connections, query, metadata, history）
│   │   ├── core/               # 纯 Node 核心逻辑（不直接依赖 Electron）
│   │   │   ├── connection-manager.ts
│   │   │   ├── query-executor.ts
│   │   │   ├── metadata-cache.ts
│   │   │   └── export-engine.ts
│   │   ├── drivers/            # DbDriver 统一接口与具体实现
│   │   │   ├── base.ts
│   │   │   ├── sqlite.ts
│   │   │   ├── mysql.ts
│   │   │   └── postgres.ts     # 二期接入
│   │   └── storage/            # 本地 SQLite 存储与 safeStorage 封装
│   │       ├── local-store.ts
│   │       └── vault.ts
│   ├── preload/
│   │   └── index.ts            # contextBridge 暴露 window.api
│   └── renderer/               # React + TS 前端工作台
│       ├── index.html
│       └── src/
│           ├── main.tsx
│           ├── App.tsx
│           ├── components/
│           │   ├── layout/     # 顶栏、分栏容器、状态栏、底部抽屉
│           │   ├── explorer/   # 对象树、新建/编辑连接弹窗
│           │   ├── editor/     # CodeMirror 6 SQL 编辑器与工具栏
│           │   ├── grid/       # 虚拟滚动结果表格与行内编辑
│           │   └── designer/   # 表结构查看 / 可视化设计器（二期）
│           ├── stores/         # Zustand stores（connections, tabs, ui, history）
│           └── lib/            # 工具函数、快捷键绑定、SQL 格式化
├── electron.vite.config.ts
├── package.json
├── tsconfig.json
└── tsconfig.node.json
```

---

## 9. 分阶段开发路线图（Roadmap）

### Phase 1：最小可用版本（MVP）—— 跑通核心闭环
- [x] 初始化 `electron-vite` + React + TypeScript + Tailwind CSS 工程骨架
- [x] 搭建三栏 + 底部抽屉工作台 UI 与深色/浅色主题
- [x] 实现本地 SQLite `app.db` 持久化与 `safeStorage` 凭据加密
- [x] 定义 `DbDriver` 统一接口，实现 **SQLite** 与 **MySQL** 驱动
- [x] 连接管理：新建 / 编辑 / 删除 / 测试连接 / 分组 / 环境色标
- [x] 对象浏览器：懒加载展开 `连接 → 库 → 表 / 视图 → 字段`
- [x] SQL 编辑器（CodeMirror 6）：语法高亮、多标签页、执行全部/选中 SQL、耗时与错误显示
- [x] 虚拟滚动结果网格：基础分页、列排序、单元格复制、复制为 CSV

### Phase 2：日常主力工具 —— 体验与安全补齐
- [x] 接入 **PostgreSQL** 驱动（支持 Schema 层级树）
- [x] 表格行内编辑：Dirty Cell 标记、新增/删除行、**预览 SQL + 事务提交**、无主键表保护
- [x] 可视化建表/改表设计器、查看 DDL、索引管理
- [x] 查询历史搜索、标签页自动恢复、常用 SQL 片段库
- [x] 流式导出全量数据（CSV / JSON / INSERT SQL）
- [x] **SSH 隧道**支持与只读模式拦截

### Phase 3：差异化进阶 —— 打造个人特色
- [x] 基于 `MetadataCache` 的表名/字段智能补全与 SQL 格式化
- [x] `EXPLAIN` 执行计划可视化
- [x] 表结构对比与数据同步
- [x] ER 关系图（基于 React Flow）
- [x] 可选 AI SQL 助手（自然语言生成 SQL、报错诊断、索引优化建议）
- [x] （可选）抽离 `src/main/core` + `drivers` 作为独立 Node.js HTTP 服务，实现内网 **Web 版**

---

## 10. 开发与发布命令规范

| 场景 | 命令 | 说明 |
| :--- | :--- | :--- |
| 安装依赖 | `pnpm install` | 安装项目全部依赖 |
| 开发调试 | `pnpm dev` | 弹出桌面窗口，前端 HMR 热更新，主进程自动重启，支持 `F12` DevTools |
| 类型检查 | `pnpm typecheck` | 检查 main / preload / renderer 全部 TS 类型 |
| 构建 | `pnpm build` | 编译生产产物 |
| 打包安装包 | `pnpm dist:win` / `pnpm dist:mac` | 通过 `electron-builder` 生成 `.exe` / `.dmg` |

---

## 11. 验收标准（MVP 完成定义）

1. 运行 `pnpm dev` 可正常弹出 DataHarbor 桌面窗口，无报错。
2. 能够成功连接本地 SQLite 文件和远程/本地 MySQL 数据库，重启应用后连接配置保留且密码不以明文存储。
3. 左侧对象树能懒加载展示数据库、表、视图与字段信息。
4. 能在多标签 SQL 编辑器中编写并执行 SQL，错误提示清晰，长查询可点击「停止」中断。
5. 结果网格支持万级行流畅滚动、分页切换及复制 CSV。
