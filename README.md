# DataHarbor

> Lightweight, modern, cross-platform desktop database client (Navicat-like) built with **Electron + Node.js + TypeScript**.

DataHarbor runs completely locally with no separate backend service—the Electron Main Process connects directly to databases via native Node.js drivers while keeping strict process isolation.

## Features

### Phase 1 — Core Workbench (MVP)
- **IDE 3-Pane + Collapsible Bottom Drawer Layout** with Dark / Light theme toggle
- **Multi-Database Support**: SQLite (`better-sqlite3`), MySQL / MariaDB (`mysql2`), and PostgreSQL (`pg`)
- **Encrypted Credential Storage**: Local metadata stored in SQLite (`dataharbor.db`); passwords, SSH secrets, and API keys encrypted via OS keychain / DPAPI (`safeStorage`)
- **Connection Management**: Groups, environment color tags (`local` / `dev` / `staging` / `prod`), connection testing, read-only safety switch, and redacted config export
- **Lazy Object Explorer**: Expand `Connection → Database → Tables / Views → Columns` on demand with metadata caching
- **SQL Editor (CodeMirror 6)**: Multi-dialect syntax highlighting, multi-tab workspace with auto-restore, execute all or selected SQL (`F5` / `Ctrl+Enter`), and cancellable queries
- **Virtualized Result Grid (TanStack Table + Virtual)**: Safe default pagination (`LIMIT 1000`), column sorting, filtering, cell copy, and copy as CSV

### Phase 2 — Daily Productivity & Safety
- **PostgreSQL Schema Support**: Introspection across schemas, primary keys, indexes, and foreign keys
- **Safe Inline Row Editing**: Dirty-cell highlighting, add/delete rows, **Preview SQL & Transactional Commit**, and automatic primary-key-less table protection
- **Table Designer & DDL Viewer**: Create/alter columns and indexes, preview generated DDL, and execute changes
- **History & Snippets**: Searchable query execution history, auto-restored tabs, and reusable SQL snippets library
- **Streaming Exports**: Disk-streamed full-table / query exports to **CSV**, **JSON**, or **INSERT SQL** without buffering large result sets in the renderer
- **SSH Tunneling**: Built-in local port forwarding via `ssh2`, decoupled from database drivers
- **Read-Only Guardrails**: Enforced in both the renderer UI and main-process execution layer

### Phase 3 — Advanced Tooling
- **Schema-Aware Autocomplete & SQL Formatting**: Powered by `MetadataCache` and `sql-formatter`
- **`EXPLAIN` Plan Visualizer**: Tree view + raw output for query execution plans
- **Schema Diff & Sync**: Compare two connections/databases and generate sync SQL scripts
- **ER Diagram**: Interactive entity-relationship graph built with `@xyflow/react`
- **Optional AI SQL Assistant**: OpenAI-compatible assistant for NL-to-SQL, error diagnosis, and index suggestions (API key encrypted via `safeStorage`)
- **Optional Standalone HTTP API Server**: Pure Node.js REST wrapper around `src/main/core` + `src/main/drivers` for intranet Web usage

## Architecture

```text
src/
├── shared/     # Shared types, constants, and IPC channel definitions
├── main/
│   ├── index.ts      # Electron entry point & window lifecycle
│   ├── ipc/          # Thin IPC handler adapters
│   ├── core/         # Pure Node.js services (NO `electron` imports)
│   ├── drivers/      # DbDriver contract & sqlite/mysql/postgres drivers (NO `electron` imports)
│   └── storage/      # Local SQLite store & safeStorage vault wrapper
├── preload/
│   └── index.ts      # contextBridge exposing strongly-typed `window.api`
└── renderer/         # React 19 workbench UI (NO Node.js / DB imports)
```

For full engineering rules and roadmap details, see [`AGENTS.md`](AGENTS.md) and [`plan/DATAHARBOR_PLAN.md`](plan/DATAHARBOR_PLAN.md).

## Tech Stack

- **Desktop & Build**: Electron, `electron-vite`, TypeScript, `pnpm`
- **Frontend**: React 19, Zustand, Tailwind CSS v4, `lucide-react`
- **Editor & Data Grid**: CodeMirror 6, TanStack Table, TanStack Virtual, `sql-formatter`
- **Diagrams**: `@xyflow/react`
- **Database & Tunnel**: `better-sqlite3`, `mysql2`, `pg`, `ssh2`

## Getting Started

```bash
# Install dependencies
pnpm install

# Start desktop app in dev mode (renderer HMR + main auto-restart)
pnpm dev

# Typecheck across main, preload, and renderer
pnpm typecheck

# Build production bundle
pnpm build

# Package installers
pnpm dist:win
pnpm dist:mac
```

> **Note for Node 26 users**: If `better-sqlite3` fails to compile native bindings against the host Node version during `pnpm install`, use Node 20/22 LTS or rebuild native modules specifically against the bundled Electron ABI (`electron-builder install-app-deps` / `@electron/rebuild`).

## Keyboard Shortcuts

| Shortcut | Action |
| :--- | :--- |
| `F5` / `Ctrl+Enter` | Run current or selected SQL |
| `Ctrl+N` | New SQL query tab |
| `Ctrl+K` | Open Command Palette |
