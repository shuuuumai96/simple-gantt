<script lang="ts">
	import { popoverOut } from '$lib/features/gantt/motion';
	import {
		buildWorkspaceInviteUrl,
		type VisitedWorkspace
	} from '$lib/features/workspaces/historyStorage';

	type Props = {
		currentWorkspace: {
			id: string;
			name: string;
			hasPassword: boolean;
		};
		isSwitching?: boolean;
		visitedWorkspaces: readonly VisitedWorkspace[];
		onSelectWorkspace: (workspaceId: string) => void;
		onRemoveVisitedWorkspace: (workspaceId: string) => void;
		onOpenWorkspaceSettings: () => void;
		onOpenCreateWorkspace: () => void;
	};

	let {
		currentWorkspace,
		isSwitching = false,
		visitedWorkspaces,
		onSelectWorkspace,
		onRemoveVisitedWorkspace,
		onOpenWorkspaceSettings,
		onOpenCreateWorkspace
	}: Props = $props();

	let isOpen = $state(false);
	let copied = $state(false);
	let containerEl = $state<HTMLDivElement | null>(null);
	let copyResetTimer: ReturnType<typeof setTimeout> | null = null;

	function closeMenu(): void {
		isOpen = false;
	}

	function toggleMenu(): void {
		isOpen = !isOpen;
	}

	async function copyInviteLink(): Promise<void> {
		const url = buildWorkspaceInviteUrl(currentWorkspace.id);
		try {
			await navigator.clipboard.writeText(url);
			copied = true;
			if (copyResetTimer !== null) {
				clearTimeout(copyResetTimer);
			}
			copyResetTimer = setTimeout(() => {
				copied = false;
				copyResetTimer = null;
			}, 1800);
		} catch {
			closeMenu();
			onOpenWorkspaceSettings();
		}
	}

	$effect(() => {
		if (!isOpen) {
			return;
		}
		function handlePointerDown(event: PointerEvent): void {
			if (containerEl && !containerEl.contains(event.target as Node)) {
				closeMenu();
			}
		}
		function handleKeyDown(event: KeyboardEvent): void {
			if (event.key === 'Escape') {
				closeMenu();
			}
		}
		window.addEventListener('pointerdown', handlePointerDown);
		window.addEventListener('keydown', handleKeyDown);
		return () => {
			window.removeEventListener('pointerdown', handlePointerDown);
			window.removeEventListener('keydown', handleKeyDown);
		};
	});

	$effect(() => {
		return () => {
			if (copyResetTimer !== null) {
				clearTimeout(copyResetTimer);
			}
		};
	});
</script>

<div class="relative min-w-0 flex-1" bind:this={containerEl}>
	<button
		type="button"
		class={`motion-press flex h-9 w-full min-w-0 items-center justify-between gap-2 rounded-md px-2 text-left transition ${
			isOpen ? 'bg-zinc-200/80 text-zinc-950' : 'hover:bg-zinc-200/65'
		}`}
		aria-haspopup="menu"
		aria-expanded={isOpen}
		aria-label="ワークスペースを切り替え"
		onclick={toggleMenu}
	>
		<span class="flex min-w-0 items-center gap-2">
			<svg
				class="h-4 w-4 shrink-0 text-zinc-900"
				viewBox="0 0 20 20"
				fill="none"
				aria-hidden="true"
			>
				<rect x="2" y="3" width="9" height="3.2" rx="1" fill="currentColor" />
				<rect x="6" y="8.4" width="10" height="3.2" rx="1" fill="#0f766e" />
				<rect x="9" y="13.8" width="9" height="3.2" rx="1" fill="currentColor" opacity="0.45" />
			</svg>
			<span class="truncate text-[14px] font-semibold tracking-tight text-zinc-950">
				{currentWorkspace.name}
			</span>
			{#if currentWorkspace.hasPassword}
				<i
					class="bi bi-lock-fill shrink-0 text-[10px] text-zinc-400"
					title="パスワード保護中"
					aria-label="パスワード保護中"
				></i>
			{/if}
		</span>
		{#if isSwitching}
			<span
				class="h-3.5 w-3.5 shrink-0 animate-spin rounded-full border-2 border-zinc-300 border-t-zinc-700"
				aria-hidden="true"
			></span>
		{:else}
			<i class="bi bi-chevron-expand shrink-0 text-xs text-zinc-500" aria-hidden="true"></i>
		{/if}
	</button>

	{#if isOpen}
		<div
			class="motion-popover absolute top-full left-0 z-50 mt-1.5 w-60 origin-top-left rounded-lg border border-zinc-200 bg-white p-1.5 shadow-lg"
			role="menu"
			aria-label="ワークスペースメニュー"
			out:popoverOut
		>
			{#if visitedWorkspaces.length > 0}
				<div class="max-h-56 space-y-0.5 overflow-y-auto">
					{#each visitedWorkspaces as ws (ws.id)}
						{@const isCurrent = ws.id === currentWorkspace.id}
						<div class="group relative">
							<button
								type="button"
								role="menuitem"
								class={`flex w-full min-w-0 items-center justify-between gap-2 rounded-md px-2.5 py-2 text-left text-sm transition ${
									isCurrent
										? 'bg-zinc-100 font-semibold text-zinc-950'
										: 'pr-8 font-medium text-zinc-700 hover:bg-zinc-100 hover:text-zinc-950'
								}`}
								onclick={() => {
									closeMenu();
									if (!isCurrent) {
										onSelectWorkspace(ws.id);
									}
								}}
							>
								<span class="flex min-w-0 items-center gap-1.5">
									<span class="truncate">{ws.name}</span>
									{#if ws.hasPassword}
										<i class="bi bi-lock-fill shrink-0 text-[10px] text-zinc-400" aria-hidden="true"
										></i>
									{/if}
								</span>
								{#if isCurrent}
									<i class="bi bi-check2 shrink-0 text-sm text-teal-700" aria-hidden="true"></i>
								{/if}
							</button>
							{#if !isCurrent}
								<button
									type="button"
									class="absolute top-1/2 right-1 inline-flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded text-zinc-400 opacity-0 transition group-hover:opacity-100 hover:bg-zinc-200/70 hover:text-zinc-700 focus-visible:opacity-100"
									title="履歴から外す"
									aria-label={`${ws.name} を一覧から外す`}
									onclick={() => onRemoveVisitedWorkspace(ws.id)}
								>
									<i class="bi bi-x text-sm" aria-hidden="true"></i>
								</button>
							{/if}
						</div>
					{/each}
				</div>
				<div class="my-1.5 h-px bg-zinc-200"></div>
			{/if}

			<div class="space-y-0.5">
				<button
					type="button"
					role="menuitem"
					class="motion-press flex w-full items-center gap-2.5 rounded-md px-2.5 py-2 text-left text-sm font-medium text-zinc-800 transition hover:bg-zinc-100"
					onclick={() => void copyInviteLink()}
				>
					<i
						class={`bi ${copied ? 'bi-check2 text-teal-700' : 'bi-link-45deg text-zinc-500'} text-sm`}
						aria-hidden="true"
					></i>
					<span class={copied ? 'text-teal-700' : ''}>
						{copied ? 'コピーしました' : '招待リンクをコピー'}
					</span>
				</button>

				<button
					type="button"
					role="menuitem"
					class="motion-press flex w-full items-center gap-2.5 rounded-md px-2.5 py-2 text-left text-sm font-medium text-zinc-800 transition hover:bg-zinc-100"
					onclick={() => {
						closeMenu();
						onOpenWorkspaceSettings();
					}}
				>
					<i class="bi bi-sliders text-sm text-zinc-500" aria-hidden="true"></i>
					<span>ワークスペース設定</span>
				</button>

				<button
					type="button"
					role="menuitem"
					class="motion-press flex w-full items-center gap-2.5 rounded-md px-2.5 py-2 text-left text-sm font-medium text-zinc-800 transition hover:bg-zinc-100"
					onclick={() => {
						closeMenu();
						onOpenCreateWorkspace();
					}}
				>
					<i class="bi bi-plus-lg text-xs text-zinc-500" aria-hidden="true"></i>
					<span>新しいワークスペースを作成</span>
				</button>
			</div>
		</div>
	{/if}
</div>
