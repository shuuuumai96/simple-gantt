import type {
	Prisma as PrismaType,
	PrismaClient as PrismaClientType
} from '../../generated/prisma/client';
import { prisma } from '../../platform/prisma';

type DbClient = PrismaClientType | PrismaType.TransactionClient;

export type ProjectRecord = {
	id: string;
	name: string;
	sortOrder: number;
	updatedAt: Date;
};

export type ProjectSummaryRecord = ProjectRecord & {
	taskCount: number;
};

export async function nextProjectSortOrder(
	workspaceId: string,
	db: DbClient = prisma
): Promise<number> {
	const result = await db.project.aggregate({
		where: {
			workspaceId
		},
		_max: {
			sortOrder: true
		}
	});
	return (result._max.sortOrder ?? -1) + 1;
}

export async function listProjects(
	workspaceId: string,
	db: DbClient = prisma
): Promise<ProjectRecord[]> {
	return db.project.findMany({
		where: {
			workspaceId
		},
		orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }, { id: 'asc' }],
		select: {
			id: true,
			name: true,
			sortOrder: true,
			updatedAt: true
		}
	});
}

export async function listProjectsWithTaskCount(
	workspaceId: string,
	db: DbClient = prisma
): Promise<ProjectSummaryRecord[]> {
	const projects = await db.project.findMany({
		where: {
			workspaceId
		},
		orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }, { id: 'asc' }],
		select: {
			id: true,
			name: true,
			sortOrder: true,
			updatedAt: true,
			_count: {
				select: {
					tasks: true
				}
			}
		}
	});

	return projects.map((project) => ({
		id: project.id,
		name: project.name,
		sortOrder: project.sortOrder,
		updatedAt: project.updatedAt,
		taskCount: project._count.tasks
	}));
}

export async function createProjectRecord(
	params: { id: string; workspaceId: string; name: string; sortOrder: number },
	db: DbClient = prisma
): Promise<ProjectRecord> {
	const created = await db.project.create({
		data: {
			id: params.id,
			workspaceId: params.workspaceId,
			name: params.name,
			sortOrder: params.sortOrder
		}
	});

	return {
		id: created.id,
		name: created.name,
		sortOrder: created.sortOrder,
		updatedAt: created.updatedAt
	};
}

export async function findProjectById(
	workspaceId: string,
	projectId: string,
	db: DbClient = prisma
): Promise<ProjectRecord | null> {
	return db.project.findFirst({
		where: {
			id: projectId,
			workspaceId
		},
		select: {
			id: true,
			name: true,
			sortOrder: true,
			updatedAt: true
		}
	});
}

export async function updateProjectWhereUpdatedAt(
	params: {
		workspaceId: string;
		projectId: string;
		expectedUpdatedAt: Date;
		name: string;
	},
	db: DbClient = prisma
): Promise<number> {
	const updateResult = await db.project.updateMany({
		where: {
			id: params.projectId,
			workspaceId: params.workspaceId,
			updatedAt: params.expectedUpdatedAt
		},
		data: {
			name: params.name
		}
	});
	return updateResult.count;
}

export async function updateProjectById(
	projectId: string,
	name: string,
	db: DbClient = prisma
): Promise<ProjectRecord> {
	const updated = await db.project.update({
		where: {
			id: projectId
		},
		data: {
			name
		},
		select: {
			id: true,
			name: true,
			sortOrder: true,
			updatedAt: true
		}
	});
	return updated;
}

export async function findProjectUpdatedAtById(
	workspaceId: string,
	projectId: string,
	db: DbClient = prisma
): Promise<Date | null> {
	const latest = await db.project.findFirst({
		where: {
			id: projectId,
			workspaceId
		},
		select: {
			updatedAt: true
		}
	});
	return latest?.updatedAt ?? null;
}

export async function findProjectTaskCountById(
	workspaceId: string,
	projectId: string,
	db: DbClient = prisma
): Promise<number | null> {
	const existing = await db.project.findFirst({
		where: {
			id: projectId,
			workspaceId
		},
		select: {
			id: true,
			_count: {
				select: {
					tasks: true
				}
			}
		}
	});
	if (!existing) {
		return null;
	}
	return existing._count.tasks;
}

export async function deleteProjectById(
	workspaceId: string,
	projectId: string,
	db: DbClient = prisma
): Promise<boolean> {
	const result = await db.project.deleteMany({
		where: {
			id: projectId,
			workspaceId
		}
	});
	return result.count > 0;
}

export async function listProjectIds(
	workspaceId: string,
	db: DbClient = prisma
): Promise<string[]> {
	return (
		await db.project.findMany({
			where: {
				workspaceId
			},
			select: {
				id: true
			}
		})
	).map((project) => project.id);
}

export async function updateProjectSortOrder(
	projectId: string,
	sortOrder: number,
	db: DbClient = prisma
): Promise<void> {
	await db.project.update({
		where: {
			id: projectId
		},
		data: {
			sortOrder
		}
	});
}
