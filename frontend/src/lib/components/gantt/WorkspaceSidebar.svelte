<script lang="ts">
	import type { Project } from '$lib/data/tasks/repo';
	import WorkspaceSwitcher from '$lib/components/workspaces/WorkspaceSwitcher.svelte';
	import type { VisitedWorkspace } from '$lib/features/workspaces/historyStorage';

	type Props = {
		currentWorkspace?: {
			id: string;
			name: string;
			hasPassword: boolean;
		};
		isSwitchingWorkspace?: boolean;
		visitedWorkspaces?: readonly VisitedWorkspace[];
		projects: readonly Project[];
		selectedProjectId: string;
		activeMemberCount: number;
		isCollapsed: boolean;
		isMobileOpen: boolean;
		onSelectProject: (projectId: string) => void;
		onSelectWorkspace?: (workspaceId: string) => void;
		onRemoveVisitedWorkspace?: (workspaceId: string) => void;
		onOpenWorkspaceSettings?: () => void;
		onOpenCreateWorkspace?: () => void;
		onOpenProjects: () => void;
		onOpenMembers: () => void;
		onOpenSettings: () => void;
		onToggleCollapse: () => void;
		onCloseMobile: () => void;
	};

	let {
		currentWorkspace,
		isSwitchingWorkspace = false,
		visitedWorkspaces = [],
		projects,
		selectedProjectId,
		activeMemberCount,
		isCollapsed,
		isMobileOpen,
		onSelectProject,
		onSelectWorkspace,
		onRemoveVisitedWorkspace,
		onOpenWorkspaceSettings,
		onOpenCreateWorkspace,
		onOpenProjects,
		onOpenMembers,
		onOpenSettings,
		onToggleCollapse,
		onCloseMobile
	}: Props = $props();

	let projectSearchQuery = $state('');

	const showProjectSearch = $derived(projects.length >= 6);
	const filteredProjects = $derived.by(() => {
		const query = projectSearchQuery.trim().toLowerCase();
		if (!query) {
			return projects;
		}
		return projects.filter((project) => project.name.toLowerCase().includes(query));
	});

	function handleProjectClick(projectId: string): void {
		onSelectProject(projectId);
		onCloseMobile();
	}
</script>

{#if isMobileOpen}
	<div
		class="fixed inset-0 z-40 bg-zinc-950/35 lg:hidden"
		role="presentation"
		onclick={onCloseMobile}
	></div>
{/if}

<aside
	class={`fixed inset-y-0 left-0 z-50 flex w-64 shrink-0 flex-col border-r border-zinc-200 bg-[#f7f7f8] text-zinc-900 transition-transform duration-150 lg:static lg:z-auto ${
		isMobileOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
	} ${isCollapsed ? 'lg:hidden' : ''}`}
	aria-label="ワークスペースナビゲーション"
>
	<div
		class="flex h-14 shrink-0 items-center justify-between gap-1 border-b border-zinc-200 px-2.5"
	>
		{#if currentWorkspace && onSelectWorkspace && onRemoveVisitedWorkspace && onOpenWorkspaceSettings && onOpenCreateWorkspace}
			<WorkspaceSwitcher
				{currentWorkspace}
				isSwitching={isSwitchingWorkspace}
				{visitedWorkspaces}
				onSelectWorkspace={(workspaceId) => {
					onSelectWorkspace(workspaceId);
					onCloseMobile();
				}}
				{onRemoveVisitedWorkspace}
				onOpenWorkspaceSettings={() => {
					onOpenWorkspaceSettings();
					onCloseMobile();
				}}
				onOpenCreateWorkspace={() => {
					onOpenCreateWorkspace();
					onCloseMobile();
				}}
			/>
		{:else}
			<div class="flex min-w-0 items-center gap-2.5 px-1.5">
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
				<span class="truncate text-[15px] font-bold tracking-tight text-zinc-950">Simple Gantt</span
				>
			</div>
		{/if}

		<div class="flex items-center gap-1">
			<button
				type="button"
				class="hidden h-8 w-8 items-center justify-center rounded-md text-zinc-500 transition hover:bg-zinc-200/70 hover:text-zinc-900 lg:inline-flex"
				onclick={onToggleCollapse}
				aria-label="サイドバーを折りたたむ"
				title="サイドバーを折りたたむ"
			>
				<i class="bi bi-layout-sidebar text-sm" aria-hidden="true"></i>
			</button>
			<button
				type="button"
				class="inline-flex h-8 w-8 items-center justify-center rounded-md text-zinc-500 transition hover:bg-zinc-200/70 hover:text-zinc-900 lg:hidden"
				onclick={onCloseMobile}
				aria-label="メニューを閉じる"
			>
				<i class="bi bi-x-lg text-sm" aria-hidden="true"></i>
			</button>
		</div>
	</div>

	<div class="flex min-h-0 flex-1 flex-col px-3 py-3">
		<div class="mb-2 flex items-center justify-between px-2">
			<span class="text-xs font-semibold text-zinc-500">プロジェクト ({projects.length})</span>
			<button
				type="button"
				class="rounded px-2 py-0.5 text-xs font-medium text-zinc-600 transition hover:bg-zinc-200/70 hover:text-zinc-950"
				onclick={onOpenProjects}
			>
				管理
			</button>
		</div>

		{#if showProjectSearch}
			<div class="relative mb-2 px-0.5">
				<i
					class="bi bi-search pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-xs text-zinc-400"
					aria-hidden="true"
				></i>
				<input
					type="search"
					name="sidebarProjectSearch"
					class="h-8 w-full rounded-md border border-zinc-200 bg-white pr-2.5 pl-8 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-teal-700 focus:outline-none"
					placeholder="プロジェクトを検索..."
					aria-label="プロジェクトを検索"
					value={projectSearchQuery}
					oninput={(event) =>
						(projectSearchQuery = (event.currentTarget as HTMLInputElement).value)}
				/>
			</div>
		{/if}

		<nav class="min-h-0 flex-1 space-y-0.5 overflow-y-auto" aria-label="プロジェクト一覧">
			{#if projects.length === 0}
				<p class="px-2.5 py-2 text-sm text-zinc-500">プロジェクトがありません</p>
			{:else if filteredProjects.length === 0}
				<p class="px-2.5 py-2 text-sm text-zinc-500">一致するプロジェクトがありません</p>
			{:else}
				{#each filteredProjects as project (project.id)}
					{@const isSelected = project.id === selectedProjectId}
					<button
						type="button"
						class={`group relative flex w-full items-center gap-2.5 rounded-md px-2.5 py-2 text-left text-sm transition ${
							isSelected
								? 'bg-white font-semibold text-zinc-950 shadow-2xs ring-1 ring-zinc-200'
								: 'font-medium text-zinc-700 hover:bg-zinc-200/60 hover:text-zinc-950'
						}`}
						aria-current={isSelected ? 'page' : undefined}
						onclick={() => handleProjectClick(project.id)}
					>
						<span
							class={`h-4 w-1 shrink-0 rounded-full ${isSelected ? 'bg-teal-700' : 'bg-transparent'}`}
							aria-hidden="true"
						></span>
						<span class="truncate">{project.name}</span>
					</button>
				{/each}
			{/if}

			<button
				type="button"
				class="mt-1 flex w-full items-center gap-2 rounded-md px-2.5 py-2 text-left text-sm font-medium text-zinc-600 transition hover:bg-zinc-200/60 hover:text-zinc-950"
				onclick={onOpenProjects}
			>
				<i class="bi bi-plus-lg text-xs" aria-hidden="true"></i>
				<span>プロジェクトを追加</span>
			</button>
		</nav>
	</div>

	<div class="shrink-0 space-y-1 border-t border-zinc-200 p-3">
		<button
			type="button"
			class="flex w-full items-center justify-between rounded-md px-2.5 py-2 text-left text-sm font-medium text-zinc-700 transition hover:bg-zinc-200/60 hover:text-zinc-950"
			onclick={() => {
				onOpenMembers();
				onCloseMobile();
			}}
		>
			<span class="flex items-center gap-2.5">
				<i class="bi bi-people text-base text-zinc-500" aria-hidden="true"></i>
				<span>メンバー管理</span>
			</span>
			<span
				class="rounded bg-zinc-200/80 px-2 py-0.5 text-xs font-medium text-zinc-700 tabular-nums"
			>
				{activeMemberCount}名
			</span>
		</button>

		<button
			type="button"
			class="flex w-full items-center gap-2.5 rounded-md px-2.5 py-2 text-left text-sm font-medium text-zinc-700 transition hover:bg-zinc-200/60 hover:text-zinc-950"
			onclick={() => {
				onOpenSettings();
				onCloseMobile();
			}}
		>
			<i class="bi bi-gear text-base text-zinc-500" aria-hidden="true"></i>
			<span>設定</span>
		</button>
	</div>
</aside>
