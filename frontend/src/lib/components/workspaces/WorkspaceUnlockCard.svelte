<script lang="ts">
	import { workspacesRepo, type WorkspaceMeta } from '$lib/data/workspaces/repo';
	import type { VisitedWorkspace } from '$lib/features/workspaces/historyStorage';

	type Props = {
		workspace: WorkspaceMeta;
		reason?: string;
		otherWorkspaces: readonly VisitedWorkspace[];
		onUnlocked: (workspace: WorkspaceMeta) => void;
		onSelectWorkspace: (workspaceId: string) => void;
		onGoHome: () => void;
	};

	let {
		workspace,
		reason = '',
		otherWorkspaces,
		onUnlocked,
		onSelectWorkspace,
		onGoHome
	}: Props = $props();

	let password = $state('');
	let showPassword = $state(false);
	let error = $state('');
	let isSubmitting = $state(false);
	let shakeKey = $state(0);
	let inputEl = $state<HTMLInputElement | null>(null);

	$effect(() => {
		inputEl?.focus();
	});

	async function handleSubmit(event: SubmitEvent): Promise<void> {
		event.preventDefault();
		if (!password) {
			error = 'パスワードを入力してください。';
			return;
		}

		isSubmitting = true;
		error = '';
		try {
			const unlocked = await workspacesRepo.unlock(workspace.id, password);
			password = '';
			onUnlocked(unlocked);
		} catch (unlockError) {
			error = unlockError instanceof Error ? unlockError.message : 'パスワードが正しくありません。';
			shakeKey += 1;
			queueMicrotask(() => {
				inputEl?.focus();
				inputEl?.select();
			});
		} finally {
			isSubmitting = false;
		}
	}
</script>

<div class="flex min-h-screen flex-col items-center justify-center bg-[#f7f7f8] px-4 py-10">
	<div class="w-full max-w-sm rounded-xl border border-zinc-200 bg-white p-6 shadow-xs">
		<div class="mb-5 flex items-center gap-2.5">
			<span
				class="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-zinc-100 text-zinc-700"
				aria-hidden="true"
			>
				<i class="bi bi-lock-fill text-sm"></i>
			</span>
			<div class="min-w-0">
				<h1 class="truncate text-base font-semibold tracking-tight text-zinc-950">
					{workspace.name}
				</h1>
				<p class="text-xs text-zinc-500">パスワードを入力してください</p>
			</div>
		</div>

		{#if reason}
			<div
				class="mb-4 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800"
				role="status"
			>
				{reason}
			</div>
		{/if}

		{#if error}
			<div
				class="mb-4 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700"
				role="alert"
			>
				{error}
			</div>
		{/if}

		<form class="space-y-3" onsubmit={(event) => void handleSubmit(event)}>
			{#key shakeKey}
				<div class={`relative ${shakeKey > 0 ? 'unlock-shake' : ''}`}>
					<label for="workspace-unlock-password" class="sr-only">パスワード</label>
					<input
						id="workspace-unlock-password"
						type={showPassword ? 'text' : 'password'}
						autocomplete="current-password"
						placeholder="パスワードを入力"
						class="h-10 w-full rounded-md border border-zinc-300 bg-white pr-9 pl-3 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-teal-700 focus:outline-none"
						bind:this={inputEl}
						bind:value={password}
					/>
					{#if password.length > 0}
						<button
							type="button"
							class="absolute top-1/2 right-2 inline-flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded text-zinc-400 transition hover:text-zinc-700"
							aria-label={showPassword ? 'パスワードを隠す' : 'パスワードを表示'}
							onclick={() => (showPassword = !showPassword)}
						>
							<i class={`bi ${showPassword ? 'bi-eye-slash' : 'bi-eye'} text-xs`} aria-hidden="true"
							></i>
						</button>
					{/if}
				</div>
			{/key}

			<button
				type="submit"
				class="motion-press h-10 w-full rounded-md bg-zinc-900 text-sm font-medium text-white transition hover:bg-zinc-800 disabled:opacity-45"
				disabled={isSubmitting || password.length === 0}
			>
				{isSubmitting ? '確認中...' : 'ロックを解除して開く'}
			</button>
		</form>

		{#if otherWorkspaces.length > 0}
			<div class="mt-5 border-t border-zinc-200 pt-4">
				<p class="mb-1.5 text-xs font-medium text-zinc-500">他のワークスペース</p>
				<div class="space-y-0.5">
					{#each otherWorkspaces.slice(0, 4) as item (item.id)}
						<button
							type="button"
							class="flex w-full items-center justify-between gap-2 rounded-md px-2.5 py-1.5 text-left text-sm font-medium text-zinc-700 transition hover:bg-zinc-100 hover:text-zinc-950"
							onclick={() => onSelectWorkspace(item.id)}
						>
							<span class="truncate">{item.name}</span>
							{#if item.hasPassword}
								<i class="bi bi-lock-fill shrink-0 text-[10px] text-zinc-400" aria-hidden="true"
								></i>
							{/if}
						</button>
					{/each}
				</div>
			</div>
		{/if}

		<div class="mt-4 text-center">
			<button
				type="button"
				class="text-xs font-medium text-zinc-500 transition hover:text-zinc-900"
				onclick={onGoHome}
			>
				新しいワークスペースを作成
			</button>
		</div>
	</div>
</div>

<style>
	@keyframes unlock-shake {
		0%,
		100% {
			transform: translateX(0);
		}
		25% {
			transform: translateX(-4px);
		}
		75% {
			transform: translateX(4px);
		}
	}

	.unlock-shake {
		animation: unlock-shake 180ms var(--ease-out);
	}

	@media (prefers-reduced-motion: reduce) {
		.unlock-shake {
			animation: none;
		}
	}
</style>
