<script lang="ts">
	import type { Task } from '$lib/data/tasks/repo';

	type ListColumnWidths = [number, number, number, number, number];
	type ResizeState = {
		pointerId: number;
		columnIndex: number;
		startX: number;
		startWidth: number;
	};

	const COLUMN_MIN_WIDTHS: ListColumnWidths = [140, 110, 92, 92, 108];

	type Props = {
		tasks: Task[];
		totalTasks?: number;
		isFiltered?: boolean;
		hasProject?: boolean;
		selectedTaskId: string | null;
		getDisplayStart: (task: Task) => string;
		getDisplayEnd: (task: Task) => string;
		getAssigneeNames: (task: Task) => string[];
		isTaskOverdue: (task: Task) => boolean;
		hasDependencyViolation: (task: Task) => boolean;
		columnWidths: ListColumnWidths;
		onSelect: (taskId: string) => void;
		onEdit: (task: Task) => void;
		onQuickCreate?: (title: string) => Promise<void> | void;
		onReorder: (sourceTaskId: string, targetTaskId: string) => void | Promise<void>;
		onColumnWidthsChange: (nextWidths: ListColumnWidths) => void;
	};

	let {
		tasks,
		totalTasks = 0,
		isFiltered = false,
		hasProject = true,
		selectedTaskId,
		getDisplayStart,
		getDisplayEnd,
		getAssigneeNames,
		isTaskOverdue,
		hasDependencyViolation,
		columnWidths,
		onSelect,
		onEdit,
		onQuickCreate,
		onReorder,
		onColumnWidthsChange
	}: Props = $props();

	let resizeState = $state<ResizeState | null>(null);
	let dragTaskId = $state<string | null>(null);
	let dragOverTaskId = $state<string | null>(null);
	let quickTitle = $state('');
	let isQuickCreating = $state(false);

	const gridTemplate = $derived(
		`${columnWidths[0]}px ${columnWidths[1]}px ${columnWidths[2]}px ${columnWidths[3]}px ${columnWidths[4]}px`
	);

	function clamp(value: number, min: number): number {
		return Math.max(min, Math.round(value));
	}

	function estimateAssigneeTextWidth(text: string): number {
		let width = 0;
		for (const char of text) {
			width += /[\u0020-\u007e]/.test(char) ? 8.2 : 14;
		}
		return width;
	}

	function getVisibleAssignees(
		names: readonly string[],
		columnWidth: number
	): { text: string; hiddenCount: number } {
		if (names.length === 0) {
			return { text: '未割り当て', hiddenCount: 0 };
		}
		if (names.length === 1) {
			return { text: names[0], hiddenCount: 0 };
		}

		const availableWidth = Math.max(40, columnWidth - 24);
		const separatorWidth = 10;
		const fullWidth =
			names.reduce((sum, name) => sum + estimateAssigneeTextWidth(name), 0) +
			separatorWidth * (names.length - 1);

		if (fullWidth <= availableWidth) {
			return { text: names.join(', '), hiddenCount: 0 };
		}

		const badgeReserveWidth = 42;
		const budget = Math.max(24, availableWidth - badgeReserveWidth);
		const visible: string[] = [names[0]];
		let usedWidth = estimateAssigneeTextWidth(names[0]);

		for (let index = 1; index < names.length; index += 1) {
			const nextWidth = usedWidth + separatorWidth + estimateAssigneeTextWidth(names[index]);
			if (nextWidth > budget) {
				break;
			}
			visible.push(names[index]);
			usedWidth = nextWidth;
		}

		return {
			text: visible.join(', '),
			hiddenCount: names.length - visible.length
		};
	}

	async function submitQuickCreate(): Promise<void> {
		const trimmed = quickTitle.trim();
		if (!trimmed || !onQuickCreate || isQuickCreating || !hasProject) {
			return;
		}
		isQuickCreating = true;
		try {
			await onQuickCreate(trimmed);
			quickTitle = '';
		} finally {
			isQuickCreating = false;
		}
	}

	function startResize(event: PointerEvent, columnIndex: number): void {
		if (event.button !== 0) {
			return;
		}
		event.preventDefault();
		event.stopPropagation();
		resizeState = {
			pointerId: event.pointerId,
			columnIndex,
			startX: event.clientX,
			startWidth: columnWidths[columnIndex]
		};
	}

	function handlePointerMove(event: PointerEvent): void {
		if (!resizeState || event.pointerId !== resizeState.pointerId) {
			return;
		}
		const delta = event.clientX - resizeState.startX;
		const next = [...columnWidths] as ListColumnWidths;
		next[resizeState.columnIndex] = clamp(
			resizeState.startWidth + delta,
			COLUMN_MIN_WIDTHS[resizeState.columnIndex]
		);
		onColumnWidthsChange(next);
	}

	function handlePointerUp(event: PointerEvent): void {
		if (!resizeState || event.pointerId !== resizeState.pointerId) {
			return;
		}
		resizeState = null;
	}

	function startTaskDrag(event: DragEvent, taskId: string): void {
		dragTaskId = taskId;
		dragOverTaskId = null;
		if (!event.dataTransfer) {
			return;
		}
		event.dataTransfer.effectAllowed = 'move';
		event.dataTransfer.setData('text/plain', taskId);
	}

	function handleTaskDragOver(event: DragEvent, taskId: string): void {
		if (!dragTaskId || dragTaskId === taskId) {
			return;
		}
		event.preventDefault();
		dragOverTaskId = taskId;
		if (event.dataTransfer) {
			event.dataTransfer.dropEffect = 'move';
		}
	}

	function handleTaskDrop(event: DragEvent, taskId: string): void {
		event.preventDefault();
		const sourceTaskId = dragTaskId;
		dragTaskId = null;
		dragOverTaskId = null;
		if (!sourceTaskId || sourceTaskId === taskId) {
			return;
		}
		onReorder(sourceTaskId, taskId);
	}

	function endTaskDrag(): void {
		dragTaskId = null;
		dragOverTaskId = null;
	}
</script>

<svelte:window
	onpointermove={handlePointerMove}
	onpointerup={handlePointerUp}
	onpointercancel={handlePointerUp}
/>

<section class="min-w-0 border-r border-zinc-200 bg-white">
	<div class="sticky top-0 z-20 border-b border-zinc-200 bg-[#fafafa]">
		<div
			class="relative grid h-13 min-w-0 text-xs font-semibold text-zinc-600"
			style={`grid-template-columns: ${gridTemplate};`}
		>
			<div class="relative flex min-w-0 items-center border-r border-zinc-200/80 px-3">
				<span class="truncate">タスク</span>
				<button
					type="button"
					class="absolute top-1/2 right-0 z-10 h-12 w-12 -translate-y-1/2 cursor-col-resize bg-transparent focus-visible:ring-2 focus-visible:ring-teal-700/70 focus-visible:outline-none"
					aria-label="Resize task column"
					onpointerdown={(event) => startResize(event, 0)}
				></button>
			</div>
			<div class="relative flex min-w-0 items-center border-r border-zinc-200/80 px-3">
				<span class="truncate">担当</span>
				<button
					type="button"
					class="absolute top-1/2 right-0 z-10 h-12 w-12 -translate-y-1/2 cursor-col-resize bg-transparent focus-visible:ring-2 focus-visible:ring-teal-700/70 focus-visible:outline-none"
					aria-label="Resize assign column"
					onpointerdown={(event) => startResize(event, 1)}
				></button>
			</div>
			<div class="relative flex min-w-0 items-center border-r border-zinc-200/80 px-3">
				<span class="truncate">開始</span>
				<button
					type="button"
					class="absolute top-1/2 right-0 z-10 h-12 w-12 -translate-y-1/2 cursor-col-resize bg-transparent focus-visible:ring-2 focus-visible:ring-teal-700/70 focus-visible:outline-none"
					aria-label="Resize start column"
					onpointerdown={(event) => startResize(event, 2)}
				></button>
			</div>
			<div class="relative flex min-w-0 items-center border-r border-zinc-200/80 px-3">
				<span class="truncate">終了</span>
				<button
					type="button"
					class="absolute top-1/2 right-0 z-10 h-12 w-12 -translate-y-1/2 cursor-col-resize bg-transparent focus-visible:ring-2 focus-visible:ring-teal-700/70 focus-visible:outline-none"
					aria-label="Resize end column"
					onpointerdown={(event) => startResize(event, 3)}
				></button>
			</div>
			<div class="relative flex min-w-0 items-center px-3">
				<span class="truncate">進捗</span>
				<button
					type="button"
					class="absolute top-1/2 right-0 z-10 h-12 w-12 -translate-y-1/2 cursor-col-resize bg-transparent focus-visible:ring-2 focus-visible:ring-teal-700/70 focus-visible:outline-none"
					aria-label="Resize progress column"
					onpointerdown={(event) => startResize(event, 4)}
				></button>
			</div>
		</div>
	</div>

	{#if tasks.length === 0}
		<div class="px-4 py-8 text-sm text-zinc-500">
			{#if isFiltered && totalTasks > 0}
				一致するタスクがありません。
			{:else}
				タスクがありません。
			{/if}
		</div>
	{:else}
		{#each tasks as task (task.id)}
			{@const isDependencyViolation = hasDependencyViolation(task)}
			{@const isOverdue = isTaskOverdue(task)}
			{@const assigneeNames = getAssigneeNames(task)}
			{@const assigneeDisplay = getVisibleAssignees(assigneeNames, columnWidths[1])}
			<button
				type="button"
				class={`group grid h-13 w-full min-w-0 items-center border-b border-zinc-200/70 text-left text-sm text-zinc-900 transition-colors ${
					task.id === selectedTaskId ? 'bg-teal-50/70' : 'bg-white hover:bg-zinc-50'
				} ${dragTaskId === task.id ? 'cursor-grabbing opacity-60' : 'cursor-pointer'} ${
					dragOverTaskId === task.id ? 'bg-teal-50 ring-1 ring-teal-600/40' : ''
				}`}
				draggable={true}
				style={`grid-template-columns: ${gridTemplate};`}
				onclick={() => {
					onSelect(task.id);
					onEdit(task);
				}}
				ondblclick={() => onEdit(task)}
				ondragstart={(event) => startTaskDrag(event, task.id)}
				ondragover={(event) => handleTaskDragOver(event, task.id)}
				ondragleave={() => {
					if (dragOverTaskId === task.id) {
						dragOverTaskId = null;
					}
				}}
				ondrop={(event) => handleTaskDrop(event, task.id)}
				ondragend={endTaskDrag}
			>
				<div class="flex min-w-0 items-center gap-2 border-r border-zinc-100 px-3">
					<span class="truncate font-medium text-zinc-900" title={task.title}>{task.title}</span>
					{#if isOverdue}
						<span
							class="shrink-0 rounded bg-amber-100 px-1.5 py-0.5 text-xs font-semibold text-amber-900"
						>
							遅延
						</span>
					{/if}
					{#if isDependencyViolation}
						<span
							class="shrink-0 rounded bg-rose-100 px-1.5 py-0.5 text-xs font-semibold text-rose-800"
						>
							依存違反
						</span>
					{/if}
				</div>

				<div
					class="flex min-w-0 items-center gap-1.5 border-r border-zinc-100 px-3"
					title={assigneeNames.join(', ') || '未割り当て'}
				>
					{#if assigneeNames.length === 0}
						<span class="truncate text-sm text-zinc-400">未割り当て</span>
					{:else}
						<span class="truncate text-sm text-zinc-800">{assigneeDisplay.text}</span>
						{#if assigneeDisplay.hiddenCount > 0}
							<span
								class="shrink-0 rounded bg-zinc-100 px-1.5 py-0.5 text-xs font-medium text-zinc-700 tabular-nums"
							>
								+{assigneeDisplay.hiddenCount}
							</span>
						{/if}
					{/if}
				</div>

				<span class="truncate border-r border-zinc-100 px-3 text-[13px] text-zinc-700 tabular-nums">
					{getDisplayStart(task)}
				</span>

				<span class="truncate border-r border-zinc-100 px-3 text-[13px] text-zinc-700 tabular-nums">
					{getDisplayEnd(task)}
				</span>

				<div class="flex min-w-0 items-center gap-2 px-3">
					<div class="h-2 flex-1 overflow-hidden rounded-full bg-zinc-200/80">
						<div
							class={`h-full rounded-full ${
								task.progress >= 100 ? 'bg-emerald-600' : isOverdue ? 'bg-amber-500' : 'bg-teal-700'
							}`}
							style={`width: ${Math.min(100, Math.max(0, task.progress))}%;`}
						></div>
					</div>
					<span class="w-10 shrink-0 text-right text-[13px] font-medium text-zinc-700 tabular-nums">
						{task.progress}%
					</span>
				</div>
			</button>
		{/each}
	{/if}

	{#if onQuickCreate && hasProject}
		<div class="flex h-12 items-center gap-2 border-b border-zinc-200/70 px-3">
			<i class="bi bi-plus-lg text-xs text-zinc-400" aria-hidden="true"></i>
			<input
				type="text"
				name="quickCreateTaskTitle"
				class="min-w-0 flex-1 bg-transparent text-sm text-zinc-900 outline-none placeholder:text-zinc-400"
				placeholder="タスクを追加して Enter..."
				aria-label="タスクを素早く追加"
				value={quickTitle}
				disabled={isQuickCreating}
				oninput={(event) => (quickTitle = (event.currentTarget as HTMLInputElement).value)}
				onkeydown={(event) => {
					if (event.key === 'Enter') {
						event.preventDefault();
						void submitQuickCreate();
					}
				}}
			/>
			{#if quickTitle.trim().length > 0}
				<button
					type="button"
					class="rounded-md bg-zinc-900 px-2.5 py-1 text-xs font-medium text-white transition hover:bg-zinc-800 disabled:opacity-45"
					disabled={isQuickCreating}
					onclick={() => void submitQuickCreate()}
				>
					追加
				</button>
			{/if}
		</div>
	{/if}
</section>
