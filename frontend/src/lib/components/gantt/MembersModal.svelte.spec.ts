import { page } from 'vitest/browser';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import type { UserSummary } from '$lib/data/tasks/repo';

const repoMocks = vi.hoisted(() => ({
	listUserSummaries: vi.fn(),
	createUser: vi.fn(),
	updateUser: vi.fn()
}));

vi.mock('$lib/data/tasks/repo', () => ({
	tasksRepo: repoMocks
}));

import MembersModal from './MembersModal.svelte';

function userSummaryFixture(overrides: Partial<UserSummary> = {}): UserSummary {
	return {
		id: 'user-1',
		name: '伊藤',
		isArchived: false,
		updatedAt: '2026-03-01T00:00:00.000Z',
		taskCount: 2,
		...overrides
	};
}

describe('MembersModal.svelte', () => {
	beforeEach(() => {
		vi.clearAllMocks();
	});

	it('should not render when closed', () => {
		const view = render(MembersModal, {
			props: {
				open: false,
				onClose: vi.fn(),
				onChanged: vi.fn()
			}
		});
		expect(view.container.querySelector('[role="dialog"]')).toBeNull();
	});

	it('should load, create, edit, and archive members', async () => {
		const confirmSpy = vi.spyOn(window, 'confirm').mockReturnValue(true);
		const onChanged = vi.fn();
		const initial = userSummaryFixture();
		const created = userSummaryFixture({ id: 'user-2', name: '田中', taskCount: 0 });
		const renamed = userSummaryFixture({ id: 'user-1', name: '伊藤改' });
		const archived = userSummaryFixture({ id: 'user-1', name: '伊藤改', isArchived: true });

		repoMocks.listUserSummaries
			.mockResolvedValueOnce([initial])
			.mockResolvedValueOnce([initial, created])
			.mockResolvedValueOnce([renamed, created])
			.mockResolvedValueOnce([archived, created]);
		repoMocks.createUser.mockResolvedValueOnce(created);
		repoMocks.updateUser.mockResolvedValueOnce(renamed).mockResolvedValueOnce(archived);

		render(MembersModal, {
			props: {
				open: true,
				onClose: vi.fn(),
				onChanged
			}
		});

		await expect.element(page.getByText('伊藤')).toBeInTheDocument();

		await page.getByRole('textbox', { name: '新規メンバー名' }).fill('田中');
		await page.getByRole('button', { name: '追加' }).click();

		await expect.element(page.getByText('メンバーを追加しました。')).toBeInTheDocument();
		await expect.element(page.getByText('田中')).toBeInTheDocument();
		expect(repoMocks.createUser).toHaveBeenCalledWith({ name: '田中' });

		await page.getByRole('button', { name: '編集' }).first().click();
		const editInput = document.querySelector('input[name="editMemberName"]');
		if (!(editInput instanceof HTMLInputElement)) {
			throw new Error('expected editMemberName input');
		}
		editInput.value = '伊藤改';
		editInput.dispatchEvent(new Event('input', { bubbles: true }));
		await page.getByRole('button', { name: '保存' }).click();

		await expect.element(page.getByText('メンバーを更新しました。')).toBeInTheDocument();
		expect(repoMocks.updateUser).toHaveBeenNthCalledWith(1, 'user-1', {
			name: '伊藤改',
			updatedAt: initial.updatedAt
		});

		await page.getByRole('button', { name: 'アーカイブ' }).first().click();

		expect(confirmSpy).toHaveBeenCalledOnce();
		await expect.element(page.getByText('メンバーをアーカイブしました。')).toBeInTheDocument();
		expect(onChanged).toHaveBeenCalledTimes(3);
		confirmSpy.mockRestore();
	});
});
