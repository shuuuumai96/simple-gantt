import type { Prisma as PrismaType } from '../../generated/prisma/client';
import { prisma } from '../../platform/prisma';
import {
	taskInclude,
	type DbClient,
	type TaskScheduleNode,
	type TaskWithAssignees
} from './repository-types';

export { taskInclude };
export type { DbClient, TaskScheduleNode, TaskWithAssignees };

export type TaskRecord = {
	id: string;
	projectId: string;
	title: string;
	note: string;
	startDate: string;
	endDate: string;
	progress: number;
	sortOrder: number;
	version: number;
	updatedAt: Date;
};

export async function findProjectById(
	workspaceId: string,
	projectId: string,
	db: DbClient = prisma
): Promise<{ id: string } | null> {
	return db.project.findFirst({
		where: {
			id: projectId,
			workspaceId
		},
		select: {
			id: true
		}
	});
}

export async function listTasksByProjectId(
	projectId: string,
	db: DbClient = prisma
): Promise<TaskWithAssignees[]> {
	return db.task.findMany({
		where: {
			projectId
		},
		include: taskInclude,
		orderBy: [{ sortOrder: 'asc' }, { startDate: 'asc' }, { id: 'asc' }]
	});
}

export async function createTaskRecord(
	params: {
		id: string;
		projectId: string;
		title: string;
		note: string;
		startDate: string;
		endDate: string;
		progress: number;
		sortOrder: number;
	},
	db: DbClient = prisma
): Promise<TaskRecord> {
	const created = await db.task.create({
		data: {
			id: params.id,
			projectId: params.projectId,
			title: params.title,
			note: params.note,
			startDate: params.startDate,
			endDate: params.endDate,
			progress: params.progress,
			sortOrder: params.sortOrder
		}
	});

	return {
		id: created.id,
		projectId: created.projectId,
		title: created.title,
		note: created.note,
		startDate: created.startDate,
		endDate: created.endDate,
		progress: created.progress,
		sortOrder: created.sortOrder,
		version: created.version,
		updatedAt: created.updatedAt
	};
}

export async function createTaskAssignees(
	taskId: string,
	userIds: string[],
	db: DbClient = prisma
): Promise<void> {
	if (userIds.length === 0) {
		return;
	}

	await db.taskAssignee.createMany({
		data: userIds.map((userId) => ({
			taskId,
			userId
		}))
	});
}

export async function createTaskPredecessors(
	taskId: string,
	predecessorTaskIds: string[],
	db: DbClient = prisma
): Promise<void> {
	if (predecessorTaskIds.length === 0) {
		return;
	}

	await db.taskDependency.createMany({
		data: predecessorTaskIds.map((predecessorTaskId) => ({
			taskId,
			predecessorTaskId
		}))
	});
}

export async function replaceTaskPredecessors(
	taskId: string,
	predecessorTaskIds: string[],
	db: DbClient = prisma
): Promise<void> {
	await db.taskDependency.deleteMany({
		where: {
			taskId
		}
	});

	await createTaskPredecessors(taskId, predecessorTaskIds, db);
}

export async function listProjectTaskScheduleNodes(
	projectId: string,
	db: DbClient = prisma
): Promise<TaskScheduleNode[]> {
	return db.task.findMany({
		where: {
			projectId
		},
		select: {
			id: true,
			startDate: true,
			endDate: true,
			predecessors: {
				select: {
					predecessorTaskId: true
				},
				orderBy: {
					predecessorTaskId: 'asc'
				}
			}
		},
		orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }]
	});
}

export async function findTaskByIdInProject(
	projectId: string,
	taskId: string,
	db: DbClient = prisma
): Promise<TaskWithAssignees | null> {
	return db.task.findFirst({
		where: {
			id: taskId,
			projectId
		},
		include: taskInclude
	});
}

export async function findTaskByIdOrThrow(
	taskId: string,
	db: DbClient = prisma
): Promise<TaskWithAssignees> {
	return db.task.findUniqueOrThrow({
		where: {
			id: taskId
		},
		include: taskInclude
	});
}

export async function countActiveUsersByIds(
	workspaceId: string,
	userIds: string[],
	db: DbClient = prisma
): Promise<number> {
	if (userIds.length === 0) {
		return 0;
	}

	return db.user.count({
		where: {
			workspaceId,
			id: {
				in: userIds
			},
			isArchived: false
		}
	});
}

export async function nextTaskSortOrder(projectId: string, db: DbClient = prisma): Promise<number> {
	const result = await db.task.aggregate({
		where: {
			projectId
		},
		_max: {
			sortOrder: true
		}
	});

	return (result._max.sortOrder ?? -1) + 1;
}

export async function updateTaskWhereVersion(
	params: {
		projectId: string;
		taskId: string;
		expectedVersion: number;
		data: PrismaType.TaskUncheckedUpdateManyInput;
	},
	db: DbClient = prisma
): Promise<number> {
	const updated = await db.task.updateMany({
		where: {
			id: params.taskId,
			projectId: params.projectId,
			version: params.expectedVersion
		},
		data: {
			...params.data,
			version: {
				increment: 1
			}
		}
	});

	return updated.count;
}

export async function updateTaskForImport(
	params: {
		taskId: string;
		title: string;
		note: string;
		startDate: string;
		endDate: string;
		progress: number;
	},
	db: DbClient = prisma
): Promise<void> {
	await db.task.update({
		where: {
			id: params.taskId
		},
		data: {
			title: params.title,
			note: params.note,
			startDate: params.startDate,
			endDate: params.endDate,
			progress: params.progress,
			version: {
				increment: 1
			}
		}
	});
}

export async function updateTaskDates(
	taskId: string,
	dates: { startDate: string; endDate: string },
	db: DbClient = prisma
): Promise<void> {
	await db.task.update({
		where: {
			id: taskId
		},
		data: {
			startDate: dates.startDate,
			endDate: dates.endDate,
			version: {
				increment: 1
			}
		}
	});
}

export async function findDependentTaskIds(
	predecessorTaskId: string,
	db: DbClient = prisma
): Promise<string[]> {
	const rows = await db.taskDependency.findMany({
		where: {
			predecessorTaskId
		},
		select: {
			taskId: true
		}
	});

	return rows.map((row) => row.taskId);
}

export async function bumpTaskVersions(taskIds: string[], db: DbClient = prisma): Promise<void> {
	if (taskIds.length === 0) {
		return;
	}

	await db.task.updateMany({
		where: {
			id: {
				in: taskIds
			}
		},
		data: {
			version: {
				increment: 1
			}
		}
	});
}

export async function replaceTaskAssignees(
	taskId: string,
	userIds: string[],
	db: DbClient = prisma
): Promise<void> {
	await db.taskAssignee.deleteMany({
		where: {
			taskId
		}
	});

	if (userIds.length === 0) {
		return;
	}

	await db.taskAssignee.createMany({
		data: userIds.map((userId) => ({
			taskId,
			userId
		}))
	});
}

export async function deleteTaskByIdInProject(
	projectId: string,
	taskId: string,
	db: DbClient = prisma
): Promise<number> {
	const deleted = await db.task.deleteMany({
		where: {
			id: taskId,
			projectId
		}
	});

	return deleted.count;
}

export async function listTaskSortOrdersByProjectId(
	projectId: string,
	db: DbClient = prisma
): Promise<Array<{ id: string; sortOrder: number }>> {
	return db.task.findMany({
		where: {
			projectId
		},
		select: {
			id: true,
			sortOrder: true
		}
	});
}

export async function updateTaskSortOrder(
	taskId: string,
	sortOrder: number,
	db: DbClient = prisma
): Promise<void> {
	await db.task.update({
		where: {
			id: taskId
		},
		data: {
			sortOrder
		}
	});
}
