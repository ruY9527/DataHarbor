# AGENTS.md — DataHarbor Engineering Guidelines

This file provides repository context, architectural boundaries, and development rules for AI coding agents working on **DataHarbor**.

## 1. Project Overview
- **Name**: DataHarbor
- **Goal**: Lightweight, modern, cross-platform desktop database client (Navicat-like) built with **Electron + Node.js + TypeScript**.
- **Full Design Doc**: Always consult [`plan/DATAHARBOR_PLAN.md`](plan/DATAHARBOR_PLAN.md) before making architectural changes or starting a new phase.
- **No Separate Backend**: The Electron Main Process runs Node.js and connects directly to databases via TCP or local files.

## 2. Tech Stack
- **Shell & Build**: Electron + `electron-vite` + TypeScript (`pnpm`)
- **Renderer (UI)**: React 19 + TypeScript + Zustand + Tailwind CSS + shadcn/ui + `lucide-react`
- **SQL Editor**: CodeMirror 6
- **Data Grid**: TanStack Table + TanStack Virtual
- **Drivers**: `mysql2` (MySQL/MariaDB), `better-sqlite3` (SQLite), `pg` (PostgreSQL, Phase 2)
- **Local Store & Vault**: SQLite (`better-sqlite3`) for metadata + Electron `safeStorage` for secret encryption
- **SSH Tunnel (Phase 2)**: `ssh2`

## 3. Architecture & Hard Boundaries

```text
src/
├── shared/     # Types, constants, IPC channel names (shared by main/preload/renderer)
├── main/
│   ├── index.ts      # Electron entry & window lifecycle
│   ├── ipc/          # IPC handlers (thin adapters only)
│   ├── core/         # Pure Node.js services (DO NOT import `electron` here)
│   ├── drivers/      # DbDriver interface & implementations (sqlite, mysql, postgres)
│   └── storage/      # Local app.db & safeStorage vault wrapper
├── preload/
│   └── index.ts      # contextBridge exposing strongly-typed `window.api`
└── renderer/         # React workbench UI (NO Node.js / DB imports allowed)
```

### Non-Negotiable Rules
1. **Strict Process Isolation**: Keep `contextIsolation: true` and `nodeIntegration: false`. The renderer communicates **only** through typed `window.api` methods exposed in `src/preload/index.ts`.
2. **Keep `core/` and `drivers/` Electron-Free**: Modules in `src/main/core/` and `src/main/drivers/` must remain pure Node.js/TypeScript with no direct `electron` imports, preserving future reusability as a standalone HTTP server.
3. **Dialect Isolation via `DbDriver`**: Never scatter `if (dbType === 'mysql')` checks in UI or core services. Encapsulate dialect SQL, metadata introspection, pagination, and query cancellation inside `src/main/drivers/*.ts`. Use `DriverCapabilities` to toggle UI features.
4. **Single Source of Truth for IPC**: Define all IPC channel names and request/response payload types in `src/shared/`.

## 4. Security & Data-Safety Rules
1. **No Plaintext Secrets**: Never store database passwords, SSH keys, or passphrases in plaintext inside SQLite, JSON, or logs. Encrypt via `safeStorage` in `src/main/storage/vault.ts`.
2. **SQL Execution Safety**:
   - Inline table edits must track dirty cells, generate previewable SQL via `buildMutationSql`, and commit inside a transaction when confirmed.
   - Disable inline row editing on tables without a primary key.
   - Respect `read_only` connection flags in both UI and main-process execution guards.
3. **Prevent SQL Injection in Internal Queries**: Always parameterize values and properly escape identifiers (backticks for MySQL, double quotes for PostgreSQL/SQLite) inside drivers.
4. **Sanitize Logs & Exports**: Never log credentials. Redact secrets when exporting connection configs.

## 5. Performance & UX Rules
1. **Never Render Full Large Result Sets into the DOM**: Apply safe default pagination (e.g., `LIMIT 1000`, user-overridable) and render rows with TanStack Virtual.
2. **Streaming Exports**: Full-table exports (CSV / JSON / SQL) must stream directly to disk from the Main Process—do not buffer millions of rows in the renderer.
3. **Cancellable Queries**: Assign a `queryId` to every query execution so long-running SQL can be cancelled without freezing the UI.
4. **Lazy Metadata Introspection**: Load databases first, then tables/views on expand, and columns on demand. Cache results in `MetadataCache`.
5. **Preserve IDE Layout**: Maintain the 3-pane + collapsible bottom drawer layout (Object Explorer | Multi-tab Editor + Result Grid | Messages/Logs/Explain).

## 6. Commands
- `pnpm install` — Install dependencies
- `pnpm dev` — Start Electron in dev mode (renderer HMR + main auto-restart + `F12` DevTools)
- `pnpm typecheck` — Run TypeScript checks across main, preload, and renderer
- `pnpm build` — Build production bundle
- `pnpm dist:win` / `pnpm dist:mac` — Package installer with `electron-builder`

## 7. Implementation Workflow & Quality Bar
- Work incrementally following the phases in `plan/DATAHARBOR_PLAN.md` (Phase 1 MVP first: SQLite + MySQL before PostgreSQL/SSH/AI).
- Keep changes minimal and strictly typed—avoid `any` across IPC boundaries.
- Before finishing a coding task:
  1. Run `pnpm typecheck` and ensure zero errors.
  2. Verify no `electron` imports leaked into `src/main/core/` or `src/main/drivers/`, and no Node/DB imports leaked into `src/renderer/`.
  3. Confirm secrets are never written in plaintext or logged.
- Update the checklist in `plan/DATAHARBOR_PLAN.md` when completing phase milestones.
