import { beforeEach, describe, expect, it, vi } from 'vitest';

const { prismaMock } = vi.hoisted(() => ({
	prismaMock: {
		project: {
			findUnique: vi.fn()
		},
		projectMember: {
			count: vi.fn()
		},
		task: {
			aggregate: vi.fn(),
			create: vi.fn(),
			deleteMany: vi.fn(),
			findFirst: vi.fn(),
			findMany: vi.fn(),
			findUniqueOrThrow: vi.fn(),
			update: vi.fn(),
			updateMany: vi.fn()
		},
		taskAssignee: {
			deleteMany: vi.fn(),
			createMany: vi.fn()
		},
		taskDependency: {
			deleteMany: vi.fn(),
			createMany: vi.fn(),
			findMany: vi.fn()
		}
	}
}));

vi.mock('../../platform/prisma', () => ({
	prisma: prismaMock
}));

import {
	bumpTaskVersions,
	countProjectMembersByUserIds,
	createTaskAssignees,
	createTaskPredecessors,
	createTaskRecord,
	deleteTaskByIdInProject,
	findDependentTaskIds,
	findProjectById,
	findTaskByIdInProject,
	findTaskByIdOrThrow,
	listProjectTaskScheduleNodes,
	listTaskSortOrdersByProjectId,
	listTasksByProjectId,
	nextTaskSortOrder,
	replaceTaskAssignees,
	replaceTaskPredecessors,
	taskInclude,
	updateTaskDates,
	updateTaskForImport,
	updateTaskSortOrder,
	updateTaskWhereVersion
} from './repository';

describe('tasks repository', () => {
	beforeEach(() => {
		vi.clearAllMocks();
	});

	it('findProjectById should return selected record', async () => {
		prismaMock.project.findUnique.mockResolvedValueOnce({ id: 'project-1' });

		const actual = await findProjectById('project-1');

		expect(prismaMock.project.findUnique).toHaveBeenCalledWith({
			where: {
				id: 'project-1'
			},
			select: {
				id: true
			}
		});
		expect(actual).toEqual({ id: 'project-1' });
	});

	it('listTasksByProjectId should request sorted tasks with assignees and predecessors', async () => {
		const rows = [
			{
				id: 'task-1',
				projectId: 'project-1',
				title: '設計',
				note: '',
				startDate: '2026-02-20',
				endDate: '2026-02-21',
				progress: 0,
				sortOrder: 0,
				version: 1,
				updatedAt: new Date('2026-02-20T00:00:00.000Z'),
				assignees: [{ userId: 'user-1' }],
				predecessors: []
			}
		];
		prismaMock.task.findMany.mockResolvedValueOnce(rows);

		const actual = await listTasksByProjectId('project-1');

		expect(prismaMock.task.findMany).toHaveBeenCalledWith({
			where: {
				projectId: 'project-1'
			},
			include: taskInclude,
			orderBy: [{ sortOrder: 'asc' }, { startDate: 'asc' }, { id: 'asc' }]
		});
		expect(actual).toEqual(rows);
	});

	it('createTaskRecord should persist and map created task', async () => {
		prismaMock.task.create.mockResolvedValueOnce({
			id: 'task-1',
			projectId: 'project-1',
			title: '設計',
			note: 'note',
			startDate: '2026-02-20',
			endDate: '2026-02-21',
			progress: 10,
			sortOrder: 2,
			version: 1,
			updatedAt: new Date('2026-02-20T00:00:00.000Z')
		});

		const actual = await createTaskRecord({
			id: 'task-1',
			projectId: 'project-1',
			title: '設計',
			note: 'note',
			startDate: '2026-02-20',
			endDate: '2026-02-21',
			progress: 10,
			sortOrder: 2
		});

		expect(prismaMock.task.create).toHaveBeenCalledWith({
			data: {
				id: 'task-1',
				projectId: 'project-1',
				title: '設計',
				note: 'note',
				startDate: '2026-02-20',
				endDate: '2026-02-21',
				progress: 10,
				sortOrder: 2
			}
		});
		expect(actual).toEqual({
			id: 'task-1',
			projectId: 'project-1',
			title: '設計',
			note: 'note',
			startDate: '2026-02-20',
			endDate: '2026-02-21',
			progress: 10,
			sortOrder: 2,
			version: 1,
			updatedAt: new Date('2026-02-20T00:00:00.000Z')
		});
	});

	it('createTaskAssignees should create only when ids are provided', async () => {
		await createTaskAssignees('task-1', []);
		expect(prismaMock.taskAssignee.createMany).not.toHaveBeenCalled();

		await createTaskAssignees('task-1', ['user-1', 'user-2']);
		expect(prismaMock.taskAssignee.createMany).toHaveBeenCalledWith({
			data: [
				{ taskId: 'task-1', userId: 'user-1' },
				{ taskId: 'task-1', userId: 'user-2' }
			]
		});
	});

	it('createTaskPredecessors and replaceTaskPredecessors should manage TaskDependency rows', async () => {
		await createTaskPredecessors('task-2', []);
		expect(prismaMock.taskDependency.createMany).not.toHaveBeenCalled();

		await replaceTaskPredecessors('task-2', ['task-0', 'task-1']);
		expect(prismaMock.taskDependency.deleteMany).toHaveBeenCalledWith({
			where: {
				taskId: 'task-2'
			}
		});
		expect(prismaMock.taskDependency.createMany).toHaveBeenCalledWith({
			data: [
				{ taskId: 'task-2', predecessorTaskId: 'task-0' },
				{ taskId: 'task-2', predecessorTaskId: 'task-1' }
			]
		});
	});

	it('listProjectTaskScheduleNodes should query schedule fields and predecessors', async () => {
		prismaMock.task.findMany.mockResolvedValueOnce([]);

		await listProjectTaskScheduleNodes('project-1');

		expect(prismaMock.task.findMany).toHaveBeenCalledWith({
			where: {
				projectId: 'project-1'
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
	});

	it('findTaskByIdInProject should fetch task with taskInclude', async () => {
		prismaMock.task.findFirst.mockResolvedValueOnce({ id: 'task-1' });

		await findTaskByIdInProject('project-1', 'task-1');

		expect(prismaMock.task.findFirst).toHaveBeenCalledWith({
			where: {
				id: 'task-1',
				projectId: 'project-1'
			},
			include: taskInclude
		});
	});

	it('findTaskByIdOrThrow should fetch task by id with taskInclude', async () => {
		prismaMock.task.findUniqueOrThrow.mockResolvedValueOnce({ id: 'task-1' });

		await findTaskByIdOrThrow('task-1');

		expect(prismaMock.task.findUniqueOrThrow).toHaveBeenCalledWith({
			where: {
				id: 'task-1'
			},
			include: taskInclude
		});
	});

	it('countProjectMembersByUserIds should count only non-archived project members', async () => {
		prismaMock.projectMember.count.mockResolvedValueOnce(1);

		await expect(countProjectMembersByUserIds('project-1', ['user-1'])).resolves.toBe(1);
		expect(prismaMock.projectMember.count).toHaveBeenCalledWith({
			where: {
				projectId: 'project-1',
				userId: {
					in: ['user-1']
				},
				user: {
					isArchived: false
				}
			}
		});

		await expect(countProjectMembersByUserIds('project-1', [])).resolves.toBe(0);
	});

	it('nextTaskSortOrder should return max sortOrder plus one', async () => {
		prismaMock.task.aggregate.mockResolvedValueOnce({ _max: { sortOrder: 5 } });

		const actual = await nextTaskSortOrder('project-1');

		expect(prismaMock.task.aggregate).toHaveBeenCalledWith({
			where: {
				projectId: 'project-1'
			},
			_max: {
				sortOrder: true
			}
		});
		expect(actual).toBe(6);
	});

	it('updateTaskWhereVersion should update atomically and increment version', async () => {
		prismaMock.task.updateMany.mockResolvedValueOnce({ count: 1 });

		const actual = await updateTaskWhereVersion({
			projectId: 'project-1',
			taskId: 'task-1',
			expectedVersion: 3,
			data: { title: '更新' }
		});

		expect(prismaMock.task.updateMany).toHaveBeenCalledWith({
			where: {
				id: 'task-1',
				projectId: 'project-1',
				version: 3
			},
			data: {
				title: '更新',
				version: {
					increment: 1
				}
			}
		});
		expect(actual).toBe(1);
	});

	it('updateTaskForImport should update scalar fields and increment version', async () => {
		prismaMock.task.update.mockResolvedValueOnce({ id: 'task-1' });

		await updateTaskForImport({
			taskId: 'task-1',
			title: '取込更新',
			note: 'メモ',
			startDate: '2026-03-01',
			endDate: '2026-03-03',
			progress: 50
		});

		expect(prismaMock.task.update).toHaveBeenCalledWith({
			where: {
				id: 'task-1'
			},
			data: {
				title: '取込更新',
				note: 'メモ',
				startDate: '2026-03-01',
				endDate: '2026-03-03',
				progress: 50,
				version: {
					increment: 1
				}
			}
		});
	});

	it('updateTaskDates should update startDate, endDate, and increment version', async () => {
		prismaMock.task.update.mockResolvedValueOnce({ id: 'task-2' });

		await updateTaskDates('task-2', { startDate: '2026-03-05', endDate: '2026-03-07' });

		expect(prismaMock.task.update).toHaveBeenCalledWith({
			where: {
				id: 'task-2'
			},
			data: {
				startDate: '2026-03-05',
				endDate: '2026-03-07',
				version: {
					increment: 1
				}
			}
		});
	});

	it('findDependentTaskIds and bumpTaskVersions should locate and increment version for dependent tasks', async () => {
		prismaMock.taskDependency.findMany.mockResolvedValueOnce([
			{ taskId: 'task-2' },
			{ taskId: 'task-3' }
		]);

		await expect(findDependentTaskIds('task-1')).resolves.toEqual(['task-2', 'task-3']);

		await bumpTaskVersions([]);
		expect(prismaMock.task.updateMany).not.toHaveBeenCalled();

		await bumpTaskVersions(['task-2', 'task-3']);
		expect(prismaMock.task.updateMany).toHaveBeenCalledWith({
			where: {
				id: {
					in: ['task-2', 'task-3']
				}
			},
			data: {
				version: {
					increment: 1
				}
			}
		});
	});

	it('replaceTaskAssignees should replace assignment set', async () => {
		await replaceTaskAssignees('task-1', ['user-2']);

		expect(prismaMock.taskAssignee.deleteMany).toHaveBeenCalledWith({
			where: {
				taskId: 'task-1'
			}
		});
		expect(prismaMock.taskAssignee.createMany).toHaveBeenCalledWith({
			data: [{ taskId: 'task-1', userId: 'user-2' }]
		});
	});

	it('deleteTaskByIdInProject should return deleted count', async () => {
		prismaMock.task.deleteMany.mockResolvedValueOnce({ count: 1 });

		const actual = await deleteTaskByIdInProject('project-1', 'task-1');

		expect(prismaMock.task.deleteMany).toHaveBeenCalledWith({
			where: {
				id: 'task-1',
				projectId: 'project-1'
			}
		});
		expect(actual).toBe(1);
	});

	it('listTaskSortOrdersByProjectId should map task id and sortOrder', async () => {
		prismaMock.task.findMany.mockResolvedValueOnce([
			{ id: 'task-1', sortOrder: 0 },
			{ id: 'task-2', sortOrder: 1 }
		]);

		const actual = await listTaskSortOrdersByProjectId('project-1');

		expect(prismaMock.task.findMany).toHaveBeenCalledWith({
			where: {
				projectId: 'project-1'
			},
			select: {
				id: true,
				sortOrder: true
			}
		});
		expect(actual).toEqual([
			{ id: 'task-1', sortOrder: 0 },
			{ id: 'task-2', sortOrder: 1 }
		]);
	});

	it('updateTaskSortOrder should update task sort order', async () => {
		prismaMock.task.update.mockResolvedValueOnce({ id: 'task-1' });

		await updateTaskSortOrder('task-1', 3);

		expect(prismaMock.task.update).toHaveBeenCalledWith({
			where: {
				id: 'task-1'
			},
			data: {
				sortOrder: 3
			}
		});
	});
});
