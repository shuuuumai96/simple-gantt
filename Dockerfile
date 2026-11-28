# syntax=docker/dockerfile:1.7

FROM oven/bun:1-slim AS base

RUN apt-get update -y \
	&& apt-get install -y --no-install-recommends openssl ca-certificates \
	&& rm -rf /var/lib/apt/lists/*

WORKDIR /app

FROM base AS deps

COPY package.json bun.lock bunfig.toml ./
COPY frontend/package.json frontend/package.json
COPY backend/package.json backend/package.json
COPY shared/package.json shared/package.json

RUN bun install --frozen-lockfile

FROM deps AS backend-prisma

COPY prisma.config.ts prisma.config.ts
COPY prisma/schema.prisma prisma/schema.prisma

RUN bunx --bun prisma generate

FROM backend-prisma AS runtime-backend-migrate

FROM base AS deps-prod

COPY package.json bun.lock bunfig.toml ./
COPY frontend/package.json frontend/package.json
COPY backend/package.json backend/package.json
COPY shared/package.json shared/package.json

RUN bun install --production --frozen-lockfile

FROM base AS runtime-backend

ENV NODE_ENV=production
WORKDIR /app

COPY --from=deps-prod /app/node_modules node_modules
COPY package.json ./
COPY backend/package.json backend/package.json
COPY backend/src backend/src
COPY --from=backend-prisma /app/backend/src/generated/prisma backend/src/generated/prisma
COPY shared/package.json shared/package.json
COPY shared/src shared/src
COPY prisma.config.ts prisma.config.ts
COPY prisma/schema.prisma prisma/schema.prisma

RUN mkdir -p /data /app/backend/logs

CMD ["bun", "backend/src/index.ts"]

FROM deps AS frontend-build

ARG VITE_API_BASE_URL=/
ENV VITE_API_BASE_URL=$VITE_API_BASE_URL

COPY frontend frontend
COPY shared shared

RUN bun run --bun --cwd frontend build

FROM nginx:1.29-alpine AS runtime-frontend

COPY docker/nginx/frontend-static.conf /etc/nginx/conf.d/default.conf
COPY --from=frontend-build /app/frontend/build /usr/share/nginx/html
