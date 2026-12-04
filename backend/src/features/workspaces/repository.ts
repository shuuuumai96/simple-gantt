import type {
	Prisma as PrismaType,
	PrismaClient as PrismaClientType
} from '../../generated/prisma/client';
import { prisma } from '../../platform/prisma';

type DbClient = PrismaClientType | PrismaType.TransactionClient;

export type WorkspaceRecord = {
	id: string;
	name: string;
	passwordHash: string | null;
	authVersion: number;
	updatedAt: Date;
};

export type WorkspaceAuthRecord = {
	id: string;
	passwordHash: string | null;
	authVersion: number;
};

export async function findWorkspaceById(
	workspaceId: string,
	db: DbClient = prisma
): Promise<WorkspaceRecord | null> {
	return db.workspace.findUnique({
		where: {
			id: workspaceId
		},
		select: {
			id: true,
			name: true,
			passwordHash: true,
			authVersion: true,
			updatedAt: true
		}
	});
}

export async function findWorkspaceAuthById(
	workspaceId: string,
	db: DbClient = prisma
): Promise<WorkspaceAuthRecord | null> {
	return db.workspace.findUnique({
		where: {
			id: workspaceId
		},
		select: {
			id: true,
			passwordHash: true,
			authVersion: true
		}
	});
}

export async function createWorkspaceRecord(
	params: {
		id: string;
		name: string;
		passwordHash: string | null;
	},
	db: DbClient = prisma
): Promise<WorkspaceRecord> {
	return db.workspace.create({
		data: {
			id: params.id,
			name: params.name,
			passwordHash: params.passwordHash
		},
		select: {
			id: true,
			name: true,
			passwordHash: true,
			authVersion: true,
			updatedAt: true
		}
	});
}

export async function updateWorkspaceWhereUpdatedAt(
	params: {
		workspaceId: string;
		expectedUpdatedAt: Date;
		name: string;
		passwordHash: string | null;
		authVersion: number;
	},
	db: DbClient = prisma
): Promise<number> {
	const result = await db.workspace.updateMany({
		where: {
			id: params.workspaceId,
			updatedAt: params.expectedUpdatedAt
		},
		data: {
			name: params.name,
			passwordHash: params.passwordHash,
			authVersion: params.authVersion
		}
	});
	return result.count;
}

export async function updateWorkspaceById(
	workspaceId: string,
	data: {
		name: string;
		passwordHash: string | null;
		authVersion: number;
	},
	db: DbClient = prisma
): Promise<WorkspaceRecord> {
	return db.workspace.update({
		where: {
			id: workspaceId
		},
		data,
		select: {
			id: true,
			name: true,
			passwordHash: true,
			authVersion: true,
			updatedAt: true
		}
	});
}

export async function findWorkspaceUpdatedAtById(
	workspaceId: string,
	db: DbClient = prisma
): Promise<Date | null> {
	const latest = await db.workspace.findUnique({
		where: {
			id: workspaceId
		},
		select: {
			updatedAt: true
		}
	});
	return latest?.updatedAt ?? null;
}

/**
 * TaskAssignee -> User の onDelete: Restrict 制約に引っかからないよう、
 * 先に project（配下の task / taskAssignee / taskDependency を Cascade 削除）と user を削除してから workspace を削除する。
 */
export async function deleteWorkspaceById(
	workspaceId: string,
	db: PrismaClientType = prisma
): Promise<boolean> {
	return db.$transaction(async (tx) => {
		const existing = await tx.workspace.findUnique({
			where: { id: workspaceId },
			select: { id: true }
		});
		if (!existing) {
			return false;
		}
		await tx.project.deleteMany({ where: { workspaceId } });
		await tx.user.deleteMany({ where: { workspaceId } });
		await tx.workspace.delete({ where: { id: workspaceId } });
		return true;
	});
}
