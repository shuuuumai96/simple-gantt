# Simple Gantt

小規模チーム向けの、ローカル環境や社内 LAN でそのまま動かせるガントチャートアプリです。Excel でのスケジュール管理が煩雑になってきたけれど、高機能すぎるプロジェクト管理ツールまでは必要ない——そんな現場で、プロジェクト・タスク・メンバーを 1 画面でシンプルに管理できます。

![Simple Gantt の画面](docs/images/screenshot.png)

## Simple Gantt でできること

**ワークスペースごとに空間を分けられる**
アカウント登録やログイン管理は不要のまま、チームや部署ごとに「ワークスペース」を作成できます。ワークスペース一覧は公開されず、招待 URL を共有されたメンバーだけがアクセスできます。必要に応じてワークスペースごとにパスワードを設定でき、パスワードを変更すると他メンバーには自動で再入力が求められます。

**1 つの画面で管理が完結する**
左上のスイッチャーで参加済みワークスペースを切り替え、左サイドバーでプロジェクトの切り替え、タスクの追加・編集・進捗更新・メンバー管理までを同じ画面で行えます。管理画面を行き来する必要はありません。

**日程変更に強く、ミスしても戻せる**
先行タスク（Finish-to-Start 依存）を設定しておくと、日程をずらしたときに後続タスクも自動で追従します。タイムライン上のバーをドラッグして直感的に期間を調整でき、うっかり動かしても直前の変更を 1 クリックで元に戻せます。

**チーム運用と Excel / CSV の行き来ができる**
検索・担当者・ステータス・期間での絞り込みや、遅延タスク・依存違反の可視化に対応しています。CSV / Excel (`.xlsx`) の一括取込（ID 一致で更新・新規追加を 1 トランザクションで処理）と出力も備えているため、既存の表からの移行や報告用の書き出しもスムーズです。

## 1分で起動する（Docker）

Docker が使える環境なら、リポジトリを取得して次のコマンドを実行するだけで起動します。

```sh
docker compose up -d --build
```

起動したらブラウザで `http://localhost:8080` を開いてください。

- **公開ポートを変える場合**: `APP_PORT=80 docker compose up -d --build`
- **停止する場合**: `docker compose down`
- **データの保存先**: SQLite データベースは `sqlite_data` ボリューム（`/data/simple-gantt.db`）、ログは `backend_logs` ボリューム（`/app/backend/logs`）に永続化されます。

## はじめての使い方

アプリを開いたら、まずはチーム用の **ワークスペースを作成**（任意でパスワードを設定）し、発行された招待 URL をメンバーに共有してください。サンプルデータで試したい場合は `bun run prisma:seed` 実行後に `/w/workspace-demo` を開けます。

ワークスペースに入ったら、次の 4 ステップでチームの日程管理を始められます。

### 1. メンバーを登録する

画面左下の **メンバー管理** を開き、タスクを担当するメンバーを追加します。メンバーが異動・退職したときは削除ではなくアーカイブできるため、過去の担当履歴を壊さずに一覧を整理できます。

### 2. プロジェクトを作る

左サイドバーの **+ プロジェクトを追加** から案件やチームごとのプロジェクトを作成します。複数ある場合は **管理** から名称変更・並び替え・削除ができます。

### 3. タスクと日程・依存関係を組む

画面右上の **+ タスク追加**、またはタスク一覧の一番下にある **+ タスクを追加して Enter...** からタスクを登録します。

- **詳細を編集する**: タスク行をクリックすると右側にインスペクターが開き、担当者・開始日/終了日・進捗率・先行タスク（依存関係）・メモをまとめて編集できます。
- **日程を動かす**: タイムライン上のバーをドラッグして期間を移動・伸縮できます。先行タスクを設定していれば後続タスクも自動でシフトします。
- **やり直す**: 誤って日程を変えたときは、ツールバーに表示される **元に戻す** から直前の操作を取り消せます。

### 4. 日々の運用に使う

- **絞り込みと表示切替**: 上部の **タスクを検索...**・**担当者**（大人数でも検索可能）・**フィルタ** で見たいタスクだけに絞れます。**今日** ボタンで現在日へ移動し、**Day / Week / Month** で時間軸を切り替えられます。
- **CSV / Excel 連携**: 右上の `...` メニューから **CSV / XLSX 取込**・**CSV 出力**・**XLSX 出力** を実行できます。
- **自動同期の調整**: 複数人で同時に開いていても定期的に最新状態が反映されます。同期間隔の変更や自動同期の停止は、左下の **設定**（または `...` メニューの **同期間隔設定**）からブラウザごとに設定できます。

## 社内 LAN でチームに共有する

### Docker を使う場合（推奨）

サーバ役の PC で `docker compose up -d --build` を実行し、同じ LAN 内のメンバーに `http://<サーバPCのIP>:8080` を共有するだけで利用できます。

### Docker を使わずに Bun で直接動かす場合

1. `backend/.env` を作成し、`<SERVER_IP>` と `<FRONTEND_PORT>` を環境に合わせて設定します。

```env
DATABASE_URL="file:./prisma/simple-gantt.db"
SQLITE_BUSY_TIMEOUT_MS=5000
API_PORT=8787
CORS_ORIGIN="http://localhost:5173,http://localhost:<FRONTEND_PORT>,http://<SERVER_IP>:<FRONTEND_PORT>"
LOG_LEVEL=info
```

`CORS_ORIGIN` にはブラウザからアクセスする URL の origin をカンマ区切りで列挙してください（`http://127.0.0.1:<FRONTEND_PORT>` から開く場合はそれも追加します）。`.env` を変更したら backend の再起動が必要です。

2. `frontend/.env` を作成します。

```env
VITE_API_BASE_URL="http://<SERVER_IP>:8787"
VITE_SYNC_POLL_INTERVAL_MS=15000
```

3. 初回のみ依存インストールとデータベース初期化を行います。

```sh
bun install
bun run prisma:generate
bun run prisma:push
bun run prisma:seed
```

4. backend と frontend を起動します。

```sh
# ターミナル 1: backend
bun run backend:start

# ターミナル 2: frontend（4173 ポートで公開する場合）
bun run build
bun run preview:lan
```

任意ポートで公開する場合は `bun run --cwd frontend preview -- --host 0.0.0.0 --port <FRONTEND_PORT> --strictPort` を使用します。起動後は `http://<SERVER_IP>:<FRONTEND_PORT>` からアクセスしてください。

## 開発者向け

このリポジトリは Bun workspaces によるモノレポ構成（`frontend`: SvelteKit / `backend`: Hono + Prisma + SQLite / `shared`: 共有スキーマ）です。

```sh
bun install
cp backend/.env.example backend/.env
cp frontend/.env.example frontend/.env
bun run prisma:generate && bun run prisma:push && bun run prisma:seed
bun run dev
```

開発コマンド、テスト・Lint、Prisma 操作、`shared` パッケージ、同期間隔の環境変数の詳細は [docs/development.md](docs/development.md) を参照してください。
