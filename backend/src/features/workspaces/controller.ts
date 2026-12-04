import { HTTP_STATUS } from '@simple-gantt/shared/http-status';
import type { Context } from 'hono';
import { HTTPException } from 'hono/http-exception';
import { toApiWorkspace, toApiWorkspaceMeta } from '../../api/serializers';
import { readJson } from '../../http/utils';
import {
	clearWorkspaceSessionCookie,
	isWorkspaceRequestUnlocked,
	setWorkspaceSessionCookie
} from './auth';
import { createWorkspaceSchema, unlockWorkspaceSchema, updateWorkspaceSchema } from './schemas';
import {
	createWorkspaceUseCase,
	deleteWorkspaceUseCase,
	getWorkspaceUseCase,
	unlockWorkspaceUseCase,
	updateWorkspaceUseCase,
	WorkspaceOptimisticLockError,
	WorkspaceUnauthorizedError
} from './usecases';

function handleWorkspaceError(error: unknown): never {
	if (error instanceof WorkspaceUnauthorizedError) {
		throw new HTTPException(HTTP_STATUS.UNAUTHORIZED, { message: error.message });
	}
	if (error instanceof WorkspaceOptimisticLockError) {
		throw new HTTPException(HTTP_STATUS.CONFLICT, { message: error.message });
	}
	throw error;
}

export async function createWorkspaceController(c: Context) {
	const payload = createWorkspaceSchema.parse(await readJson(c.req.raw));

	try {
		const created = await createWorkspaceUseCase(payload);
		if (created.passwordHash !== null) {
			setWorkspaceSessionCookie(c, created.id, created.authVersion);
		}
		return c.json(toApiWorkspace(created), HTTP_STATUS.CREATED);
	} catch (error) {
		handleWorkspaceError(error);
	}
}

export async function getWorkspaceMetaController(c: Context) {
	const workspaceId = c.req.param('workspaceId');

	try {
		const workspace = await getWorkspaceUseCase(workspaceId);
		if (!workspace) {
			throw new HTTPException(HTTP_STATUS.NOT_FOUND, { message: 'workspace not found' });
		}
		const unlocked = isWorkspaceRequestUnlocked(c, workspace);
		return c.json(toApiWorkspaceMeta(workspace, unlocked));
	} catch (error) {
		handleWorkspaceError(error);
	}
}

export async function unlockWorkspaceController(c: Context) {
	const workspaceId = c.req.param('workspaceId');
	const payload = unlockWorkspaceSchema.parse(await readJson(c.req.raw));

	try {
		const workspace = await unlockWorkspaceUseCase(workspaceId, payload.password);
		if (!workspace) {
			throw new HTTPException(HTTP_STATUS.NOT_FOUND, { message: 'workspace not found' });
		}
		if (workspace.passwordHash !== null) {
			setWorkspaceSessionCookie(c, workspace.id, workspace.authVersion);
		}
		return c.json(toApiWorkspaceMeta(workspace, true));
	} catch (error) {
		handleWorkspaceError(error);
	}
}

export async function updateWorkspaceController(c: Context) {
	const workspaceId = c.req.param('workspaceId');
	const payload = updateWorkspaceSchema.parse(await readJson(c.req.raw));

	try {
		const result = await updateWorkspaceUseCase(workspaceId, payload);
		if (!result) {
			throw new HTTPException(HTTP_STATUS.NOT_FOUND, { message: 'workspace not found' });
		}

		if (result.passwordChanged) {
			if (result.workspace.passwordHash !== null) {
				setWorkspaceSessionCookie(c, result.workspace.id, result.workspace.authVersion);
			} else {
				clearWorkspaceSessionCookie(c, result.workspace.id);
			}
		}

		return c.json(toApiWorkspace(result.workspace));
	} catch (error) {
		handleWorkspaceError(error);
	}
}

export async function deleteWorkspaceController(c: Context) {
	const workspaceId = c.req.param('workspaceId');

	try {
		const deleted = await deleteWorkspaceUseCase(workspaceId);
		if (!deleted) {
			throw new HTTPException(HTTP_STATUS.NOT_FOUND, { message: 'workspace not found' });
		}
		clearWorkspaceSessionCookie(c, workspaceId);
		return c.body(null, HTTP_STATUS.NO_CONTENT);
	} catch (error) {
		handleWorkspaceError(error);
	}
}
