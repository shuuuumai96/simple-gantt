import { page } from 'vitest/browser';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { POLLING_SETTINGS_STORAGE_KEY } from '$lib/shared/pollingSettings';
import SettingsModal from './SettingsModal.svelte';

describe('SettingsModal.svelte', () => {
	beforeEach(() => {
		if (typeof localStorage !== 'undefined') {
			localStorage.clear();
		}
	});

	it('should not render when closed', () => {
		const view = render(SettingsModal, {
			props: { open: false, onClose: vi.fn() }
		});
		expect(view.container.querySelector('[role="dialog"]')).toBeNull();
	});

	it('should save and reset polling settings in localStorage', async () => {
		render(SettingsModal, {
			props: { open: true, onClose: vi.fn() }
		});

		await page.getByRole('combobox', { name: 'ガント画面の同期間隔' }).selectOptions('off');
		await page.getByRole('button', { name: '保存' }).click();

		await expect
			.element(page.getByText('設定を保存しました。再読み込み後に反映されます。'))
			.toBeInTheDocument();
		expect(JSON.parse(localStorage.getItem(POLLING_SETTINGS_STORAGE_KEY) ?? '{}')).toEqual({
			ganttIntervalMs: null
		});

		await page.getByRole('button', { name: '既定値に戻す' }).click();
		await expect.element(page.getByText('既定値に戻しました。')).toBeInTheDocument();
		expect(localStorage.getItem(POLLING_SETTINGS_STORAGE_KEY)).toBeNull();
	});
});
