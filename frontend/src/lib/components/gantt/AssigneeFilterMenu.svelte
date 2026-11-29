<script lang="ts">
	import { onMount, tick } from 'svelte';
	import type { User } from '$lib/data/tasks/repo';
	import { popoverOut } from '$lib/features/gantt/motion';

	type Props = {
		users: readonly User[];
		taskCountByUserId: Readonly<Record<string, number>>;
		unassignedCount: number;
		selectedAssigneeId: string;
		onChange: (userId: string) => void;
	};

	let { users, taskCountByUserId, unassignedCount, selectedAssigneeId, onChange }: Props = $props();

	let isOpen = $state(false);
	let searchQuery = $state('');
	let containerEl: HTMLDivElement | null = null;
	let searchInputEl = $state<HTMLInputElement | null>(null);

	const selectedLabel = $derived.by(() => {
		if (!selectedAssigneeId) {
			return '';
		}
		if (selectedAssigneeId === '__unassigned__') {
			return '未割り当て';
		}
		return users.find((user) => user.id === selectedAssigneeId)?.name ?? '選択中';
	});

	const normalizedQuery = $derived(searchQuery.trim().toLowerCase());

	const filteredUsers = $derived.by(() => {
		if (!normalizedQuery) {
			return [...users];
		}
		return users.filter((user) => user.name.toLowerCase().includes(normalizedQuery));
	});

	const projectUsers = $derived.by(() =>
		filteredUsers
			.filter((user) => (taskCountByUserId[user.id] ?? 0) > 0)
			.sort((a, b) => {
				const diff = (taskCountByUserId[b.id] ?? 0) - (taskCountByUserId[a.id] ?? 0);
				return diff !== 0 ? diff : a.name.localeCompare(b.name, 'ja');
			})
	);

	const otherUsers = $derived.by(() =>
		filteredUsers
			.filter((user) => (taskCountByUserId[user.id] ?? 0) === 0)
			.sort((a, b) => a.name.localeCompare(b.name, 'ja'))
	);

	const hasAnyMatch = $derived(projectUsers.length > 0 || otherUsers.length > 0);

	async function toggleOpen(): Promise<void> {
		isOpen = !isOpen;
		if (isOpen) {
			searchQuery = '';
			await tick();
			searchInputEl?.focus();
		}
	}

	function selectAssignee(userId: string): void {
		onChange(userId);
		isOpen = false;
		searchQuery = '';
	}

	function handleKeyDown(event: KeyboardEvent): void {
		if (event.key === 'Escape' && isOpen) {
			event.stopPropagation();
			isOpen = false;
			searchQuery = '';
		}
	}

	onMount(() => {
		function handleDocumentClick(event: MouseEvent): void {
			if (!isOpen) {
				return;
			}
			const target = event.target;
			if (target instanceof Node && !containerEl?.contains(target)) {
				isOpen = false;
				searchQuery = '';
			}
		}

		document.addEventListener('click', handleDocumentClick);
		return () => {
			document.removeEventListener('click', handleDocumentClick);
		};
	});
</script>

<svelte:window onkeydown={handleKeyDown} />

<div class="relative" bind:this={containerEl}>
	<button
		type="button"
		class={`motion-press inline-flex h-9 max-w-52 items-center gap-1.5 rounded-md border px-3 text-sm font-medium ${
			selectedAssigneeId || isOpen
				? 'border-teal-700/40 bg-teal-50 text-teal-900'
				: 'border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50 hover:text-zinc-950'
		}`}
		onclick={() => void toggleOpen()}
		aria-haspopup="dialog"
		aria-expanded={isOpen}
	>
		<i class="bi bi-person text-sm text-zinc-500" aria-hidden="true"></i>
		<span class="truncate">
			{selectedLabel ? `担当者: ${selectedLabel}` : '担当者'}
		</span>
		<i class="bi bi-chevron-down text-xs text-zinc-400" aria-hidden="true"></i>
	</button>

	{#if isOpen}
		<div
			class="motion-popover absolute top-11 left-0 z-40 w-72 origin-top-left overflow-hidden rounded-lg border border-zinc-200 bg-white shadow-lg"
			out:popoverOut
			role="dialog"
			aria-label="担当者で絞り込み"
		>
			<div class="border-b border-zinc-200 p-2.5">
				<div class="relative">
					<i
						class="bi bi-search pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-xs text-zinc-400"
						aria-hidden="true"
					></i>
					<input
						bind:this={searchInputEl}
						type="search"
						name="assigneeFilterSearch"
						class="h-9 w-full rounded-md border border-zinc-300 bg-white pr-3 pl-8 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-teal-700 focus:outline-none"
						placeholder="メンバー名で検索..."
						aria-label="担当者を検索"
						value={searchQuery}
						oninput={(event) => (searchQuery = (event.currentTarget as HTMLInputElement).value)}
					/>
				</div>
			</div>

			<div class="max-h-72 overflow-y-auto p-1.5" role="listbox" aria-label="担当者候補">
				{#if !normalizedQuery}
					<button
						type="button"
						role="option"
						aria-selected={selectedAssigneeId === ''}
						class={`flex w-full items-center justify-between rounded-md px-2.5 py-2 text-left text-sm transition ${
							selectedAssigneeId === ''
								? 'bg-teal-50 font-semibold text-teal-900'
								: 'text-zinc-800 hover:bg-zinc-100'
						}`}
						onclick={() => selectAssignee('')}
					>
						<span>すべての担当者</span>
						{#if selectedAssigneeId === ''}
							<i class="bi bi-check2 text-sm text-teal-700" aria-hidden="true"></i>
						{/if}
					</button>

					<button
						type="button"
						role="option"
						aria-selected={selectedAssigneeId === '__unassigned__'}
						class={`flex w-full items-center justify-between rounded-md px-2.5 py-2 text-left text-sm transition ${
							selectedAssigneeId === '__unassigned__'
								? 'bg-teal-50 font-semibold text-teal-900'
								: 'text-zinc-700 hover:bg-zinc-100'
						}`}
						onclick={() => selectAssignee('__unassigned__')}
					>
						<span>未割り当て</span>
						<span class="text-xs text-zinc-500 tabular-nums">{unassignedCount}件</span>
					</button>
				{/if}

				{#if projectUsers.length > 0}
					<div class="mt-2 px-2.5 py-1 text-xs font-semibold text-zinc-500">
						このプロジェクトの担当 ({projectUsers.length})
					</div>
					{#each projectUsers as user (user.id)}
						{@const isSelected = selectedAssigneeId === user.id}
						{@const count = taskCountByUserId[user.id] ?? 0}
						<button
							type="button"
							role="option"
							aria-selected={isSelected}
							class={`flex w-full items-center justify-between gap-2 rounded-md px-2.5 py-2 text-left text-sm transition ${
								isSelected
									? 'bg-teal-50 font-semibold text-teal-900'
									: 'text-zinc-800 hover:bg-zinc-100'
							}`}
							onclick={() => selectAssignee(user.id)}
						>
							<span class="truncate">
								{user.name}{#if user.isArchived}<span class="ml-1 text-xs text-zinc-400"
										>(アーカイブ)</span
									>{/if}
							</span>
							<span class="shrink-0 text-xs text-zinc-500 tabular-nums">{count}件</span>
						</button>
					{/each}
				{/if}

				{#if otherUsers.length > 0}
					<div class="mt-2 px-2.5 py-1 text-xs font-semibold text-zinc-500">
						その他のメンバー ({otherUsers.length})
					</div>
					{#each otherUsers as user (user.id)}
						{@const isSelected = selectedAssigneeId === user.id}
						<button
							type="button"
							role="option"
							aria-selected={isSelected}
							class={`flex w-full items-center justify-between gap-2 rounded-md px-2.5 py-2 text-left text-sm transition ${
								isSelected
									? 'bg-teal-50 font-semibold text-teal-900'
									: 'text-zinc-700 hover:bg-zinc-100'
							}`}
							onclick={() => selectAssignee(user.id)}
						>
							<span class="truncate">{user.name}</span>
							{#if isSelected}
								<i class="bi bi-check2 shrink-0 text-sm text-teal-700" aria-hidden="true"></i>
							{/if}
						</button>
					{/each}
				{/if}

				{#if normalizedQuery && !hasAnyMatch}
					<p class="px-2.5 py-4 text-center text-sm text-zinc-500">
						「{searchQuery.trim()}」に一致するメンバーはいません
					</p>
				{/if}
			</div>
		</div>
	{/if}
</div>
