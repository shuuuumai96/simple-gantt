import { Hono } from 'hono';
import {
	createTaskController,
	deleteTaskController,
	importTasksController,
	listTasksController,
	reorderTasksController,
	updateTaskController
} from './controller';

export function createTaskRoutes(): Hono {
	const app = new Hono();

	app.get('/', listTasksController);
	app.post('/', createTaskController);
	app.patch('/:id', updateTaskController);
	app.delete('/:id', deleteTaskController);
	app.post('/reorder', reorderTasksController);
	app.post('/import', importTasksController);

	return app;
}
