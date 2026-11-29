import { page } from 'vitest/browser';
import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import type { Project } from '$lib/data/tasks/repo';
import WorkspaceSidebar from './WorkspaceSidebar.svelte';

const projects: Project[] = [
	{ id: 'project-1', name: 'Project 1', sortOrder: 0, updatedAt: '2026-03-01T00:00:00.000Z' },
	{ id: 'project-2', name: 'Mobile App', sortOrder: 1, updatedAt: '2026-03-01T00:00:00.000Z' }
];

describe('WorkspaceSidebar.svelte', () => {
	it('should list projects, show member count entry, and invoke callbacks', async () => {
		const onSelectProject = vi.fn();
		const onOpenProjects = vi.fn();
		const onOpenMembers = vi.fn();
		const onOpenSettings = vi.fn();
		const onToggleCollapse = vi.fn();

		render(WorkspaceSidebar, {
			props: {
				projects,
				selectedProjectId: 'project-1',
				activeMemberCount: 42,
				isCollapsed: false,
				isMobileOpen: false,
				onSelectProject,
				onOpenProjects,
				onOpenMembers,
				onOpenSettings,
				onToggleCollapse,
				onCloseMobile: vi.fn()
			}
		});

		await expect.element(page.getByText('Simple Gantt')).toBeInTheDocument();
		await expect.element(page.getByText('42名')).toBeInTheDocument();

		await page.getByRole('button', { name: 'Mobile App' }).click();
		expect(onSelectProject).toHaveBeenCalledWith('project-2');

		await page.getByRole('button', { name: 'プロジェクトを追加' }).click();
		expect(onOpenProjects).toHaveBeenCalledOnce();

		await page.getByRole('button', { name: /メンバー管理/ }).click();
		expect(onOpenMembers).toHaveBeenCalledOnce();

		await page.getByRole('button', { name: '設定' }).click();
		expect(onOpenSettings).toHaveBeenCalledOnce();

		await page.getByRole('button', { name: 'サイドバーを折りたたむ' }).click();
		expect(onToggleCollapse).toHaveBeenCalledOnce();
	});

	it('should show inline project search when 6 or more projects exist', async () => {
		const manyProjects: Project[] = Array.from({ length: 6 }, (_, index) => ({
			id: `project-${index + 1}`,
			name: index === 4 ? '請求基盤刷新' : `Project ${index + 1}`,
			sortOrder: index,
			updatedAt: '2026-03-01T00:00:00.000Z'
		}));

		render(WorkspaceSidebar, {
			props: {
				projects: manyProjects,
				selectedProjectId: 'project-1',
				activeMemberCount: 10,
				isCollapsed: false,
				isMobileOpen: false,
				onSelectProject: vi.fn(),
				onOpenProjects: vi.fn(),
				onOpenMembers: vi.fn(),
				onOpenSettings: vi.fn(),
				onToggleCollapse: vi.fn(),
				onCloseMobile: vi.fn()
			}
		});

		const searchInput = page.getByRole('searchbox', { name: 'プロジェクトを検索' });
		await expect.element(searchInput).toBeInTheDocument();
		await searchInput.fill('請求');

		await expect.element(page.getByRole('button', { name: '請求基盤刷新' })).toBeInTheDocument();
		await expect.element(page.getByRole('button', { name: 'Project 1' })).not.toBeInTheDocument();
	});
});
