import { Hono } from 'hono';
import { createHealthRoutes } from '../features/health/routes';
import { createWorkspaceRoutes } from '../features/workspaces/routes';

export function createApiRoutes(): Hono {
	const api = new Hono();

	api.route('/health', createHealthRoutes());
	api.route('/workspaces', createWorkspaceRoutes());

	return api;
}
