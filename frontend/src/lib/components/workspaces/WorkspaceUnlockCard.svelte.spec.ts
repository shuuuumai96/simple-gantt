import { describe, expect, it, vi } from 'vitest';
import { page } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';

const { unlockMock } = vi.hoisted(() => ({
	unlockMock: vi.fn()
}));

vi.mock('$lib/data/workspaces/repo', () => ({
	workspacesRepo: {
		unlock: unlockMock
	}
}));

import WorkspaceUnlockCard from './WorkspaceUnlockCard.svelte';

describe('WorkspaceUnlockCard', () => {
	it('shows error on wrong password and calls onUnlocked on valid password', async () => {
		const onUnlocked = vi.fn();
		const workspace = {
			id: 'ws-secret',
			name: '開発チーム',
			hasPassword: true,
			unlocked: false,
			updatedAt: '2026-12-03T10:00:00.000Z'
		};

		render(WorkspaceUnlockCard, {
			workspace,
			reason: 'パスワードが変更されました。',
			otherWorkspaces: [],
			onUnlocked,
			onSelectWorkspace: vi.fn(),
			onGoHome: vi.fn()
		});

		await expect.element(page.getByText('開発チーム')).toBeInTheDocument();
		await expect.element(page.getByText('パスワードが変更されました。')).toBeInTheDocument();

		unlockMock.mockRejectedValueOnce(new Error('パスワードが正しくありません。'));
		await page.getByPlaceholder('パスワードを入力').fill('wrong');
		await page.getByRole('button', { name: 'ロックを解除して開く' }).click();
		await expect.element(page.getByText('パスワードが正しくありません。')).toBeInTheDocument();

		const unlockedMeta = { ...workspace, unlocked: true };
		unlockMock.mockResolvedValueOnce(unlockedMeta);
		await page.getByPlaceholder('パスワードを入力').fill('correct');
		await page.getByRole('button', { name: 'ロックを解除して開く' }).click();

		expect(unlockMock).toHaveBeenLastCalledWith('ws-secret', 'correct');
		expect(onUnlocked).toHaveBeenCalledWith(unlockedMeta);
	});
});
