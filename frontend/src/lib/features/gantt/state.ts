import type { CreateTaskInput, Task, User } from '$lib/data/tasks/repo';
import { UNASSIGNED_ASSIGNEE, type TaskFilters } from './filterStorage';
import { addDays, diffDays, toIsoDate } from './date';
import type { TaskDateRange } from './types';

export type TaskFormInput = {
	title: string;
	note: string;
	startDate: string;
	endDate: string;
	progress: number;
	assigneeIds: string[];
	predecessorTaskIds: string[];
};

export function orderTasksForDisplay(tasks: Task[]): Task[] {
	return [...tasks].sort(
		(a, b) => a.sortOrder - b.sortOrder || a.startDate.localeCompare(b.startDate)
	);
}

export function hasActiveTaskFilters(filters: TaskFilters): boolean {
	return (
		filters.query.trim().length > 0 ||
		filters.assignee.trim().length > 0 ||
		filters.status !== 'all' ||
		filters.rangeStart.trim().length > 0 ||
		filters.rangeEnd.trim().length > 0
	);
}

export function filterTasksByFilters(tasks: Task[], filters: TaskFilters): Task[] {
	const tokens = filters.query
		.trim()
		.toLowerCase()
		.split(/\s+/)
		.filter((token) => token.length > 0);
	const assignee = filters.assignee.trim();

	let rangeStart = filters.rangeStart.trim();
	let rangeEnd = filters.rangeEnd.trim();
	if (rangeStart && rangeEnd && rangeStart > rangeEnd) {
		[rangeStart, rangeEnd] = [rangeEnd, rangeStart];
	}

	return tasks.filter((task) => {
		if (tokens.length > 0) {
			const title = task.title.toLowerCase();
			for (const token of tokens) {
				if (!title.includes(token)) {
					return false;
				}
			}
		}

		if (filters.status === 'complete') {
			if (task.progress < 100) {
				return false;
			}
		} else if (filters.status === 'incomplete') {
			if (task.progress >= 100) {
				return false;
			}
		}

		if (assignee.length > 0) {
			if (assignee === UNASSIGNED_ASSIGNEE) {
				if (task.assigneeIds.length > 0) {
					return false;
				}
			} else if (!task.assigneeIds.includes(assignee)) {
				return false;
			}
		}

		if (rangeStart.length > 0 && task.endDate < rangeStart) {
			return false;
		}
		if (rangeEnd.length > 0 && task.startDate > rangeEnd) {
			return false;
		}

		return true;
	});
}

export function ensureSelectedTaskId(tasks: Task[], selectedTaskId: string | null): string | null {
	if (tasks.length === 0) {
		return null;
	}
	if (!selectedTaskId || !tasks.some((task) => task.id === selectedTaskId)) {
		return tasks[0].id;
	}
	return selectedTaskId;
}

export function indexTasksById(tasks: Task[]): ReadonlyMap<string, Task> {
	const index = new Map<string, Task>();
	for (const task of tasks) {
		index.set(task.id, task);
	}
	return index;
}

export function buildAssigneeNamesByTaskId(
	tasks: readonly Task[],
	users: readonly User[]
): Record<string, string[]> {
	const assigneeNameById: Record<string, string> = {};
	for (const user of users) {
		assigneeNameById[user.id] = user.name;
	}

	const namesByTaskId: Record<string, string[]> = {};
	for (const task of tasks) {
		namesByTaskId[task.id] = task.assigneeIds.map(
			(assigneeId) => assigneeNameById[assigneeId] ?? assigneeId
		);
	}
	return namesByTaskId;
}

export function resolveTaskAssigneeNames(
	namesByTaskId: Readonly<Record<string, string[]>>,
	taskId: string
): string[] {
	return namesByTaskId[taskId] ?? [];
}

export function resolveTaskAssigneeSummary(
	namesByTaskId: Readonly<Record<string, string[]>>,
	taskId: string
): string {
	const names = resolveTaskAssigneeNames(namesByTaskId, taskId);
	return names.length > 0 ? names.join(', ') : '未割り当て';
}

type TaskLookup =
	| Readonly<Record<string, Task | undefined>>
	| ReadonlyMap<string, Task | undefined>;

function isTaskLookupMap(taskById: TaskLookup): taskById is ReadonlyMap<string, Task | undefined> {
	return taskById instanceof Map;
}

function lookupTask(taskById: TaskLookup | undefined, taskId: string): Task | undefined {
	if (!taskById) {
		return undefined;
	}
	return isTaskLookupMap(taskById) ? taskById.get(taskId) : taskById[taskId];
}

export function trimTaskDatePreviews(
	taskDatePreviews: Record<string, TaskDateRange>,
	visibleTasks: Task[]
): Record<string, TaskDateRange> {
	const visibleTaskIds = new Set(visibleTasks.map((task) => task.id));
	const previewTaskIds = Object.keys(taskDatePreviews);
	if (!previewTaskIds.some((taskId) => !visibleTaskIds.has(taskId))) {
		return taskDatePreviews;
	}

	const nextPreviews: Record<string, TaskDateRange> = {};
	for (const taskId of previewTaskIds) {
		if (visibleTaskIds.has(taskId)) {
			nextPreviews[taskId] = taskDatePreviews[taskId];
		}
	}
	return nextPreviews;
}

export function withTaskDatePreview(
	taskDatePreviews: Record<string, TaskDateRange>,
	taskId: string,
	startDate: string,
	endDate: string
): Record<string, TaskDateRange> {
	return {
		...taskDatePreviews,
		[taskId]: {
			startDate,
			endDate
		}
	};
}

export function withoutTaskDatePreview(
	taskDatePreviews: Record<string, TaskDateRange>,
	taskId: string
): Record<string, TaskDateRange> {
	if (!(taskId in taskDatePreviews)) {
		return taskDatePreviews;
	}
	const nextPreviews = { ...taskDatePreviews };
	delete nextPreviews[taskId];
	return nextPreviews;
}

export function resolveTaskDisplayStart(
	taskDatePreviews: Readonly<Record<string, TaskDateRange>>,
	task: Task
): string {
	return taskDatePreviews[task.id]?.startDate ?? task.startDate;
}

export function resolveTaskDisplayEnd(
	taskDatePreviews: Readonly<Record<string, TaskDateRange>>,
	task: Task
): string {
	return taskDatePreviews[task.id]?.endDate ?? task.endDate;
}

export function reorderTaskIds(
	orderedTasks: Task[],
	sourceTaskId: string,
	targetTaskId: string
): string[] | null {
	if (sourceTaskId === targetTaskId) {
		return [];
	}

	const nextOrdered = [...orderedTasks];
	const fromIndex = nextOrdered.findIndex((task) => task.id === sourceTaskId);
	const toIndex = nextOrdered.findIndex((task) => task.id === targetTaskId);

	if (fromIndex < 0 || toIndex < 0) {
		return null;
	}

	const [moved] = nextOrdered.splice(fromIndex, 1);
	nextOrdered.splice(toIndex, 0, moved);
	return nextOrdered.map((task) => task.id);
}

export function validateTaskForm(form: TaskFormInput, taskById?: TaskLookup): string | null {
	if (form.title.trim().length === 0) {
		return 'タイトルは必須です。';
	}
	if (form.startDate > form.endDate) {
		return '開始日は終了日以前にしてください。';
	}
	if (!Number.isFinite(form.progress) || form.progress < 0 || form.progress > 100) {
		return '進捗は0から100の範囲で入力してください。';
	}
	if (taskById) {
		for (const predecessorId of form.predecessorTaskIds) {
			const predecessor = lookupTask(taskById, predecessorId);
			if (predecessor && form.startDate <= predecessor.endDate) {
				return '開始日は先行タスクの終了日の翌日以降にしてください。';
			}
		}
	}
	return null;
}

export function toCreateTaskInput(form: TaskFormInput): CreateTaskInput {
	return {
		title: form.title.trim(),
		note: form.note,
		startDate: form.startDate,
		endDate: form.endDate,
		progress: form.progress,
		assigneeIds: [...form.assigneeIds],
		predecessorTaskIds: [...new Set(form.predecessorTaskIds)]
	};
}

export function createTaskFormForCreate(
	baseForm: Readonly<TaskFormInput>,
	now: Date = new Date()
): TaskFormInput {
	const startDate = toIsoDate(now);
	return {
		...baseForm,
		assigneeIds: [...baseForm.assigneeIds],
		predecessorTaskIds: [...baseForm.predecessorTaskIds],
		startDate,
		endDate: addDays(startDate, 2)
	};
}

export function createTaskFormForEdit(task: Task): TaskFormInput {
	return {
		title: task.title,
		note: task.note,
		startDate: task.startDate,
		endDate: task.endDate,
		progress: task.progress,
		assigneeIds: [...task.assigneeIds],
		predecessorTaskIds: [...task.predecessorTaskIds]
	};
}

export function toggleAssignee(assigneeIds: string[], userId: string): string[] {
	if (assigneeIds.includes(userId)) {
		return assigneeIds.filter((id) => id !== userId);
	}
	return [...assigneeIds, userId];
}

export function togglePredecessor(predecessorTaskIds: readonly string[], taskId: string): string[] {
	if (predecessorTaskIds.includes(taskId)) {
		return predecessorTaskIds.filter((id) => id !== taskId);
	}
	return [...predecessorTaskIds, taskId];
}

export function collectUnavailablePredecessorIds(
	tasks: readonly Task[],
	currentTaskId: string | null
): Set<string> {
	const unavailable = new Set<string>();
	if (!currentTaskId) {
		return unavailable;
	}

	const successorsById = new Map<string, string[]>();
	for (const task of tasks) {
		for (const predId of task.predecessorTaskIds) {
			const list = successorsById.get(predId) ?? [];
			list.push(task.id);
			successorsById.set(predId, list);
		}
	}

	const queue = [currentTaskId];
	while (queue.length > 0) {
		const id = queue.shift()!;
		if (unavailable.has(id)) {
			continue;
		}
		unavailable.add(id);
		for (const successorId of successorsById.get(id) ?? []) {
			queue.push(successorId);
		}
	}

	return unavailable;
}

export function applyPredecessorDateFloor(
	form: Pick<TaskFormInput, 'startDate' | 'endDate' | 'predecessorTaskIds'>,
	taskById: TaskLookup
): { startDate: string; endDate: string } {
	let maxPredEnd = '';
	for (const predId of form.predecessorTaskIds) {
		const pred = lookupTask(taskById, predId);
		if (pred && pred.endDate > maxPredEnd) {
			maxPredEnd = pred.endDate;
		}
	}

	if (!maxPredEnd) {
		return { startDate: form.startDate, endDate: form.endDate };
	}

	const requiredStart = addDays(maxPredEnd, 1);
	if (form.startDate >= requiredStart) {
		return { startDate: form.startDate, endDate: form.endDate };
	}

	const duration =
		form.startDate && form.endDate && form.endDate >= form.startDate
			? Math.max(0, diffDays(form.startDate, form.endDate))
			: 2;

	return {
		startDate: requiredStart,
		endDate: addDays(requiredStart, duration)
	};
}

export function isTaskOverdue(task: Task, todayIso: string = toIsoDate(new Date())): boolean {
	return task.progress < 100 && task.endDate < todayIso;
}

export function hasDependencyViolation(task: Task, taskById: TaskLookup): boolean {
	for (const predId of task.predecessorTaskIds) {
		const predecessor = lookupTask(taskById, predId);
		if (!predecessor || task.startDate <= predecessor.endDate) {
			return true;
		}
	}
	return false;
}
