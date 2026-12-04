<script lang="ts">
	import {
		addDays,
		diffDays,
		formatDay,
		fromIsoDate,
		isWeekend,
		toIsoDate
	} from '$lib/features/gantt/date';
	import { buildDependencyPath } from '$lib/features/gantt/dependencyLink';
	import type { ZoomLevel } from '$lib/features/gantt/types';
	import type { Task } from '$lib/data/tasks/repo';

	type DragMode = 'move' | 'resize-start' | 'resize-end';
	type TimelineCell = {
		date: string;
		weekend: boolean;
		dayOfMonthLabel: string;
		dayLabel: string;
	};
	type MonthSegment = {
		key: string;
		label: string;
		left: number;
		width: number;
		showLabel: boolean;
	};
	type WeekSegment = {
		key: string;
		startDate: string;
		label: string;
		shortLabel: string;
		left: number;
		width: number;
		showLabel: boolean;
		containsToday: boolean;
	};
	type DragState = {
		pointerId: number;
		taskId: string;
		mode: DragMode;
		startX: number;
		originStart: string;
		originEnd: string;
		previewStart: string;
		previewEnd: string;
	};
	type DependencyLink = {
		id: string;
		path: string;
		arrowPoints: string;
		isViolation: boolean;
	};
	type WeekendBand = {
		key: string;
		left: number;
		width: number;
	};
	type TaskGeometry = {
		startDate: string;
		endDate: string;
		left: number;
		width: number;
		right: number;
		assigneeSummary: string;
		overdue: boolean;
		dependencyViolation: boolean;
	};

	const TIMELINE_PADDING_DAYS = 3;
	const TASK_ROW_HEIGHT = 52;
	const TASK_BAR_CENTER_Y = 26;
	const LINK_BEND_OFFSET = 14;
	const MONTH_LABEL_MIN_WIDTH = 56;
	const WEEK_LABEL_MIN_WIDTH = 34;
	const EXTERNAL_LABEL_THRESHOLD = 72;

	type Props = {
		tasks: Task[];
		selectedTaskId: string | null;
		zoom: ZoomLevel;
		scrollToTodayRequest: number;
		getAssigneeSummary: (task: Task) => string;
		isTaskOverdue: (task: Task) => boolean;
		hasDependencyViolation: (task: Task) => boolean;
		onSelect: (taskId: string) => void;
		onEdit: (task: Task) => void;
		onPreviewChange: (taskId: string, startDate: string, endDate: string) => void;
		onPreviewClear: (taskId: string) => void;
		onCommitDates: (taskId: string, startDate: string, endDate: string) => Promise<void>;
	};

	let {
		tasks,
		selectedTaskId,
		zoom,
		scrollToTodayRequest,
		getAssigneeSummary,
		isTaskOverdue,
		hasDependencyViolation,
		onSelect,
		onEdit,
		onPreviewChange,
		onPreviewClear,
		onCommitDates
	}: Props = $props();

	let timelineScrollEl = $state<HTMLDivElement | null>(null);
	let todayLineEl = $state<HTMLDivElement | null>(null);
	let viewportWidth = $state(0);
	let isPanning = $state(false);
	let panPointerId = $state<number | null>(null);
	let panStartX = 0;
	let panStartScrollLeft = 0;
	let dragState = $state<DragState | null>(null);
	let lastHandledScrollToTodayRequest = $state(0);

	const dayWidth = $derived.by(() => {
		if (zoom === 'day') {
			return 30;
		}
		if (zoom === 'week') {
			return 10;
		}
		return 6;
	});

	const timelineStart = $derived.by(() => {
		const today = toIsoDate(new Date());
		if (tasks.length === 0) {
			return addDays(today, -TIMELINE_PADDING_DAYS);
		}
		const minStart = tasks.reduce(
			(min: string, task: Task) => (task.startDate < min ? task.startDate : min),
			today
		);
		return addDays(minStart, -TIMELINE_PADDING_DAYS);
	});

	const timelineEnd = $derived.by(() => {
		const today = toIsoDate(new Date());
		if (tasks.length === 0) {
			return addDays(today, TIMELINE_PADDING_DAYS);
		}
		const maxEnd = tasks.reduce(
			(max: string, task: Task) => (task.endDate > max ? task.endDate : max),
			today
		);
		return addDays(maxEnd, TIMELINE_PADDING_DAYS);
	});

	const totalDays = $derived.by(() => {
		const naturalDays = Math.max(1, diffDays(timelineStart, timelineEnd) + 1);
		const minDaysForViewport = viewportWidth > 0 ? Math.floor(viewportWidth / dayWidth) : 0;
		return Math.max(naturalDays, minDaysForViewport);
	});

	const timelineWidth = $derived(totalDays * dayWidth);
	const timelineCursor = $derived(isPanning ? 'cursor-grabbing' : 'cursor-grab');
	const todayDate = $derived(toIsoDate(new Date()));

	const timelineCells = $derived.by(() => {
		const cells: TimelineCell[] = [];
		for (let offset = 0; offset < totalDays; offset += 1) {
			const date = addDays(timelineStart, offset);
			const parsedDate = fromIsoDate(date);

			cells.push({
				date,
				weekend: isWeekend(parsedDate),
				dayOfMonthLabel: String(parsedDate.getUTCDate()),
				dayLabel: formatDay(parsedDate)
			});
		}
		return cells;
	});

	const monthSegments = $derived.by(() => {
		const segments: MonthSegment[] = [];
		if (timelineCells.length === 0) {
			return segments;
		}

		let startIndex = 0;
		let activeDate = fromIsoDate(timelineCells[0].date);
		let activeYear = activeDate.getUTCFullYear();
		let activeMonth = activeDate.getUTCMonth() + 1;

		for (let index = 1; index <= timelineCells.length; index += 1) {
			const isBoundary = index === timelineCells.length;
			if (!isBoundary) {
				const nextDate = fromIsoDate(timelineCells[index].date);
				const nextYear = nextDate.getUTCFullYear();
				const nextMonth = nextDate.getUTCMonth() + 1;
				if (nextYear === activeYear && nextMonth === activeMonth) {
					continue;
				}
			}

			const spanDays = index - startIndex;
			const monthText = String(activeMonth).padStart(2, '0');
			const width = spanDays * dayWidth;
			segments.push({
				key: `${activeYear}-${monthText}-${startIndex}`,
				label: `${activeYear}-${monthText}`,
				left: startIndex * dayWidth,
				width,
				showLabel: width >= MONTH_LABEL_MIN_WIDTH
			});

			startIndex = index;
			if (!isBoundary) {
				activeDate = fromIsoDate(timelineCells[index].date);
				activeYear = activeDate.getUTCFullYear();
				activeMonth = activeDate.getUTCMonth() + 1;
			}
		}
		return segments;
	});

	const weekSegments = $derived.by(() => {
		const segments: WeekSegment[] = [];
		if (timelineCells.length === 0) {
			return segments;
		}

		let startIndex = 0;
		let containsToday = timelineCells[0].date === todayDate;

		for (let index = 1; index <= timelineCells.length; index += 1) {
			const isBoundary = index === timelineCells.length;
			const isMonday = !isBoundary && fromIsoDate(timelineCells[index].date).getUTCDay() === 1;

			if (!isBoundary && !isMonday) {
				if (timelineCells[index].date === todayDate) {
					containsToday = true;
				}
				continue;
			}

			const spanDays = index - startIndex;
			const startCell = timelineCells[startIndex];
			const width = spanDays * dayWidth;
			segments.push({
				key: `${startCell.date}-${startIndex}`,
				startDate: startCell.date,
				label: startCell.dayLabel,
				shortLabel: startCell.dayOfMonthLabel,
				left: startIndex * dayWidth,
				width,
				showLabel: width >= WEEK_LABEL_MIN_WIDTH,
				containsToday
			});

			startIndex = index;
			containsToday = !isBoundary && timelineCells[index].date === todayDate;
		}

		return segments;
	});

	const todayOffset = $derived(diffDays(timelineStart, todayDate) * dayWidth);
	const showTodayLine = $derived(todayOffset >= 0 && todayOffset <= timelineWidth);

	function scrollToToday(): void {
		if (!todayLineEl || !showTodayLine) {
			return;
		}
		todayLineEl.scrollIntoView({
			block: 'nearest',
			inline: 'center'
		});
	}

	$effect(() => {
		if (scrollToTodayRequest === 0 || scrollToTodayRequest === lastHandledScrollToTodayRequest) {
			return;
		}
		lastHandledScrollToTodayRequest = scrollToTodayRequest;
		scrollToToday();
	});

	function getDisplayStart(task: Task): string {
		if (dragState && dragState.taskId === task.id) {
			return dragState.previewStart;
		}
		return task.startDate;
	}

	function getDisplayEnd(task: Task): string {
		if (dragState && dragState.taskId === task.id) {
			return dragState.previewEnd;
		}
		return task.endDate;
	}

	const rowsHeight = $derived(tasks.length * TASK_ROW_HEIGHT);

	const weekendBands = $derived.by(() => {
		if (zoom === 'month') {
			return [];
		}
		const bands: WeekendBand[] = [];
		let activeStartIndex = -1;

		for (let index = 0; index < timelineCells.length; index += 1) {
			const isWeekendCell = timelineCells[index].weekend;
			if (isWeekendCell) {
				if (activeStartIndex < 0) {
					activeStartIndex = index;
				}
				continue;
			}
			if (activeStartIndex < 0) {
				continue;
			}
			bands.push({
				key: `${timelineCells[activeStartIndex].date}-${timelineCells[index - 1].date}`,
				left: activeStartIndex * dayWidth,
				width: (index - activeStartIndex) * dayWidth
			});
			activeStartIndex = -1;
		}

		if (activeStartIndex >= 0 && timelineCells.length > 0) {
			bands.push({
				key: `${timelineCells[activeStartIndex].date}-${timelineCells[timelineCells.length - 1].date}`,
				left: activeStartIndex * dayWidth,
				width: (timelineCells.length - activeStartIndex) * dayWidth
			});
		}

		return bands;
	});

	const dayGridStyle = $derived.by(() => {
		const borderOffset = Math.max(dayWidth - 1, 0);
		return `background-image: repeating-linear-gradient(to right, transparent 0, transparent ${borderOffset}px, rgb(228 228 231 / 0.85) ${borderOffset}px, rgb(228 228 231 / 0.85) ${dayWidth}px);`;
	});

	const taskGeometryById = $derived.by(() => {
		const geometryById: Record<string, TaskGeometry> = {};
		for (const task of tasks) {
			const startDate = getDisplayStart(task);
			const endDate = getDisplayEnd(task);
			const left = diffDays(timelineStart, startDate) * dayWidth;
			const width = Math.max(10, (diffDays(startDate, endDate) + 1) * dayWidth);
			geometryById[task.id] = {
				startDate,
				endDate,
				left,
				width,
				right: left + width,
				assigneeSummary: getAssigneeSummary(task),
				overdue: isTaskOverdue(task),
				dependencyViolation: hasDependencyViolation(task)
			};
		}
		return geometryById;
	});

	const outgoingDependencyByTaskId = $derived.by(() => {
		const visibleTaskIdMap: Record<string, boolean> = {};
		for (const task of tasks) {
			visibleTaskIdMap[task.id] = true;
		}
		const outgoing: Record<string, boolean> = {};
		for (const task of tasks) {
			for (const predecessorId of task.predecessorTaskIds) {
				if (visibleTaskIdMap[predecessorId]) {
					outgoing[predecessorId] = true;
				}
			}
		}
		return outgoing;
	});

	const dependencyLinks = $derived.by(() => {
		const links: DependencyLink[] = [];
		const taskById: Record<string, Task> = {};
		const taskIndexById: Record<string, number> = {};

		for (const [index, task] of tasks.entries()) {
			taskById[task.id] = task;
			taskIndexById[task.id] = index;
		}

		for (const [toIndex, task] of tasks.entries()) {
			if (task.predecessorTaskIds.length === 0) {
				continue;
			}
			for (const predecessorTaskId of task.predecessorTaskIds) {
				const predecessor = taskById[predecessorTaskId];
				if (!predecessor) {
					continue;
				}
				const fromIndex = taskIndexById[predecessor.id];
				if (fromIndex === undefined) {
					continue;
				}
				const predecessorGeometry = taskGeometryById[predecessor.id];
				const taskGeometry = taskGeometryById[task.id];
				if (!predecessorGeometry || !taskGeometry) {
					continue;
				}

				const fromX = predecessorGeometry.right;
				const toX = taskGeometry.left;
				const fromY = fromIndex * TASK_ROW_HEIGHT + TASK_BAR_CENTER_Y;
				const toY = toIndex * TASK_ROW_HEIGHT + TASK_BAR_CENTER_Y;

				links.push({
					id: `${predecessor.id}->${task.id}`,
					path: buildDependencyPath({
						fromX,
						toX,
						fromY,
						toY,
						rowHeight: TASK_ROW_HEIGHT,
						bendOffset: LINK_BEND_OFFSET
					}),
					arrowPoints: `${toX},${toY} ${toX - 6},${toY - 4} ${toX - 6},${toY + 4}`,
					isViolation: taskGeometry.startDate <= predecessorGeometry.endDate
				});
			}
		}

		return links;
	});

	function getTaskBarClass(task: Task, violation: boolean, overdue: boolean): string {
		const isSelected = task.id === selectedTaskId;
		if (violation) {
			const base = isSelected
				? 'border-rose-600 bg-rose-100 text-rose-950 ring-1 ring-rose-500/30'
				: 'border-rose-400 bg-rose-50 text-rose-950 hover:border-rose-500';
			return overdue ? `${base} ring-1 ring-amber-400/80` : base;
		}

		if (overdue) {
			return isSelected
				? 'border-amber-600 bg-amber-100 text-amber-950 ring-1 ring-amber-500/30'
				: 'border-amber-400 bg-amber-50 text-amber-950 hover:border-amber-500';
		}

		if (task.progress >= 100) {
			return isSelected
				? 'border-emerald-700 bg-emerald-100 text-emerald-950 ring-1 ring-emerald-600/25'
				: 'border-emerald-500/70 bg-emerald-50 text-emerald-950 hover:border-emerald-600';
		}

		return isSelected
			? 'border-teal-700 bg-teal-100 text-teal-950 ring-1 ring-teal-700/25'
			: 'border-teal-600/50 bg-teal-50 text-teal-950 hover:border-teal-700/75';
	}

	function getTaskProgressClass(task: Task, violation: boolean, overdue: boolean): string {
		if (violation) {
			return 'bg-rose-500/25';
		}
		if (overdue) {
			return 'bg-amber-500/25';
		}
		if (task.progress >= 100) {
			return 'bg-emerald-600/20';
		}
		return 'bg-teal-600/22';
	}

	function getTaskTitle(
		task: Task,
		assigneeSummary: string,
		violation: boolean,
		overdue: boolean
	): string {
		return `${task.title} / 担当: ${assigneeSummary}${overdue ? ' / 遅延中' : ''}${
			violation ? ' / 依存違反あり' : ''
		}`;
	}

	function startTimelinePan(event: PointerEvent): void {
		if (event.button !== 0 || !timelineScrollEl || dragState) {
			return;
		}
		const target = event.target as HTMLElement | null;
		if (target?.closest('[data-no-pan="true"]')) {
			return;
		}
		event.preventDefault();
		isPanning = true;
		panPointerId = event.pointerId;
		panStartX = event.clientX;
		panStartScrollLeft = timelineScrollEl.scrollLeft;
	}

	function beginTaskDrag(event: PointerEvent, task: Task, mode: DragMode): void {
		if (event.button !== 0) {
			return;
		}
		event.preventDefault();
		event.stopPropagation();
		onSelect(task.id);
		dragState = {
			pointerId: event.pointerId,
			taskId: task.id,
			mode,
			startX: event.clientX,
			originStart: task.startDate,
			originEnd: task.endDate,
			previewStart: task.startDate,
			previewEnd: task.endDate
		};
		onPreviewChange(task.id, task.startDate, task.endDate);
	}

	function handleGlobalPointerMove(event: PointerEvent): void {
		if (dragState && event.pointerId === dragState.pointerId) {
			const offsetDays = Math.round((event.clientX - dragState.startX) / dayWidth);
			let nextStart = dragState.originStart;
			let nextEnd = dragState.originEnd;

			if (dragState.mode === 'move') {
				nextStart = addDays(dragState.originStart, offsetDays);
				nextEnd = addDays(dragState.originEnd, offsetDays);
			}
			if (dragState.mode === 'resize-start') {
				const candidate = addDays(dragState.originStart, offsetDays);
				nextStart = candidate > dragState.originEnd ? dragState.originEnd : candidate;
			}
			if (dragState.mode === 'resize-end') {
				const candidate = addDays(dragState.originEnd, offsetDays);
				nextEnd = candidate < dragState.originStart ? dragState.originStart : candidate;
			}

			if (nextStart === dragState.previewStart && nextEnd === dragState.previewEnd) {
				return;
			}

			const taskId = dragState.taskId;
			dragState = {
				...dragState,
				previewStart: nextStart,
				previewEnd: nextEnd
			};
			onPreviewChange(taskId, nextStart, nextEnd);
			return;
		}

		if (isPanning && panPointerId === event.pointerId && timelineScrollEl) {
			const deltaX = event.clientX - panStartX;
			timelineScrollEl.scrollLeft = panStartScrollLeft - deltaX;
		}
	}

	function handleGlobalPointerUp(event: PointerEvent): void {
		if (dragState && event.pointerId === dragState.pointerId) {
			const state = dragState;
			dragState = null;
			onPreviewClear(state.taskId);
			if (state.previewStart !== state.originStart || state.previewEnd !== state.originEnd) {
				void onCommitDates(state.taskId, state.previewStart, state.previewEnd);
			}
		}
		if (isPanning && panPointerId === event.pointerId) {
			isPanning = false;
			panPointerId = null;
		}
	}
</script>

<svelte:window
	onpointermove={handleGlobalPointerMove}
	onpointerup={handleGlobalPointerUp}
	onpointercancel={handleGlobalPointerUp}
/>

<section class="relative min-w-0 bg-white">
	<div
		bind:this={timelineScrollEl}
		bind:clientWidth={viewportWidth}
		class={`h-full overflow-x-auto overflow-y-hidden ${timelineCursor}`}
		data-testid="gantt-timeline-scroll"
		role="presentation"
		onpointerdown={startTimelinePan}
	>
		<div class="relative flex min-h-full min-w-full flex-col" style={`width: ${timelineWidth}px;`}>
			<div class="sticky top-0 z-20 border-b border-zinc-200 bg-[#fafafa]">
				<div
					class="flex h-6 border-b border-zinc-200/80 bg-zinc-100/70"
					data-testid="month-header-band"
				>
					{#each monthSegments as segment (segment.key)}
						<div
							class="flex shrink-0 items-center justify-center overflow-hidden border-r border-zinc-200 px-1.5 text-xs font-semibold text-zinc-700 tabular-nums"
							style={`width: ${segment.width}px;`}
							title={segment.label}
						>
							{#if segment.showLabel}
								<span class="truncate">{segment.label}</span>
							{/if}
						</div>
					{/each}
				</div>

				<div class="flex h-7">
					{#if zoom === 'day'}
						{#each timelineCells as cell (cell.date)}
							<div
								class={`flex shrink-0 items-center justify-center border-r border-zinc-200/75 text-xs font-medium tabular-nums ${
									cell.date === todayDate
										? 'bg-teal-50 font-bold text-teal-800'
										: cell.weekend
											? 'bg-zinc-100/80 text-zinc-500'
											: 'text-zinc-600'
								}`}
								style={`width: ${dayWidth}px;`}
								title={cell.date}
							>
								<span>{cell.dayOfMonthLabel}</span>
							</div>
						{/each}
					{:else}
						{#each weekSegments as segment (segment.key)}
							<div
								class={`flex shrink-0 items-center justify-center overflow-hidden border-r border-zinc-200/80 px-1 text-xs font-medium tabular-nums ${
									segment.containsToday
										? 'bg-teal-50/70 font-semibold text-teal-800'
										: 'text-zinc-600'
								}`}
								style={`width: ${segment.width}px;`}
								title={segment.startDate}
							>
								{#if segment.showLabel}
									<span class="truncate">
										{zoom === 'week' ? segment.label : segment.shortLabel}
									</span>
								{/if}
							</div>
						{/each}
					{/if}
				</div>
			</div>

			<div class="relative min-h-[240px] flex-1">
				<div class="pointer-events-none absolute inset-0 z-0" aria-hidden="true">
					{#each weekendBands as band (band.key)}
						<div
							class={`absolute inset-y-0 ${zoom === 'week' ? 'bg-zinc-100/40' : 'bg-zinc-100/55'}`}
							style={`left: ${band.left}px; width: ${band.width}px;`}
						></div>
					{/each}

					{#if zoom === 'day'}
						<div class="absolute inset-0" style={dayGridStyle}></div>
					{:else if zoom === 'week'}
						{#each weekSegments as segment (segment.key)}
							<div
								class="absolute inset-y-0 border-r border-zinc-200/80"
								style={`left: ${segment.left}px; width: ${segment.width}px;`}
							></div>
						{/each}
					{:else}
						{#each weekSegments as segment (segment.key)}
							<div
								class="absolute inset-y-0 border-r border-zinc-100"
								style={`left: ${segment.left}px; width: ${segment.width}px;`}
							></div>
						{/each}
						{#each monthSegments as segment (segment.key)}
							<div
								class="absolute inset-y-0 border-r border-zinc-200/90"
								style={`left: ${segment.left}px; width: ${segment.width}px;`}
							></div>
						{/each}
					{/if}
				</div>

				<div class="relative z-10">
					{#each tasks as task (task.id)}
						{@const taskGeometry = taskGeometryById[task.id]}
						{@const taskLeft = taskGeometry?.left ?? 0}
						{@const taskWidth = taskGeometry?.width ?? 10}
						{@const taskRight = taskGeometry?.right ?? taskLeft + taskWidth}
						{@const assigneeSummary = taskGeometry?.assigneeSummary ?? getAssigneeSummary(task)}
						{@const hasViolation =
							taskGeometry?.dependencyViolation ?? hasDependencyViolation(task)}
						{@const isOverdue = taskGeometry?.overdue ?? isTaskOverdue(task)}
						{@const useExternalLabel = taskWidth < EXTERNAL_LABEL_THRESHOLD}
						{@const hasOutgoingLink = Boolean(outgoingDependencyByTaskId[task.id])}
						<div
							class={`relative h-13 border-b border-zinc-200/70 ${
								task.id === selectedTaskId ? 'bg-teal-50/45' : ''
							}`}
						>
							<button
								type="button"
								class={`group absolute top-2 z-20 h-9 overflow-hidden rounded-md border text-left transition-colors ${getTaskBarClass(task, hasViolation, isOverdue)}`}
								data-no-pan="true"
								style={`left: ${taskLeft}px; width: ${taskWidth}px;`}
								title={getTaskTitle(task, assigneeSummary, hasViolation, isOverdue)}
								onclick={() => onSelect(task.id)}
								ondblclick={() => onEdit(task)}
								onpointerdown={(event) => beginTaskDrag(event, task, 'move')}
							>
								<span
									class={`absolute inset-y-0 left-0 ${getTaskProgressClass(task, hasViolation, isOverdue)}`}
									style={`width: ${task.progress}%;`}
								></span>
								<span
									class="absolute inset-y-0 left-0 w-2 cursor-col-resize border-r border-zinc-900/10 bg-white/30 opacity-0 transition group-hover:opacity-100"
									role="presentation"
									data-no-pan="true"
									onpointerdown={(event) => beginTaskDrag(event, task, 'resize-start')}
								></span>
								<span
									class="absolute inset-y-0 right-0 w-2 cursor-col-resize border-l border-zinc-900/10 bg-white/30 opacity-0 transition group-hover:opacity-100"
									role="presentation"
									data-no-pan="true"
									onpointerdown={(event) => beginTaskDrag(event, task, 'resize-end')}
								></span>
								{#if useExternalLabel}
									<span class="sr-only">{task.title}</span>
								{:else}
									<span class="relative block truncate px-2.5 text-[13px] font-medium">
										{task.title}
									</span>
								{/if}
							</button>

							{#if useExternalLabel}
								<span
									class="pointer-events-none absolute top-1/2 z-16 -translate-y-1/2 text-[13px] font-medium whitespace-nowrap text-zinc-700"
									style={`left: ${taskRight + (hasOutgoingLink ? 20 : 8)}px;`}
								>
									{task.title}
								</span>
							{/if}
						</div>
					{/each}
				</div>

				{#if dependencyLinks.length > 0}
					<svg
						class="pointer-events-none absolute inset-0 z-15"
						width={timelineWidth}
						height={rowsHeight}
						aria-hidden="true"
					>
						{#each dependencyLinks as link (link.id)}
							<path
								d={link.path}
								fill="none"
								stroke={link.isViolation ? 'rgb(225 29 72 / 0.85)' : 'rgb(113 113 122 / 0.75)'}
								stroke-width="1.5"
								stroke-linejoin="round"
								stroke-linecap="round"
							/>
							<polygon
								points={link.arrowPoints}
								fill={link.isViolation ? 'rgb(225 29 72 / 0.85)' : 'rgb(113 113 122 / 0.75)'}
							/>
						{/each}
					</svg>
				{/if}

				{#if showTodayLine}
					<div
						bind:this={todayLineEl}
						class="pointer-events-none absolute inset-y-0 z-18 w-0.5 bg-teal-700"
						data-testid="gantt-today-line"
						style={`left: ${todayOffset}px;`}
					></div>
				{/if}
			</div>
		</div>
	</div>
</section>
