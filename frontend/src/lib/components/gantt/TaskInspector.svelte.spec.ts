import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import type { Task, User } from '$lib/data/tasks/repo';
import TaskInspector from './TaskInspector.svelte';

const users: User[] = [
	{ id: 'user-1', name: '伊藤', isArchived: false, updatedAt: '2026-03-01T00:00:00.000Z' },
	{ id: 'user-2', name: '佐藤', isArchived: false, updatedAt: '2026-03-01T00:00:00.000Z' }
];

const tasks: Task[] = [
	{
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
		predecessorTaskIds: []
	},
	{
		id: 'task-2',
		projectId: 'project-1',
		title: '設計',
		note: '',
		startDate: '2026-03-04',
		endDate: '2026-03-06',
		progress: 0,
		sortOrder: 1,
		version: 1,
		updatedAt: '2026-03-01T00:00:00.000Z',
		assigneeIds: [],
		predecessorTaskIds: []
	},
	{
		id: 'task-3',
		projectId: 'project-1',
		title: '後続実装',
		note: '',
		startDate: '2026-03-07',
		endDate: '2026-03-09',
		progress: 0,
		sortOrder: 2,
		version: 1,
		updatedAt: '2026-03-01T00:00:00.000Z',
		assigneeIds: [],
		predecessorTaskIds: ['task-1']
	}
];

function renderInspector(
	props: Partial<{
		open: boolean;
		mode: 'create' | 'edit';
		title: string;
		note: string;
		startDate: string;
		endDate: string;
		progress: number;
		users: readonly User[];
		currentTaskId: string | null;
		assigneeIds: string[];
		predecessorTaskIds: string[];
		error: string;
		isSubmitting: boolean;
		onClose: () => void;
		onSubmit: (event: SubmitEvent) => void;
		onDelete?: () => void;
		onTitleChange: (value: string) => void;
		onNoteChange: (value: string) => void;
		onStartDateChange: (value: string) => void;
		onEndDateChange: (value: string) => void;
		onProgressChange: (value: number) => void;
		onToggleAssignee: (userId: string) => void;
		onCreateUser?: (name: string) => Promise<void>;
		onTogglePredecessor: (taskId: string) => void;
	}> = {}
) {
	return render(TaskInspector, {
		props: {
			open: true,
			mode: 'edit',
			title: '要件確認',
			note: 'メモ',
			startDate: '2026-03-01',
			endDate: '2026-03-03',
			progress: 20,
			users,
			tasks,
			currentTaskId: 'task-1',
			assigneeIds: ['user-1'],
			predecessorTaskIds: [],
			error: '',
			isSubmitting: false,
			onClose: vi.fn(),
			onSubmit: vi.fn((event: SubmitEvent) => event.preventDefault()),
			onDelete: vi.fn(),
			onTitleChange: vi.fn(),
			onNoteChange: vi.fn(),
			onStartDateChange: vi.fn(),
			onEndDateChange: vi.fn(),
			onProgressChange: vi.fn(),
			onToggleAssignee: vi.fn(),
			onTogglePredecessor: vi.fn(),
			...props
		}
	});
}

describe('TaskInspector.svelte', () => {
	it('should not render when closed', () => {
		const view = renderInspector({ open: false });
		expect(view.container.querySelector('[role="dialog"]')).toBeNull();
	});

	it('should exclude self and downstream successors and show archived assignees', () => {
		const archivedUser: User = {
			id: 'user-archived',
			name: '退職者',
			isArchived: true,
			updatedAt: '2026-03-01T00:00:00.000Z'
		};
		const view = renderInspector({
			users: [...users, archivedUser],
			assigneeIds: ['user-1', 'user-archived'],
			error: '保存に失敗しました。'
		});

		expect(view.container.textContent).toContain('タスク詳細');
		expect(view.container.textContent).toContain('退職者 (アーカイブ済み)');
		expect(view.container.textContent).toContain('保存に失敗しました。');

		const predecessorValues = [
			...view.container.querySelectorAll('input[name="taskPredecessorTaskIds"]')
		].map((input) => (input as HTMLInputElement).value);
		expect(predecessorValues).toEqual(['task-2']);
	});

	it('should allow quick-creating a new assignee and deleting the task', async () => {
		const onSubmit = vi.fn((event: SubmitEvent) => event.preventDefault());
		const onCreateUser = vi.fn().mockResolvedValue(undefined);
		const onDelete = vi.fn();
		const view = renderInspector({ onSubmit, onCreateUser, onDelete });

		const quickInput = view.container.querySelector('input[name="quickCreateAssigneeName"]');
		const addButton = [...view.container.querySelectorAll('button')].find(
			(button) => button.textContent?.trim() === '追加'
		);
		const deleteButton = [...view.container.querySelectorAll('button')].find(
			(button) => button.textContent?.trim() === 'タスクを削除'
		);
		if (
			!(quickInput instanceof HTMLInputElement) ||
			!(addButton instanceof HTMLButtonElement) ||
			!(deleteButton instanceof HTMLButtonElement)
		) {
			throw new Error('expected inspector controls');
		}

		quickInput.value = '田中';
		quickInput.dispatchEvent(new Event('input', { bubbles: true }));
		await vi.waitFor(() => {
			expect(addButton.disabled).toBe(false);
		});
		addButton.click();

		await vi.waitFor(() => {
			expect(onCreateUser).toHaveBeenCalledWith('田中');
		});
		expect(onSubmit).not.toHaveBeenCalled();

		deleteButton.click();
		expect(onDelete).toHaveBeenCalledOnce();
	});

	it('should filter assignees by search query and allow removing selected chips', async () => {
		const onToggleAssignee = vi.fn();
		const manyUsers: User[] = [
			...users,
			{ id: 'user-3', name: '高橋', isArchived: false, updatedAt: '2026-03-01T00:00:00.000Z' }
		];
		const view = renderInspector({
			users: manyUsers,
			assigneeIds: ['user-1'],
			onToggleAssignee
		});

		const searchInput = view.container.querySelector('input[name="assigneeSearchQuery"]');
		if (!(searchInput instanceof HTMLInputElement)) {
			throw new Error('expected assignee search input');
		}
		searchInput.value = '高橋';
		searchInput.dispatchEvent(new Event('input', { bubbles: true }));

		await vi.waitFor(() => {
			const values = [...view.container.querySelectorAll('input[name="taskAssigneeIds"]')].map(
				(input) => (input as HTMLInputElement).value
			);
			expect(values).toEqual(['user-3']);
		});

		const removeChipButton = view.container.querySelector(
			'button[aria-label="伊藤 を担当から外す"]'
		);
		if (!(removeChipButton instanceof HTMLButtonElement)) {
			throw new Error('expected remove chip button');
		}
		removeChipButton.click();
		expect(onToggleAssignee).toHaveBeenCalledWith('user-1');
	});
});
