import { page } from 'vitest/browser';
import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import type { User } from '$lib/data/tasks/repo';
import type { TaskCompletionFilter, ZoomLevel } from '$lib/features/gantt/types';
import GanttToolbar from './GanttToolbar.svelte';

const users: User[] = [
	{ id: 'user-1', name: '伊藤', isArchived: false, updatedAt: '2026-03-01T00:00:00.000Z' }
];

function renderToolbar(
	props: Partial<{
		selectedProjectName: string;
		totalTasks: number;
		matchedTasks: number;
		overdueCount: number;
		users: readonly User[];
		taskCountByUserId: Readonly<Record<string, number>>;
		unassignedCount: number;
		query: string;
		assignee: string;
		status: TaskCompletionFilter;
		rangeStart: string;
		rangeEnd: string;
		zoom: ZoomLevel;
		hasActiveFilters: boolean;
		hasProject: boolean;
		isSidebarCollapsed: boolean;
		importDisabled: boolean;
		isImporting: boolean;
		exportDisabled: boolean;
		isExporting: boolean;
		onOpenMobileSidebar: () => void;
		onExpandSidebar: () => void;
		onQueryChange: (value: string) => void;
		onAssigneeChange: (value: string) => void;
		onStatusChange: (value: TaskCompletionFilter) => void;
		onRangeStartChange: (value: string) => void;
		onRangeEndChange: (value: string) => void;
		onResetFilters: () => void;
		onJumpToToday: () => void;
		onZoomChange: (zoom: ZoomLevel) => void;
		onCreate: () => void;
		onImport: (file: File) => void;
		onExport: (format: 'csv' | 'xlsx') => void;
		onAutoFit: () => void;
		onOpenSettings: () => void;
	}> = {}
) {
	return render(GanttToolbar, {
		props: {
			selectedProjectName: 'Project 1',
			totalTasks: 3,
			matchedTasks: 3,
			overdueCount: 0,
			users,
			taskCountByUserId: { 'user-1': 2 },
			unassignedCount: 1,
			query: '',
			assignee: '',
			status: 'all',
			rangeStart: '',
			rangeEnd: '',
			zoom: 'day',
			hasActiveFilters: false,
			hasProject: true,
			isSidebarCollapsed: false,
			importDisabled: false,
			isImporting: false,
			exportDisabled: false,
			isExporting: false,
			onOpenMobileSidebar: vi.fn(),
			onExpandSidebar: vi.fn(),
			onQueryChange: vi.fn(),
			onAssigneeChange: vi.fn(),
			onStatusChange: vi.fn(),
			onRangeStartChange: vi.fn(),
			onRangeEndChange: vi.fn(),
			onResetFilters: vi.fn(),
			onJumpToToday: vi.fn(),
			onZoomChange: vi.fn(),
			onCreate: vi.fn(),
			onImport: vi.fn(),
			onExport: vi.fn(),
			onAutoFit: vi.fn(),
			onOpenSettings: vi.fn(),
			...props
		}
	});
}

describe('GanttToolbar.svelte', () => {
	it('should render project title and fire create, assignee/status filter, zoom, and overflow menu actions', async () => {
		const onCreate = vi.fn();
		const onAssigneeChange = vi.fn();
		const onStatusChange = vi.fn();
		const onJumpToToday = vi.fn();
		const onZoomChange = vi.fn();
		const onExport = vi.fn();
		const onAutoFit = vi.fn();
		const onOpenSettings = vi.fn();

		renderToolbar({
			onCreate,
			onAssigneeChange,
			onStatusChange,
			onJumpToToday,
			onZoomChange,
			onExport,
			onAutoFit,
			onOpenSettings
		});

		await expect.element(page.getByRole('heading', { name: 'Project 1' })).toBeInTheDocument();
		await page.getByRole('button', { name: 'タスク追加' }).click();
		expect(onCreate).toHaveBeenCalledOnce();

		await page.getByRole('button', { name: '担当者' }).click();
		await page.getByRole('option', { name: /伊藤/ }).click();
		expect(onAssigneeChange).toHaveBeenCalledWith('user-1');

		await page.getByRole('button', { name: 'フィルタ' }).click();
		await page.getByRole('combobox', { name: 'ステータス' }).selectOptions('incomplete');
		expect(onStatusChange).toHaveBeenCalledWith('incomplete');

		await page.getByRole('button', { name: '今日' }).click();
		expect(onJumpToToday).toHaveBeenCalledOnce();

		await page.getByRole('button', { name: 'Month' }).click();
		expect(onZoomChange).toHaveBeenCalledWith('month');

		await page.getByRole('button', { name: 'その他の操作' }).click();
		await page.getByRole('menuitem', { name: 'CSV 出力' }).click();
		expect(onExport).toHaveBeenCalledWith('csv');

		await page.getByRole('button', { name: 'その他の操作' }).click();
		await page.getByRole('menuitem', { name: '列幅を自動調整' }).click();
		expect(onAutoFit).toHaveBeenCalledOnce();

		await page.getByRole('button', { name: 'その他の操作' }).click();
		await page.getByRole('menuitem', { name: '同期間隔設定' }).click();
		expect(onOpenSettings).toHaveBeenCalledOnce();
	});

	it('should disable guarded actions when project is unavailable', async () => {
		renderToolbar({
			hasProject: false,
			importDisabled: true,
			exportDisabled: true
		});

		await expect.element(page.getByRole('button', { name: 'タスク追加' })).toBeDisabled();
		await page.getByRole('button', { name: 'その他の操作' }).click();
		await expect.element(page.getByRole('menuitem', { name: 'CSV / XLSX 取込' })).toBeDisabled();
		await expect.element(page.getByRole('menuitem', { name: 'CSV 出力' })).toBeDisabled();
		await expect.element(page.getByRole('menuitem', { name: 'XLSX 出力' })).toBeDisabled();
	});

	it('should forward imported files and ignore empty selections', async () => {
		const onImport = vi.fn();
		const view = renderToolbar({ onImport });

		const input = view.container.querySelector('#gantt-import-file');
		if (!(input instanceof HTMLInputElement)) {
			throw new Error('expected hidden file input');
		}

		const clickSpy = vi.spyOn(input, 'click').mockImplementation(() => {});
		await page.getByRole('button', { name: 'その他の操作' }).click();
		await page.getByRole('menuitem', { name: 'CSV / XLSX 取込' }).click();
		expect(clickSpy).toHaveBeenCalledOnce();

		const file = new File(['id,title'], 'tasks.csv', { type: 'text/csv' });
		Object.defineProperty(input, 'files', { value: [file], configurable: true });
		input.dispatchEvent(new Event('change', { bubbles: true }));
		expect(onImport).toHaveBeenCalledWith(file);

		Object.defineProperty(input, 'files', { value: [], configurable: true });
		input.dispatchEvent(new Event('change', { bubbles: true }));
		expect(onImport).toHaveBeenCalledTimes(1);
	});
});
