# AGENTS.md

## Purpose

This file defines practical working rules for coding agents in this repository.

## Repository Overview

- Monorepo managed by `Bun workspaces`
- Main packages:
  - `frontend`: SvelteKit app (UI)
  - `backend`: Hono + Prisma API
  - `shared`: shared schemas/types (`@simple-gantt/shared`)
- Prisma schema: `prisma/schema.prisma`

## Setup

```sh
bun install
cp backend/.env.example backend/.env
cp frontend/.env.example frontend/.env
```

## Common Commands

- Development:
  - `bun run dev`
  - `bun run frontend:dev`
  - `bun run backend:dev`
- Quality:
  - `bun run fix`
  - `bun run lint`
  - `bun run format`
  - `bun run check`
  - `bun run test`
- Prisma:
  - `bun run prisma:generate`
  - `bun run prisma:push`
  - `bun run prisma:seed`

## Agent Working Rules

- Keep changes minimal and scoped to the request.
- Prefer editing the smallest set of files needed.
- Do not revert user-authored changes unrelated to your task.
- Follow existing style and formatting (run formatter/lint only when needed).
- If behavior changes, update docs/tests in the same change when possible.
- Do not maintain backward compatibility. Delete obsolete code outright; do not add compatibility layers, write migration scripts, or leave fallback rollback paths.
- Choose the simplest implementation that satisfies current requirements. Do not add speculative abstractions or configuration layers for hypothetical future use.
- Grow the system incrementally: get a minimal end-to-end version working first, then build on top of it. Never break working code just because it might become more complex in the future.
- Keep components modular and clearly separate concerns.
- Prefer mature, actively maintained third-party libraries. Do not rewrite them yourself unless there is an exceptionally strong reason.
- Before writing code, check what existing project dependencies can already do before deciding to add a new package or write custom code. Do not assume a library lacks a capability without checking.
- Make architectural decisions for the long term. Temporary "get by for now and figure it out later" workarounds are not acceptable.
- First look at how mature products solve the same problem and use proven patterns. Do not invent from scratch.

## Frontend Notes

- Main route files are under `frontend/src/routes`.
- Gantt-related UI and logic are under `frontend/src/lib/components/gantt` and `frontend/src/lib/features/gantt`.
- When changing UI behavior, prefer adding/updating tests near changed modules.

## Backend Notes

- API entry: `backend/src/index.ts`
- App wiring: `backend/src/app.ts`
- Route/controller/usecase layers are separated under `backend/src`.
- Data model changes should be reflected in Prisma schema and seed if necessary.

## Shared Package Notes

- Shared task/user schemas live in `shared/src/tasks.ts` and `shared/src/tasks/*`.
- Keep frontend/backend contract compatibility when editing shared types.

## Final Checklist Before Finishing

- Relevant tests pass for touched areas.
- Lint/format state is clean for touched files.
- Any required env or behavior changes are documented.
