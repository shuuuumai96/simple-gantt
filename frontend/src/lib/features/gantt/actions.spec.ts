import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ImportTaskItem, Project, Task } from '$lib/data/tasks/repo';
import {
	changeProjectSelectionAction,
	createMissingUsersAction,
	commitTaskDateRangeAction,
	deleteTaskAction,
	importTasksAction,
	loadInitialProjectAction,
	reorderTasksAction,
	shouldEnableGanttSync,
	submitTaskAction,
	type GanttTasksStore
} from './actions';

function projectFixture(partial: Partial<Project> = {}): Project {
	return {
		id: 'project-1',
		name: 'Project',
		sortOrder: 0,
		updatedAt: '2026-02-20T00:00:00.000Z',
		...partial
	};
}

function taskFixture(partial: Partial<Task> = {}): Task {
	return {
		id: 'task-1',
		projectId: 'project-1',
		title: '設計',
		note: '',
		startDate: '2026-02-20',
		endDate: '2026-02-21',
		progress: 0,
		sortOrder: 0,
		version: 1,
		updatedAt: '2026-02-20T00:00:00.000Z',
		assigneeIds: [],
		predecessorTaskIds: [],
		...partial
	};
}

describe('gantt actions', () => {
	const store = {
		loadProjects: vi.fn(),
		load: vi.fn(),
		create: vi.fn(),
		update: vi.fn(),
		remove: vi.fn(),
		reorder: vi.fn(),
		importTasks: vi.fn()
	} satisfies GanttTasksStore;

	beforeEach(() => {
		vi.clearAllMocks();
	});

	it('loadInitialProjectAction should load stored project when present', async () => {
		store.loadProjects.mockResolvedValueOnce([
			projectFixture({ id: 'project-a' }),
			projectFixture({ id: 'project-b' })
		]);
		store.load.mockResolvedValueOnce([]);

		const actual = await loadInitialProjectAction({
			store,
			storedProjectId: 'project-b'
		});

		expect(actual).toEqual({
			kind: 'ok',
			projectId: 'project-b'
		});
		expect(store.load).toHaveBeenCalledWith('project-b');
	});

	it('loadInitialProjectAction should return empty when no project exists', async () => {
		store.loadProjects.mockResolvedValueOnce([]);

		const actual = await loadInitialProjectAction({
			store,
			storedProjectId: ''
		});

		expect(actual).toEqual({
			kind: 'empty',
			message: '利用可能なプロジェクトがありません。'
		});
	});

	it('loadInitialProjectAction should fall back to the first project when stored id is missing', async () => {
		store.loadProjects.mockResolvedValueOnce([
			projectFixture({ id: 'project-a' }),
			projectFixture({ id: 'project-b' })
		]);
		store.load.mockResolvedValueOnce([]);

		const actual = await loadInitialProjectAction({
			store,
			storedProjectId: 'project-missing'
		});

		expect(actual).toEqual({
			kind: 'ok',
			projectId: 'project-a'
		});
		expect(store.load).toHaveBeenCalledWith('project-a');
	});

	it('submitTaskAction should update by reusing version from source task', async () => {
		store.update.mockResolvedValueOnce(taskFixture({ id: 'task-updated', version: 2 }));

		const result = await submitTaskAction({
			store,
			mode: 'edit',
			projectId: 'project-1',
			createInput: {
				title: '更新後',
				note: '',
				startDate: '2026-02-20',
				endDate: '2026-02-21',
				progress: 10,
				assigneeIds: [],
				predecessorTaskIds: []
			},
			editingTaskId: 'task-1',
			sourceTask: taskFixture({ version: 3 })
		});

		expect(result).toEqual({
			kind: 'ok',
			selectedTaskId: 'task-updated'
		});
		expect(store.update).toHaveBeenCalledWith('project-1', 'task-1', {
			title: '更新後',
			note: '',
			startDate: '2026-02-20',
			endDate: '2026-02-21',
			progress: 10,
			assigneeIds: [],
			predecessorTaskIds: [],
			version: 3
		});
	});

	it('submitTaskAction should create new tasks and guard missing edit targets', async () => {
		store.create.mockResolvedValueOnce(taskFixture({ id: 'task-created' }));

		await expect(
			submitTaskAction({
				store,
				mode: 'create',
				projectId: 'project-1',
				createInput: {
					title: '新規',
					note: '',
					startDate: '2026-02-20',
					endDate: '2026-02-21',
					progress: 10,
					assigneeIds: [],
					predecessorTaskIds: []
				},
				editingTaskId: null,
				sourceTask: null
			})
		).resolves.toEqual({
			kind: 'ok',
			selectedTaskId: 'task-created'
		});

		await expect(
			submitTaskAction({
				store,
				mode: 'edit',
				projectId: 'project-1',
				createInput: {
					title: '更新後',
					note: '',
					startDate: '2026-02-20',
					endDate: '2026-02-21',
					progress: 10,
					assigneeIds: [],
					predecessorTaskIds: []
				},
				editingTaskId: null,
				sourceTask: null
			})
		).resolves.toEqual({
			kind: 'error',
			message: '編集対象のタスクが見つかりません。'
		});
	});

	it('importTasksAction should submit all items in a single backend import call', async () => {
		const items: ImportTaskItem[] = [
			{
				taskId: 'source-task-1',
				title: '要件確認',
				note: '',
				startDate: '2026-02-20',
				endDate: '2026-02-21',
				progress: 40,
				assigneeIds: [],
				predecessorTaskIds: []
			},
			{
				taskId: 'source-task-2',
				title: '実装',
				note: '',
				startDate: '2026-02-22',
				endDate: '2026-02-23',
				progress: 20,
				assigneeIds: [],
				predecessorTaskIds: ['source-task-1']
			}
		];

		store.importTasks.mockResolvedValueOnce({
			importedCount: 2,
			createdCount: 1,
			updatedCount: 1,
			tasks: []
		});

		const result = await importTasksAction({
			store,
			projectId: 'project-1',
			items
		});

		expect(result).toEqual({
			kind: 'ok',
			importedCount: 2
		});
		expect(store.importTasks).toHaveBeenCalledTimes(1);
		expect(store.importTasks).toHaveBeenCalledWith('project-1', items);
	});

	it('importTasksAction should return contract errors for empty input and missing project', async () => {
		await expect(
			importTasksAction({
				store,
				projectId: '',
				items: []
			})
		).resolves.toEqual({
			kind: 'error',
			message: 'プロジェクトを選択してください。'
		});

		await expect(
			importTasksAction({
				store,
				projectId: 'project-1',
				items: []
			})
		).resolves.toEqual({
			kind: 'error',
			message: '取込対象のタスクがありません。'
		});
	});

	it('createMissingUsersAction should create missing users in deterministic order', async () => {
		const createUser = vi
			.fn()
			.mockResolvedValueOnce({
				id: 'user-10',
				name: '新規A',
				isArchived: false,
				updatedAt: '2026-02-23T00:00:00.000Z'
			})
			.mockResolvedValueOnce({
				id: 'user-11',
				name: '新規B',
				isArchived: false,
				updatedAt: '2026-02-23T00:00:00.000Z'
			});

		const result = await createMissingUsersAction({
			missingNames: ['新規A', '新規B', '新規A'],
			createUser
		});

		expect(result).toEqual({
			kind: 'ok',
			createdUsers: [
				{
					id: 'user-10',
					name: '新規A',
					isArchived: false,
					updatedAt: '2026-02-23T00:00:00.000Z'
				},
				{
					id: 'user-11',
					name: '新規B',
					isArchived: false,
					updatedAt: '2026-02-23T00:00:00.000Z'
				}
			],
			createdCount: 2
		});
		expect(createUser).toHaveBeenCalledTimes(2);
		expect(createUser).toHaveBeenNthCalledWith(1, { name: '新規A' });
		expect(createUser).toHaveBeenNthCalledWith(2, { name: '新規B' });
	});

	it('createMissingUsersAction should map errors into user-facing message', async () => {
		const createUser = vi.fn().mockRejectedValueOnce(new Error('user create failed'));

		const result = await createMissingUsersAction({
			missingNames: ['新規A'],
			createUser
		});

		expect(result).toEqual({
			kind: 'error',
			message: 'user create failed'
		});
	});

	it('simple actions should map errors to user-facing messages', async () => {
		store.reorder.mockRejectedValueOnce(new Error('reorder failed'));
		store.remove.mockRejectedValueOnce(new Error('remove failed'));
		store.update.mockRejectedValueOnce(new Error('date update failed'));

		await expect(
			reorderTasksAction({
				store,
				projectId: 'project-1',
				ids: ['task-1']
			})
		).resolves.toBe('reorder failed');
		await expect(
			deleteTaskAction({
				store,
				projectId: 'project-1',
				taskId: 'task-1'
			})
		).resolves.toBe('remove failed');
		await expect(
			commitTaskDateRangeAction({
				store,
				projectId: 'project-1',
				taskId: 'task-1',
				startDate: '2026-02-20',
				endDate: '2026-02-21',
				version: 1
			})
		).resolves.toEqual({
			kind: 'error',
			message: 'date update failed'
		});
	});

	it('changeProjectSelectionAction should keep previous project when loading next project fails', async () => {
		store.load.mockRejectedValueOnce(new Error('cannot switch project'));

		const result = await changeProjectSelectionAction({
			store,
			currentProjectId: 'project-a',
			nextProjectId: 'project-b'
		});

		expect(result).toEqual({
			kind: 'error',
			projectId: 'project-a',
			message: 'cannot switch project'
		});
	});

	it('changeProjectSelectionAction should return ok with next project id on success', async () => {
		store.load.mockResolvedValueOnce([]);

		const result = await changeProjectSelectionAction({
			store,
			currentProjectId: 'project-a',
			nextProjectId: 'project-b'
		});

		expect(result).toEqual({
			kind: 'ok',
			projectId: 'project-b'
		});
	});

	it('changeProjectSelectionAction should noop when target is blank or unchanged', async () => {
		await expect(
			changeProjectSelectionAction({
				store,
				currentProjectId: 'project-a',
				nextProjectId: ''
			})
		).resolves.toEqual({
			kind: 'noop',
			projectId: 'project-a'
		});

		await expect(
			changeProjectSelectionAction({
				store,
				currentProjectId: 'project-a',
				nextProjectId: 'project-a'
			})
		).resolves.toEqual({
			kind: 'noop',
			projectId: 'project-a'
		});
	});

	it('simple actions should return success results and import/create-user helpers should cover edge cases', async () => {
		store.reorder.mockResolvedValueOnce([]);
		store.remove.mockResolvedValueOnce(undefined);
		store.update.mockResolvedValueOnce(taskFixture());
		store.importTasks.mockRejectedValueOnce(new Error('import failed'));

		await expect(
			reorderTasksAction({
				store,
				projectId: 'project-1',
				ids: ['task-1']
			})
		).resolves.toBeNull();
		await expect(
			deleteTaskAction({
				store,
				projectId: 'project-1',
				taskId: 'task-1'
			})
		).resolves.toBeNull();
		await expect(
			commitTaskDateRangeAction({
				store,
				projectId: 'project-1',
				taskId: 'task-1',
				startDate: '2026-02-20',
				endDate: '2026-02-21',
				version: 1
			})
		).resolves.toEqual({
			kind: 'ok',
			task: taskFixture()
		});
		await expect(
			importTasksAction({
				store,
				projectId: 'project-1',
				items: [
					{
						taskId: null,
						title: '失敗タスク',
						note: '',
						startDate: '2026-02-20',
						endDate: '2026-02-21',
						progress: 0,
						assigneeIds: [],
						predecessorTaskIds: []
					}
				]
			})
		).resolves.toEqual({
			kind: 'error',
			message: 'import failed'
		});
		await expect(
			createMissingUsersAction({
				missingNames: [' ', ''],
				createUser: vi.fn()
			})
		).resolves.toEqual({
			kind: 'ok',
			createdUsers: [],
			createdCount: 0
		});
	});

	it('shouldEnableGanttSync should require initialization, selected project, and idle submission state', () => {
		expect(
			shouldEnableGanttSync({
				selectedProjectId: 'project-a',
				isSubmitting: false,
				isInitialized: false
			})
		).toBe(false);

		expect(
			shouldEnableGanttSync({
				selectedProjectId: '',
				isSubmitting: false,
				isInitialized: true
			})
		).toBe(false);

		expect(
			shouldEnableGanttSync({
				selectedProjectId: 'project-a',
				isSubmitting: true,
				isInitialized: true
			})
		).toBe(false);

		expect(
			shouldEnableGanttSync({
				selectedProjectId: 'project-a',
				isSubmitting: false,
				isInitialized: true
			})
		).toBe(true);
	});
});
