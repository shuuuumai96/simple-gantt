<script lang="ts">
	import { workspacesRepo, type Workspace } from '$lib/data/workspaces/repo';
	import { backdropOut, modalOut } from '$lib/features/gantt/motion';

	type Props = {
		open: boolean;
		onClose: () => void;
		onCreated: (workspace: Workspace) => void;
	};

	let { open, onClose, onCreated }: Props = $props();

	let name = $state('');
	let password = $state('');
	let showPassword = $state(false);
	let isSubmitting = $state(false);
	let error = $state('');

	const canSubmit = $derived(name.trim().length > 0 && !isSubmitting);

	$effect(() => {
		if (!open) {
			name = '';
			password = '';
			showPassword = false;
			error = '';
			isSubmitting = false;
		}
	});

	async function handleSubmit(event: SubmitEvent): Promise<void> {
		event.preventDefault();
		const trimmedName = name.trim();
		if (!trimmedName) {
			error = 'ワークスペース名は必須です。';
			return;
		}

		isSubmitting = true;
		error = '';
		try {
			const created = await workspacesRepo.create({
				name: trimmedName,
				password: password.length > 0 ? password : undefined
			});
			onCreated(created);
		} catch (submitError) {
			error =
				submitError instanceof Error ? submitError.message : 'ワークスペースの作成に失敗しました。';
		} finally {
			isSubmitting = false;
		}
	}

	function handleKeyDown(event: KeyboardEvent): void {
		if (event.key === 'Escape' && open && !isSubmitting) {
			onClose();
		}
	}
</script>

<svelte:window onkeydown={handleKeyDown} />

{#if open}
	<div
		class="motion-backdrop fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/35 p-4"
		role="presentation"
		out:backdropOut
		onclick={(event) => {
			if (event.target === event.currentTarget && !isSubmitting) {
				onClose();
			}
		}}
	>
		<div
			class="motion-modal w-full max-w-[420px] rounded-2xl border border-zinc-200/90 bg-white shadow-[0_16px_40px_-8px_rgb(0_0_0/0.16)]"
			role="dialog"
			aria-modal="true"
			aria-labelledby="create-workspace-modal-title"
			out:modalOut
		>
			<div class="flex items-center justify-between border-b border-zinc-100 px-5 py-4">
				<h2
					id="create-workspace-modal-title"
					class="text-[15px] font-semibold tracking-tight text-zinc-950"
				>
					新しいワークスペースを作成
				</h2>
				<button
					type="button"
					class="inline-flex h-7 w-7 items-center justify-center rounded-md text-zinc-400 transition hover:bg-zinc-100 hover:text-zinc-700"
					aria-label="閉じる"
					onclick={onClose}
				>
					<i class="bi bi-x-lg text-xs" aria-hidden="true"></i>
				</button>
			</div>

			<form class="space-y-4 p-5" onsubmit={(event) => void handleSubmit(event)}>
				{#if error}
					<div
						class="rounded-lg border border-red-200 bg-red-50/80 px-3 py-2 text-xs text-red-700"
						role="alert"
					>
						{error}
					</div>
				{/if}

				<div>
					<label for="new-workspace-name" class="mb-1.5 block text-xs font-medium text-zinc-700">
						ワークスペース名
					</label>
					<input
						id="new-workspace-name"
						type="text"
						class="h-9 w-full rounded-md border border-zinc-300 bg-white px-3 text-sm text-zinc-900 transition placeholder:text-zinc-400 focus:border-teal-700 focus:outline-none"
						placeholder="例: 開発チーム / Web制作案件"
						maxlength="100"
						required
						bind:value={name}
					/>
				</div>

				<div>
					<label
						for="new-workspace-password"
						class="mb-1.5 flex items-center justify-between text-xs font-medium text-zinc-700"
					>
						<span>パスワード保護</span>
						<span class="font-normal text-zinc-400">任意</span>
					</label>
					<div class="relative">
						<input
							id="new-workspace-password"
							type={showPassword ? 'text' : 'password'}
							class="h-9 w-full rounded-lg border border-zinc-200 bg-zinc-50/50 pr-9 pl-3 text-sm text-zinc-900 transition placeholder:text-zinc-400 focus:border-teal-700 focus:bg-white focus:outline-none"
							placeholder="未入力ならリンクのみで参加可能"
							maxlength="128"
							autocomplete="new-password"
							bind:value={password}
						/>
						{#if password.length > 0}
							<button
								type="button"
								class="absolute top-1/2 right-2 inline-flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded text-zinc-400 transition hover:text-zinc-700"
								aria-label={showPassword ? 'パスワードを隠す' : 'パスワードを表示'}
								onclick={() => (showPassword = !showPassword)}
							>
								<i
									class={`bi ${showPassword ? 'bi-eye-slash' : 'bi-eye'} text-xs`}
									aria-hidden="true"
								></i>
							</button>
						{/if}
					</div>
					<p class="mt-1.5 text-[11px] leading-relaxed text-zinc-500">
						招待URLを知っている人だけがアクセスできます。パスワードは後からでも設定・変更できます。
					</p>
				</div>

				<div class="flex items-center justify-end gap-2 border-t border-zinc-100 pt-4">
					<button
						type="button"
						class="motion-press h-8.5 rounded-lg border border-zinc-200 bg-white px-3.5 text-xs font-medium text-zinc-700 transition hover:bg-zinc-50"
						onclick={onClose}
						disabled={isSubmitting}
					>
						キャンセル
					</button>
					<button
						type="submit"
						class="motion-press h-8.5 rounded-lg bg-zinc-900 px-4 text-xs font-medium text-white shadow-2xs transition hover:bg-zinc-800 disabled:opacity-45"
						disabled={!canSubmit}
					>
						{isSubmitting ? '作成中...' : '作成して開く'}
					</button>
				</div>
			</form>
		</div>
	</div>
{/if}
