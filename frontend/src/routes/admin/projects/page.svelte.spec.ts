import { page } from 'vitest/browser';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import Page from './+page.svelte';

const repoMocks = vi.hoisted(() => ({
	listProjectSummaries: vi.fn(async () => []),
	listUsers: vi.fn(async () => []),
	listProjectMembers: vi.fn(async () => [])
}));

vi.mock('$lib/data/tasks/repo', () => ({
	tasksRepo: repoMocks
}));

describe('/admin/projects/+page.svelte', () => {
	beforeEach(() => {
		vi.clearAllMocks();
	});

	it('should render project management view without gantt-back link', async () => {
		render(Page);

		await expect
			.element(page.getByRole('heading', { name: 'プロジェクト管理' }))
			.toBeInTheDocument();
		await expect.element(page.getByRole('link', { name: 'ガントへ戻る' })).not.toBeInTheDocument();
	});
});
