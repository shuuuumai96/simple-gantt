import { page } from 'vitest/browser';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import type { ProjectSummary } from '$lib/data/tasks/repo';

const repoMocks = vi.hoisted(() => ({
	listProjectSummaries: vi.fn(),
	createProject: vi.fn(),
	updateProject: vi.fn(),
	reorderProjects: vi.fn(),
	removeProject: vi.fn()
}));

vi.mock('$lib/data/tasks/repo', () => ({
	tasksRepo: repoMocks
}));

import ProjectsModal from './ProjectsModal.svelte';

function projectSummaryFixture(overrides: Partial<ProjectSummary> = {}): ProjectSummary {
	return {
		id: 'project-1',
		name: 'Project 1',
		sortOrder: 0,
		updatedAt: '2026-03-01T00:00:00.000Z',
		taskCount: 2,
		...overrides
	};
}

describe('ProjectsModal.svelte', () => {
	beforeEach(() => {
		vi.clearAllMocks();
	});

	it('should not render when closed', () => {
		const view = render(ProjectsModal, {
			props: {
				open: false,
				onClose: vi.fn(),
				onChanged: vi.fn()
			}
		});
		expect(view.container.querySelector('[role="dialog"]')).toBeNull();
	});

	it('should create, edit, reorder, and delete projects', async () => {
		const onChanged = vi.fn();
		const first = projectSummaryFixture();
		const created = projectSummaryFixture({
			id: 'project-2',
			name: 'Mobile App',
			sortOrder: 1,
			taskCount: 0
		});
		const renamed = projectSummaryFixture({ name: 'Project 1改' });

		repoMocks.listProjectSummaries
			.mockResolvedValueOnce([first])
			.mockResolvedValueOnce([first, created])
			.mockResolvedValueOnce([renamed, created])
			.mockResolvedValueOnce([created, renamed])
			.mockResolvedValueOnce([created]);
		repoMocks.createProject.mockResolvedValueOnce(created);
		repoMocks.updateProject.mockResolvedValueOnce(renamed);
		repoMocks.reorderProjects.mockResolvedValueOnce([created, renamed]);
		repoMocks.removeProject.mockResolvedValueOnce(undefined);

		render(ProjectsModal, {
			props: {
				open: true,
				onClose: vi.fn(),
				onChanged
			}
		});

		await expect.element(page.getByText('Project 1')).toBeInTheDocument();

		await page.getByRole('textbox', { name: '新規プロジェクト名' }).fill('Mobile App');
		await page.getByRole('button', { name: '追加' }).click();

		await expect.element(page.getByText('プロジェクトを作成しました。')).toBeInTheDocument();
		expect(onChanged).toHaveBeenNthCalledWith(1, { selectProjectId: 'project-2' });

		await page.getByRole('button', { name: '編集' }).first().click();
		const editInput = document.querySelector('input[name="editProjectName"]');
		if (!(editInput instanceof HTMLInputElement)) {
			throw new Error('expected editProjectName input');
		}
		editInput.value = 'Project 1改';
		editInput.dispatchEvent(new Event('input', { bubbles: true }));
		await page.getByRole('button', { name: '保存' }).click();

		await expect.element(page.getByText('プロジェクトを更新しました。')).toBeInTheDocument();

		await page.getByRole('button', { name: 'move down' }).first().click();
		await expect.element(page.getByText('並び順を更新しました。')).toBeInTheDocument();
		expect(repoMocks.reorderProjects).toHaveBeenCalledWith(['project-2', 'project-1']);

		await page.getByRole('button', { name: '削除' }).last().click();
		await page.getByRole('textbox', { name: 'プロジェクト名', exact: true }).fill('Project 1改');
		await page.getByRole('button', { name: '削除を確定' }).click();

		await expect.element(page.getByText('プロジェクトを削除しました。')).toBeInTheDocument();
		expect(repoMocks.removeProject).toHaveBeenCalledWith('project-1');
		expect(onChanged).toHaveBeenCalledTimes(4);
	});
});
