<script lang="ts">
	import { onMount } from 'svelte';
	import type { User } from '$lib/data/tasks/repo';
	import { popoverOut } from '$lib/features/gantt/motion';
	import type { TaskCompletionFilter, ZoomLevel } from '$lib/features/gantt/types';
	import AssigneeFilterMenu from './AssigneeFilterMenu.svelte';

	type ExportFormat = 'csv' | 'xlsx';
	type Props = {
		selectedProjectName: string;
		totalTasks: number;
		matchedTasks: number;
		overdueCount: number;
		users: readonly User[];
		taskCountByUserId: Readonly<Record<string, number>>;
		unassignedCount: number;
		query: string;
		assignee: string;
		status: TaskCompletionFilter;
		rangeStart: string;
		rangeEnd: string;
		zoom: ZoomLevel;
		hasActiveFilters: boolean;
		hasProject: boolean;
		isSidebarCollapsed: boolean;
		importDisabled: boolean;
		isImporting: boolean;
		exportDisabled: boolean;
		isExporting: boolean;
		onOpenMobileSidebar: () => void;
		onExpandSidebar: () => void;
		onQueryChange: (value: string) => void;
		onAssigneeChange: (value: string) => void;
		onStatusChange: (value: TaskCompletionFilter) => void;
		onRangeStartChange: (value: string) => void;
		onRangeEndChange: (value: string) => void;
		onResetFilters: () => void;
		onJumpToToday: () => void;
		onZoomChange: (zoom: ZoomLevel) => void;
		onCreate: () => void;
		onImport: (file: File) => void;
		onExport: (format: ExportFormat) => void;
		onAutoFit: () => void;
		onOpenSettings: () => void;
	};

	let {
		selectedProjectName,
		totalTasks,
		matchedTasks,
		overdueCount,
		users,
		taskCountByUserId,
		unassignedCount,
		query,
		assignee,
		status,
		rangeStart,
		rangeEnd,
		zoom,
		hasActiveFilters,
		hasProject,
		isSidebarCollapsed,
		importDisabled,
		isImporting,
		exportDisabled,
		isExporting,
		onOpenMobileSidebar,
		onExpandSidebar,
		onQueryChange,
		onAssigneeChange,
		onStatusChange,
		onRangeStartChange,
		onRangeEndChange,
		onResetFilters,
		onJumpToToday,
		onZoomChange,
		onCreate,
		onImport,
		onExport,
		onAutoFit,
		onOpenSettings
	}: Props = $props();

	let isFilterMenuOpen = $state(false);
	let isOverflowMenuOpen = $state(false);
	let filterMenuContainer: HTMLDivElement | null = null;
	let overflowMenuContainer: HTMLDivElement | null = null;
	let importFileInput: HTMLInputElement | null = null;

	const secondaryFilterCount = $derived.by(() => {
		let count = 0;
		if (status !== 'all') count += 1;
		if (rangeStart || rangeEnd) count += 1;
		return count;
	});

	const countText = $derived(
		hasActiveFilters ? `${matchedTasks} / ${totalTasks} 件` : `${totalTasks} 件`
	);

	function openImportFileDialog(): void {
		isOverflowMenuOpen = false;
		if (importDisabled || isImporting) {
			return;
		}
		importFileInput?.click();
	}

	function selectExport(format: ExportFormat): void {
		isOverflowMenuOpen = false;
		if (exportDisabled) {
			return;
		}
		onExport(format);
	}

	function handleImportFileChange(event: Event): void {
		const input = event.currentTarget;
		if (!(input instanceof HTMLInputElement)) {
			return;
		}
		const file = input.files?.[0];
		input.value = '';
		if (!file) {
			return;
		}
		onImport(file);
	}

	onMount(() => {
		function handleDocumentClick(event: MouseEvent): void {
			const target = event.target;
			if (!(target instanceof Node)) {
				return;
			}
			if (isFilterMenuOpen && !filterMenuContainer?.contains(target)) {
				isFilterMenuOpen = false;
			}
			if (isOverflowMenuOpen && !overflowMenuContainer?.contains(target)) {
				isOverflowMenuOpen = false;
			}
		}

		document.addEventListener('click', handleDocumentClick);
		return () => {
			document.removeEventListener('click', handleDocumentClick);
		};
	});
</script>

<header class="z-30 shrink-0 bg-white">
	<div
		class="flex min-h-14 items-center justify-between gap-3 border-b border-zinc-200 px-4 py-2.5"
	>
		<div class="flex min-w-0 items-center gap-3">
			<button
				type="button"
				class="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-zinc-200 bg-white text-zinc-700 transition hover:bg-zinc-50 lg:hidden"
				onclick={onOpenMobileSidebar}
				aria-label="サイドバーを開く"
			>
				<i class="bi bi-list text-lg" aria-hidden="true"></i>
			</button>

			{#if isSidebarCollapsed}
				<button
					type="button"
					class="hidden h-9 w-9 shrink-0 items-center justify-center rounded-md border border-zinc-200 bg-white text-zinc-700 transition hover:bg-zinc-50 lg:inline-flex"
					onclick={onExpandSidebar}
					aria-label="サイドバーを開く"
					title="サイドバーを開く"
				>
					<i class="bi bi-layout-sidebar text-base" aria-hidden="true"></i>
				</button>
			{/if}

			<h1 class="truncate text-lg font-bold tracking-tight text-zinc-950">
				{selectedProjectName || 'プロジェクト未選択'}
			</h1>

			<span class="shrink-0 text-sm font-medium text-zinc-500 tabular-nums">{countText}</span>

			{#if overdueCount > 0}
				<button
					type="button"
					class="shrink-0 rounded-md border border-amber-300 bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-900 transition hover:bg-amber-100"
					onclick={() => onStatusChange(status === 'incomplete' ? 'all' : 'incomplete')}
					title="未完了タスクで絞り込む"
				>
					遅延 {overdueCount}件
				</button>
			{/if}
		</div>

		<div class="flex shrink-0 items-center gap-2">
			<button
				type="button"
				class="motion-press inline-flex h-9 items-center gap-1.5 rounded-md bg-zinc-900 px-3.5 text-sm font-medium text-white hover:bg-zinc-800 disabled:cursor-not-allowed disabled:opacity-45"
				onclick={onCreate}
				disabled={!hasProject}
			>
				<i class="bi bi-plus-lg text-xs" aria-hidden="true"></i>
				<span>タスク追加</span>
			</button>

			<label for="gantt-import-file" class="sr-only">取込ファイル</label>
			<input
				id="gantt-import-file"
				type="file"
				accept=".csv,.xlsx,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
				class="sr-only"
				bind:this={importFileInput}
				onchange={handleImportFileChange}
			/>

			<div class="relative" bind:this={overflowMenuContainer}>
				<button
					type="button"
					class="motion-press inline-flex h-9 w-9 items-center justify-center rounded-md border border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50 hover:text-zinc-950"
					onclick={() => {
						isFilterMenuOpen = false;
						isOverflowMenuOpen = !isOverflowMenuOpen;
					}}
					aria-label="その他の操作"
					aria-haspopup="menu"
					aria-expanded={isOverflowMenuOpen}
				>
					<i class="bi bi-three-dots text-base" aria-hidden="true"></i>
				</button>

				{#if isOverflowMenuOpen}
					<div
						class="motion-popover absolute top-11 right-0 z-40 w-52 origin-top-right rounded-lg border border-zinc-200 bg-white p-1.5 shadow-lg"
						out:popoverOut
						role="menu"
						aria-label="その他の操作メニュー"
					>
						<button
							type="button"
							class="flex w-full items-center gap-2.5 rounded-md px-3 py-2 text-left text-sm font-medium text-zinc-800 transition hover:bg-zinc-100 disabled:cursor-not-allowed disabled:opacity-45"
							role="menuitem"
							onclick={openImportFileDialog}
							disabled={importDisabled || isImporting}
						>
							<i class="bi bi-upload text-sm text-zinc-500" aria-hidden="true"></i>
							<span>{isImporting ? '取込中...' : 'CSV / XLSX 取込'}</span>
						</button>
						<button
							type="button"
							class="flex w-full items-center gap-2.5 rounded-md px-3 py-2 text-left text-sm font-medium text-zinc-800 transition hover:bg-zinc-100 disabled:cursor-not-allowed disabled:opacity-45"
							role="menuitem"
							onclick={() => selectExport('csv')}
							disabled={exportDisabled || isExporting}
						>
							<i class="bi bi-download text-sm text-zinc-500" aria-hidden="true"></i>
							<span>CSV 出力</span>
						</button>
						<button
							type="button"
							class="flex w-full items-center gap-2.5 rounded-md px-3 py-2 text-left text-sm font-medium text-zinc-800 transition hover:bg-zinc-100 disabled:cursor-not-allowed disabled:opacity-45"
							role="menuitem"
							onclick={() => selectExport('xlsx')}
							disabled={exportDisabled || isExporting}
						>
							<i class="bi bi-file-earmark-spreadsheet text-sm text-zinc-500" aria-hidden="true"
							></i>
							<span>XLSX 出力</span>
						</button>
						<div class="my-1 h-px bg-zinc-200"></div>
						<button
							type="button"
							class="flex w-full items-center gap-2.5 rounded-md px-3 py-2 text-left text-sm font-medium text-zinc-800 transition hover:bg-zinc-100"
							role="menuitem"
							onclick={() => {
								isOverflowMenuOpen = false;
								onAutoFit();
							}}
						>
							<i class="bi bi-arrows-expand-vertical text-sm text-zinc-500" aria-hidden="true"></i>
							<span>列幅を自動調整</span>
						</button>
						<button
							type="button"
							class="flex w-full items-center gap-2.5 rounded-md px-3 py-2 text-left text-sm font-medium text-zinc-800 transition hover:bg-zinc-100"
							role="menuitem"
							onclick={() => {
								isOverflowMenuOpen = false;
								onOpenSettings();
							}}
						>
							<i class="bi bi-gear text-sm text-zinc-500" aria-hidden="true"></i>
							<span>同期間隔設定</span>
						</button>
					</div>
				{/if}
			</div>
		</div>
	</div>

	<div
		class="flex flex-wrap items-center justify-between gap-2.5 border-b border-zinc-200 bg-[#fafafa] px-4 py-2"
	>
		<div class="flex flex-wrap items-center gap-2">
			<div class="relative">
				<i
					class="bi bi-search pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-xs text-zinc-400"
					aria-hidden="true"
				></i>
				<input
					type="search"
					name="taskFilterQuery"
					class="search-input h-9 w-52 rounded-md border border-zinc-200 bg-white pr-8 pl-8.5 text-sm text-zinc-900 transition placeholder:text-zinc-400 focus:border-teal-700 focus:outline-none sm:w-64"
					placeholder="タスクを検索..."
					aria-label="タスクを検索"
					value={query}
					oninput={(event) => onQueryChange((event.currentTarget as HTMLInputElement).value)}
				/>
				{#if query.trim().length > 0}
					<button
						type="button"
						class="absolute top-1/2 right-1.5 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded text-zinc-500 transition hover:bg-zinc-100 hover:text-zinc-900"
						aria-label="検索条件をクリア"
						onclick={() => onQueryChange('')}
					>
						<i class="bi bi-x text-base" aria-hidden="true"></i>
					</button>
				{/if}
			</div>

			<AssigneeFilterMenu
				{users}
				{taskCountByUserId}
				{unassignedCount}
				selectedAssigneeId={assignee}
				onChange={onAssigneeChange}
			/>

			<div class="relative" bind:this={filterMenuContainer}>
				<button
					type="button"
					class={`motion-press inline-flex h-9 items-center gap-1.5 rounded-md border px-3 text-sm font-medium ${
						secondaryFilterCount > 0 || isFilterMenuOpen
							? 'border-teal-700/40 bg-teal-50 text-teal-900'
							: 'border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50 hover:text-zinc-950'
					}`}
					onclick={() => {
						isOverflowMenuOpen = false;
						isFilterMenuOpen = !isFilterMenuOpen;
					}}
					aria-haspopup="dialog"
					aria-expanded={isFilterMenuOpen}
				>
					<i class="bi bi-sliders text-sm text-zinc-500" aria-hidden="true"></i>
					<span>フィルタ</span>
					{#if secondaryFilterCount > 0}
						<span
							class="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-teal-700 px-1.5 text-xs font-semibold text-white tabular-nums"
						>
							{secondaryFilterCount}
						</span>
					{/if}
				</button>

				{#if isFilterMenuOpen}
					<div
						class="motion-popover absolute top-11 left-0 z-40 w-80 origin-top-left rounded-lg border border-zinc-200 bg-white p-4 shadow-lg"
						out:popoverOut
						role="dialog"
						aria-label="タスクフィルタ"
					>
						<div class="grid gap-3.5">
							<label class="grid gap-1.5 text-sm font-medium text-zinc-800">
								<span>ステータス</span>
								<select
									name="taskFilterStatus"
									class="h-9 rounded-md border border-zinc-300 bg-white px-3 text-sm text-zinc-900 focus:border-teal-700 focus:outline-none"
									value={status}
									onchange={(event) =>
										onStatusChange(
											(event.currentTarget as HTMLSelectElement).value as TaskCompletionFilter
										)}
								>
									<option value="all">すべて</option>
									<option value="incomplete">未完了</option>
									<option value="complete">完了</option>
								</select>
							</label>

							<div class="grid grid-cols-2 gap-2.5">
								<label class="grid gap-1.5 text-sm font-medium text-zinc-800">
									<span>開始日 (From)</span>
									<input
										type="date"
										name="taskFilterRangeStart"
										class="h-9 rounded-md border border-zinc-300 bg-white px-2.5 text-sm text-zinc-900 focus:border-teal-700 focus:outline-none"
										value={rangeStart}
										oninput={(event) =>
											onRangeStartChange((event.currentTarget as HTMLInputElement).value)}
									/>
								</label>
								<label class="grid gap-1.5 text-sm font-medium text-zinc-800">
									<span>終了日 (To)</span>
									<input
										type="date"
										name="taskFilterRangeEnd"
										class="h-9 rounded-md border border-zinc-300 bg-white px-2.5 text-sm text-zinc-900 focus:border-teal-700 focus:outline-none"
										value={rangeEnd}
										oninput={(event) =>
											onRangeEndChange((event.currentTarget as HTMLInputElement).value)}
									/>
								</label>
							</div>

							<div class="flex items-center justify-between border-t border-zinc-200 pt-3">
								<span class="text-xs text-zinc-500">条件は自動保存されます</span>
								<button
									type="button"
									class="rounded-md px-2.5 py-1 text-sm font-medium text-zinc-700 transition hover:bg-zinc-100 disabled:cursor-not-allowed disabled:opacity-45"
									onclick={onResetFilters}
									disabled={!hasActiveFilters}
								>
									リセット
								</button>
							</div>
						</div>
					</div>
				{/if}
			</div>

			{#if hasActiveFilters}
				<button
					type="button"
					class="inline-flex h-9 items-center gap-1 rounded-md px-2.5 text-sm font-medium text-teal-800 transition hover:bg-teal-50"
					onclick={onResetFilters}
				>
					<span>フィルタ解除</span>
					<i class="bi bi-x text-base" aria-hidden="true"></i>
				</button>
			{/if}
		</div>

		<div class="flex items-center gap-2">
			<button
				type="button"
				class="motion-press h-9 rounded-md border border-zinc-200 bg-white px-3 text-sm font-medium text-zinc-700 hover:bg-zinc-50 hover:text-zinc-950"
				onclick={onJumpToToday}
				title="今日へ移動"
			>
				今日
			</button>

			<div
				class="inline-flex h-9 items-center rounded-md border border-zinc-200 bg-zinc-100/80 p-0.5"
				role="group"
				aria-label="zoom"
			>
				<button
					type="button"
					class={`h-full rounded px-3 text-sm font-medium transition ${
						zoom === 'day'
							? 'bg-white font-semibold text-zinc-950 shadow-2xs'
							: 'text-zinc-600 hover:text-zinc-950'
					}`}
					aria-pressed={zoom === 'day'}
					onclick={() => onZoomChange('day')}
				>
					Day
				</button>
				<button
					type="button"
					class={`h-full rounded px-3 text-sm font-medium transition ${
						zoom === 'week'
							? 'bg-white font-semibold text-zinc-950 shadow-2xs'
							: 'text-zinc-600 hover:text-zinc-950'
					}`}
					aria-pressed={zoom === 'week'}
					onclick={() => onZoomChange('week')}
				>
					Week
				</button>
				<button
					type="button"
					class={`h-full rounded px-3 text-sm font-medium transition ${
						zoom === 'month'
							? 'bg-white font-semibold text-zinc-950 shadow-2xs'
							: 'text-zinc-600 hover:text-zinc-950'
					}`}
					aria-pressed={zoom === 'month'}
					onclick={() => onZoomChange('month')}
				>
					Month
				</button>
			</div>
		</div>
	</div>
</header>

<style>
	.search-input::-webkit-search-decoration,
	.search-input::-webkit-search-cancel-button,
	.search-input::-webkit-search-results-button,
	.search-input::-webkit-search-results-decoration {
		appearance: none;
	}

	.search-input::-ms-clear,
	.search-input::-ms-reveal {
		display: none;
		width: 0;
		height: 0;
	}
</style>
