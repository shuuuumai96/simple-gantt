import { page } from 'vitest/browser';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import Page from './+page.svelte';

const repoMocks = vi.hoisted(() => ({
	listUserSummaries: vi.fn(async () => [])
}));

vi.mock('$lib/data/tasks/repo', () => ({
	tasksRepo: repoMocks
}));

describe('/admin/users/+page.svelte', () => {
	beforeEach(() => {
		vi.clearAllMocks();
	});

	it('should render user management view without gantt-back link', async () => {
		render(Page);

		await expect.element(page.getByRole('heading', { name: 'ユーザー管理' })).toBeInTheDocument();
		await expect.element(page.getByRole('link', { name: 'ガントへ戻る' })).not.toBeInTheDocument();
	});
});
