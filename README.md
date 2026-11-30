# simple-gantt (Bun workspaces)

このリポジトリは `Bun workspaces` を使ったモノレポ構成です。

- `frontend`: frontend (SvelteKit)
- `backend`: backend API (Hono + Prisma + SQLite)
- `shared`: frontend / backend で共有するスキーマと型 (`@simple-gantt/shared`)

## アプリケーション概要

`simple-gantt` は、プロジェクト単位でタスクを管理するシンプルなガントチャートアプリです。
主に小規模チームでの利用を想定し、ローカル環境または LAN 内で運用できます。

![simple-gantt の画面](docs/images/screenshot.png)

### 主な機能

- ガント画面でのタスク作成/編集/削除（インスペクター編集・`version` 楽観ロック対応）
- タスクの並び替え、日付変更（後続タスクの自動シフト対応）、進捗管理、直前 Undo
- 複数先行タスクの Finish-to-Start 依存設定と依存違反・遅延タスクの可視化
- 担当ユーザーの割り当てと検索付き担当者フィルタ（大人数メンバー対応）
- タスクの絞り込み (検索・担当者・ステータス・期間)
- CSV / Excel (`.xlsx`) の一括取込 (ID一致更新/新規作成の Upsert・1トランザクション) / エクスポート
- ガント画面内で完結するプロジェクト管理（サイドバー切替・作成/編集/並び替え/削除）
- ガント画面内で完結するメンバー管理（作成/編集/アーカイブ対応）
- 画面内の設定モーダルによる自動同期間隔の切り替え・停止

## セットアップ

```sh
bun install
cp backend/.env.example backend/.env
cp frontend/.env.example frontend/.env
```

`bun install` 実行時に Git の `core.hooksPath` が `.githooks` に設定され、pre-commit hook が有効になります。

## Dockerでの運用起動

`compose.yaml` は運用向けに以下の3サービスで構成されています。

- `gateway` (nginx): 外部公開用の入口 (`APP_PORT`, デフォルト `8080`)、静的ファイル配信と `/api` の reverse proxy を兼任
- `backend` (Hono + Prisma + SQLite)
- `db-migrate` (起動時の Prisma `db push`)

起動:

```sh
docker compose up -d --build
```

停止:

```sh
docker compose down
```

データ永続化:

- SQLite: `sqlite_data` volume (`/data/simple-gantt.db`)
- backendログ: `backend_logs` volume (`/app/backend/logs`)
- backend 起動時に SQLite は `journal_mode=WAL` が有効化されます。

公開ポート変更:

```sh
APP_PORT=80 docker compose up -d --build
```

## 開発

フロントエンド:

```sh
bun run frontend:dev
```

バックエンド:

```sh
bun run backend:dev
```

同時起動:

```sh
bun run dev
```

## Build / Start / Preview

フロントエンドを個別にビルド/確認する場合:

```sh
bun run frontend:build
bun run frontend:build:strict
bun run frontend:start
bun run frontend:preview
bun run frontend:preview:lan
```

- `frontend:build`: `svelte-kit sync` + `vite build`
- `frontend:build:strict`: `lint` + `check` + `build`
- `frontend:start`: `vite preview` で `0.0.0.0:4173` に固定して確認
- `frontend:preview`: `vite preview` (ホスト/ポートはデフォルト)
- `frontend:preview:lan`: `vite preview` を `0.0.0.0:4173` で起動
- `adapter-static` の SPA fallback は `frontend/svelte.config.js` で `200.html` を生成

ワークスペース全体から実行する場合:

```sh
bun run build
bun run build:strict
bun run start
bun run preview
bun run preview:lan
```

## Lint / Format

frontend / backend を個別に実行できます。

```sh
bun run frontend:lint
bun run frontend:format
bun run backend:lint
bun run backend:format
```

全体をまとめて実行する場合:

```sh
bun run lint
bun run format
```

## LAN内公開 (単一PCをサーバとして使用)

開発サーバ (`bun run dev`) ではなく、以下の手順で LAN 内向けに安定運用します。
以下では frontend ポートを `4173` で記載していますが、これはあくまで例です (任意のポートで運用可能)。

1. `backend/.env` を設定する

```env
DATABASE_URL="file:./prisma/simple-gantt.db"
SQLITE_BUSY_TIMEOUT_MS=5000
API_PORT=8787
CORS_ORIGIN="http://localhost:5173,http://localhost:<FRONTEND_PORT>,http://<SERVER_IP>:<FRONTEND_PORT>"
LOG_LEVEL=info
```

- `SERVER_IP` はサーバPCの固定IPに置き換えます (例: `192.168.1.10`)。
- `SQLITE_BUSY_TIMEOUT_MS` は DB ロック待ち時間 (ms) です。通常は `5000` を推奨します。
- `4173` は例です。frontend を別ポートで動かす場合は、`CORS_ORIGIN` も同じポートに合わせてください。
- `HOST=0.0.0.0` で frontend を起動する場合、アクセスURLが `http://127.0.0.1:<FRONTEND_PORT>` になることがあるため、必要に応じて `http://127.0.0.1:<FRONTEND_PORT>` も `CORS_ORIGIN` に追加してください。
- `CORS_ORIGIN` はカンマ区切りで複数指定できます。
- `.env` を変更したら backend の再起動が必要です。

2. `frontend/.env` を設定する

```env
VITE_API_BASE_URL="http://<SERVER_IP>:8787"
VITE_SYNC_POLL_INTERVAL_MS=15000
```

3. 初期化 (初回のみ)

```sh
bun install
bun run prisma:generate
bun run prisma:push
bun run prisma:seed
```

4. 起動 (本番寄り)

```sh
# terminal 1: backend
bun run backend:start

# terminal 2: frontend
bun run build
bun run --cwd frontend preview -- --host 0.0.0.0 --port <FRONTEND_PORT> --strictPort

# または 4173 固定で起動する場合
bun run start

# または preview (4173 固定)
bun run preview:lan
```

5. アクセスURL

- フロントエンド: `http://<SERVER_IP>:<FRONTEND_PORT>`
- API: `http://<SERVER_IP>:8787`

### CORSエラーの確認ポイント

- ブラウザの origin と `CORS_ORIGIN` の値が一致しているか確認してください。
- 例: `http://localhost:<FRONTEND_PORT>` からアクセスするなら、`CORS_ORIGIN` に `http://localhost:<FRONTEND_PORT>` が必要です。

## Prisma

```sh
bun run prisma:generate
bun run prisma:push
bun run prisma:seed
```

Prisma のスキーマはリポジトリ直下の `prisma/schema.prisma` を参照します。

## shared の使い方

`shared/src/tasks.ts` に共通スキーマと型があります。

- タスク: `Task`, `CreateTaskInput`, `UpdateTaskInput`, `ImportTaskItem`, `ImportTasksResult`, `createTaskSchema`, `updateTaskSchema`, `reorderTasksSchema`, `importTasksSchema`
- プロジェクト: `Project`, `ProjectSummary`, `CreateProjectInput`, `UpdateProjectInput`, `createProjectSchema`, `updateProjectSchema`, `reorderProjectsSchema`
- ユーザー: `User`, `UserSummary`, `CreateUserInput`, `UpdateUserInput`, `createUserSchema`, `updateUserSchema`

frontend と backend の両方から `@simple-gantt/shared/tasks` を import して利用します。

## 同期間隔の設定

frontend のデフォルトポーリング間隔は `frontend/.env` の `VITE_*` で調整できます。

- `VITE_SYNC_POLL_INTERVAL_MS`: 共通のポーリング間隔 (ms)
- `VITE_GANTT_SYNC_POLL_INTERVAL_MS`: ガント画面のポーリング間隔 (ms)

`VITE_GANTT_SYNC_POLL_INTERVAL_MS` が優先され、未指定時は `VITE_SYNC_POLL_INTERVAL_MS`、さらに未指定時はデフォルト値 (`15000ms`) が使われます。
また、ガント画面内の設定モーダルからブラウザ単位で同期間隔の変更や自動同期の停止ができます。
