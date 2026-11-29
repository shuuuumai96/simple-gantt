<script lang="ts">
	import { backdropOut, modalOut } from '$lib/features/gantt/motion';
	import { resolvePollIntervalMs } from '$lib/shared/polling';
	import {
		clearPollingSettings,
		loadPollingSettings,
		POLLING_INTERVAL_OPTIONS,
		savePollingSettings
	} from '$lib/shared/pollingSettings';

	type Props = {
		open: boolean;
		onClose: () => void;
	};

	let { open, onClose }: Props = $props();

	const DEFAULT_GANTT_SYNC_POLL_INTERVAL_MS = resolvePollIntervalMs(
		15_000,
		'VITE_GANTT_SYNC_POLL_INTERVAL_MS',
		'PUBLIC_GANTT_SYNC_POLL_INTERVAL_MS',
		'VITE_SYNC_POLL_INTERVAL_MS',
		'PUBLIC_SYNC_POLL_INTERVAL_MS'
	);

	const intervalOptions = POLLING_INTERVAL_OPTIONS.map((intervalMs) => ({
		value: String(intervalMs),
		label: `${intervalMs / 1_000} 秒`
	}));

	let ganttIntervalValue = $state(String(DEFAULT_GANTT_SYNC_POLL_INTERVAL_MS));
	let success = $state('');
	let error = $state('');
	let hasCustomSettings = $state(false);

	function toSelectionValue(value: number | null | undefined, fallback: number): string {
		if (value === null) {
			return 'off';
		}
		if (typeof value === 'number') {
			return String(value);
		}
		return String(fallback);
	}

	function toIntervalMs(value: string): number | null {
		if (value === 'off') {
			return null;
		}
		const parsed = Number.parseInt(value, 10);
		if (!Number.isFinite(parsed)) {
			return null;
		}
		return parsed;
	}

	$effect(() => {
		if (!open) {
			error = '';
			success = '';
			return;
		}
		const storage = typeof localStorage === 'undefined' ? undefined : localStorage;
		const settings = loadPollingSettings(storage);
		ganttIntervalValue = toSelectionValue(
			settings.ganttIntervalMs,
			DEFAULT_GANTT_SYNC_POLL_INTERVAL_MS
		);
		hasCustomSettings = settings.ganttIntervalMs !== undefined;
		error = '';
		success = '';
	});

	function save(): void {
		error = '';
		success = '';

		const nextGanttIntervalMs = toIntervalMs(ganttIntervalValue);
		if (
			nextGanttIntervalMs !== null &&
			!POLLING_INTERVAL_OPTIONS.includes(
				nextGanttIntervalMs as (typeof POLLING_INTERVAL_OPTIONS)[number]
			)
		) {
			error = 'ガント画面の同期間隔が不正です。';
			return;
		}

		const storage = typeof localStorage === 'undefined' ? undefined : localStorage;
		savePollingSettings(storage, {
			ganttIntervalMs: nextGanttIntervalMs as (typeof POLLING_INTERVAL_OPTIONS)[number] | null
		});
		hasCustomSettings = true;
		success = '設定を保存しました。再読み込み後に反映されます。';
	}

	function reset(): void {
		const storage = typeof localStorage === 'undefined' ? undefined : localStorage;
		clearPollingSettings(storage);
		ganttIntervalValue = String(DEFAULT_GANTT_SYNC_POLL_INTERVAL_MS);
		hasCustomSettings = false;
		error = '';
		success = '既定値に戻しました。';
	}
</script>

{#if open}
	<div
		class="motion-backdrop fixed inset-0 z-50 grid place-items-center bg-zinc-950/40 p-4"
		out:backdropOut
		role="presentation"
		onclick={(event) => {
			if (event.target === event.currentTarget) {
				onClose();
			}
		}}
	>
		<div
			class="motion-modal w-full max-w-md overflow-hidden rounded-xl border border-zinc-200 bg-white shadow-xl"
			out:modalOut
			role="dialog"
			aria-modal="true"
			aria-labelledby="settings-modal-title"
		>
			<div class="flex items-center justify-between border-b border-zinc-200 px-5 py-4">
				<h2 id="settings-modal-title" class="text-base font-bold text-zinc-950">設定</h2>
				<button
					type="button"
					class="inline-flex h-8 w-8 items-center justify-center rounded-md text-zinc-500 transition hover:bg-zinc-100 hover:text-zinc-900"
					onclick={onClose}
					aria-label="閉じる"
				>
					<i class="bi bi-x-lg text-sm" aria-hidden="true"></i>
				</button>
			</div>

			<div class="grid gap-4 p-5">
				<label class="grid gap-1.5 text-sm font-semibold text-zinc-800">
					<span>ガント画面の同期間隔</span>
					<select
						name="ganttPollingInterval"
						class="h-10 rounded-md border border-zinc-300 bg-white px-3 text-sm font-normal text-zinc-900 transition focus:border-teal-700 focus:outline-none"
						bind:value={ganttIntervalValue}
					>
						<option value="off">OFF</option>
						{#each intervalOptions as option (option.value)}
							<option value={option.value}>{option.label}</option>
						{/each}
					</select>
				</label>

				<p class="text-sm text-zinc-500">
					この設定はブラウザごとに保存されます。次回読み込み時から反映されます。
				</p>

				{#if error}
					<p class="rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-800">
						{error}
					</p>
				{/if}
				{#if success}
					<p
						class="rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-800"
					>
						{success}
					</p>
				{/if}

				<div class="flex items-center justify-between gap-2 border-t border-zinc-200 pt-4">
					<button
						type="button"
						class="h-9 rounded-md border border-zinc-300 bg-white px-3 text-sm font-medium text-zinc-700 transition hover:bg-zinc-50 disabled:cursor-not-allowed disabled:opacity-45"
						onclick={reset}
						disabled={!hasCustomSettings}
					>
						既定値に戻す
					</button>
					<div class="flex items-center gap-2">
						<button
							type="button"
							class="h-9 rounded-md border border-zinc-300 bg-white px-3.5 text-sm font-medium text-zinc-700 transition hover:bg-zinc-50"
							onclick={onClose}
						>
							閉じる
						</button>
						<button
							type="button"
							class="motion-press h-9 rounded-md bg-zinc-900 px-4 text-sm font-medium text-white hover:bg-zinc-800"
							onclick={save}
						>
							保存
						</button>
					</div>
				</div>
			</div>
		</div>
	</div>
{/if}
