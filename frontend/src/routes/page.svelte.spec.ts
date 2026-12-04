import { page } from 'vitest/browser';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import type {
	CreateTaskInput,
	CreateUserInput,
	ImportTaskItem,
	Project,
	Task,
	TasksRepo,
	UpdateTaskInput,
	User
} from '$lib/data/tasks/repo';

const mockRepoState = vi.hoisted(() => {
	function toIsoDate(date: Date): string {
		const year = date.getFullYear();
		const month = String(date.getMonth() + 1).padStart(2, '0');
		const day = String(date.getDate()).padStart(2, '0');
		return `${year}-${month}-${day}`;
	}

	function addDays(value: string, days: number): string {
		const [year, month, day] = value.split('-').map(Number);
		const date = new Date(Date.UTC(year, month - 1, day));
		date.setUTCDate(date.getUTCDate() + days);
		return toIsoDate(date);
	}

	let projects: Project[] = [];
	let users: User[] = [];
	let tasks: Task[] | null = null;
	let seq = 1;

	function nextUpdatedAt(): string {
		seq += 1;
		return new Date(Date.UTC(2026, 2, 1, 0, 0, seq)).toISOString();
	}

	function ensureTasks(): Task[] {
		if (!tasks) {
			const today = toIsoDate(new Date());
			const updatedAt = '2026-03-01T00:00:00.000Z';
			tasks = [
				{
					id: 'task-discovery',
					projectId: 'project-default',
					title: '要件確認',
					note: '初回ヒアリングのメモを整理する',
					startDate: addDays(today, -2),
					endDate: today,
					progress: 100,
					sortOrder: 0,
					version: 1,
					updatedAt,
					assigneeIds: ['user-ito'],
					predecessorTaskIds: []
				},
				{
					id: 'task-ui',
					projectId: 'project-default',
					title: 'UI実装',
					note: '',
					startDate: addDays(today, 1),
					endDate: addDays(today, 4),
					progress: 40,
					sortOrder: 1,
					version: 1,
					updatedAt,
					assigneeIds: ['user-sato', 'user-yamada'],
					predecessorTaskIds: ['task-discovery']
				},
				{
					id: 'task-api',
					projectId: 'project-mobile',
					title: 'API接続',
					note: '',
					startDate: today,
					endDate: addDays(today, 4),
					progress: 20,
					sortOrder: 0,
					version: 1,
					updatedAt,
					assigneeIds: ['user-yamada'],
					predecessorTaskIds: []
				},
				{
					id: 'task-check',
					projectId: 'project-mobile',
					title: '結合確認',
					note: '',
					startDate: addDays(today, 5),
					endDate: addDays(today, 7),
					progress: 0,
					sortOrder: 1,
					version: 1,
					updatedAt,
					assigneeIds: ['user-suzuki'],
					predecessorTaskIds: ['task-api']
				}
			];
		}
		return tasks;
	}

	function reset(): void {
		const updatedAt = '2026-03-01T00:00:00.000Z';
		seq = 1;
		projects = [
			{ id: 'project-default', name: 'Default Project', sortOrder: 0, updatedAt },
			{ id: 'project-mobile', name: 'Mobile App', sortOrder: 1, updatedAt }
		];
		users = [
			{ id: 'user-ito', name: '伊藤', isArchived: false, updatedAt },
			{ id: 'user-sato', name: '佐藤', isArchived: false, updatedAt },
			{ id: 'user-yamada', name: '山田', isArchived: false, updatedAt },
			{ id: 'user-suzuki', name: '鈴木', isArchived: false, updatedAt }
		];
		tasks = null;
	}

	reset();

	const repo: TasksRepo = {
		async listProjects() {
			return projects.map((project) => ({ ...project }));
		},
		async listProjectSummaries() {
			return projects.map((project) => ({
				...project,
				taskCount: ensureTasks().filter((task) => task.projectId === project.id).length
			}));
		},
		async createProject(input) {
			const created: Project = {
				id: `project-${++seq}`,
				name: input.name,
				sortOrder: projects.length,
				updatedAt: nextUpdatedAt()
			};
			projects.push(created);
			return { ...created };
		},
		async updateProject() {
			throw new Error('not implemented');
		},
		async reorderProjects() {
			return [];
		},
		async removeProject() {},
		async listUsers() {
			return users.map((user) => ({ ...user }));
		},
		async listUserSummaries() {
			return users.map((user) => ({
				...user,
				taskCount: ensureTasks().filter((task) => task.assigneeIds.includes(user.id)).length
			}));
		},
		async createUser(input: CreateUserInput) {
			const created: User = {
				id: `user-${++seq}`,
				name: input.name.trim(),
				isArchived: false,
				updatedAt: nextUpdatedAt()
			};
			users.push(created);
			return { ...created };
		},
		async updateUser() {
			throw new Error('not implemented');
		},
		async list(projectId: string) {
			return ensureTasks()
				.filter((task) => task.projectId === projectId)
				.sort((a, b) => a.sortOrder - b.sortOrder)
				.map((task) => ({
					...task,
					assigneeIds: [...task.assigneeIds],
					predecessorTaskIds: [...task.predecessorTaskIds]
				}));
		},
		async create(projectId: string, input: CreateTaskInput) {
			const current = ensureTasks();
			const created: Task = {
				id: `task-${++seq}`,
				projectId,
				title: input.title,
				note: input.note ?? '',
				startDate: input.startDate,
				endDate: input.endDate,
				progress: input.progress,
				sortOrder: input.sortOrder ?? current.filter((task) => task.projectId === projectId).length,
				version: 1,
				updatedAt: nextUpdatedAt(),
				assigneeIds: [...(input.assigneeIds ?? [])],
				predecessorTaskIds: [...(input.predecessorTaskIds ?? [])]
			};
			current.push(created);
			return {
				...created,
				assigneeIds: [...created.assigneeIds],
				predecessorTaskIds: [...created.predecessorTaskIds]
			};
		},
		async update(projectId: string, id: string, input: UpdateTaskInput) {
			const current = ensureTasks();
			const index = current.findIndex((task) => task.id === id && task.projectId === projectId);
			if (index < 0) {
				throw new Error(`task not found: ${id}`);
			}
			const target = current[index];
			if (target.version !== input.version) {
				throw new Error(
					'task は他ユーザーによって更新されました。再読み込みして再度お試しください。'
				);
			}
			const updated: Task = {
				...target,
				title: input.title ?? target.title,
				note: input.note ?? target.note,
				startDate: input.startDate ?? target.startDate,
				endDate: input.endDate ?? target.endDate,
				progress: input.progress ?? target.progress,
				sortOrder: input.sortOrder ?? target.sortOrder,
				version: target.version + 1,
				assigneeIds: input.assigneeIds ? [...input.assigneeIds] : [...target.assigneeIds],
				predecessorTaskIds:
					input.predecessorTaskIds !== undefined
						? [...input.predecessorTaskIds]
						: [...target.predecessorTaskIds],
				updatedAt: nextUpdatedAt()
			};
			current[index] = updated;
			return {
				...updated,
				assigneeIds: [...updated.assigneeIds],
				predecessorTaskIds: [...updated.predecessorTaskIds]
			};
		},
		async reorder(projectId: string, ids: string[]) {
			const current = ensureTasks();
			for (const [index, id] of ids.entries()) {
				const target = current.find((task) => task.id === id && task.projectId === projectId);
				if (target) {
					target.sortOrder = index;
				}
			}
			return this.list(projectId);
		},
		async importTasks(projectId: string, items: ImportTaskItem[]) {
			const current = ensureTasks();
			const existingById = new Map(
				current.filter((task) => task.projectId === projectId).map((task) => [task.id, task])
			);
			const sourceToTargetId = new Map<string, string>();
			let nextSort = current.filter((task) => task.projectId === projectId).length;
			let createdCount = 0;
			let updatedCount = 0;

			const planned = items.map((item) => {
				const existing = item.taskId ? existingById.get(item.taskId) : undefined;
				const targetId = existing ? existing.id : `task-${++seq}`;
				if (item.taskId) {
					sourceToTargetId.set(item.taskId, targetId);
				}
				return { item, existing, targetId };
			});

			for (const entry of planned) {
				const predecessorTaskIds = entry.item.predecessorTaskIds.map(
					(predecessorId) => sourceToTargetId.get(predecessorId) ?? predecessorId
				);
				if (entry.existing) {
					const idx = current.findIndex((task) => task.id === entry.existing!.id);
					current[idx] = {
						...entry.existing,
						title: entry.item.title,
						note: entry.item.note,
						startDate: entry.item.startDate,
						endDate: entry.item.endDate,
						progress: entry.item.progress,
						version: entry.existing.version + 1,
						updatedAt: nextUpdatedAt(),
						assigneeIds: [...entry.item.assigneeIds],
						predecessorTaskIds
					};
					updatedCount += 1;
				} else {
					current.push({
						id: entry.targetId,
						projectId,
						title: entry.item.title,
						note: entry.item.note,
						startDate: entry.item.startDate,
						endDate: entry.item.endDate,
						progress: entry.item.progress,
						sortOrder: nextSort++,
						version: 1,
						updatedAt: nextUpdatedAt(),
						assigneeIds: [...entry.item.assigneeIds],
						predecessorTaskIds
					});
					createdCount += 1;
				}
			}

			return {
				importedCount: items.length,
				createdCount,
				updatedCount,
				tasks: await this.list(projectId)
			};
		},
		async remove(projectId: string, id: string) {
			const current = ensureTasks();
			tasks = current.filter((task) => !(task.id === id && task.projectId === projectId));
		}
	};

	return {
		repo,
		reset
	};
});

vi.mock('$lib/data/tasks/repo', () => ({
	tasksRepo: mockRepoState.repo
}));

import { tasksRepo } from '$lib/data/tasks/repo';
import GanttWorkspaceView from '$lib/components/gantt/GanttWorkspaceView.svelte';

const TEST_WORKSPACE = {
	id: 'ws-test',
	name: 'Simple Gantt',
	hasPassword: false,
	updatedAt: '2026-03-01T00:00:00.000Z'
};

const FILTERS_STORAGE_KEY = `simple-gantt:task-filters:v2:${TEST_WORKSPACE.id}`;
const PROJECT_STORAGE_KEY = `simple-gantt:selected-project:v2:${TEST_WORKSPACE.id}`;

function renderWorkspacePage() {
	return render(GanttWorkspaceView, {
		workspace: TEST_WORKSPACE,
		visitedWorkspaces: [
			{
				id: TEST_WORKSPACE.id,
				name: TEST_WORKSPACE.name,
				hasPassword: TEST_WORKSPACE.hasPassword,
				lastVisitedAt: TEST_WORKSPACE.updatedAt
			}
		],
		onSelectWorkspace: vi.fn(),
		onRemoveVisitedWorkspace: vi.fn(),
		onWorkspaceUpdated: vi.fn(),
		onWorkspaceCreated: vi.fn(),
		onWorkspaceDeleted: vi.fn(),
		onWorkspaceLocked: vi.fn()
	});
}

async function renderPage(): Promise<void> {
	renderWorkspacePage();
	await expect.element(page.getByText('Simple Gantt')).toBeInTheDocument();
	await expect.element(page.getByTitle('要件確認', { exact: true })).toBeInTheDocument();
}

function queryInput(selector: string): HTMLInputElement {
	const input = document.querySelector(selector);
	if (!(input instanceof HTMLInputElement)) {
		throw new Error(`expected input: ${selector}`);
	}
	return input;
}

function queryTextarea(selector: string): HTMLTextAreaElement {
	const textarea = document.querySelector(selector);
	if (!(textarea instanceof HTMLTextAreaElement)) {
		throw new Error(`expected textarea: ${selector}`);
	}
	return textarea;
}

function extractPaneWidth(styleValue: string | null): number {
	const match = styleValue?.match(/--task-pane-width:\s*(\d+)px/);
	if (!match) {
		throw new Error(`expected pane width in style: ${styleValue}`);
	}
	return Number(match[1]);
}

describe('/+page.svelte', () => {
	beforeEach(() => {
		mockRepoState.reset();
		if (typeof localStorage !== 'undefined') {
			localStorage.clear();
		}
	});

	afterEach(() => {
		vi.useRealTimers();
	});

	it('should render workspace sidebar, toolbar, and timeline controls', async () => {
		await renderPage();
		await expect.element(page.getByText('Simple Gantt')).toBeInTheDocument();
		await expect
			.element(page.getByRole('heading', { name: 'Default Project' }))
			.toBeInTheDocument();
		await expect.element(page.getByRole('button', { name: 'タスク追加' })).toBeInTheDocument();
		await expect.element(page.getByRole('button', { name: 'フィルタ' })).toBeInTheDocument();
		await expect.element(page.getByRole('button', { name: 'その他の操作' })).toBeInTheDocument();
		await expect.element(page.getByRole('button', { name: '今日' })).toBeInTheDocument();
		await expect.element(page.getByRole('button', { name: 'Day' })).toBeInTheDocument();
		await expect.element(page.getByRole('button', { name: 'Week' })).toBeInTheDocument();
		await expect.element(page.getByRole('button', { name: 'Month' })).toBeInTheDocument();
		await expect.element(page.getByRole('button', { name: /メンバー管理/ })).toBeInTheDocument();
		await expect.element(page.getByText('4名')).toBeInTheDocument();
		await expect.element(page.getByRole('button', { name: '設定' })).toBeInTheDocument();
	});

	it('should open overflow menu and show import/export/settings options', async () => {
		await renderPage();

		await page.getByRole('button', { name: 'その他の操作' }).click();

		await expect
			.element(page.getByRole('menuitem', { name: 'CSV / XLSX 取込' }))
			.toBeInTheDocument();
		await expect.element(page.getByRole('menuitem', { name: 'CSV 出力' })).toBeInTheDocument();
		await expect.element(page.getByRole('menuitem', { name: 'XLSX 出力' })).toBeInTheDocument();
		await expect
			.element(page.getByRole('menuitem', { name: '列幅を自動調整' }))
			.toBeInTheDocument();
		await expect.element(page.getByRole('menuitem', { name: '同期間隔設定' })).toBeInTheDocument();
	});

	it('should switch project from sidebar and update visible task rows', async () => {
		await renderPage();

		await page.getByRole('button', { name: 'Mobile App' }).click();

		await expect.element(page.getByTitle('API接続', { exact: true })).toBeInTheDocument();
		await expect.element(page.getByTitle('結合確認', { exact: true })).toBeInTheDocument();
		await expect.element(page.getByTitle('要件確認', { exact: true })).not.toBeInTheDocument();
	});

	it('should restore selected project from localStorage on first render', async () => {
		localStorage.setItem(PROJECT_STORAGE_KEY, 'project-mobile');

		renderWorkspacePage();

		await expect.element(page.getByTitle('API接続', { exact: true })).toBeInTheDocument();
		await expect.element(page.getByRole('heading', { name: 'Mobile App' })).toBeInTheDocument();
		await expect.element(page.getByTitle('要件確認', { exact: true })).not.toBeInTheDocument();
	});

	it('should toggle zoom selection state', async () => {
		await renderPage();

		const dayButton = page.getByRole('button', { name: 'Day' });
		const monthButton = page.getByRole('button', { name: 'Month' });

		await expect.element(dayButton).toHaveAttribute('aria-pressed', 'true');
		await expect.element(monthButton).toHaveAttribute('aria-pressed', 'false');

		await monthButton.click();

		await expect.element(dayButton).toHaveAttribute('aria-pressed', 'false');
		await expect.element(monthButton).toHaveAttribute('aria-pressed', 'true');
		const now = new Date();
		const currentMonthLabel = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
		await expect
			.element(page.getByTestId('month-header-band').getByTitle(currentMonthLabel, { exact: true }))
			.toBeInTheDocument();
	});

	it('should filter by query and reset to default state', async () => {
		await renderPage();

		const searchInput = page.getByRole('searchbox', { name: 'タスクを検索' });
		await expect.element(page.getByText('2 件')).toBeInTheDocument();

		await searchInput.fill('要件');

		await expect.element(page.getByText('1 / 2 件')).toBeInTheDocument();
		await page.getByRole('button', { name: /フィルタ解除/ }).click();

		await expect.element(searchInput).toHaveValue('');
		await expect.element(page.getByText('2 件')).toBeInTheDocument();
	});

	it('should persist active filters and clear storage when filters are reset', async () => {
		await renderPage();

		const searchInput = page.getByRole('searchbox', { name: 'タスクを検索' });

		await searchInput.fill('要件');

		await vi.waitFor(() => {
			const stored = localStorage.getItem(FILTERS_STORAGE_KEY);
			expect(stored).not.toBeNull();
			expect(JSON.parse(stored as string)).toEqual({
				query: '要件',
				assignee: '',
				status: 'all',
				rangeStart: '',
				rangeEnd: ''
			});
		});

		await page.getByRole('button', { name: /フィルタ解除/ }).click();
		await expect.element(searchInput).toHaveValue('');
		await vi.waitFor(() => {
			expect(localStorage.getItem(FILTERS_STORAGE_KEY)).toBeNull();
		});
	});

	it('should open and close create task inspector', async () => {
		await renderPage();

		await page.getByRole('button', { name: 'タスク追加' }).click();
		await expect.element(page.getByRole('dialog')).toBeInTheDocument();
		await expect.element(page.getByRole('heading', { name: 'タスク追加' })).toBeInTheDocument();
		const noteField = page.getByRole('textbox', { name: 'メモ' });
		await expect.element(noteField).toBeInTheDocument();
		await noteField.fill('議論メモ');
		await expect.element(noteField).toHaveValue('議論メモ');

		await page.getByRole('button', { name: '閉じる', exact: true }).click();
		await expect.element(page.getByRole('dialog')).not.toBeInTheDocument();
	});

	it('should create a task through the modal and persist all edited fields', async () => {
		vi.useFakeTimers();
		vi.setSystemTime(new Date('2026-03-01T00:00:00.000Z'));
		await renderPage();

		await page.getByRole('button', { name: 'タスク追加' }).click();

		const titleInput = queryInput('input[name="taskTitle"]');
		const noteInput = queryTextarea('textarea[name="taskNote"]');
		const startDateInput = queryInput('input[name="taskStartDate"]');
		const endDateInput = queryInput('input[name="taskEndDate"]');
		const progressInput = queryInput('input[name="taskProgress"]');
		const predecessorCheckbox = queryInput(
			'input[name="taskPredecessorTaskIds"][value="task-discovery"]'
		);
		const assigneeCheckbox = queryInput('input[type="checkbox"][value="user-ito"]');

		titleInput.value = '追加タスク';
		titleInput.dispatchEvent(new Event('input', { bubbles: true }));
		noteInput.value = '追加メモ';
		noteInput.dispatchEvent(new Event('input', { bubbles: true }));
		startDateInput.value = '2026-03-10';
		startDateInput.dispatchEvent(new Event('input', { bubbles: true }));
		endDateInput.value = '2026-03-12';
		endDateInput.dispatchEvent(new Event('input', { bubbles: true }));
		progressInput.value = '55';
		progressInput.dispatchEvent(new Event('input', { bubbles: true }));
		predecessorCheckbox.checked = true;
		predecessorCheckbox.dispatchEvent(new Event('change', { bubbles: true }));
		assigneeCheckbox.checked = true;
		assigneeCheckbox.dispatchEvent(new Event('change', { bubbles: true }));

		const modalForm = document.querySelector('[role="dialog"] form');
		if (!(modalForm instanceof HTMLFormElement)) {
			throw new Error('expected modal form');
		}
		modalForm.dispatchEvent(new SubmitEvent('submit', { bubbles: true, cancelable: true }));

		await expect.element(page.getByRole('dialog')).not.toBeInTheDocument();
		await expect.element(page.getByTitle('追加タスク', { exact: true })).toBeInTheDocument();

		const created = (await tasksRepo.list('project-default')).find(
			(task) => task.title === '追加タスク'
		);
		expect(created).toMatchObject({
			note: '追加メモ',
			startDate: '2026-03-10',
			endDate: '2026-03-12',
			progress: 55,
			assigneeIds: ['user-ito'],
			predecessorTaskIds: ['task-discovery']
		});
	});

	it('should apply assignee, status, and date range filters', async () => {
		vi.useFakeTimers();
		vi.setSystemTime(new Date('2026-03-01T00:00:00.000Z'));
		await renderPage();

		await page.getByRole('button', { name: '担当者' }).click();
		await page.getByRole('option', { name: /伊藤/ }).click();

		await page.getByRole('button', { name: 'フィルタ', exact: true }).click();
		await page.getByRole('combobox', { name: 'ステータス' }).selectOptions('complete');

		const fromInput = queryInput('input[name="taskFilterRangeStart"]');
		const toInput = queryInput('input[name="taskFilterRangeEnd"]');
		fromInput.value = '2026-02-27';
		fromInput.dispatchEvent(new Event('input', { bubbles: true }));
		toInput.value = '2026-03-02';
		toInput.dispatchEvent(new Event('input', { bubbles: true }));

		await expect.element(page.getByText('1 / 2 件')).toBeInTheDocument();
		await expect.element(page.getByTitle('要件確認', { exact: true })).toBeInTheDocument();
		await expect.element(page.getByTitle('UI実装', { exact: true })).not.toBeInTheDocument();

		await vi.waitFor(() => {
			expect(JSON.parse(localStorage.getItem(FILTERS_STORAGE_KEY) as string)).toEqual({
				query: '',
				assignee: 'user-ito',
				status: 'complete',
				rangeStart: '2026-02-27',
				rangeEnd: '2026-03-02'
			});
		});
	});

	it('should delete the selected task from inspector after confirmation', async () => {
		const confirmSpy = vi.spyOn(window, 'confirm').mockReturnValue(true);
		await renderPage();

		await page.getByTitle('要件確認', { exact: true }).click();
		await page.getByRole('button', { name: 'タスクを削除' }).click();

		expect(confirmSpy).toHaveBeenCalledWith('"要件確認" を削除します。よろしいですか？');
		await vi.waitFor(async () => {
			const tasks = await tasksRepo.list('project-default');
			expect(tasks.some((task) => task.title === '要件確認')).toBe(false);
		});
		await expect.element(page.getByText('1 件')).toBeInTheDocument();
		confirmSpy.mockRestore();
	});

	it('should resize the task list pane and restore widths with auto fit', async () => {
		await renderPage();

		const grid = document.querySelector('main > div');
		if (!(grid instanceof HTMLDivElement)) {
			throw new Error('expected grid container');
		}

		const initialWidth = extractPaneWidth(grid.getAttribute('style'));

		const handle = page.getByRole('button', { name: 'Resize task column' }).element();
		handle.dispatchEvent(
			new PointerEvent('pointerdown', {
				bubbles: true,
				button: 0,
				pointerId: 1,
				clientX: 100
			})
		);
		window.dispatchEvent(
			new PointerEvent('pointermove', {
				pointerId: 1,
				clientX: 40
			})
		);
		window.dispatchEvent(
			new PointerEvent('pointerup', {
				pointerId: 1
			})
		);

		let resizedWidth = initialWidth;
		await vi.waitFor(() => {
			resizedWidth = extractPaneWidth(grid.getAttribute('style'));
			expect(resizedWidth).toBeLessThan(initialWidth);
		});

		await page.getByRole('button', { name: 'その他の操作' }).click();
		await page.getByRole('menuitem', { name: '列幅を自動調整' }).click();

		await vi.waitFor(() => {
			expect(extractPaneWidth(grid.getAttribute('style'))).not.toBe(resizedWidth);
		});
	});

	it('should commit task date changes when dragging a timeline bar', async () => {
		vi.useFakeTimers();
		vi.setSystemTime(new Date('2026-03-01T00:00:00.000Z'));
		await tasksRepo.create('project-default', {
			title: 'ドラッグ確認',
			note: '',
			startDate: '2026-03-10',
			endDate: '2026-03-12',
			progress: 0,
			assigneeIds: [],
			predecessorTaskIds: []
		});
		await renderPage();

		const timelineTask = document.querySelector('button[title="ドラッグ確認 / 担当: 未割り当て"]');
		if (!(timelineTask instanceof HTMLButtonElement)) {
			throw new Error('expected timeline task button');
		}

		timelineTask.dispatchEvent(
			new PointerEvent('pointerdown', {
				bubbles: true,
				button: 0,
				pointerId: 9,
				clientX: 100
			})
		);
		window.dispatchEvent(
			new PointerEvent('pointermove', {
				pointerId: 9,
				clientX: 130
			})
		);
		window.dispatchEvent(
			new PointerEvent('pointerup', {
				pointerId: 9
			})
		);

		await vi.waitFor(async () => {
			const updated = (await tasksRepo.list('project-default')).find(
				(task) => task.title === 'ドラッグ確認'
			);
			expect(updated).toMatchObject({
				startDate: '2026-03-11',
				endDate: '2026-03-13'
			});
		});
	});

	it('should undo the latest task date change from the toolbar button', async () => {
		vi.useFakeTimers();
		vi.setSystemTime(new Date('2026-03-01T00:00:00.000Z'));
		await tasksRepo.create('project-default', {
			title: 'Undo確認',
			note: '',
			startDate: '2026-03-10',
			endDate: '2026-03-12',
			progress: 0,
			assigneeIds: [],
			predecessorTaskIds: []
		});
		await renderPage();

		const timelineTask = document.querySelector('button[title="Undo確認 / 担当: 未割り当て"]');
		if (!(timelineTask instanceof HTMLButtonElement)) {
			throw new Error('expected timeline task button');
		}

		timelineTask.dispatchEvent(
			new PointerEvent('pointerdown', {
				bubbles: true,
				button: 0,
				pointerId: 11,
				clientX: 100
			})
		);
		window.dispatchEvent(
			new PointerEvent('pointermove', {
				pointerId: 11,
				clientX: 130
			})
		);
		window.dispatchEvent(
			new PointerEvent('pointerup', {
				pointerId: 11
			})
		);

		const undoButton = page.getByTitle('直前の変更を元に戻す', { exact: true });
		await expect.element(undoButton).toBeEnabled();
		await undoButton.click();

		await vi.waitFor(async () => {
			const restored = (await tasksRepo.list('project-default')).find(
				(task) => task.title === 'Undo確認'
			);
			expect(restored).toMatchObject({
				startDate: '2026-03-10',
				endDate: '2026-03-12'
			});
		});
		await expect.element(undoButton).not.toBeInTheDocument();
	});

	it('should cancel a pending import when unknown assignees are detected', async () => {
		vi.useFakeTimers();
		vi.setSystemTime(new Date('2026-03-01T00:00:00.000Z'));
		await renderPage();

		const input = queryInput('#gantt-import-file');
		const file = new File(
			[
				[
					'タスクID,タイトル,開始日,終了日,進捗(%),担当者,先行タスクID,メモ',
					',保留取込,2026-03-20,2026-03-21,0,新規担当者,,'
				].join('\n')
			],
			'pending.csv',
			{ type: 'text/csv' }
		);
		Object.defineProperty(input, 'files', {
			value: [file],
			configurable: true
		});
		input.dispatchEvent(new Event('change', { bubbles: true }));

		await expect.element(page.getByText('未登録担当者が見つかりました (1 名)')).toBeInTheDocument();
		await expect.element(page.getByText('新規担当者')).toBeInTheDocument();

		await page.getByRole('button', { name: 'キャンセル' }).click();

		await expect
			.element(page.getByText('未登録担当者が見つかりました (1 名)'))
			.not.toBeInTheDocument();
		await expect.element(page.getByText('取り込みをキャンセルしました。')).toBeInTheDocument();
	});

	it('should create missing users and continue importing tasks', async () => {
		vi.useFakeTimers();
		vi.setSystemTime(new Date('2026-03-01T00:00:00.000Z'));
		await renderPage();

		const input = queryInput('#gantt-import-file');
		const file = new File(
			[
				[
					'タスクID,タイトル,開始日,終了日,進捗(%),担当者,先行タスクID,メモ',
					',継続取込,2026-03-22,2026-03-24,10,新規担当者B,,取込メモ'
				].join('\n')
			],
			'continue.csv',
			{ type: 'text/csv' }
		);
		Object.defineProperty(input, 'files', {
			value: [file],
			configurable: true
		});
		input.dispatchEvent(new Event('change', { bubbles: true }));

		await expect.element(page.getByText('未登録担当者が見つかりました (1 名)')).toBeInTheDocument();
		await page.getByRole('button', { name: '不足ユーザーを作成して続行' }).click();

		await expect.element(page.getByTitle('継続取込', { exact: true })).toBeInTheDocument();
		await expect
			.element(page.getByText('1 件のタスクを取り込みました。1 名のユーザーを作成しました。'))
			.toBeInTheDocument();
		await expect
			.element(page.getByText('未登録担当者が見つかりました (1 名)'))
			.not.toBeInTheDocument();

		const users = await tasksRepo.listUsers();
		expect(users.some((user) => user.name === '新規担当者B')).toBe(true);
	});

	it('should upsert existing and new tasks atomically on CSV import', async () => {
		vi.useFakeTimers();
		vi.setSystemTime(new Date('2026-03-01T00:00:00.000Z'));
		await renderPage();

		const input = queryInput('#gantt-import-file');
		const file = new File(
			[
				[
					'タスクID,タイトル,開始日,終了日,進捗(%),担当者,先行タスクID,メモ',
					'task-discovery,要件確認（CSV更新）,2026-02-27,2026-03-01,100,伊藤,,更新済みメモ',
					',CSV新規後続,2026-03-05,2026-03-06,0,佐藤,task-discovery,新規メモ'
				].join('\n')
			],
			'upsert.csv',
			{ type: 'text/csv' }
		);
		Object.defineProperty(input, 'files', {
			value: [file],
			configurable: true
		});
		input.dispatchEvent(new Event('change', { bubbles: true }));

		await expect.element(page.getByText('2 件のタスクを取り込みました。')).toBeInTheDocument();
		await expect
			.element(page.getByTitle('要件確認（CSV更新）', { exact: true }))
			.toBeInTheDocument();
		await expect.element(page.getByTitle('CSV新規後続', { exact: true })).toBeInTheDocument();

		const projectTasks = await tasksRepo.list('project-default');
		const updatedExisting = projectTasks.find((task) => task.id === 'task-discovery');
		const createdFollowup = projectTasks.find((task) => task.title === 'CSV新規後続');
		expect(updatedExisting).toMatchObject({
			title: '要件確認（CSV更新）',
			note: '更新済みメモ',
			version: 2
		});
		expect(createdFollowup).toMatchObject({
			predecessorTaskIds: ['task-discovery'],
			assigneeIds: ['user-sato']
		});
	});

	it('should open inspector when clicking a task row and update it in place', async () => {
		await renderPage();

		await page.getByTitle('要件確認', { exact: true }).click();

		await expect.element(page.getByRole('dialog')).toBeInTheDocument();
		await expect.element(page.getByRole('heading', { name: 'タスク詳細' })).toBeInTheDocument();

		const titleInput = queryInput('input[name="taskTitle"]');
		const noteInput = queryTextarea('textarea[name="taskNote"]');
		expect(titleInput.value).toBe('要件確認');
		expect(noteInput.value).toBe('初回ヒアリングのメモを整理する');

		titleInput.value = '要件確認（更新）';
		titleInput.dispatchEvent(new Event('input', { bubbles: true }));
		noteInput.value = '更新後のメモ';
		noteInput.dispatchEvent(new Event('input', { bubbles: true }));

		const modalForm = document.querySelector('[role="dialog"] form');
		if (!(modalForm instanceof HTMLFormElement)) {
			throw new Error('expected modal form');
		}
		modalForm.dispatchEvent(new SubmitEvent('submit', { bubbles: true, cancelable: true }));

		await expect.element(page.getByRole('dialog')).not.toBeInTheDocument();
		await expect.element(page.getByTitle('要件確認（更新）', { exact: true })).toBeInTheDocument();

		const updated = (await tasksRepo.list('project-default')).find(
			(task) => task.id === 'task-discovery'
		);
		expect(updated).toMatchObject({
			title: '要件確認（更新）',
			note: '更新後のメモ'
		});
	});

	it('should show overdue summary and timeline title for overdue tasks', async () => {
		vi.useFakeTimers();
		vi.setSystemTime(new Date('2026-03-01T00:00:00.000Z'));
		await tasksRepo.list('project-default');
		vi.setSystemTime(new Date('2026-03-10T00:00:00.000Z'));

		await renderPage();

		await expect.element(page.getByText('遅延 1件')).toBeInTheDocument();
		await expect
			.element(page.getByTitle('UI実装 / 担当: 佐藤, 山田 / 遅延中', { exact: true }))
			.toBeInTheDocument();
	});

	it('should scroll timeline to today when the today button is clicked', async () => {
		vi.useFakeTimers();
		vi.setSystemTime(new Date('2026-03-01T00:00:00.000Z'));
		await tasksRepo.create('project-default', {
			title: '長期タスク',
			note: '',
			startDate: '2025-12-01',
			endDate: '2026-06-01',
			progress: 30,
			assigneeIds: [],
			predecessorTaskIds: []
		});

		await renderPage();

		const todayLine = page.getByTestId('gantt-today-line');
		await expect.element(todayLine).toBeInTheDocument();
		const scrollIntoViewSpy = vi.spyOn(todayLine.element(), 'scrollIntoView');

		await page.getByRole('button', { name: '今日' }).click();

		expect(scrollIntoViewSpy).toHaveBeenCalledOnce();
		expect(scrollIntoViewSpy).toHaveBeenCalledWith({
			block: 'nearest',
			inline: 'center'
		});
		scrollIntoViewSpy.mockRestore();
	});
});
