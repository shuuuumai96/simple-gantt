import { HTTP_STATUS } from '@simple-gantt/shared/http-status';
import type { Context } from 'hono';
import { HTTPException } from 'hono/http-exception';
import { toApiTask } from '../../api/serializers';
import { readJson } from '../../http/utils';
import {
	createTaskUseCase,
	deleteTaskUseCase,
	importTasksUseCase,
	listTasksUseCase,
	ProjectNotFoundError,
	reorderTasksUseCase,
	TaskOptimisticLockError,
	TaskModelValidationError,
	updateTaskUseCase
} from './usecases';
import {
	createTaskSchema,
	importTasksSchema,
	reorderTasksSchema,
	updateTaskSchema
} from './schemas';

function handleTaskValidationError(error: unknown): never {
	if (error instanceof ProjectNotFoundError) {
		throw new HTTPException(HTTP_STATUS.NOT_FOUND, { message: error.message });
	}
	if (error instanceof TaskModelValidationError) {
		throw new HTTPException(HTTP_STATUS.BAD_REQUEST, { message: error.message });
	}
	if (error instanceof TaskOptimisticLockError) {
		throw new HTTPException(HTTP_STATUS.CONFLICT, { message: error.message });
	}
	throw error;
}

function requireProjectId(c: Context): string {
	const projectId = c.req.query('projectId')?.trim();
	if (!projectId) {
		throw new HTTPException(HTTP_STATUS.BAD_REQUEST, {
			message: 'projectId クエリは必須です。'
		});
	}
	return projectId;
}

export async function listTasksController(c: Context) {
	const workspaceId = c.req.param('workspaceId');
	const projectId = requireProjectId(c);

	try {
		const tasks = await listTasksUseCase(workspaceId, projectId);
		return c.json(tasks.map(toApiTask));
	} catch (error) {
		handleTaskValidationError(error);
	}
}

export async function createTaskController(c: Context) {
	const workspaceId = c.req.param('workspaceId');
	const projectId = requireProjectId(c);
	const payload = createTaskSchema.parse(await readJson(c.req.raw));

	try {
		const created = await createTaskUseCase(workspaceId, projectId, payload);
		return c.json(toApiTask(created), HTTP_STATUS.CREATED);
	} catch (error) {
		handleTaskValidationError(error);
	}
}

export async function updateTaskController(c: Context) {
	const workspaceId = c.req.param('workspaceId');
	const projectId = requireProjectId(c);
	const taskId = c.req.param('id');
	const payload = updateTaskSchema.parse(await readJson(c.req.raw));

	try {
		const updated = await updateTaskUseCase(workspaceId, projectId, taskId, payload);

		if (!updated) {
			throw new HTTPException(HTTP_STATUS.NOT_FOUND, { message: 'task not found' });
		}

		return c.json(toApiTask(updated));
	} catch (error) {
		handleTaskValidationError(error);
	}
}

export async function deleteTaskController(c: Context) {
	const workspaceId = c.req.param('workspaceId');
	const projectId = requireProjectId(c);
	const taskId = c.req.param('id');

	try {
		const deleted = await deleteTaskUseCase(workspaceId, projectId, taskId);

		if (!deleted) {
			throw new HTTPException(HTTP_STATUS.NOT_FOUND, { message: 'task not found' });
		}

		return c.body(null, HTTP_STATUS.NO_CONTENT);
	} catch (error) {
		handleTaskValidationError(error);
	}
}

export async function reorderTasksController(c: Context) {
	const workspaceId = c.req.param('workspaceId');
	const projectId = requireProjectId(c);
	const payload = reorderTasksSchema.parse(await readJson(c.req.raw));

	try {
		const reordered = await reorderTasksUseCase(workspaceId, projectId, payload.ids);
		return c.json(reordered.map(toApiTask));
	} catch (error) {
		handleTaskValidationError(error);
	}
}

export async function importTasksController(c: Context) {
	const workspaceId = c.req.param('workspaceId');
	const projectId = requireProjectId(c);
	const payload = importTasksSchema.parse(await readJson(c.req.raw));

	try {
		const result = await importTasksUseCase(workspaceId, projectId, payload.items);
		return c.json({
			importedCount: result.importedCount,
			createdCount: result.createdCount,
			updatedCount: result.updatedCount,
			tasks: result.tasks.map(toApiTask)
		});
	} catch (error) {
		handleTaskValidationError(error);
	}
}
