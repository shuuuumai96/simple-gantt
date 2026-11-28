import path from 'node:path';
import { PrismaLibSql } from '@prisma/adapter-libsql';
import { PrismaClient } from '../generated/prisma/client';

const WORKSPACE_ROOT = path.resolve(import.meta.dirname, '../../..');
const DEFAULT_DATABASE_URL = `file:${path.resolve(WORKSPACE_ROOT, 'prisma/simple-gantt.db')}`;
const DEFAULT_SQLITE_BUSY_TIMEOUT_MS = 5000;

const globalForPrisma = globalThis as unknown as {
	prisma?: PrismaClient;
};

function resolveDatabaseUrl(): string {
	const raw = process.env.DATABASE_URL?.trim();
	if (!raw) {
		return DEFAULT_DATABASE_URL;
	}
	if (!raw.startsWith('file:')) {
		return raw;
	}
	const filePath = raw.slice('file:'.length);
	if (filePath === ':memory:' || path.isAbsolute(filePath)) {
		return raw;
	}
	return `file:${path.resolve(WORKSPACE_ROOT, filePath)}`;
}

function createPrismaClient(): PrismaClient {
	const adapter = new PrismaLibSql({
		url: resolveDatabaseUrl()
	});

	return new PrismaClient({
		adapter,
		log: process.env.NODE_ENV === 'development' ? ['warn', 'error'] : ['error']
	});
}

export const prisma = globalForPrisma.prisma ?? createPrismaClient();

if (process.env.NODE_ENV !== 'production') {
	globalForPrisma.prisma = prisma;
}

function isSqliteUrl(databaseUrl: string): boolean {
	return databaseUrl.startsWith('file:');
}

function resolveSqliteBusyTimeoutMs(rawTimeout: string | undefined): number {
	if (!rawTimeout) {
		return DEFAULT_SQLITE_BUSY_TIMEOUT_MS;
	}

	const parsed = Number.parseInt(rawTimeout, 10);
	if (!Number.isFinite(parsed) || parsed < 0) {
		return DEFAULT_SQLITE_BUSY_TIMEOUT_MS;
	}

	return parsed;
}

export async function initializeDatabase(): Promise<void> {
	await prisma.$connect();

	if (!isSqliteUrl(resolveDatabaseUrl())) {
		return;
	}

	const busyTimeoutMs = resolveSqliteBusyTimeoutMs(process.env.SQLITE_BUSY_TIMEOUT_MS);

	await prisma.$queryRawUnsafe('PRAGMA journal_mode = WAL;');
	await prisma.$queryRawUnsafe(`PRAGMA busy_timeout = ${busyTimeoutMs};`);
}
