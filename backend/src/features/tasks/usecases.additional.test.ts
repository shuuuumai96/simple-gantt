import { beforeEach, describe, expect, it, vi } from 'vitest';

const {
	bumpTaskVersionsMock,
	countActiveUsersByIdsMock,
	createTaskAssigneesMock,
	createTaskPredecessorsMock,
	createTaskRecordMock,
	deleteTaskByIdInProjectMock,
	findDependentTaskIdsMock,
	findProjectByIdMock,
	findTaskByIdInProjectMock,
	findTaskByIdOrThrowMock,
	listProjectTaskScheduleNodesMock,
	listTaskSortOrdersByProjectIdMock,
	listTasksByProjectIdMock,
	nextTaskSortOrderMock,
	prismaMock,
	replaceTaskAssigneesMock,
	replaceTaskPredecessorsMock,
	updateTaskDatesMock,
	updateTaskForImportMock,
	updateTaskSortOrderMock,
	updateTaskWhereVersionMock
} = vi.hoisted(() => ({
	bumpTaskVersionsMock: vi.fn(),
	countActiveUsersByIdsMock: vi.fn(),
	createTaskAssigneesMock: vi.fn(),
	createTaskPredecessorsMock: vi.fn(),
	createTaskRecordMock: vi.fn(),
	deleteTaskByIdInProjectMock: vi.fn(),
	findDependentTaskIdsMock: vi.fn(),
	findProjectByIdMock: vi.fn(),
	findTaskByIdInProjectMock: vi.fn(),
	findTaskByIdOrThrowMock: vi.fn(),
	listProjectTaskScheduleNodesMock: vi.fn(),
	listTaskSortOrdersByProjectIdMock: vi.fn(),
	listTasksByProjectIdMock: vi.fn(),
	nextTaskSortOrderMock: vi.fn(),
	prismaMock: {
		$transaction: vi.fn()
	},
	replaceTaskAssigneesMock: vi.fn(),
	replaceTaskPredecessorsMock: vi.fn(),
	updateTaskDatesMock: vi.fn(),
	updateTaskForImportMock: vi.fn(),
	updateTaskSortOrderMock: vi.fn(),
	updateTaskWhereVersionMock: vi.fn()
}));

vi.mock('../../platform/prisma', () => ({
	prisma: prismaMock
}));

vi.mock('./repository', () => ({
	bumpTaskVersions: bumpTaskVersionsMock,
	countActiveUsersByIds: countActiveUsersByIdsMock,
	createTaskAssignees: createTaskAssigneesMock,
	createTaskPredecessors: createTaskPredecessorsMock,
	createTaskRecord: createTaskRecordMock,
	deleteTaskByIdInProject: deleteTaskByIdInProjectMock,
	findDependentTaskIds: findDependentTaskIdsMock,
	findProjectById: findProjectByIdMock,
	findTaskByIdInProject: findTaskByIdInProjectMock,
	findTaskByIdOrThrow: findTaskByIdOrThrowMock,
	listProjectTaskScheduleNodes: listProjectTaskScheduleNodesMock,
	listTaskSortOrdersByProjectId: listTaskSortOrdersByProjectIdMock,
	listTasksByProjectId: listTasksByProjectIdMock,
	nextTaskSortOrder: nextTaskSortOrderMock,
	replaceTaskAssignees: replaceTaskAssigneesMock,
	replaceTaskPredecessors: replaceTaskPredecessorsMock,
	updateTaskDates: updateTaskDatesMock,
	updateTaskForImport: updateTaskForImportMock,
	updateTaskSortOrder: updateTaskSortOrderMock,
	updateTaskWhereVersion: updateTaskWhereVersionMock
}));

import {
	createTaskUseCase,
	deleteTaskUseCase,
	importTasksUseCase,
	ProjectNotFoundError,
	reorderTasksUseCase,
	TaskModelValidationError,
	updateTaskUseCase
} from './usecases';

type MockTask = {
	assignees: Array<{ userId: string }>;
	endDate: string;
	id: string;
	note: string;
	predecessors: Array<{ predecessorTaskId: string }>;
	progress: number;
	projectId: string;
	sortOrder: number;
	startDate: string;
	title: string;
	version: number;
	updatedAt: Date;
};

function createTaskFixture(partial: Partial<MockTask> = {}): MockTask {
	return {
		assignees: [{ userId: 'user-1' }],
		endDate: '2026-03-02',
		id: 'task-1',
		note: '',
		predecessors: [],
		progress: 10,
		projectId: 'project-1',
		sortOrder: 0,
		startDate: '2026-03-01',
		title: '既存タスク',
		version: 1,
		updatedAt: new Date('2026-03-01T00:00:00.000Z'),
		...partial
	};
}

describe('tasks usecases additional coverage', () => {
	beforeEach(() => {
		vi.clearAllMocks();
		prismaMock.$transaction.mockImplementation(async (callback: (tx: unknown) => unknown) =>
			callback({ tx: true })
		);
		findDependentTaskIdsMock.mockResolvedValue([]);
	});

	it('createTaskUseCase should reject when the predecessor task does not exist', async () => {
		findProjectByIdMock.mockResolvedValueOnce({ id: 'project-1' });
		listProjectTaskScheduleNodesMock.mockResolvedValueOnce([]);

		await expect(
			createTaskUseCase('ws-1', 'project-1', {
				title: '新規',
				note: '',
				startDate: '2026-03-01',
				endDate: '2026-03-02',
				progress: 0,
				assigneeIds: [],
				predecessorTaskIds: ['task-prev']
			})
		).rejects.toThrow(TaskModelValidationError);
	});

	it('createTaskUseCase should use an explicit sort order when provided', async () => {
		const randomUUIDMock = vi
			.spyOn(globalThis.crypto, 'randomUUID')
			.mockReturnValueOnce('task-2' as ReturnType<typeof crypto.randomUUID>);
		findProjectByIdMock.mockResolvedValueOnce({ id: 'project-1' });
		listProjectTaskScheduleNodesMock.mockResolvedValueOnce([
			{
				id: 'task-prev',
				startDate: '2026-02-26',
				endDate: '2026-02-28',
				predecessors: []
			}
		]);
		createTaskRecordMock.mockResolvedValueOnce({ id: 'task-2' });
		findTaskByIdOrThrowMock.mockResolvedValueOnce(
			createTaskFixture({
				id: 'task-2',
				sortOrder: 9,
				predecessors: [{ predecessorTaskId: 'task-prev' }]
			})
		);

		await createTaskUseCase('ws-1', 'project-1', {
			title: '新規',
			note: '',
			startDate: '2026-03-01',
			endDate: '2026-03-02',
			progress: 0,
			sortOrder: 9,
			assigneeIds: [],
			predecessorTaskIds: ['task-prev']
		});

		expect(nextTaskSortOrderMock).not.toHaveBeenCalled();
		expect(createTaskRecordMock).toHaveBeenCalledWith(
			expect.objectContaining({
				sortOrder: 9
			}),
			expect.anything()
		);
		expect(createTaskPredecessorsMock).toHaveBeenCalledWith(
			'task-2',
			['task-prev'],
			expect.anything()
		);
		randomUUIDMock.mockRestore();
	});

	it('updateTaskUseCase should reject when dates are reversed', async () => {
		findProjectByIdMock.mockResolvedValueOnce({ id: 'project-1' });
		findTaskByIdInProjectMock.mockResolvedValueOnce(createTaskFixture());

		await expect(
			updateTaskUseCase('ws-1', 'project-1', 'task-1', {
				startDate: '2026-03-03',
				endDate: '2026-03-02',
				version: 1
			})
		).rejects.toThrow(TaskModelValidationError);
	});

	it('updateTaskUseCase should return null when the task does not exist', async () => {
		findProjectByIdMock.mockResolvedValueOnce({ id: 'project-1' });
		findTaskByIdInProjectMock.mockResolvedValueOnce(null);

		await expect(
			updateTaskUseCase('ws-1', 'project-1', 'task-missing', {
				title: '更新',
				version: 1
			})
		).resolves.toBeNull();
	});

	it('updateTaskUseCase should reject new assignees outside the project', async () => {
		findProjectByIdMock.mockResolvedValueOnce({ id: 'project-1' });
		findTaskByIdInProjectMock.mockResolvedValueOnce(createTaskFixture());
		countActiveUsersByIdsMock.mockResolvedValueOnce(0);

		await expect(
			updateTaskUseCase('ws-1', 'project-1', 'task-1', {
				assigneeIds: ['user-outside'],
				version: 1
			})
		).rejects.toThrow(TaskModelValidationError);
	});

	it('updateTaskUseCase should reject self-referencing predecessors', async () => {
		findProjectByIdMock.mockResolvedValueOnce({ id: 'project-1' });
		findTaskByIdInProjectMock.mockResolvedValueOnce(createTaskFixture());

		await expect(
			updateTaskUseCase('ws-1', 'project-1', 'task-1', {
				predecessorTaskIds: ['task-1'],
				version: 1
			})
		).rejects.toThrow(TaskModelValidationError);
	});

	it('updateTaskUseCase should reject missing predecessor tasks', async () => {
		findProjectByIdMock.mockResolvedValueOnce({ id: 'project-1' });
		findTaskByIdInProjectMock.mockResolvedValueOnce(createTaskFixture());
		listProjectTaskScheduleNodesMock.mockResolvedValueOnce([
			{ id: 'task-1', startDate: '2026-03-01', endDate: '2026-03-02', predecessors: [] }
		]);

		await expect(
			updateTaskUseCase('ws-1', 'project-1', 'task-1', {
				predecessorTaskIds: ['task-missing'],
				version: 1
			})
		).rejects.toThrow(TaskModelValidationError);
	});

	it('updateTaskUseCase should reject multi-hop dependency cycles', async () => {
		findProjectByIdMock.mockResolvedValueOnce({ id: 'project-1' });
		findTaskByIdInProjectMock.mockResolvedValueOnce(createTaskFixture());
		listProjectTaskScheduleNodesMock.mockResolvedValueOnce([
			{ id: 'task-1', startDate: '2026-03-01', endDate: '2026-03-02', predecessors: [] },
			{
				id: 'task-2',
				startDate: '2026-03-03',
				endDate: '2026-03-04',
				predecessors: [{ predecessorTaskId: 'task-1' }]
			},
			{
				id: 'task-3',
				startDate: '2026-03-05',
				endDate: '2026-03-06',
				predecessors: [{ predecessorTaskId: 'task-2' }]
			}
		]);

		await expect(
			updateTaskUseCase('ws-1', 'project-1', 'task-1', {
				predecessorTaskIds: ['task-3'],
				startDate: '2026-03-07',
				endDate: '2026-03-08',
				version: 1
			})
		).rejects.toThrow('循環依存になるため設定できません。');
	});

	it('updateTaskUseCase should reject when direct startDate violates Finish-to-Start', async () => {
		findProjectByIdMock.mockResolvedValueOnce({ id: 'project-1' });
		findTaskByIdInProjectMock.mockResolvedValueOnce(createTaskFixture());
		listProjectTaskScheduleNodesMock.mockResolvedValueOnce([
			{ id: 'task-0', startDate: '2026-02-27', endDate: '2026-03-01', predecessors: [] },
			{ id: 'task-1', startDate: '2026-03-01', endDate: '2026-03-02', predecessors: [] }
		]);

		await expect(
			updateTaskUseCase('ws-1', 'project-1', 'task-1', {
				predecessorTaskIds: ['task-0'],
				version: 1
			})
		).rejects.toThrow('開始日は先行タスクの終了日の翌日以降にしてください。');
	});

	it('updateTaskUseCase should forward all changed scalar fields', async () => {
		findProjectByIdMock.mockResolvedValueOnce({ id: 'project-1' });
		findTaskByIdInProjectMock.mockResolvedValueOnce(createTaskFixture());
		listProjectTaskScheduleNodesMock.mockResolvedValueOnce([
			{ id: 'task-1', startDate: '2026-03-01', endDate: '2026-03-02', predecessors: [] }
		]);
		updateTaskWhereVersionMock.mockResolvedValueOnce(1);
		findTaskByIdOrThrowMock.mockResolvedValueOnce(
			createTaskFixture({
				startDate: '2026-03-05',
				endDate: '2026-03-06',
				progress: 80,
				sortOrder: 4,
				version: 2
			})
		);

		await updateTaskUseCase('ws-1', 'project-1', 'task-1', {
			startDate: '2026-03-05',
			endDate: '2026-03-06',
			progress: 80,
			sortOrder: 4,
			version: 1
		});

		expect(updateTaskWhereVersionMock).toHaveBeenCalledWith(
			expect.objectContaining({
				expectedVersion: 1,
				data: expect.objectContaining({
					startDate: '2026-03-05',
					endDate: '2026-03-06',
					progress: 80,
					sortOrder: 4
				})
			}),
			expect.anything()
		);
	});

	it('updateTaskUseCase should forward note changes', async () => {
		findProjectByIdMock.mockResolvedValueOnce({ id: 'project-1' });
		findTaskByIdInProjectMock.mockResolvedValueOnce(createTaskFixture());
		listProjectTaskScheduleNodesMock.mockResolvedValueOnce([
			{ id: 'task-1', startDate: '2026-03-01', endDate: '2026-03-02', predecessors: [] }
		]);
		updateTaskWhereVersionMock.mockResolvedValueOnce(1);
		findTaskByIdOrThrowMock.mockResolvedValueOnce(
			createTaskFixture({
				note: '更新メモ',
				version: 2
			})
		);

		await updateTaskUseCase('ws-1', 'project-1', 'task-1', {
			note: '更新メモ',
			version: 1
		});

		expect(updateTaskWhereVersionMock).toHaveBeenCalledWith(
			expect.objectContaining({
				data: expect.objectContaining({
					note: '更新メモ'
				})
			}),
			expect.anything()
		);
	});

	it('updateTaskUseCase should treat identical assignee sets as a no-op', async () => {
		const existing = createTaskFixture({
			assignees: [{ userId: 'user-2' }, { userId: 'user-1' }]
		});
		findProjectByIdMock.mockResolvedValueOnce({ id: 'project-1' });
		findTaskByIdInProjectMock.mockResolvedValueOnce(existing);

		await expect(
			updateTaskUseCase('ws-1', 'project-1', 'task-1', {
				assigneeIds: ['user-1', 'user-2'],
				version: 1
			})
		).resolves.toEqual(existing);
		expect(updateTaskWhereVersionMock).not.toHaveBeenCalled();
	});

	it('updateTaskUseCase should replace assignees when the list length changes', async () => {
		findProjectByIdMock.mockResolvedValueOnce({ id: 'project-1' });
		findTaskByIdInProjectMock.mockResolvedValueOnce(
			createTaskFixture({
				assignees: [{ userId: 'user-1' }, { userId: 'user-2' }]
			})
		);
		listProjectTaskScheduleNodesMock.mockResolvedValueOnce([
			{ id: 'task-1', startDate: '2026-03-01', endDate: '2026-03-02', predecessors: [] }
		]);
		updateTaskWhereVersionMock.mockResolvedValueOnce(1);
		findTaskByIdOrThrowMock.mockResolvedValueOnce(
			createTaskFixture({
				assignees: [],
				version: 2
			})
		);

		await updateTaskUseCase('ws-1', 'project-1', 'task-1', {
			assigneeIds: [],
			version: 1
		});

		expect(replaceTaskAssigneesMock).toHaveBeenCalledWith('task-1', [], expect.anything());
	});

	it('updateTaskUseCase should return null when the lock target disappears during update', async () => {
		findProjectByIdMock.mockResolvedValueOnce({ id: 'project-1' });
		findTaskByIdInProjectMock
			.mockResolvedValueOnce(createTaskFixture())
			.mockResolvedValueOnce(null);
		listProjectTaskScheduleNodesMock.mockResolvedValueOnce([
			{ id: 'task-1', startDate: '2026-03-01', endDate: '2026-03-02', predecessors: [] },
			{ id: 'task-2', startDate: '2026-02-26', endDate: '2026-02-28', predecessors: [] }
		]);
		updateTaskWhereVersionMock.mockResolvedValueOnce(0);

		await expect(
			updateTaskUseCase('ws-1', 'project-1', 'task-1', {
				title: '更新',
				predecessorTaskIds: ['task-2'],
				version: 1
			})
		).resolves.toBeNull();
	});

	it('importTasksUseCase should reject empty items, missing predecessors, and FS violations', async () => {
		await expect(importTasksUseCase('ws-1', 'project-1', [])).rejects.toThrow(
			TaskModelValidationError
		);

		findProjectByIdMock.mockResolvedValueOnce({ id: 'project-1' });
		listTasksByProjectIdMock.mockResolvedValueOnce([]);
		await expect(
			importTasksUseCase('ws-1', 'project-1', [
				{
					taskId: null,
					title: '欠損先行',
					note: '',
					startDate: '2026-03-01',
					endDate: '2026-03-02',
					progress: 0,
					assigneeIds: [],
					predecessorTaskIds: ['missing-task']
				}
			])
		).rejects.toThrow('predecessorTaskIds に同一 project 外または存在しない task が含まれます。');

		findProjectByIdMock.mockResolvedValueOnce({ id: 'project-1' });
		listTasksByProjectIdMock.mockResolvedValueOnce([
			createTaskFixture({
				id: 'task-pred',
				startDate: '2026-03-01',
				endDate: '2026-03-05',
				assignees: [],
				predecessors: []
			})
		]);
		await expect(
			importTasksUseCase('ws-1', 'project-1', [
				{
					taskId: null,
					title: 'FS違反',
					note: '',
					startDate: '2026-03-05',
					endDate: '2026-03-06',
					progress: 0,
					assigneeIds: [],
					predecessorTaskIds: ['task-pred']
				}
			])
		).rejects.toThrow('開始日は先行タスクの終了日の翌日以降にしてください。');
	});

	it('deleteTaskUseCase should return false when delete count is zero', async () => {
		findProjectByIdMock.mockResolvedValueOnce({ id: 'project-1' });
		deleteTaskByIdInProjectMock.mockResolvedValueOnce(0);

		await expect(deleteTaskUseCase('ws-1', 'project-1', 'task-1')).resolves.toBe(false);
	});

	it('reorderTasksUseCase should reject when project does not exist', async () => {
		findProjectByIdMock.mockResolvedValueOnce(null);

		await expect(reorderTasksUseCase('ws-1', 'project-missing', ['task-1'])).rejects.toThrow(
			ProjectNotFoundError
		);
	});

	it('reorderTasksUseCase should reject unknown task ids', async () => {
		findProjectByIdMock.mockResolvedValueOnce({ id: 'project-1' });
		listTaskSortOrdersByProjectIdMock.mockResolvedValueOnce([{ id: 'task-1', sortOrder: 0 }]);

		await expect(reorderTasksUseCase('ws-1', 'project-1', ['task-2'])).rejects.toThrow(
			TaskModelValidationError
		);
	});
});
