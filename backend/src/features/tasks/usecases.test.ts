import { beforeEach, describe, expect, it, vi } from 'vitest';

const {
	txMock,
	prismaMock,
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
	replaceTaskAssigneesMock,
	replaceTaskPredecessorsMock,
	updateTaskDatesMock,
	updateTaskForImportMock,
	updateTaskSortOrderMock,
	updateTaskWhereVersionMock
} = vi.hoisted(() => {
	const txMock = { tx: true };
	return {
		txMock,
		prismaMock: {
			$transaction: vi.fn()
		},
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
		replaceTaskAssigneesMock: vi.fn(),
		replaceTaskPredecessorsMock: vi.fn(),
		updateTaskDatesMock: vi.fn(),
		updateTaskForImportMock: vi.fn(),
		updateTaskSortOrderMock: vi.fn(),
		updateTaskWhereVersionMock: vi.fn()
	};
});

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
	listTasksUseCase,
	ProjectNotFoundError,
	reorderTasksUseCase,
	TaskModelValidationError,
	TaskOptimisticLockError,
	updateTaskUseCase
} from './usecases';

type MockTask = {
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
	assignees: Array<{ userId: string }>;
	predecessors: Array<{ predecessorTaskId: string }>;
};

function createTaskFixture(partial: Partial<MockTask> = {}): MockTask {
	return {
		id: 'task-1',
		projectId: 'project-1',
		title: '既存タスク',
		note: '',
		startDate: '2026-02-20',
		endDate: '2026-02-21',
		progress: 10,
		sortOrder: 0,
		version: 1,
		updatedAt: new Date('2026-02-20T00:00:00.000Z'),
		assignees: [{ userId: 'user-1' }],
		predecessors: [],
		...partial
	};
}

describe('tasks usecases', () => {
	beforeEach(() => {
		vi.clearAllMocks();
		prismaMock.$transaction.mockImplementation(async (callback: (tx: unknown) => unknown) =>
			callback(txMock)
		);
		findDependentTaskIdsMock.mockResolvedValue([]);
	});

	it('listTasksUseCase should reject when project does not exist', async () => {
		findProjectByIdMock.mockResolvedValueOnce(null);

		await expect(listTasksUseCase('ws-1', 'project-missing')).rejects.toBeInstanceOf(
			ProjectNotFoundError
		);
		expect(listTasksByProjectIdMock).not.toHaveBeenCalled();
	});

	it('listTasksUseCase should return tasks in project', async () => {
		const rows = [createTaskFixture()];
		findProjectByIdMock.mockResolvedValueOnce({ id: 'project-1' });
		listTasksByProjectIdMock.mockResolvedValueOnce(rows);

		await expect(listTasksUseCase('ws-1', 'project-1')).resolves.toEqual(rows);
		expect(listTasksByProjectIdMock).toHaveBeenCalledWith('project-1');
	});

	it('createTaskUseCase should create task with multiple Finish-to-Start predecessors', async () => {
		const randomUUIDMock = vi
			.spyOn(globalThis.crypto, 'randomUUID')
			.mockReturnValueOnce('task-uuid' as ReturnType<typeof crypto.randomUUID>);
		findProjectByIdMock.mockResolvedValueOnce({ id: 'project-1' });
		countActiveUsersByIdsMock.mockResolvedValueOnce(1);
		listProjectTaskScheduleNodesMock.mockResolvedValueOnce([
			{ id: 'task-a', startDate: '2026-02-15', endDate: '2026-02-18', predecessors: [] },
			{ id: 'task-b', startDate: '2026-02-17', endDate: '2026-02-19', predecessors: [] }
		]);
		nextTaskSortOrderMock.mockResolvedValueOnce(4);
		createTaskRecordMock.mockResolvedValueOnce({ id: 'task-uuid' });
		findTaskByIdOrThrowMock.mockResolvedValueOnce(
			createTaskFixture({
				id: 'task-uuid',
				title: '新規',
				note: '',
				startDate: '2026-02-20',
				endDate: '2026-02-21',
				progress: 0,
				sortOrder: 4,
				predecessors: [{ predecessorTaskId: 'task-a' }, { predecessorTaskId: 'task-b' }]
			})
		);

		const actual = await createTaskUseCase('ws-1', 'project-1', {
			title: '新規',
			note: '',
			startDate: '2026-02-20',
			endDate: '2026-02-21',
			progress: 0,
			assigneeIds: ['user-1'],
			predecessorTaskIds: ['task-a', 'task-b']
		});

		expect(createTaskRecordMock).toHaveBeenCalledWith(
			{
				id: 'task-uuid',
				projectId: 'project-1',
				title: '新規',
				note: '',
				startDate: '2026-02-20',
				endDate: '2026-02-21',
				progress: 0,
				sortOrder: 4
			},
			txMock
		);
		expect(createTaskAssigneesMock).toHaveBeenCalledWith('task-uuid', ['user-1'], txMock);
		expect(createTaskPredecessorsMock).toHaveBeenCalledWith(
			'task-uuid',
			['task-a', 'task-b'],
			txMock
		);
		expect(actual.predecessors).toEqual([
			{ predecessorTaskId: 'task-a' },
			{ predecessorTaskId: 'task-b' }
		]);
		randomUUIDMock.mockRestore();
	});

	it('createTaskUseCase should reject when startDate violates Finish-to-Start rule', async () => {
		findProjectByIdMock.mockResolvedValueOnce({ id: 'project-1' });
		listProjectTaskScheduleNodesMock.mockResolvedValueOnce([
			{ id: 'task-a', startDate: '2026-02-15', endDate: '2026-02-20', predecessors: [] }
		]);

		await expect(
			createTaskUseCase('ws-1', 'project-1', {
				title: '新規',
				note: '',
				startDate: '2026-02-20',
				endDate: '2026-02-22',
				progress: 0,
				assigneeIds: [],
				predecessorTaskIds: ['task-a']
			})
		).rejects.toThrow('開始日は先行タスクの終了日の翌日以降にしてください。');
	});

	it('createTaskUseCase should reject assignee outside project members', async () => {
		findProjectByIdMock.mockResolvedValueOnce({ id: 'project-1' });
		countActiveUsersByIdsMock.mockResolvedValueOnce(0);

		await expect(
			createTaskUseCase('ws-1', 'project-1', {
				title: '新規',
				note: '',
				startDate: '2026-02-20',
				endDate: '2026-02-21',
				progress: 0,
				assigneeIds: ['user-not-member'],
				predecessorTaskIds: []
			})
		).rejects.toBeInstanceOf(TaskModelValidationError);
	});

	it('updateTaskUseCase should return existing task for no-op update', async () => {
		const existing = createTaskFixture();
		findProjectByIdMock.mockResolvedValueOnce({ id: 'project-1' });
		findTaskByIdInProjectMock.mockResolvedValueOnce(existing);

		const actual = await updateTaskUseCase('ws-1', 'project-1', 'task-1', {
			title: '既存タスク',
			version: 1
		});

		expect(actual).toEqual(existing);
		expect(updateTaskWhereVersionMock).not.toHaveBeenCalled();
		expect(findTaskByIdOrThrowMock).not.toHaveBeenCalled();
	});

	it('updateTaskUseCase should throw optimistic lock error when CAS update affects zero rows', async () => {
		const existing = createTaskFixture({ version: 2 });
		findProjectByIdMock.mockResolvedValueOnce({ id: 'project-1' });
		findTaskByIdInProjectMock.mockResolvedValueOnce(existing).mockResolvedValueOnce(existing);
		listProjectTaskScheduleNodesMock.mockResolvedValueOnce([
			{ id: 'task-1', startDate: '2026-02-20', endDate: '2026-02-21', predecessors: [] }
		]);
		updateTaskWhereVersionMock.mockResolvedValueOnce(0);

		await expect(
			updateTaskUseCase('ws-1', 'project-1', 'task-1', {
				title: '更新後タスク',
				version: 2
			})
		).rejects.toBeInstanceOf(TaskOptimisticLockError);
	});

	it('updateTaskUseCase should throw optimistic lock error when version mismatches', async () => {
		findProjectByIdMock.mockResolvedValueOnce({ id: 'project-1' });
		findTaskByIdInProjectMock.mockResolvedValueOnce(createTaskFixture({ version: 2 }));

		await expect(
			updateTaskUseCase('ws-1', 'project-1', 'task-1', {
				title: '更新後タスク',
				version: 1
			})
		).rejects.toBeInstanceOf(TaskOptimisticLockError);
		expect(updateTaskWhereVersionMock).not.toHaveBeenCalled();
	});

	it('updateTaskUseCase should allow keeping archived or former assignees while blocking new non-members', async () => {
		const existing = createTaskFixture({
			assignees: [{ userId: 'user-archived' }]
		});
		const updated = createTaskFixture({
			title: 'アーカイブ担当者維持',
			assignees: [{ userId: 'user-archived' }, { userId: 'user-active-member' }],
			version: 2
		});
		findProjectByIdMock.mockResolvedValueOnce({ id: 'project-1' });
		findTaskByIdInProjectMock.mockResolvedValueOnce(existing);
		countActiveUsersByIdsMock.mockResolvedValueOnce(1);
		listProjectTaskScheduleNodesMock.mockResolvedValueOnce([
			{ id: 'task-1', startDate: '2026-02-20', endDate: '2026-02-21', predecessors: [] }
		]);
		updateTaskWhereVersionMock.mockResolvedValueOnce(1);
		findTaskByIdOrThrowMock.mockResolvedValueOnce(updated);

		const actual = await updateTaskUseCase('ws-1', 'project-1', 'task-1', {
			title: 'アーカイブ担当者維持',
			assigneeIds: ['user-archived', 'user-active-member'],
			version: 1
		});

		expect(countActiveUsersByIdsMock).toHaveBeenCalledWith('ws-1', ['user-active-member'], txMock);
		expect(actual).toEqual(updated);
	});

	it('updateTaskUseCase should auto-shift downstream successors in topological order and keep slack', async () => {
		const existing = createTaskFixture({
			id: 'task-1',
			startDate: '2026-02-20',
			endDate: '2026-02-21'
		});
		const updated = createTaskFixture({
			id: 'task-1',
			startDate: '2026-02-23',
			endDate: '2026-02-24',
			version: 2
		});
		findProjectByIdMock.mockResolvedValueOnce({ id: 'project-1' });
		findTaskByIdInProjectMock.mockResolvedValueOnce(existing);
		listProjectTaskScheduleNodesMock.mockResolvedValueOnce([
			{ id: 'task-1', startDate: '2026-02-20', endDate: '2026-02-21', predecessors: [] },
			{
				id: 'task-2',
				startDate: '2026-02-22',
				endDate: '2026-02-23',
				predecessors: [{ predecessorTaskId: 'task-1' }]
			},
			{
				id: 'task-3',
				startDate: '2026-02-24',
				endDate: '2026-02-26',
				predecessors: [{ predecessorTaskId: 'task-2' }]
			},
			{
				id: 'task-4',
				startDate: '2026-02-26',
				endDate: '2026-02-27',
				predecessors: [{ predecessorTaskId: 'task-1' }]
			}
		]);
		updateTaskWhereVersionMock.mockResolvedValueOnce(1);
		findTaskByIdOrThrowMock.mockResolvedValueOnce(updated);

		await updateTaskUseCase('ws-1', 'project-1', 'task-1', {
			startDate: '2026-02-23',
			endDate: '2026-02-24',
			version: 1
		});

		expect(updateTaskDatesMock).toHaveBeenCalledTimes(2);
		expect(updateTaskDatesMock).toHaveBeenNthCalledWith(
			1,
			'task-2',
			{ startDate: '2026-02-25', endDate: '2026-02-26' },
			txMock
		);
		expect(updateTaskDatesMock).toHaveBeenNthCalledWith(
			2,
			'task-3',
			{ startDate: '2026-02-27', endDate: '2026-03-01' },
			txMock
		);
	});

	it('updateTaskUseCase should advance version on relation-only updates', async () => {
		const existing = createTaskFixture();
		const updated = createTaskFixture({
			assignees: [{ userId: 'user-2' }],
			predecessors: [{ predecessorTaskId: 'task-0' }],
			version: 2
		});
		findProjectByIdMock.mockResolvedValueOnce({ id: 'project-1' });
		findTaskByIdInProjectMock.mockResolvedValueOnce(existing);
		countActiveUsersByIdsMock.mockResolvedValueOnce(1);
		listProjectTaskScheduleNodesMock.mockResolvedValueOnce([
			{ id: 'task-0', startDate: '2026-02-15', endDate: '2026-02-19', predecessors: [] },
			{ id: 'task-1', startDate: '2026-02-20', endDate: '2026-02-21', predecessors: [] }
		]);
		updateTaskWhereVersionMock.mockResolvedValueOnce(1);
		findTaskByIdOrThrowMock.mockResolvedValueOnce(updated);

		const actual = await updateTaskUseCase('ws-1', 'project-1', 'task-1', {
			assigneeIds: ['user-2'],
			predecessorTaskIds: ['task-0'],
			version: 1
		});

		expect(updateTaskWhereVersionMock).toHaveBeenCalledWith(
			expect.objectContaining({
				projectId: 'project-1',
				taskId: 'task-1',
				expectedVersion: 1,
				data: {
					updatedAt: expect.any(Date)
				}
			}),
			txMock
		);
		expect(replaceTaskAssigneesMock).toHaveBeenCalledWith('task-1', ['user-2'], txMock);
		expect(replaceTaskPredecessorsMock).toHaveBeenCalledWith('task-1', ['task-0'], txMock);
		expect(actual).toEqual(updated);
	});

	it('importTasksUseCase should upsert existing and new tasks atomically with predecessor resolution and auto-shift', async () => {
		const randomUUIDMock = vi
			.spyOn(globalThis.crypto, 'randomUUID')
			.mockReturnValueOnce('new-uuid-1' as ReturnType<typeof crypto.randomUUID>);
		const existingPred = createTaskFixture({
			id: 'task-existing-1',
			title: '既存設計',
			startDate: '2026-03-01',
			endDate: '2026-03-03',
			progress: 50,
			sortOrder: 0,
			version: 2,
			assignees: [{ userId: 'user-archived' }],
			predecessors: []
		});
		const existingDownstream = createTaskFixture({
			id: 'task-existing-2',
			title: '未変更後続',
			startDate: '2026-03-04',
			endDate: '2026-03-05',
			progress: 0,
			sortOrder: 1,
			version: 1,
			assignees: [],
			predecessors: [{ predecessorTaskId: 'task-existing-1' }]
		});
		const resultingTasks = [existingPred, existingDownstream];

		findProjectByIdMock.mockResolvedValueOnce({ id: 'project-1' });
		listTasksByProjectIdMock
			.mockResolvedValueOnce([existingPred, existingDownstream])
			.mockResolvedValueOnce(resultingTasks);
		countActiveUsersByIdsMock.mockResolvedValueOnce(1);
		nextTaskSortOrderMock.mockResolvedValueOnce(2);

		const actual = await importTasksUseCase('ws-1', 'project-1', [
			{
				taskId: 'task-existing-1',
				title: '既存設計（延長）',
				startDate: '2026-03-01',
				endDate: '2026-03-05',
				progress: 80,
				note: '延長理由',
				assigneeIds: ['user-archived', 'user-active'],
				predecessorTaskIds: []
			},
			{
				taskId: 'temp-row-2',
				title: '新規後続',
				startDate: '2026-03-06',
				endDate: '2026-03-08',
				progress: 0,
				note: '',
				assigneeIds: ['user-active'],
				predecessorTaskIds: ['task-existing-1']
			}
		]);

		expect(countActiveUsersByIdsMock).toHaveBeenCalledWith('ws-1', ['user-active'], txMock);
		expect(updateTaskForImportMock).toHaveBeenCalledWith(
			{
				taskId: 'task-existing-1',
				title: '既存設計（延長）',
				note: '延長理由',
				startDate: '2026-03-01',
				endDate: '2026-03-05',
				progress: 80
			},
			txMock
		);
		expect(replaceTaskAssigneesMock).toHaveBeenCalledWith(
			'task-existing-1',
			['user-archived', 'user-active'],
			txMock
		);
		expect(createTaskRecordMock).toHaveBeenCalledWith(
			{
				id: 'new-uuid-1',
				projectId: 'project-1',
				title: '新規後続',
				note: '',
				startDate: '2026-03-06',
				endDate: '2026-03-08',
				progress: 0,
				sortOrder: 2
			},
			txMock
		);
		expect(createTaskAssigneesMock).toHaveBeenCalledWith('new-uuid-1', ['user-active'], txMock);
		expect(createTaskPredecessorsMock).toHaveBeenCalledWith(
			'new-uuid-1',
			['task-existing-1'],
			txMock
		);
		expect(updateTaskDatesMock).toHaveBeenCalledWith(
			'task-existing-2',
			{ startDate: '2026-03-06', endDate: '2026-03-07' },
			txMock
		);
		expect(actual).toEqual({
			importedCount: 2,
			createdCount: 1,
			updatedCount: 1,
			tasks: resultingTasks
		});
		randomUUIDMock.mockRestore();
	});

	it('importTasksUseCase should resolve temporary source task ids inside predecessors and skip unchanged updates', async () => {
		const randomUUIDMock = vi
			.spyOn(globalThis.crypto, 'randomUUID')
			.mockReturnValueOnce('new-a' as ReturnType<typeof crypto.randomUUID>)
			.mockReturnValueOnce('new-b' as ReturnType<typeof crypto.randomUUID>);
		const existingIdentical = createTaskFixture({
			id: 'task-same',
			title: '変更なし',
			note: '',
			startDate: '2026-03-01',
			endDate: '2026-03-02',
			progress: 100,
			sortOrder: 0,
			version: 5,
			assignees: [{ userId: 'user-1' }],
			predecessors: []
		});

		findProjectByIdMock.mockResolvedValueOnce({ id: 'project-1' });
		listTasksByProjectIdMock
			.mockResolvedValueOnce([existingIdentical])
			.mockResolvedValueOnce([existingIdentical]);
		nextTaskSortOrderMock.mockResolvedValueOnce(1);

		const actual = await importTasksUseCase('ws-1', 'project-1', [
			{
				taskId: 'task-same',
				title: '変更なし',
				note: '',
				startDate: '2026-03-01',
				endDate: '2026-03-02',
				progress: 100,
				assigneeIds: ['user-1'],
				predecessorTaskIds: []
			},
			{
				taskId: 'csv-1',
				title: '新規A',
				note: '',
				startDate: '2026-03-03',
				endDate: '2026-03-04',
				progress: 0,
				assigneeIds: [],
				predecessorTaskIds: []
			},
			{
				taskId: 'csv-2',
				title: '新規B',
				note: '',
				startDate: '2026-03-05',
				endDate: '2026-03-06',
				progress: 0,
				assigneeIds: [],
				predecessorTaskIds: ['csv-1']
			}
		]);

		expect(updateTaskForImportMock).not.toHaveBeenCalled();
		expect(createTaskPredecessorsMock).toHaveBeenNthCalledWith(1, 'new-a', [], txMock);
		expect(createTaskPredecessorsMock).toHaveBeenNthCalledWith(2, 'new-b', ['new-a'], txMock);
		expect(actual.createdCount).toBe(2);
		expect(actual.updatedCount).toBe(1);
		randomUUIDMock.mockRestore();
	});

	it('importTasksUseCase should reject dependency cycles spanning existing DB tasks and rollback', async () => {
		const existingA = createTaskFixture({
			id: 'task-a',
			startDate: '2026-03-01',
			endDate: '2026-03-02',
			assignees: [],
			predecessors: []
		});
		const existingB = createTaskFixture({
			id: 'task-b',
			startDate: '2026-03-03',
			endDate: '2026-03-04',
			assignees: [],
			predecessors: [{ predecessorTaskId: 'task-a' }]
		});

		findProjectByIdMock.mockResolvedValueOnce({ id: 'project-1' });
		listTasksByProjectIdMock.mockResolvedValueOnce([existingA, existingB]);

		await expect(
			importTasksUseCase('ws-1', 'project-1', [
				{
					taskId: 'task-a',
					title: '環状更新',
					startDate: '2026-03-05',
					endDate: '2026-03-06',
					progress: 0,
					note: '',
					assigneeIds: [],
					predecessorTaskIds: ['task-b']
				}
			])
		).rejects.toThrow('循環依存になるため設定できません。');
		expect(updateTaskForImportMock).not.toHaveBeenCalled();
		expect(createTaskRecordMock).not.toHaveBeenCalled();
	});

	it('deleteTaskUseCase should return false when task does not exist', async () => {
		findProjectByIdMock.mockResolvedValueOnce({ id: 'project-1' });
		deleteTaskByIdInProjectMock.mockResolvedValueOnce(0);

		await expect(deleteTaskUseCase('ws-1', 'project-1', 'task-missing')).resolves.toBe(false);
		expect(bumpTaskVersionsMock).not.toHaveBeenCalled();
	});

	it('deleteTaskUseCase should bump dependent task versions when predecessor task is deleted', async () => {
		findProjectByIdMock.mockResolvedValueOnce({ id: 'project-1' });
		findDependentTaskIdsMock.mockResolvedValueOnce(['task-2']);
		deleteTaskByIdInProjectMock.mockResolvedValueOnce(1);

		await expect(deleteTaskUseCase('ws-1', 'project-1', 'task-1')).resolves.toBe(true);
		expect(deleteTaskByIdInProjectMock).toHaveBeenCalledWith('project-1', 'task-1', txMock);
		expect(bumpTaskVersionsMock).toHaveBeenCalledWith(['task-2'], txMock);
	});

	it('reorderTasksUseCase should reject when ids count does not match', async () => {
		findProjectByIdMock.mockResolvedValueOnce({ id: 'project-1' });
		listTaskSortOrdersByProjectIdMock.mockResolvedValueOnce([
			{ id: 'task-1', sortOrder: 0 },
			{ id: 'task-2', sortOrder: 1 }
		]);

		await expect(reorderTasksUseCase('ws-1', 'project-1', ['task-1'])).rejects.toBeInstanceOf(
			TaskModelValidationError
		);
		expect(updateTaskSortOrderMock).not.toHaveBeenCalled();
	});

	it('reorderTasksUseCase should update only tasks whose sortOrder changed', async () => {
		findProjectByIdMock.mockResolvedValueOnce({ id: 'project-1' });
		listTaskSortOrdersByProjectIdMock.mockResolvedValueOnce([
			{ id: 'task-1', sortOrder: 0 },
			{ id: 'task-2', sortOrder: 1 },
			{ id: 'task-3', sortOrder: 2 }
		]);
		listTasksByProjectIdMock.mockResolvedValueOnce([
			createTaskFixture({ id: 'task-2', sortOrder: 0 }),
			createTaskFixture({ id: 'task-1', sortOrder: 1 }),
			createTaskFixture({ id: 'task-3', sortOrder: 2 })
		]);

		const actual = await reorderTasksUseCase('ws-1', 'project-1', ['task-2', 'task-1', 'task-3']);

		expect(updateTaskSortOrderMock).toHaveBeenCalledTimes(2);
		expect(updateTaskSortOrderMock).toHaveBeenNthCalledWith(1, 'task-2', 0, txMock);
		expect(updateTaskSortOrderMock).toHaveBeenNthCalledWith(2, 'task-1', 1, txMock);
		expect(actual).toEqual([
			createTaskFixture({ id: 'task-2', sortOrder: 0 }),
			createTaskFixture({ id: 'task-1', sortOrder: 1 }),
			createTaskFixture({ id: 'task-3', sortOrder: 2 })
		]);
	});
});
