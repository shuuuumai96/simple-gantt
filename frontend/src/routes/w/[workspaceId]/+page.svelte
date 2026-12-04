<script lang="ts">
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import GanttWorkspaceView from '$lib/components/gantt/GanttWorkspaceView.svelte';
	import WorkspaceUnlockCard from '$lib/components/workspaces/WorkspaceUnlockCard.svelte';
	import { setActiveWorkspaceId } from '$lib/data/tasks/repoApi';
	import {
		onWorkspaceUnauthorized,
		WorkspaceNotFoundError,
		WorkspaceUnauthorizedError
	} from '$lib/data/workspaces/errors';
	import { workspacesRepo, type Workspace, type WorkspaceMeta } from '$lib/data/workspaces/repo';
	import { tasksStore } from '$lib/stores/tasksStore';
	import {
		loadWorkspaceHistory,
		markJustCreatedWorkspace,
		recordWorkspaceVisit,
		removeWorkspaceFromHistory,
		type VisitedWorkspace
	} from '$lib/features/workspaces/historyStorage';
	import {
		clearCachedWorkspaceBootstrap,
		clearCachedWorkspaceMeta,
		getCachedWorkspaceBootstrap,
		getCachedWorkspaceMeta,
		preloadWorkspaceBootstrap,
		setCachedWorkspaceMeta,
		type WorkspaceBootstrapData
	} from '$lib/features/workspaces/preload';

	type PageStatus = 'loading' | 'ready' | 'locked' | 'not-found' | 'error';

	const workspaceId = $derived(page.params.workspaceId ?? '');

	let status = $state<PageStatus>('loading');
	let activeWorkspace = $state<WorkspaceMeta | null>(null);
	let activeBootstrap = $state<WorkspaceBootstrapData | undefined>(undefined);
	let lockedWorkspace = $state<WorkspaceMeta | null>(null);
	let errorMessage = $state('');
	let lockReason = $state('');
	let visitedWorkspaces = $state<VisitedWorkspace[]>([]);
	let isSwitchingWorkspace = $state(false);
	let loadRequestId = 0;
	let switchSpinnerTimer: ReturnType<typeof setTimeout> | null = null;

	const otherWorkspaces = $derived(visitedWorkspaces.filter((item) => item.id !== workspaceId));

	function clearSwitchSpinner(): void {
		if (switchSpinnerTimer !== null) {
			clearTimeout(switchSpinnerTimer);
			switchSpinnerTimer = null;
		}
		isSwitchingWorkspace = false;
	}

	function startDelayedSwitchSpinner(): void {
		clearSwitchSpinner();
		switchSpinnerTimer = setTimeout(() => {
			isSwitchingWorkspace = true;
			switchSpinnerTimer = null;
		}, 120);
	}

	async function loadWorkspace(targetWorkspaceId: string): Promise<void> {
		const requestId = ++loadRequestId;
		errorMessage = '';
		lockReason = '';
		visitedWorkspaces = loadWorkspaceHistory();

		if (!targetWorkspaceId) {
			clearSwitchSpinner();
			status = 'not-found';
			return;
		}

		// すでに表示中のワークスペースと同一なら何もしない
		if (status === 'ready' && activeWorkspace?.id === targetWorkspaceId && activeBootstrap) {
			clearSwitchSpinner();
			return;
		}

		// パスワード無しのキャッシュ済みワークスペースへ戻る場合は 0ms で同期切替し、裏でメタデータだけ検証する
		// （パスワード保護中は Cookie 削除・失効時にキャッシュ内容が一瞬でも見えないよう必ず先に getMeta を検証する）
		const cachedMeta = getCachedWorkspaceMeta(targetWorkspaceId);
		const cachedBootstrap = getCachedWorkspaceBootstrap(targetWorkspaceId);
		if (cachedMeta && !cachedMeta.hasPassword && cachedMeta.unlocked && cachedBootstrap) {
			clearSwitchSpinner();
			setActiveWorkspaceId(cachedMeta.id);
			activeWorkspace = cachedMeta;
			activeBootstrap = cachedBootstrap;
			visitedWorkspaces = recordWorkspaceVisit(cachedMeta);
			status = 'ready';

			void workspacesRepo
				.getMeta(targetWorkspaceId)
				.then((freshMeta) => {
					if (requestId !== loadRequestId) {
						return;
					}
					if (!freshMeta.unlocked) {
						clearCachedWorkspaceMeta(targetWorkspaceId);
						clearCachedWorkspaceBootstrap(targetWorkspaceId);
						tasksStore.reset();
						lockedWorkspace = freshMeta;
						lockReason = '認証が切れました。パスワードを再入力してください。';
						status = 'locked';
						return;
					}
					setCachedWorkspaceMeta(freshMeta);
					activeWorkspace = freshMeta;
					visitedWorkspaces = recordWorkspaceVisit(freshMeta);
				})
				.catch(() => {
					// バックグラウンド検証の通信失敗は既存ポーリングに委ねる
				});
			return;
		}

		// 既存ワークスペース表示中の切替では画面を破棄せずそのまま裏でプリロードする
		if (status === 'ready' && activeWorkspace) {
			startDelayedSwitchSpinner();
		} else {
			status = 'loading';
		}

		let resolvedMeta: WorkspaceMeta | null = null;
		try {
			const meta = await workspacesRepo.getMeta(targetWorkspaceId);
			resolvedMeta = meta;
			if (requestId !== loadRequestId) {
				return;
			}

			if (!meta.unlocked) {
				clearSwitchSpinner();
				clearCachedWorkspaceMeta(targetWorkspaceId);
				clearCachedWorkspaceBootstrap(targetWorkspaceId);
				lockedWorkspace = meta;
				status = 'locked';
				return;
			}

			const bootstrap = cachedBootstrap ?? (await preloadWorkspaceBootstrap(meta.id));
			if (requestId !== loadRequestId) {
				return;
			}

			clearSwitchSpinner();
			setCachedWorkspaceMeta(meta);
			setActiveWorkspaceId(meta.id);
			activeWorkspace = meta;
			activeBootstrap = bootstrap;
			visitedWorkspaces = recordWorkspaceVisit(meta);
			status = 'ready';
		} catch (error) {
			if (requestId !== loadRequestId) {
				return;
			}
			clearSwitchSpinner();
			if (error instanceof WorkspaceUnauthorizedError) {
				clearCachedWorkspaceMeta(targetWorkspaceId);
				clearCachedWorkspaceBootstrap(targetWorkspaceId);
				tasksStore.reset();
				if (resolvedMeta) {
					lockedWorkspace = { ...resolvedMeta, hasPassword: true, unlocked: false };
				} else if (activeWorkspace?.id === targetWorkspaceId) {
					lockedWorkspace = { ...activeWorkspace, hasPassword: true, unlocked: false };
				} else {
					const fallbackHistory = visitedWorkspaces.find((item) => item.id === targetWorkspaceId);
					lockedWorkspace = {
						id: targetWorkspaceId,
						name: fallbackHistory?.name ?? targetWorkspaceId,
						hasPassword: true,
						unlocked: false,
						updatedAt: new Date().toISOString()
					};
				}
				lockReason = '認証が切れました。パスワードを再入力してください。';
				status = 'locked';
				return;
			}
			if (error instanceof WorkspaceNotFoundError) {
				clearCachedWorkspaceMeta(targetWorkspaceId);
				clearCachedWorkspaceBootstrap(targetWorkspaceId);
				visitedWorkspaces = removeWorkspaceFromHistory(targetWorkspaceId);
				status = 'not-found';
				return;
			}
			errorMessage =
				error instanceof Error ? error.message : 'ワークスペースの読み込みに失敗しました。';
			status = 'error';
		}
	}

	$effect(() => {
		const id = workspaceId;
		void loadWorkspace(id);
	});

	$effect(() => {
		return onWorkspaceUnauthorized((unauthorizedWorkspaceId) => {
			if (unauthorizedWorkspaceId !== workspaceId) {
				return;
			}
			handleWorkspaceLocked('認証が切れました。パスワードを再入力してください。');
		});
	});

	async function handleUnlocked(unlocked: WorkspaceMeta): Promise<void> {
		lockReason = '';
		try {
			const bootstrap = await preloadWorkspaceBootstrap(unlocked.id);
			setCachedWorkspaceMeta(unlocked);
			setActiveWorkspaceId(unlocked.id);
			activeWorkspace = unlocked;
			activeBootstrap = bootstrap;
			visitedWorkspaces = recordWorkspaceVisit(unlocked);
			status = 'ready';
		} catch (error) {
			if (error instanceof WorkspaceUnauthorizedError) {
				handleWorkspaceLocked('認証が切れました。パスワードを再入力してください。');
				return;
			}
			errorMessage =
				error instanceof Error ? error.message : 'ワークスペースの読み込みに失敗しました。';
			status = 'error';
		}
	}

	function handleSelectWorkspace(nextWorkspaceId: string): void {
		void goto(resolve(`/w/${encodeURIComponent(nextWorkspaceId)}`));
	}

	function handleRemoveVisitedWorkspace(targetWorkspaceId: string): void {
		clearCachedWorkspaceMeta(targetWorkspaceId);
		clearCachedWorkspaceBootstrap(targetWorkspaceId);
		visitedWorkspaces = removeWorkspaceFromHistory(targetWorkspaceId);
	}

	function handleWorkspaceUpdated(updated: Workspace): void {
		const nextMeta: WorkspaceMeta = {
			...updated,
			unlocked: true
		};
		setCachedWorkspaceMeta(nextMeta);
		activeWorkspace = nextMeta;
		visitedWorkspaces = recordWorkspaceVisit(updated);
	}

	function handleWorkspaceCreated(created: Workspace): void {
		const nextMeta: WorkspaceMeta = {
			...created,
			unlocked: true
		};
		setCachedWorkspaceMeta(nextMeta);
		visitedWorkspaces = recordWorkspaceVisit(created);
		markJustCreatedWorkspace(created.id);
		void goto(resolve(`/w/${encodeURIComponent(created.id)}`));
	}

	function handleWorkspaceDeleted(deletedWorkspaceId: string): void {
		clearCachedWorkspaceMeta(deletedWorkspaceId);
		clearCachedWorkspaceBootstrap(deletedWorkspaceId);
		const remaining = removeWorkspaceFromHistory(deletedWorkspaceId);
		visitedWorkspaces = remaining;
		if (remaining.length > 0) {
			void goto(resolve(`/w/${encodeURIComponent(remaining[0].id)}`), { replaceState: true });
		} else {
			void goto(resolve('/'), { replaceState: true });
		}
	}

	function handleWorkspaceLocked(reason: string): void {
		clearSwitchSpinner();
		lockReason = reason;
		const targetId = activeWorkspace?.id ?? workspaceId;
		if (targetId) {
			clearCachedWorkspaceMeta(targetId);
			clearCachedWorkspaceBootstrap(targetId);
		}
		tasksStore.reset();
		if (activeWorkspace && activeWorkspace.id === targetId) {
			lockedWorkspace = {
				...activeWorkspace,
				hasPassword: true,
				unlocked: false
			};
		} else if (!lockedWorkspace || lockedWorkspace.id !== targetId) {
			const fallbackHistory = visitedWorkspaces.find((item) => item.id === targetId);
			lockedWorkspace = {
				id: targetId,
				name: fallbackHistory?.name ?? targetId,
				hasPassword: true,
				unlocked: false,
				updatedAt: new Date().toISOString()
			};
		}
		activeWorkspace = null;
		activeBootstrap = undefined;
		status = 'locked';
	}

	function goHome(): void {
		void goto(resolve('/'), { state: { forceNew: true } });
	}
</script>

{#if status === 'loading'}
	<div class="flex h-screen overflow-hidden bg-white" aria-busy="true" aria-label="読み込み中">
		<div class="hidden w-64 shrink-0 border-r border-zinc-200 bg-[#f7f7f8] lg:block">
			<div class="h-14 border-b border-zinc-200"></div>
		</div>
		<div class="flex flex-1 flex-col">
			<div class="h-14 border-b border-zinc-200 bg-white"></div>
			<div class="h-13 border-b border-zinc-200 bg-[#fafafa]"></div>
			<div class="flex-1 bg-white"></div>
		</div>
	</div>
{:else if status === 'not-found'}
	<div class="flex min-h-screen items-center justify-center bg-[#f7f7f8] px-4 py-10">
		<div
			class="w-full max-w-sm rounded-xl border border-zinc-200 bg-white p-6 text-center shadow-xs"
		>
			<div
				class="mx-auto mb-3 flex h-10 w-10 items-center justify-center rounded-lg bg-zinc-100 text-zinc-600"
			>
				<i class="bi bi-folder-x text-lg" aria-hidden="true"></i>
			</div>
			<h1 class="text-base font-semibold tracking-tight text-zinc-950">
				ワークスペースが見つかりません
			</h1>
			<p class="mt-1.5 text-xs leading-relaxed text-zinc-500">
				URLが誤っているか、ワークスペースが削除された可能性があります。
			</p>
			<div class="mt-5 flex flex-col gap-2">
				{#if otherWorkspaces.length > 0}
					<button
						type="button"
						class="motion-press h-9 w-full rounded-md bg-zinc-900 px-3 text-sm font-medium text-white transition hover:bg-zinc-800"
						onclick={() => handleSelectWorkspace(otherWorkspaces[0].id)}
					>
						{otherWorkspaces[0].name} を開く
					</button>
				{/if}
				<button
					type="button"
					class="motion-press h-9 w-full rounded-md border border-zinc-300 bg-white text-sm font-medium text-zinc-700 transition hover:bg-zinc-50"
					onclick={goHome}
				>
					新しいワークスペースを作成
				</button>
			</div>
		</div>
	</div>
{:else if status === 'error'}
	<div class="flex min-h-screen items-center justify-center bg-[#f7f7f8] px-4 py-10">
		<div
			class="w-full max-w-sm rounded-xl border border-zinc-200 bg-white p-6 text-center shadow-xs"
		>
			<h1 class="text-base font-semibold tracking-tight text-zinc-950">読み込みに失敗しました</h1>
			<p class="mt-2 text-xs text-red-700">{errorMessage}</p>
			<button
				type="button"
				class="motion-press mt-5 h-9 w-full rounded-md bg-zinc-900 text-sm font-medium text-white transition hover:bg-zinc-800"
				onclick={() => void loadWorkspace(workspaceId)}
			>
				再試行
			</button>
		</div>
	</div>
{:else if status === 'locked' && lockedWorkspace}
	<WorkspaceUnlockCard
		workspace={lockedWorkspace}
		reason={lockReason}
		{otherWorkspaces}
		onUnlocked={(unlocked) => void handleUnlocked(unlocked)}
		onSelectWorkspace={handleSelectWorkspace}
		onGoHome={goHome}
	/>
{:else if status === 'ready' && activeWorkspace}
	{#key activeWorkspace.id}
		<GanttWorkspaceView
			workspace={activeWorkspace}
			initialBootstrap={activeBootstrap}
			{isSwitchingWorkspace}
			{visitedWorkspaces}
			onSelectWorkspace={handleSelectWorkspace}
			onRemoveVisitedWorkspace={handleRemoveVisitedWorkspace}
			onWorkspaceUpdated={handleWorkspaceUpdated}
			onWorkspaceCreated={handleWorkspaceCreated}
			onWorkspaceDeleted={handleWorkspaceDeleted}
			onWorkspaceLocked={handleWorkspaceLocked}
		/>
	{/key}
{/if}
