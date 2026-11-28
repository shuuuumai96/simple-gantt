import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

type MockAdapterInstance = {
	config: {
		url: string;
	};
};

type MockPrismaInstance = {
	options: {
		adapter: MockAdapterInstance;
		log: string[];
	};
	$connect: ReturnType<typeof vi.fn>;
	$disconnect: ReturnType<typeof vi.fn>;
	$queryRawUnsafe: ReturnType<typeof vi.fn>;
};

async function importPrismaModule() {
	const adapters: MockAdapterInstance[] = [];
	const instances: MockPrismaInstance[] = [];

	class PrismaLibSqlMock {
		config: {
			url: string;
		};

		constructor(config: { url: string }) {
			this.config = config;
			adapters.push(this);
		}
	}

	class PrismaClientMock {
		options: {
			adapter: MockAdapterInstance;
			log: string[];
		};
		$connect = vi.fn().mockResolvedValue(undefined);
		$disconnect = vi.fn().mockResolvedValue(undefined);
		$queryRawUnsafe = vi.fn().mockResolvedValue(undefined);

		constructor(options: { adapter: MockAdapterInstance; log: string[] }) {
			this.options = options;
			instances.push(this as unknown as MockPrismaInstance);
		}
	}

	vi.doMock('@prisma/adapter-libsql', () => ({
		PrismaLibSql: PrismaLibSqlMock
	}));

	vi.doMock('../generated/prisma/client', () => ({
		PrismaClient: PrismaClientMock
	}));

	const module = await import('./prisma');
	return { adapters, instances, module };
}

describe('prisma platform', () => {
	beforeEach(() => {
		vi.resetModules();
		delete process.env.DATABASE_URL;
		delete process.env.NODE_ENV;
		delete process.env.SQLITE_BUSY_TIMEOUT_MS;
		delete (globalThis as { prisma?: unknown }).prisma;
	});

	afterEach(() => {
		vi.restoreAllMocks();
		delete (globalThis as { prisma?: unknown }).prisma;
	});

	it('should create and cache a development Prisma client with libsql adapter', async () => {
		process.env.NODE_ENV = 'development';
		process.env.DATABASE_URL = 'libsql://db.example/app';

		const { adapters, instances, module } = await importPrismaModule();
		const client = module.prisma as unknown as MockPrismaInstance;

		expect(adapters).toHaveLength(1);
		expect(adapters[0].config).toEqual({ url: 'libsql://db.example/app' });
		expect(instances).toHaveLength(1);
		expect(instances[0].options).toEqual({
			adapter: adapters[0],
			log: ['warn', 'error']
		});
		expect((globalThis as { prisma?: unknown }).prisma).toBe(module.prisma);

		await module.initializeDatabase();

		expect(client.$connect).toHaveBeenCalledTimes(1);
		expect(client.$queryRawUnsafe).not.toHaveBeenCalled();
	});

	it('should reuse a cached Prisma client and apply sqlite pragmas', async () => {
		const cachedClient = {
			$connect: vi.fn().mockResolvedValue(undefined),
			$disconnect: vi.fn().mockResolvedValue(undefined),
			$queryRawUnsafe: vi.fn().mockResolvedValue(undefined)
		};
		(globalThis as { prisma?: unknown }).prisma = cachedClient;
		process.env.NODE_ENV = 'test';
		process.env.DATABASE_URL = 'file:test.db';
		process.env.SQLITE_BUSY_TIMEOUT_MS = '1500';

		const { adapters, instances, module } = await importPrismaModule();

		expect(adapters).toHaveLength(0);
		expect(instances).toHaveLength(0);
		expect(module.prisma).toBe(cachedClient);

		await module.initializeDatabase();

		expect(cachedClient.$connect).toHaveBeenCalledTimes(1);
		expect(cachedClient.$queryRawUnsafe).toHaveBeenNthCalledWith(1, 'PRAGMA journal_mode = WAL;');
		expect(cachedClient.$queryRawUnsafe).toHaveBeenNthCalledWith(2, 'PRAGMA busy_timeout = 1500;');
	});

	it('should default sqlite busy timeout when environment variable is missing', async () => {
		process.env.NODE_ENV = 'production';
		process.env.DATABASE_URL = 'file:test.db';

		const { adapters, instances, module } = await importPrismaModule();
		const client = instances[0];

		expect((globalThis as { prisma?: unknown }).prisma).toBeUndefined();
		expect(client.options).toEqual({
			adapter: adapters[0],
			log: ['error']
		});

		await module.initializeDatabase();

		expect(client.$queryRawUnsafe).toHaveBeenNthCalledWith(2, 'PRAGMA busy_timeout = 5000;');
	});

	it('should default sqlite busy timeout when the configured value is invalid', async () => {
		process.env.NODE_ENV = 'production';
		process.env.DATABASE_URL = 'file:test.db';
		process.env.SQLITE_BUSY_TIMEOUT_MS = '-1';

		const { instances, module } = await importPrismaModule();
		const client = instances[0];

		await module.initializeDatabase();

		expect(client.$queryRawUnsafe).toHaveBeenNthCalledWith(2, 'PRAGMA busy_timeout = 5000;');
	});

	it('should resolve relative file URLs against workspace root', async () => {
		process.env.NODE_ENV = 'production';
		process.env.DATABASE_URL = 'file:./prisma/custom.db';

		const { adapters } = await importPrismaModule();

		expect(adapters).toHaveLength(1);
		expect(adapters[0].config.url).toMatch(/^file:.*prisma[\\/]custom\.db$/);
		expect(adapters[0].config.url).not.toBe('file:./prisma/custom.db');
	});
});
