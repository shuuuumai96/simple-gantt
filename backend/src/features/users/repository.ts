import type {
	Prisma as PrismaType,
	PrismaClient as PrismaClientType
} from '../../generated/prisma/client';
import { prisma } from '../../platform/prisma';

type DbClient = PrismaClientType | PrismaType.TransactionClient;

export type UserRecord = {
	id: string;
	name: string;
	isArchived: boolean;
	updatedAt: Date;
};

export type UserSummaryRecord = UserRecord & {
	taskCount: number;
};

export async function listUsers(db: DbClient = prisma): Promise<UserRecord[]> {
	return db.user.findMany({
		orderBy: [{ isArchived: 'asc' }, { name: 'asc' }, { id: 'asc' }],
		select: {
			id: true,
			name: true,
			isArchived: true,
			updatedAt: true
		}
	});
}

export async function listUsersWithTaskCount(db: DbClient = prisma): Promise<UserSummaryRecord[]> {
	const users = await db.user.findMany({
		orderBy: [{ isArchived: 'asc' }, { name: 'asc' }, { id: 'asc' }],
		select: {
			id: true,
			name: true,
			isArchived: true,
			updatedAt: true,
			_count: {
				select: {
					assignees: true
				}
			}
		}
	});

	return users.map((user) => ({
		id: user.id,
		name: user.name,
		isArchived: user.isArchived,
		updatedAt: user.updatedAt,
		taskCount: user._count.assignees
	}));
}

export async function createUserRecord(
	params: { id: string; name: string },
	db: DbClient = prisma
): Promise<UserRecord> {
	const created = await db.user.create({
		data: {
			id: params.id,
			name: params.name,
			isArchived: false
		},
		select: {
			id: true,
			name: true,
			isArchived: true,
			updatedAt: true
		}
	});

	return created;
}

export async function findUserById(
	userId: string,
	db: DbClient = prisma
): Promise<UserRecord | null> {
	return db.user.findUnique({
		where: {
			id: userId
		},
		select: {
			id: true,
			name: true,
			isArchived: true,
			updatedAt: true
		}
	});
}

export async function updateUserWhereUpdatedAt(
	params: {
		userId: string;
		expectedUpdatedAt: Date;
		name: string;
		isArchived: boolean;
	},
	db: DbClient = prisma
): Promise<number> {
	const updateResult = await db.user.updateMany({
		where: {
			id: params.userId,
			updatedAt: params.expectedUpdatedAt
		},
		data: {
			name: params.name,
			isArchived: params.isArchived
		}
	});
	return updateResult.count;
}

export async function updateUserById(
	userId: string,
	data: { name: string; isArchived: boolean },
	db: DbClient = prisma
): Promise<UserRecord> {
	return db.user.update({
		where: {
			id: userId
		},
		data: {
			name: data.name,
			isArchived: data.isArchived
		},
		select: {
			id: true,
			name: true,
			isArchived: true,
			updatedAt: true
		}
	});
}

export async function findUserUpdatedAtById(
	userId: string,
	db: DbClient = prisma
): Promise<Date | null> {
	const latest = await db.user.findUnique({
		where: {
			id: userId
		},
		select: {
			updatedAt: true
		}
	});
	return latest?.updatedAt ?? null;
}

export async function deleteProjectMembershipsByUserId(
	userId: string,
	db: DbClient = prisma
): Promise<void> {
	await db.projectMember.deleteMany({
		where: {
			userId
		}
	});
}
