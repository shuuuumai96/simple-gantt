# 開発ガイド

このドキュメントは `simple-gantt` の開発・ビルド・テスト・環境変数に関するリファレンスです。

## リポジトリ構成

Bun workspaces によるモノレポ構成です。

- `frontend`: SvelteKit アプリ（UI、`@sveltejs/adapter-static` で SPA fallback `200.html` を生成）
- `backend`: Hono + Prisma + SQLite API
- `shared`: frontend / backend で共有する Zod スキーマと型（`@simple-gantt/shared`）
- `prisma`: Prisma スキーマ（`prisma/schema.prisma`）とシードスクリプト（`prisma/seed.ts`）

フロントエンドのディレクトリ配置ルールは [frontend/docs/directory-structure.md](../frontend/docs/directory-structure.md) を参照してください。

## セットアップ

```sh
bun install
cp backend/.env.example backend/.env
cp frontend/.env.example frontend/.env
bun run prisma:generate
bun run prisma:push
bun run prisma:seed
```

`bun install` 実行時に Git の `core.hooksPath` が `.githooks` に設定され、pre-commit hook が有効になります。

## 開発コマンド

```sh
# frontend / backend を同時起動
bun run dev

# 個別起動
bun run frontend:dev
bun run backend:dev
```

## Build / Start / Preview

ワークスペース全体から実行する場合:

```sh
bun run build        # svelte-kit sync + vite build
bun run build:strict # lint + check + build
bun run start        # vite preview (0.0.0.0:4173)
bun run preview      # vite preview (デフォルト設定)
bun run preview:lan  # vite preview (0.0.0.0:4173)
```

フロントエンド個別コマンド（`frontend:build`, `frontend:build:strict`, `frontend:start`, `frontend:preview`, `frontend:preview:lan`）も同じ挙動です。

## Lint / Format / Check / Test

```sh
bun run lint   # Prettier チェック + ESLint
bun run format # Prettier 自動整形
bun run fix    # ESLint --fix + Prettier
bun run check  # svelte-check + backend/shared/root の tsc --noEmit
bun run test   # frontend (Vitest + Playwright) + backend (Vitest)
```

パッケージ単位でも実行できます（`frontend:lint`, `frontend:format`, `frontend:check`, `frontend:test`, `backend:lint`, `backend:format`, `backend:check`, `backend:test`, `shared:lint`, `shared:format`, `shared:check`）。

## Prisma

```sh
bun run prisma:generate
bun run prisma:push
bun run prisma:seed
```

Prisma の設定はリポジトリ直下の `prisma.config.ts`、スキーマは `prisma/schema.prisma` を参照します。

## `shared` パッケージの使い方

`shared/src/tasks.ts` に共通スキーマと型をまとめています。frontend / backend の両方から `@simple-gantt/shared/tasks` を import して利用します。

- ワークスペース: `Workspace`, `WorkspaceMeta`, `CreateWorkspaceInput`, `UpdateWorkspaceInput`, `UnlockWorkspaceInput`, `workspaceSchema`, `workspaceMetaSchema`, `createWorkspaceSchema`, `updateWorkspaceSchema`, `unlockWorkspaceSchema`
- タスク: `Task`, `CreateTaskInput`, `UpdateTaskInput`, `ImportTaskItem`, `ImportTasksResult`, `createTaskSchema`, `updateTaskSchema`, `reorderTasksSchema`, `importTasksSchema`
- プロジェクト: `Project`, `ProjectSummary`, `CreateProjectInput`, `UpdateProjectInput`, `createProjectSchema`, `updateProjectSchema`, `reorderProjectsSchema`
- ユーザー: `User`, `UserSummary`, `CreateUserInput`, `UpdateUserInput`, `createUserSchema`, `updateUserSchema`

## 同期間隔の環境変数

frontend のデフォルトポーリング間隔は `frontend/.env` で調整できます。

- `VITE_SYNC_POLL_INTERVAL_MS`: 共通のポーリング間隔 (ms)
- `VITE_GANTT_SYNC_POLL_INTERVAL_MS`: ガント画面のポーリング間隔 (ms)

`VITE_GANTT_SYNC_POLL_INTERVAL_MS` が優先され、未指定時は `VITE_SYNC_POLL_INTERVAL_MS`、さらに未指定時は `15000ms` が使われます。

## Docker 構成

`compose.yaml` は次の 3 サービスで構成されています。

- `gateway` (nginx): 外部公開用の入口（`APP_PORT`, デフォルト `8080`）、静的ファイル配信と `/api` のリバースプロキシを兼任
- `backend` (Hono + Prisma + SQLite): 起動時に SQLite の `journal_mode=WAL` を有効化
- `db-migrate`: 起動時に `prisma db push` を実行
