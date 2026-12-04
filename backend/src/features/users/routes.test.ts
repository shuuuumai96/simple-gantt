import { beforeEach, describe, expect, it, vi } from 'vitest';

const {
	findWorkspaceAuthByIdMock,
	listUsersUseCaseMock,
	listUserSummariesUseCaseMock,
	createUserUseCaseMock,
	updateUserUseCaseMock,
	UserModelValidationErrorMock,
	UserOptimisticLockErrorMock
} = vi.hoisted(() => {
	class UserModelValidationErrorMock extends Error {}
	class UserOptimisticLockErrorMock extends Error {}

	return {
		findWorkspaceAuthByIdMock: vi.fn(),
		listUsersUseCaseMock: vi.fn(),
		listUserSummariesUseCaseMock: vi.fn(),
		createUserUseCaseMock: vi.fn(),
		updateUserUseCaseMock: vi.fn(),
		UserModelValidationErrorMock,
		UserOptimisticLockErrorMock
	};
});

vi.mock('../workspaces/repository', () => ({
	findWorkspaceAuthById: findWorkspaceAuthByIdMock
}));

vi.mock('./usecases', () => ({
	listUsersUseCase: listUsersUseCaseMock,
	listUserSummariesUseCase: listUserSummariesUseCaseMock,
	createUserUseCase: createUserUseCaseMock,
	updateUserUseCase: updateUserUseCaseMock,
	UserModelValidationError: UserModelValidationErrorMock,
	UserOptimisticLockError: UserOptimisticLockErrorMock
}));

import { createApp } from '../../app';

describe('user routes', () => {
	beforeEach(() => {
		vi.clearAllMocks();
		findWorkspaceAuthByIdMock.mockResolvedValue({
			id: 'ws-1',
			passwordHash: null,
			authVersion: 1
		});
	});

	it('GET /api/workspaces/:workspaceId/users should return users', async () => {
		listUsersUseCaseMock.mockResolvedValueOnce([
			{
				id: 'user-1',
				name: '伊藤',
				isArchived: false,
				updatedAt: new Date('2026-02-19T00:00:00.000Z')
			}
		]);

		const response = await createApp().request('/api/workspaces/ws-1/users');
		const body = await response.json();

		expect(response.status).toBe(200);
		expect(listUsersUseCaseMock).toHaveBeenCalledWith('ws-1');
		expect(body).toEqual([
			{
				id: 'user-1',
				name: '伊藤',
				isArchived: false,
				updatedAt: '2026-02-19T00:00:00.000Z'
			}
		]);
	});

	it('GET /api/workspaces/:workspaceId/users/summary should return users with taskCount', async () => {
		listUserSummariesUseCaseMock.mockResolvedValueOnce([
			{
				id: 'user-1',
				name: '伊藤',
				isArchived: false,
				updatedAt: new Date('2026-02-19T00:00:00.000Z'),
				taskCount: 3
			}
		]);

		const response = await createApp().request('/api/workspaces/ws-1/users/summary');
		const body = await response.json();

		expect(response.status).toBe(200);
		expect(listUserSummariesUseCaseMock).toHaveBeenCalledWith('ws-1');
		expect(body).toEqual([
			{
				id: 'user-1',
				name: '伊藤',
				isArchived: false,
				updatedAt: '2026-02-19T00:00:00.000Z',
				taskCount: 3
			}
		]);
	});

	it('POST /api/workspaces/:workspaceId/users should create user', async () => {
		createUserUseCaseMock.mockResolvedValueOnce({
			id: 'user-2',
			name: '田中',
			isArchived: false,
			updatedAt: new Date('2026-02-20T00:00:00.000Z')
		});

		const response = await createApp().request('/api/workspaces/ws-1/users', {
			method: 'POST',
			headers: {
				'Content-Type': 'application/json'
			},
			body: JSON.stringify({ name: '田中' })
		});
		const body = await response.json();

		expect(response.status).toBe(201);
		expect(createUserUseCaseMock).toHaveBeenCalledWith('ws-1', { name: '田中' });
		expect(body).toEqual({
			id: 'user-2',
			name: '田中',
			isArchived: false,
			updatedAt: '2026-02-20T00:00:00.000Z'
		});
	});

	it('POST /api/workspaces/:workspaceId/users should return 400 for invalid payload', async () => {
		const response = await createApp().request('/api/workspaces/ws-1/users', {
			method: 'POST',
			headers: {
				'Content-Type': 'application/json'
			},
			body: JSON.stringify({ name: '' })
		});

		expect(response.status).toBe(400);
	});

	it('PATCH /api/workspaces/:workspaceId/users/:id should return 404 when user does not exist', async () => {
		updateUserUseCaseMock.mockResolvedValueOnce(null);

		const response = await createApp().request('/api/workspaces/ws-1/users/user-missing', {
			method: 'PATCH',
			headers: {
				'Content-Type': 'application/json'
			},
			body: JSON.stringify({
				name: '更新',
				updatedAt: '2026-02-19T00:00:00.000Z'
			})
		});
		const body = await response.json();

		expect(response.status).toBe(404);
		expect(body).toEqual({ error: 'user not found' });
	});

	it('PATCH /api/workspaces/:workspaceId/users/:id should return 409 on optimistic lock conflict', async () => {
		updateUserUseCaseMock.mockRejectedValueOnce(
			new UserOptimisticLockErrorMock(
				'user は他ユーザーによって更新されました。再読み込みして再度お試しください。'
			)
		);

		const response = await createApp().request('/api/workspaces/ws-1/users/user-1', {
			method: 'PATCH',
			headers: {
				'Content-Type': 'application/json'
			},
			body: JSON.stringify({
				isArchived: true,
				updatedAt: '2026-02-19T00:00:00.000Z'
			})
		});
		const body = await response.json();

		expect(response.status).toBe(409);
		expect(body).toEqual({
			error: 'user は他ユーザーによって更新されました。再読み込みして再度お試しください。'
		});
	});
});
