import { describe, expect, it, vi } from 'vitest';
import { page } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import WorkspaceSwitcher from './WorkspaceSwitcher.svelte';

describe('WorkspaceSwitcher', () => {
	it('opens popover, lists visited workspaces, and triggers switcher actions', async () => {
		const onSelectWorkspace = vi.fn();
		const onRemoveVisitedWorkspace = vi.fn();
		const onOpenWorkspaceSettings = vi.fn();
		const onOpenCreateWorkspace = vi.fn();

		render(WorkspaceSwitcher, {
			currentWorkspace: {
				id: 'ws-dev',
				name: '開発チーム',
				hasPassword: true
			},
			visitedWorkspaces: [
				{
					id: 'ws-dev',
					name: '開発チーム',
					hasPassword: true,
					lastVisitedAt: '2026-12-03T10:00:00.000Z'
				},
				{
					id: 'ws-sales',
					name: '営業チーム',
					hasPassword: false,
					lastVisitedAt: '2026-12-03T09:00:00.000Z'
				}
			],
			onSelectWorkspace,
			onRemoveVisitedWorkspace,
			onOpenWorkspaceSettings,
			onOpenCreateWorkspace
		});

		await page.getByRole('button', { name: 'ワークスペースを切り替え' }).click();
		await expect.element(page.getByRole('menuitem', { name: '営業チーム' })).toBeInTheDocument();

		await page.getByRole('menuitem', { name: '営業チーム' }).click();
		expect(onSelectWorkspace).toHaveBeenCalledWith('ws-sales');

		await page.getByRole('button', { name: 'ワークスペースを切り替え' }).click();
		await page.getByRole('menuitem', { name: 'ワークスペース設定' }).click();
		expect(onOpenWorkspaceSettings).toHaveBeenCalledTimes(1);

		await page.getByRole('button', { name: 'ワークスペースを切り替え' }).click();
		await page.getByRole('menuitem', { name: '新しいワークスペースを作成' }).click();
		expect(onOpenCreateWorkspace).toHaveBeenCalledTimes(1);
	});
});
