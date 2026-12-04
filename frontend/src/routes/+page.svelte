<script lang="ts">
	import { onMount } from 'svelte';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { workspacesRepo } from '$lib/data/workspaces/repo';
	import {
		getLastVisitedWorkspaceId,
		loadWorkspaceHistory,
		markJustCreatedWorkspace,
		recordWorkspaceVisit,
		type VisitedWorkspace
	} from '$lib/features/workspaces/historyStorage';

	let name = $state('');
	let password = $state('');
	let showPassword = $state(false);
	let isSubmitting = $state(false);
	let error = $state('');
	let isCheckingRedirect = $state(true);
	let visitedWorkspaces = $state<VisitedWorkspace[]>([]);

	const canSubmit = $derived(name.trim().length > 0 && !isSubmitting);

	onMount(() => {
		visitedWorkspaces = loadWorkspaceHistory();
		const forceNew =
			typeof window !== 'undefined' &&
			(new URLSearchParams(window.location.search).get('new') === '1' ||
				Boolean((window.history.state as { forceNew?: boolean } | null)?.forceNew));
		const lastWorkspaceId = getLastVisitedWorkspaceId();
		if (!forceNew && lastWorkspaceId) {
			const target = resolve(`/w/${encodeURIComponent(lastWorkspaceId)}`);
			void goto(target, { replaceState: true }).catch(() => {
				window.location.replace(target);
			});
			return;
		}
		isCheckingRedirect = false;
	});

	async function handleCreate(event: SubmitEvent): Promise<void> {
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
			recordWorkspaceVisit(created);
			markJustCreatedWorkspace(created.id);
			await goto(resolve(`/w/${encodeURIComponent(created.id)}`));
		} catch (createError) {
			error =
				createError instanceof Error ? createError.message : 'ワークスペースの作成に失敗しました。';
		} finally {
			isSubmitting = false;
		}
	}
</script>

{#if !isCheckingRedirect}
	<div class="flex min-h-screen flex-col items-center justify-center bg-[#f7f7f8] px-4 py-10">
		<div class="w-full max-w-md rounded-xl border border-zinc-200 bg-white p-6 shadow-xs">
			<div class="mb-6 flex items-center gap-2.5">
				<svg
					class="h-5 w-5 shrink-0 text-zinc-900"
					viewBox="0 0 20 20"
					fill="none"
					aria-hidden="true"
				>
					<rect x="2" y="3" width="9" height="3.2" rx="1" fill="currentColor" />
					<rect x="6" y="8.4" width="10" height="3.2" rx="1" fill="#0f766e" />
					<rect x="9" y="13.8" width="9" height="3.2" rx="1" fill="currentColor" opacity="0.45" />
				</svg>
				<h1 class="text-[15px] font-bold tracking-tight text-zinc-950">Simple Gantt</h1>
			</div>

			<form class="space-y-4" onsubmit={(event) => void handleCreate(event)}>
				{#if error}
					<div
						class="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700"
						role="alert"
					>
						{error}
					</div>
				{/if}

				<div>
					<label
						for="welcome-workspace-name"
						class="mb-1.5 block text-xs font-medium text-zinc-700"
					>
						ワークスペース名
					</label>
					<input
						id="welcome-workspace-name"
						type="text"
						maxlength="100"
						required
						placeholder="例: 開発チーム / Web制作案件"
						class="h-9.5 w-full rounded-md border border-zinc-300 bg-white px-3 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-teal-700 focus:outline-none"
						bind:value={name}
					/>
				</div>

				<div>
					<label
						for="welcome-workspace-password"
						class="mb-1.5 flex items-center justify-between text-xs font-medium text-zinc-700"
					>
						<span>パスワード</span>
						<span class="font-normal text-zinc-400">任意</span>
					</label>
					<div class="relative">
						<input
							id="welcome-workspace-password"
							type={showPassword ? 'text' : 'password'}
							maxlength="128"
							autocomplete="new-password"
							placeholder="設定すると入室時にパスワードが必要になります"
							class="h-9.5 w-full rounded-md border border-zinc-300 bg-white pr-9 pl-3 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-teal-700 focus:outline-none"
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
				</div>

				<button
					type="submit"
					class="motion-press h-10 w-full rounded-md bg-zinc-900 text-sm font-medium text-white transition hover:bg-zinc-800 disabled:opacity-45"
					disabled={!canSubmit}
				>
					{isSubmitting ? '作成中...' : 'ワークスペースを作成'}
				</button>
			</form>

			<p class="mt-4 text-xs leading-relaxed text-zinc-500">
				すでにチームで作成済みの場合は、共有された招待URLをそのまま開いてください。
			</p>

			{#if visitedWorkspaces.length > 0}
				<div class="mt-5 border-t border-zinc-200 pt-4">
					<p class="mb-1.5 text-xs font-medium text-zinc-500">参加済みのワークスペース</p>
					<div class="space-y-0.5">
						{#each visitedWorkspaces.slice(0, 5) as ws (ws.id)}
							<button
								type="button"
								class="flex w-full items-center justify-between gap-2 rounded-md px-2.5 py-1.5 text-left text-sm font-medium text-zinc-700 transition hover:bg-zinc-100 hover:text-zinc-950"
								onclick={() => void goto(resolve(`/w/${encodeURIComponent(ws.id)}`))}
							>
								<span class="truncate">{ws.name}</span>
								{#if ws.hasPassword}
									<i class="bi bi-lock-fill shrink-0 text-[10px] text-zinc-400" aria-hidden="true"
									></i>
								{/if}
							</button>
						{/each}
					</div>
				</div>
			{/if}
		</div>
	</div>
{/if}
