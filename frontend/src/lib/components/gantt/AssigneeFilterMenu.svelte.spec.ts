import { page } from 'vitest/browser';
import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import type { User } from '$lib/data/tasks/repo';
import AssigneeFilterMenu from './AssigneeFilterMenu.svelte';

const users: User[] = [
	{ id: 'user-1', name: '伊藤', isArchived: false, updatedAt: '2026-03-01T00:00:00.000Z' },
	{ id: 'user-2', name: '佐藤', isArchived: false, updatedAt: '2026-03-01T00:00:00.000Z' },
	{ id: 'user-3', name: '高橋', isArchived: false, updatedAt: '2026-03-01T00:00:00.000Z' }
];

describe('AssigneeFilterMenu.svelte', () => {
	it('should prioritize project assignees, filter by search query, and emit selection', async () => {
		const onChange = vi.fn();

		render(AssigneeFilterMenu, {
			props: {
				users,
				taskCountByUserId: { 'user-2': 3 },
				unassignedCount: 1,
				selectedAssigneeId: '',
				onChange
			}
		});

		await page.getByRole('button', { name: '担当者' }).click();

		await expect.element(page.getByText('このプロジェクトの担当 (1)')).toBeInTheDocument();
		await expect.element(page.getByText('その他のメンバー (2)')).toBeInTheDocument();

		const searchInput = page.getByRole('searchbox', { name: '担当者を検索' });
		await searchInput.fill('高橋');

		await expect.element(page.getByRole('option', { name: /高橋/ })).toBeInTheDocument();
		await expect.element(page.getByRole('option', { name: /伊藤/ })).not.toBeInTheDocument();

		await page.getByRole('option', { name: /高橋/ }).click();
		expect(onChange).toHaveBeenCalledWith('user-3');
	});
});
