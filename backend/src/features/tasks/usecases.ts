import {
	addDays,
	diffDays,
	type CreateTaskInput,
	type ImportTaskItem,
	type UpdateTaskInput
} from '@simple-gantt/shared/tasks';
import type { Prisma as PrismaType } from '../../generated/prisma/client';
import { prisma } from '../../platform/prisma';
import {
	bumpTaskVersions,
	countActiveUsersByIds,
	createTaskAssignees,
	createTaskPredecessors,
	createTaskRecord,
	deleteTaskByIdInProject,
	findDependentTaskIds,
	findProjectById,
	findTaskByIdInProject,
	findTaskByIdOrThrow,
	listProjectTaskScheduleNodes,
	listTaskSortOrdersByProjectId,
	listTasksByProjectId,
	nextTaskSortOrder,
	replaceTaskAssignees,
	replaceTaskPredecessors,
	type TaskScheduleNode,
	type TaskWithAssignees,
	updateTaskDates,
	updateTaskForImport,
	updateTaskSortOrder,
	updateTaskWhereVersion,
	type DbClient
} from './repository';

/**
 * task 操作で検出した業務ルール違反を、実行時障害と分離して扱うための例外。
 */
export class TaskModelValidationError extends Error {}
/**
 * task 操作時に親 project の存在を前提化するための例外。
 * project 不在時に「空データ」と誤解されるのを防ぐ。
 */
export class ProjectNotFoundError extends Error {}
/**
 * 同一 task の同時更新で更新ロストが起きるのを防ぐ楽観ロック例外。
 */
export class TaskOptimisticLockError extends Error {}

type MutableScheduleNode = {
	id: string;
	startDate: string;
	endDate: string;
	predecessorIds: string[];
};

type PlannedImportOperation = {
	item: ImportTaskItem;
	existingTask: TaskWithAssignees | null;
	targetId: string;
	resolvedPredecessorIds: string[];
};

export type ImportTasksUseCaseResult = {
	importedCount: number;
	createdCount: number;
	updatedCount: number;
	tasks: TaskWithAssignees[];
};

/**
 * project が存在することを保証したうえで task 一覧を返す。
 * 存在しない project と「task が 0 件」を明確に区別するための入口。
 */
export async function listTasksUseCase(
	workspaceId: string,
	projectId: string
): Promise<TaskWithAssignees[]> {
	await assertProjectExists(workspaceId, projectId);
	return listTasksByProjectId(projectId);
}

/**
 * task 本体・担当者関連・複数先行依存を 1 トランザクションで確定し、
 * Finish-to-Start（先行タスク終了日の翌日以降開始）を検証する。
 */
export async function createTaskUseCase(
	workspaceId: string,
	projectId: string,
	payload: CreateTaskInput
): Promise<TaskWithAssignees> {
	return prisma.$transaction(async (tx) => {
		await assertProjectExists(workspaceId, projectId, tx);
		await assertActiveAssignees(workspaceId, payload.assigneeIds, tx);

		const predecessorTaskIds = [...new Set(payload.predecessorTaskIds)];
		if (predecessorTaskIds.length > 0) {
			const projectNodes = await listProjectTaskScheduleNodes(projectId, tx);
			const nodeById = new Map(projectNodes.map((node) => [node.id, node]));
			for (const predecessorId of predecessorTaskIds) {
				const predecessor = nodeById.get(predecessorId);
				if (!predecessor) {
					throw new TaskModelValidationError(
						'predecessorTaskIds に同一 project 外または存在しない task が含まれます。'
					);
				}
				if (payload.startDate <= predecessor.endDate) {
					throw new TaskModelValidationError(
						'開始日は先行タスクの終了日の翌日以降にしてください。'
					);
				}
			}
		}

		const sortOrder = payload.sortOrder ?? (await nextTaskSortOrder(projectId, tx));
		const task = await createTaskRecord(
			{
				id: crypto.randomUUID(),
				projectId,
				title: payload.title,
				note: payload.note,
				startDate: payload.startDate,
				endDate: payload.endDate,
				progress: payload.progress,
				sortOrder
			},
			tx
		);

		await createTaskAssignees(task.id, payload.assigneeIds, tx);
		await createTaskPredecessors(task.id, predecessorTaskIds, tx);
		return findTaskByIdOrThrow(task.id, tx);
	});
}

/**
 * 楽観ロックと業務制約検証（DAG循環禁止・FS開始日制約・後続自動シフト）を
 * 1トランザクションで適用する。
 */
export async function updateTaskUseCase(
	workspaceId: string,
	projectId: string,
	taskId: string,
	payload: UpdateTaskInput
): Promise<TaskWithAssignees | null> {
	return prisma.$transaction(async (tx) => {
		await assertProjectExists(workspaceId, projectId, tx);

		const existing = await findTaskByIdInProject(projectId, taskId, tx);
		if (!existing) {
			return null;
		}

		if (existing.version !== payload.version) {
			throw new TaskOptimisticLockError(
				'task は他ユーザーによって更新されました。再読み込みして再度お試しください。'
			);
		}

		const nextTitle = payload.title ?? existing.title;
		const nextNote = payload.note ?? existing.note;
		const nextStartDate = payload.startDate ?? existing.startDate;
		const nextEndDate = payload.endDate ?? existing.endDate;
		if (nextStartDate > nextEndDate) {
			throw new TaskModelValidationError('startDate は endDate 以下にしてください。');
		}
		const nextProgress = payload.progress ?? existing.progress;
		const nextSortOrder = payload.sortOrder ?? existing.sortOrder;

		const existingAssigneeIds = existing.assignees.map((assignee) => assignee.userId);
		const nextAssigneeIds =
			payload.assigneeIds !== undefined ? [...new Set(payload.assigneeIds)] : existingAssigneeIds;
		const assigneeIdsChanged =
			payload.assigneeIds !== undefined && !isSameIdList(existingAssigneeIds, nextAssigneeIds);

		const existingPredecessorIds = existing.predecessors.map((entry) => entry.predecessorTaskId);
		const nextPredecessorIds =
			payload.predecessorTaskIds !== undefined
				? [...new Set(payload.predecessorTaskIds)]
				: existingPredecessorIds;
		const predecessorIdsChanged =
			payload.predecessorTaskIds !== undefined &&
			!isSameIdList(existingPredecessorIds, nextPredecessorIds);

		const taskFieldsChanged =
			nextTitle !== existing.title ||
			nextNote !== existing.note ||
			nextStartDate !== existing.startDate ||
			nextEndDate !== existing.endDate ||
			nextProgress !== existing.progress ||
			nextSortOrder !== existing.sortOrder;

		if (payload.assigneeIds !== undefined) {
			const existingAssigneeSet = new Set(existingAssigneeIds);
			const addedAssigneeIds = nextAssigneeIds.filter((userId) => !existingAssigneeSet.has(userId));
			await assertActiveAssignees(workspaceId, addedAssigneeIds, tx);
		}

		if (nextPredecessorIds.includes(taskId)) {
			throw new TaskModelValidationError('自分自身を先行タスクには設定できません。');
		}

		if (!taskFieldsChanged && !assigneeIdsChanged && !predecessorIdsChanged) {
			return existing;
		}

		const projectNodes = await listProjectTaskScheduleNodes(projectId, tx);
		const { nodesById, successorsById, topoOrder } = buildValidatedScheduleGraph(projectNodes, {
			id: taskId,
			startDate: nextStartDate,
			endDate: nextEndDate,
			predecessorIds: nextPredecessorIds
		});

		for (const predecessorId of nextPredecessorIds) {
			const predecessor = nodesById.get(predecessorId)!;
			if (nextStartDate <= predecessor.endDate) {
				throw new TaskModelValidationError('開始日は先行タスクの終了日の翌日以降にしてください。');
			}
		}

		const updateData: PrismaType.TaskUncheckedUpdateManyInput = taskFieldsChanged
			? {
					title: nextTitle,
					note: nextNote,
					startDate: nextStartDate,
					endDate: nextEndDate,
					progress: nextProgress,
					sortOrder: nextSortOrder
				}
			: {
					updatedAt: new Date()
				};

		const updatedCount = await updateTaskWhereVersion(
			{
				projectId,
				taskId,
				expectedVersion: payload.version,
				data: updateData
			},
			tx
		);

		if (updatedCount === 0) {
			const latest = await findTaskByIdInProject(projectId, taskId, tx);
			if (!latest) {
				return null;
			}

			throw new TaskOptimisticLockError(
				'task は他ユーザーによって更新されました。再読み込みして再度お試しください。'
			);
		}

		if (assigneeIdsChanged) {
			await replaceTaskAssignees(taskId, nextAssigneeIds, tx);
		}

		if (predecessorIdsChanged) {
			await replaceTaskPredecessors(taskId, nextPredecessorIds, tx);
		}

		const reachableIds = findReachableSuccessors([taskId], successorsById);
		await shiftSuccessorsInTopoOrder(reachableIds, nodesById, topoOrder, tx);

		return findTaskByIdOrThrow(taskId, tx);
	});
}

/**
 * CSV / XLSX 一括取込を 1 トランザクションで Upsert（ID一致は更新、新規は作成）し、
 * 先行タスク参照解決・DAG 循環検証・FS 制約・後続自動シフトを一括適用する。
 */
export async function importTasksUseCase(
	workspaceId: string,
	projectId: string,
	items: ImportTaskItem[]
): Promise<ImportTasksUseCaseResult> {
	if (items.length === 0) {
		throw new TaskModelValidationError('取込対象のタスクがありません。');
	}

	return prisma.$transaction(async (tx) => {
		await assertProjectExists(workspaceId, projectId, tx);

		const existingTasks = await listTasksByProjectId(projectId, tx);
		const existingById = new Map(existingTasks.map((task) => [task.id, task]));
		const seenSourceIds = new Set<string>();
		const sourceToTargetId = new Map<string, string>();
		const addedAssigneeIdsToVerify = new Set<string>();

		const operations: PlannedImportOperation[] = items.map((item) => {
			if (item.startDate > item.endDate) {
				throw new TaskModelValidationError('startDate は endDate 以下にしてください。');
			}

			const sourceTaskId = item.taskId?.trim() || null;
			if (sourceTaskId) {
				if (seenSourceIds.has(sourceTaskId)) {
					throw new TaskModelValidationError(`taskId "${sourceTaskId}" が重複しています。`);
				}
				seenSourceIds.add(sourceTaskId);
			}

			const existingTask = sourceTaskId ? (existingById.get(sourceTaskId) ?? null) : null;
			const targetId = existingTask ? existingTask.id : crypto.randomUUID();
			if (sourceTaskId) {
				sourceToTargetId.set(sourceTaskId, targetId);
			}

			const existingAssigneeSet = new Set(
				existingTask ? existingTask.assignees.map((assignee) => assignee.userId) : []
			);
			for (const userId of item.assigneeIds) {
				if (!existingAssigneeSet.has(userId)) {
					addedAssigneeIdsToVerify.add(userId);
				}
			}

			return {
				item,
				existingTask,
				targetId,
				resolvedPredecessorIds: []
			};
		});

		await assertActiveAssignees(workspaceId, [...addedAssigneeIdsToVerify], tx);

		for (const operation of operations) {
			const resolvedIds: string[] = [];
			for (const rawPredId of operation.item.predecessorTaskIds) {
				const mappedId = sourceToTargetId.get(rawPredId);
				const resolvedId = mappedId ?? (existingById.has(rawPredId) ? rawPredId : null);
				if (!resolvedId) {
					throw new TaskModelValidationError(
						'predecessorTaskIds に同一 project 外または存在しない task が含まれます。'
					);
				}
				resolvedIds.push(resolvedId);
			}
			operation.resolvedPredecessorIds = [...new Set(resolvedIds)];
			if (operation.resolvedPredecessorIds.includes(operation.targetId)) {
				throw new TaskModelValidationError('自分自身を先行タスクには設定できません。');
			}
		}

		const nodesById = new Map<string, MutableScheduleNode>();
		for (const task of existingTasks) {
			nodesById.set(task.id, {
				id: task.id,
				startDate: task.startDate,
				endDate: task.endDate,
				predecessorIds: task.predecessors.map((entry) => entry.predecessorTaskId)
			});
		}
		for (const operation of operations) {
			nodesById.set(operation.targetId, {
				id: operation.targetId,
				startDate: operation.item.startDate,
				endDate: operation.item.endDate,
				predecessorIds: [...operation.resolvedPredecessorIds]
			});
		}

		const { successorsById, topoOrder } = sortScheduleGraphTopologically(nodesById);
		const importedTargetIds = new Set(operations.map((operation) => operation.targetId));
		const updatedTargetIds = operations
			.filter((operation) => operation.existingTask !== null)
			.map((operation) => operation.targetId);
		const reachableFromUpdated = findReachableSuccessors(updatedTargetIds, successorsById);
		const cascadedUpdates: Array<{ taskId: string; startDate: string; endDate: string }> = [];

		for (const nodeId of topoOrder) {
			const node = nodesById.get(nodeId)!;
			const maxPredEnd = getMaxPredecessorEndDate(node, nodesById);
			if (!maxPredEnd) {
				continue;
			}

			if (importedTargetIds.has(nodeId)) {
				if (node.startDate <= maxPredEnd) {
					throw new TaskModelValidationError(
						'開始日は先行タスクの終了日の翌日以降にしてください。'
					);
				}
			} else if (reachableFromUpdated.has(nodeId)) {
				const requiredStart = addDays(maxPredEnd, 1);
				if (node.startDate < requiredStart) {
					const duration = Math.max(0, diffDays(node.startDate, node.endDate));
					const shiftedStart = requiredStart;
					const shiftedEnd = addDays(shiftedStart, duration);
					node.startDate = shiftedStart;
					node.endDate = shiftedEnd;
					cascadedUpdates.push({
						taskId: nodeId,
						startDate: shiftedStart,
						endDate: shiftedEnd
					});
				}
			}
		}

		let nextSort = await nextTaskSortOrder(projectId, tx);
		let createdCount = 0;
		let updatedCount = 0;
		const createdOperations: PlannedImportOperation[] = [];
		const changedUpdateOperations: Array<{
			operation: PlannedImportOperation;
			assigneesChanged: boolean;
			predecessorsChanged: boolean;
		}> = [];

		for (const operation of operations) {
			const { existingTask, item } = operation;
			if (!existingTask) {
				await createTaskRecord(
					{
						id: operation.targetId,
						projectId,
						title: item.title,
						note: item.note,
						startDate: item.startDate,
						endDate: item.endDate,
						progress: item.progress,
						sortOrder: nextSort
					},
					tx
				);
				nextSort += 1;
				createdCount += 1;
				createdOperations.push(operation);
				continue;
			}

			updatedCount += 1;
			const existingAssigneeIds = existingTask.assignees.map((assignee) => assignee.userId);
			const existingPredecessorIds = existingTask.predecessors.map(
				(predecessor) => predecessor.predecessorTaskId
			);
			const scalarChanged =
				item.title !== existingTask.title ||
				item.note !== existingTask.note ||
				item.startDate !== existingTask.startDate ||
				item.endDate !== existingTask.endDate ||
				item.progress !== existingTask.progress;
			const assigneesChanged = !isSameIdList(existingAssigneeIds, item.assigneeIds);
			const predecessorsChanged = !isSameIdList(
				existingPredecessorIds,
				operation.resolvedPredecessorIds
			);

			if (!scalarChanged && !assigneesChanged && !predecessorsChanged) {
				continue;
			}

			await updateTaskForImport(
				{
					taskId: existingTask.id,
					title: item.title,
					note: item.note,
					startDate: item.startDate,
					endDate: item.endDate,
					progress: item.progress
				},
				tx
			);
			changedUpdateOperations.push({
				operation,
				assigneesChanged,
				predecessorsChanged
			});
		}

		for (const operation of createdOperations) {
			await createTaskAssignees(operation.targetId, operation.item.assigneeIds, tx);
			await createTaskPredecessors(operation.targetId, operation.resolvedPredecessorIds, tx);
		}

		for (const entry of changedUpdateOperations) {
			if (entry.assigneesChanged) {
				await replaceTaskAssignees(entry.operation.targetId, entry.operation.item.assigneeIds, tx);
			}
			if (entry.predecessorsChanged) {
				await replaceTaskPredecessors(
					entry.operation.targetId,
					entry.operation.resolvedPredecessorIds,
					tx
				);
			}
		}

		for (const shift of cascadedUpdates) {
			await updateTaskDates(
				shift.taskId,
				{
					startDate: shift.startDate,
					endDate: shift.endDate
				},
				tx
			);
		}

		return {
			importedCount: operations.length,
			createdCount,
			updatedCount,
			tasks: await listTasksByProjectId(projectId, tx)
		};
	});
}

/**
 * task 削除を idempotent に扱い、カスケード削除された後続タスクの version を更新して
 * ポーリングクライアントや楽観ロックが依存解除を検知できるようにする。
 */
export async function deleteTaskUseCase(
	workspaceId: string,
	projectId: string,
	taskId: string
): Promise<boolean> {
	return prisma.$transaction(async (tx) => {
		await assertProjectExists(workspaceId, projectId, tx);
		const dependentTaskIds = await findDependentTaskIds(taskId, tx);
		const deletedCount = await deleteTaskByIdInProject(projectId, taskId, tx);
		if (deletedCount > 0 && dependentTaskIds.length > 0) {
			await bumpTaskVersions(dependentTaskIds, tx);
		}
		return deletedCount > 0;
	});
}

/**
 * 並び替え入力を全 task の完全順序として検証したうえで、
 * sortOrder が変化した行のみを更新し、楽観ロック version や無関係行を変更しない。
 */
export async function reorderTasksUseCase(
	workspaceId: string,
	projectId: string,
	ids: string[]
): Promise<TaskWithAssignees[]> {
	await prisma.$transaction(async (tx) => {
		await assertProjectExists(workspaceId, projectId, tx);

		const currentTasks = await listTaskSortOrdersByProjectId(projectId, tx);
		if (currentTasks.length !== ids.length) {
			throw new TaskModelValidationError('ids の件数が task 件数と一致しません。');
		}

		const sortOrderById = new Map(currentTasks.map((task) => [task.id, task.sortOrder]));
		for (const id of ids) {
			if (!sortOrderById.has(id)) {
				throw new TaskModelValidationError(`task not found: ${id}`);
			}
		}

		for (const [index, id] of ids.entries()) {
			if (sortOrderById.get(id) !== index) {
				await updateTaskSortOrder(id, index, tx);
			}
		}
	});

	return listTasksByProjectId(projectId);
}

/**
 * project 内全タスクの依存グラフを構築し、存在チェックと循環参照チェックを行う。
 */
function buildValidatedScheduleGraph(
	projectNodes: TaskScheduleNode[],
	targetOverride: MutableScheduleNode
): {
	nodesById: Map<string, MutableScheduleNode>;
	successorsById: Map<string, string[]>;
	topoOrder: string[];
} {
	const nodesById = new Map<string, MutableScheduleNode>();
	for (const node of projectNodes) {
		nodesById.set(node.id, {
			id: node.id,
			startDate: node.startDate,
			endDate: node.endDate,
			predecessorIds: node.predecessors.map((entry) => entry.predecessorTaskId)
		});
	}
	nodesById.set(targetOverride.id, {
		id: targetOverride.id,
		startDate: targetOverride.startDate,
		endDate: targetOverride.endDate,
		predecessorIds: [...targetOverride.predecessorIds]
	});

	for (const predecessorId of targetOverride.predecessorIds) {
		if (!nodesById.has(predecessorId)) {
			throw new TaskModelValidationError(
				'predecessorTaskIds に同一 project 外または存在しない task が含まれます。'
			);
		}
	}

	const { successorsById, topoOrder } = sortScheduleGraphTopologically(nodesById);
	return {
		nodesById,
		successorsById,
		topoOrder
	};
}

/**
 * DAG 上で Kahn のアルゴリズムによりトポロジカル順を構築し、循環を検出する。
 */
function sortScheduleGraphTopologically(nodesById: ReadonlyMap<string, MutableScheduleNode>): {
	successorsById: Map<string, string[]>;
	topoOrder: string[];
} {
	const successorsById = new Map<string, string[]>();
	const inDegree = new Map<string, number>();
	for (const nodeId of nodesById.keys()) {
		successorsById.set(nodeId, []);
		inDegree.set(nodeId, 0);
	}

	for (const node of nodesById.values()) {
		let validPredCount = 0;
		for (const predecessorId of node.predecessorIds) {
			const successors = successorsById.get(predecessorId);
			if (successors) {
				successors.push(node.id);
				validPredCount += 1;
			}
		}
		inDegree.set(node.id, validPredCount);
	}

	const queue: string[] = [];
	for (const [nodeId, degree] of inDegree.entries()) {
		if (degree === 0) {
			queue.push(nodeId);
		}
	}

	const topoOrder: string[] = [];
	while (queue.length > 0) {
		const currentId = queue.shift()!;
		topoOrder.push(currentId);
		for (const successorId of successorsById.get(currentId) ?? []) {
			const nextDegree = (inDegree.get(successorId) ?? 0) - 1;
			inDegree.set(successorId, nextDegree);
			if (nextDegree === 0) {
				queue.push(successorId);
			}
		}
	}

	if (topoOrder.length < nodesById.size) {
		throw new TaskModelValidationError('循環依存になるため設定できません。');
	}

	return {
		successorsById,
		topoOrder
	};
}

function findReachableSuccessors(
	rootIds: readonly string[],
	successorsById: ReadonlyMap<string, string[]>
): Set<string> {
	const reachable = new Set<string>();
	const bfsQueue: string[] = [];
	for (const rootId of rootIds) {
		for (const nextId of successorsById.get(rootId) ?? []) {
			bfsQueue.push(nextId);
		}
	}

	while (bfsQueue.length > 0) {
		const currentId = bfsQueue.shift()!;
		if (reachable.has(currentId)) {
			continue;
		}
		reachable.add(currentId);
		for (const nextId of successorsById.get(currentId) ?? []) {
			bfsQueue.push(nextId);
		}
	}

	return reachable;
}

function getMaxPredecessorEndDate(
	node: MutableScheduleNode,
	nodesById: ReadonlyMap<string, MutableScheduleNode>
): string {
	let maxPredEnd = '';
	for (const predecessorId of node.predecessorIds) {
		const predecessor = nodesById.get(predecessorId);
		if (predecessor && predecessor.endDate > maxPredEnd) {
			maxPredEnd = predecessor.endDate;
		}
	}
	return maxPredEnd;
}

/**
 * 更新対象タスクに後続するタスクをトポロジカル順で辿り、
 * Finish-to-Start に違反している後続タスクを期間維持のまま後方シフトする。
 */
async function shiftSuccessorsInTopoOrder(
	reachable: ReadonlySet<string>,
	nodesById: Map<string, MutableScheduleNode>,
	topoOrder: readonly string[],
	db: DbClient
): Promise<void> {
	if (reachable.size === 0) {
		return;
	}

	for (const nodeId of topoOrder) {
		if (!reachable.has(nodeId)) {
			continue;
		}

		const node = nodesById.get(nodeId)!;
		const maxPredEnd = getMaxPredecessorEndDate(node, nodesById);
		if (!maxPredEnd) {
			continue;
		}

		const requiredStart = addDays(maxPredEnd, 1);
		if (node.startDate < requiredStart) {
			const duration = Math.max(0, diffDays(node.startDate, node.endDate));
			const shiftedStart = requiredStart;
			const shiftedEnd = addDays(shiftedStart, duration);
			node.startDate = shiftedStart;
			node.endDate = shiftedEnd;
			await updateTaskDates(nodeId, { startDate: shiftedStart, endDate: shiftedEnd }, db);
		}
	}
}

/**
 * ID 配列比較の順序依存を排除するため、重複除去とソートで正規化する。
 */
function normalizeIdList(values: string[]): string[] {
	return [...new Set(values)].sort();
}

/**
 * 担当者や先行タスク更新で不要な書き換えを避けるため、集合として同一かを判定する。
 */
function isSameIdList(left: string[], right: string[]): boolean {
	const normalizedLeft = normalizeIdList(left);
	const normalizedRight = normalizeIdList(right);
	if (normalizedLeft.length !== normalizedRight.length) {
		return false;
	}

	for (let index = 0; index < normalizedLeft.length; index += 1) {
		if (normalizedLeft[index] !== normalizedRight[index]) {
			return false;
		}
	}

	return true;
}

/**
 * 新規割り当て userId がアーカイブされていない有効な user であることを検証する。
 */
async function assertActiveAssignees(
	workspaceId: string,
	userIds: string[],
	db: DbClient = prisma
): Promise<void> {
	if (userIds.length === 0) {
		return;
	}

	const count = await countActiveUsersByIds(workspaceId, userIds, db);
	if (count !== userIds.length) {
		throw new TaskModelValidationError(
			'assigneeIds に存在しない、またはアーカイブ済みの user が含まれます。'
		);
	}
}

/**
 * project を前提とする task ユースケースで、誤った projectId を早期に検出する。
 */
async function assertProjectExists(
	workspaceId: string,
	projectId: string,
	db: DbClient = prisma
): Promise<void> {
	const project = await findProjectById(workspaceId, projectId, db);
	if (!project) {
		throw new ProjectNotFoundError(`project not found: ${projectId}`);
	}
}
