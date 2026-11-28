import type { Task, UpdateTaskInput } from '$lib/data/tasks/repo';

export type UndoTaskChange = {
	previousTask: Task;
	appliedVersion: number;
};

export type UndoTaskUpdate = {
	changes: UndoTaskChange[];
};

export function cloneTaskForUndo(task: Task): Task {
	return {
		...task,
		assigneeIds: [...task.assigneeIds],
		predecessorTaskIds: [...task.predecessorTaskIds]
	};
}

export function buildTaskRestoreInput(task: Task, version: number): UpdateTaskInput {
	return {
		title: task.title,
		note: task.note,
		startDate: task.startDate,
		endDate: task.endDate,
		progress: task.progress,
		assigneeIds: [...task.assigneeIds],
		predecessorTaskIds: [...task.predecessorTaskIds],
		version
	};
}

/**
 * 期間変更と自動シフトされた後続タスクの変更差分をまとめ、
 * Undo時に先行タスクを先に・後続タスクを後に戻せる順序で記録する。
 */
export function createUndoTaskUpdate(
	previousTasks: readonly Task[],
	nextTasks: readonly Task[],
	targetTaskId: string,
	fallbackUpdatedTask?: Task
): UndoTaskUpdate | null {
	const previousById = new Map(previousTasks.map((task) => [task.id, task]));
	const nextById = new Map(nextTasks.map((task) => [task.id, task]));
	const changedPrevious: Task[] = [];

	for (const prev of previousTasks) {
		const next =
			nextById.get(prev.id) ?? (prev.id === targetTaskId ? fallbackUpdatedTask : undefined);
		if (!next) {
			continue;
		}
		if (prev.startDate !== next.startDate || prev.endDate !== next.endDate) {
			changedPrevious.push(prev);
		}
	}

	if (changedPrevious.length === 0) {
		return null;
	}

	const topoOrder = sortTasksTopologically(changedPrevious);
	const changes: UndoTaskChange[] = [];
	for (const task of topoOrder) {
		const prev = previousById.get(task.id);
		const next =
			nextById.get(task.id) ?? (task.id === targetTaskId ? fallbackUpdatedTask : undefined);
		if (!prev || !next) {
			continue;
		}
		changes.push({
			previousTask: cloneTaskForUndo(prev),
			appliedVersion: next.version
		});
	}

	return changes.length > 0 ? { changes } : null;
}

function sortTasksTopologically(tasks: readonly Task[]): Task[] {
	const byId = new Map(tasks.map((task) => [task.id, task]));
	const inDegree = new Map<string, number>();
	const successors = new Map<string, string[]>();

	for (const task of tasks) {
		inDegree.set(task.id, 0);
		successors.set(task.id, []);
	}

	for (const task of tasks) {
		let count = 0;
		for (const predId of task.predecessorTaskIds) {
			if (byId.has(predId)) {
				successors.get(predId)!.push(task.id);
				count += 1;
			}
		}
		inDegree.set(task.id, count);
	}

	const queue: string[] = [];
	for (const [id, degree] of inDegree.entries()) {
		if (degree === 0) {
			queue.push(id);
		}
	}

	const sorted: Task[] = [];
	while (queue.length > 0) {
		const id = queue.shift()!;
		sorted.push(byId.get(id)!);
		for (const succId of successors.get(id) ?? []) {
			const nextDegree = (inDegree.get(succId) ?? 0) - 1;
			inDegree.set(succId, nextDegree);
			if (nextDegree === 0) {
				queue.push(succId);
			}
		}
	}

	for (const task of tasks) {
		if (!sorted.includes(task)) {
			sorted.push(task);
		}
	}

	return sorted;
}
