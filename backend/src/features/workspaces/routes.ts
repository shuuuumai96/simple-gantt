import { Hono } from 'hono';
import { createProjectRoutes } from '../projects/routes';
import { createTaskRoutes } from '../tasks/routes';
import { createUserRoutes } from '../users/routes';
import { requireWorkspaceAccess } from './auth';
import {
	createWorkspaceController,
	deleteWorkspaceController,
	getWorkspaceMetaController,
	unlockWorkspaceController,
	updateWorkspaceController
} from './controller';

export function createWorkspaceRoutes(): Hono {
	const app = new Hono();

	app.post('/', createWorkspaceController);
	app.get('/:workspaceId', getWorkspaceMetaController);
	app.post('/:workspaceId/unlock', unlockWorkspaceController);

	app.patch('/:workspaceId', requireWorkspaceAccess, updateWorkspaceController);
	app.delete('/:workspaceId', requireWorkspaceAccess, deleteWorkspaceController);

	app.use('/:workspaceId/projects', requireWorkspaceAccess);
	app.use('/:workspaceId/projects/*', requireWorkspaceAccess);
	app.route('/:workspaceId/projects', createProjectRoutes());

	app.use('/:workspaceId/users', requireWorkspaceAccess);
	app.use('/:workspaceId/users/*', requireWorkspaceAccess);
	app.route('/:workspaceId/users', createUserRoutes());

	app.use('/:workspaceId/tasks', requireWorkspaceAccess);
	app.use('/:workspaceId/tasks/*', requireWorkspaceAccess);
	app.route('/:workspaceId/tasks', createTaskRoutes());

	return app;
}
