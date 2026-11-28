import path from 'node:path';
import { defineConfig } from 'prisma/config';

const defaultDatabaseUrl = `file:${path.resolve(import.meta.dirname, 'prisma/simple-gantt.db')}`;

export default defineConfig({
	schema: 'prisma/schema.prisma',
	migrations: {
		seed: 'bun prisma/seed.ts'
	},
	datasource: {
		url: process.env.DATABASE_URL ?? defaultDatabaseUrl
	}
});
