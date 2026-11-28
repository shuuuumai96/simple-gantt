import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Task, User } from '$lib/data/tasks/repo';
import type { TaskFormInput } from './state';
import type { TaskDateRange } from './types';
import { createGanttPageHandlers } from './pageHandlers';

function taskFixture(partial: Partial<Task> = {}): Task {
	return {
		id: 'task-1',
		projectId: 'project-1',
		title: '要件確認',
		note: '',
		startDate: '2026-03-01',
		endDate: '2026-03-03',
		progress: 20,
		sortOrder: 0,
		version: 1,
		updatedAt: '2026-03-01T00:00:00.000Z',
		assigneeIds: [],
		predecessorTaskIds: [],
		...partial
	};
}

function createStateHarness(initialTasks: Task[] = []) {
	let selectedTask: Task | null = taskFixture({
		id: 'task selected',
		projectId: 'project selected'
	});
	let taskForm: TaskFormInput = {
		title: '',
		note: '',
		startDate: '2026-03-01',
		endDate: '2026-03-03',
		progress: 0,
		assigneeIds: [],
		predecessorTaskIds: []
	};
	let taskDatePreviews: Record<string, TaskDateRange> = {};
	const taskById = new Map(initialTasks.map((task) => [task.id, task]));

	const store = {
		create: vi.fn(),
		importTasks: vi.fn(),
		load: vi.fn(),
		remove: vi.fn(),
		reorder: vi.fn(),
		update: vi.fn()
	};

	const setSelectedTaskId = vi.fn();
	const setModalMode = vi.fn();
	const setEditingTaskId = vi.fn();
	const setFormError = vi.fn();
	const setIsModalOpen = vi.fn();

	const handlers = createGanttPageHandlers({
		state: {
			read: () => ({
				editingTaskId: null,
				lastUndoAction: null,
				modalMode: 'create',
				orderedTasks: initialTasks,
				pendingImportRows: null,
				pendingMissingAssigneeNames: [],
				projectMembers: [] as User[],
				selectedProjectId: 'project-1',
				selectedProjectName: 'project-1',
				selectedTask,
				taskById,
				taskDatePreviews,
				taskForm,
				users: [] as User[]
			}),
			clearPendingImport: vi.fn(),
			closeModal: vi.fn(),
			setActionError: vi.fn(),
			setActionSuccess: vi.fn(),
			setEditingTaskId,
			setFormError,
			setIsExporting: vi.fn(),
			setIsImporting: vi.fn(),
			setIsModalOpen,
			setIsSubmitting: vi.fn(),
			setIsUndoing: vi.fn(),
			setModalMode,
			setPendingImportState: vi.fn(),
			setSelectedProjectId: vi.fn(),
			setSelectedTaskId,
			setTaskDatePreviews: (previews) => {
				taskDatePreviews = previews;
			},
			setTaskForm: (form) => {
				taskForm = form;
			},
			setUndoAction: vi.fn()
		},
		deps: {
			store,
			createUser: vi.fn(),
			setProjectMembers: vi.fn(),
			isBrowser: () => true,
			confirmDelete: vi.fn().mockReturnValue(true),
			emptyTaskForm: {
				title: '',
				note: '',
				startDate: '',
				endDate: '',
				progress: 0,
				assigneeIds: [],
				predecessorTaskIds: []
			}
		}
	});

	return {
		handlers,
		setSelectedTask: (task: Task | null) => {
			selectedTask = task;
		},
		getTaskForm: () => taskForm,
		getTaskDatePreviews: () => taskDatePreviews,
		setSelectedTaskId,
		setModalMode,
		setEditingTaskId,
		setFormError,
		setIsModalOpen
	};
}

describe('pageHandlers local handlers', () => {
	afterEach(() => {
		vi.unstubAllGlobals();
	});

	it('openEditModal should open edit modal with selected task values', () => {
		const harness = createStateHarness();

		harness.handlers.openEditModal();

		expect(harness.setSelectedTaskId).toHaveBeenCalledWith('task selected');
		expect(harness.setModalMode).toHaveBeenCalledWith('edit');
		expect(harness.setEditingTaskId).toHaveBeenCalledWith('task selected');
		expect(harness.getTaskForm()).toEqual({
			title: '要件確認',
			note: '',
			startDate: '2026-03-01',
			endDate: '2026-03-03',
			progress: 20,
			assigneeIds: [],
			predecessorTaskIds: []
		});
		expect(harness.setFormError).toHaveBeenCalledWith('');
		expect(harness.setIsModalOpen).toHaveBeenCalledWith(true);
	});

	it('openEditModal should prioritize explicit task argument', () => {
		const harness = createStateHarness();
		const explicitTask = taskFixture({
			id: 'task explicit',
			projectId: 'project explicit',
			title: '明示タスク',
			note: 'メモ',
			assigneeIds: ['user-1'],
			predecessorTaskIds: ['task-0']
		});

		harness.handlers.openEditModal(explicitTask);

		expect(harness.setSelectedTaskId).toHaveBeenCalledWith('task explicit');
		expect(harness.setModalMode).toHaveBeenCalledWith('edit');
		expect(harness.setEditingTaskId).toHaveBeenCalledWith('task explicit');
		expect(harness.getTaskForm()).toEqual({
			title: '明示タスク',
			note: 'メモ',
			startDate: '2026-03-01',
			endDate: '2026-03-03',
			progress: 20,
			assigneeIds: ['user-1'],
			predecessorTaskIds: ['task-0']
		});
		expect(harness.setIsModalOpen).toHaveBeenCalledWith(true);
	});

	it('toggleFormAssignee should add and remove assignee id', () => {
		const harness = createStateHarness();

		harness.handlers.toggleFormAssignee('user-1');
		expect(harness.getTaskForm().assigneeIds).toEqual(['user-1']);

		harness.handlers.toggleFormAssignee('user-1');
		expect(harness.getTaskForm().assigneeIds).toEqual([]);
	});

	it('toggleFormPredecessor should toggle predecessor ids and auto-adjust dates to next day when needed', () => {
		const harness = createStateHarness([
			taskFixture({
				id: 'task-pred',
				startDate: '2026-03-01',
				endDate: '2026-03-05'
			})
		]);

		harness.handlers.toggleFormPredecessor('task-pred');
		expect(harness.getTaskForm().predecessorTaskIds).toEqual(['task-pred']);
		expect(harness.getTaskForm().startDate).toBe('2026-03-06');
		expect(harness.getTaskForm().endDate).toBe('2026-03-08');

		harness.handlers.toggleFormPredecessor('task-pred');
		expect(harness.getTaskForm().predecessorTaskIds).toEqual([]);
	});

	it('setTaskDatePreview and clearTaskDatePreview should mutate preview map', () => {
		const harness = createStateHarness();

		harness.handlers.setTaskDatePreview('task-1', '2026-03-10', '2026-03-12');
		expect(harness.getTaskDatePreviews()).toEqual({
			'task-1': {
				startDate: '2026-03-10',
				endDate: '2026-03-12'
			}
		});

		harness.handlers.clearTaskDatePreview('task-1');
		expect(harness.getTaskDatePreviews()).toEqual({});
	});

	it('openEditModal should no-op when selected task is missing', () => {
		const harness = createStateHarness();
		harness.setSelectedTask(null);

		harness.handlers.openEditModal();

		expect(harness.setIsModalOpen).not.toHaveBeenCalled();
	});
});
