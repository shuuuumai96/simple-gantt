import { Hono } from 'hono';
import {
	createUserController,
	listUsersController,
	listUserSummariesController,
	updateUserController
} from './controller';

export function createUserRoutes(): Hono {
	const app = new Hono();

	app.get('/', listUsersController);
	app.get('/summary', listUserSummariesController);
	app.post('/', createUserController);
	app.patch('/:id', updateUserController);

	return app;
}
