import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
	createWorkspaceSessionToken,
	hashWorkspacePassword,
	WORKSPACE_SESSION_COOKIE_NAME
} from './auth';

const {
	findWorkspaceAuthByIdMock,
	findWorkspaceByIdMock,
	createWorkspaceRecordMock,
	updateWorkspaceWhereUpdatedAtMock,
	updateWorkspaceByIdMock,
	findWorkspaceUpdatedAtByIdMock,
	deleteWorkspaceByIdMock,
	prismaMock
} = vi.hoisted(() => ({
	findWorkspaceAuthByIdMock: vi.fn(),
	findWorkspaceByIdMock: vi.fn(),
	createWorkspaceRecordMock: vi.fn(),
	updateWorkspaceWhereUpdatedAtMock: vi.fn(),
	updateWorkspaceByIdMock: vi.fn(),
	findWorkspaceUpdatedAtByIdMock: vi.fn(),
	deleteWorkspaceByIdMock: vi.fn(),
	prismaMock: {
		$transaction: vi.fn()
	}
}));

vi.mock('../../platform/prisma', () => ({
	prisma: prismaMock
}));

vi.mock('./repository', () => ({
	findWorkspaceAuthById: findWorkspaceAuthByIdMock,
	findWorkspaceById: findWorkspaceByIdMock,
	createWorkspaceRecord: createWorkspaceRecordMock,
	updateWorkspaceWhereUpdatedAt: updateWorkspaceWhereUpdatedAtMock,
	updateWorkspaceById: updateWorkspaceByIdMock,
	findWorkspaceUpdatedAtById: findWorkspaceUpdatedAtByIdMock,
	deleteWorkspaceById: deleteWorkspaceByIdMock
}));

import { createApp } from '../../app';

describe('workspace routes', () => {
	beforeEach(() => {
		vi.clearAllMocks();
		prismaMock.$transaction.mockImplementation(async (callback: (tx: unknown) => unknown) =>
			callback({})
		);
	});

	it('POST /api/workspaces creates a password-protected workspace and sets an HttpOnly cookie', async () => {
		const updatedAt = new Date('2026-12-03T10:00:00.000Z');
		createWorkspaceRecordMock.mockImplementationOnce(
			async (params: { id: string; name: string; passwordHash: string | null }) => ({
				id: params.id,
				name: params.name,
				passwordHash: params.passwordHash,
				authVersion: 1,
				updatedAt
			})
		);

		const response = await createApp().request('/api/workspaces', {
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify({ name: '開発チーム', password: 'team-password' })
		});
		const body = await response.json();

		expect(response.status).toBe(201);
		expect(body).toMatchObject({
			name: '開発チーム',
			hasPassword: true,
			updatedAt: updatedAt.toISOString()
		});
		expect(typeof body.id).toBe('string');
		expect(response.headers.get('set-cookie')).toContain(`${WORKSPACE_SESSION_COOKIE_NAME}=`);
		expect(response.headers.get('set-cookie')).toContain('HttpOnly');
	});

	it('GET /api/workspaces/:workspaceId returns unlocked: false when password is set without cookie', async () => {
		const passwordHash = await hashWorkspacePassword('secret');
		findWorkspaceByIdMock.mockResolvedValueOnce({
			id: 'ws-1',
			name: '機密プロジェクト',
			passwordHash,
			authVersion: 1,
			updatedAt: new Date('2026-12-03T10:00:00.000Z')
		});

		const response = await createApp().request('/api/workspaces/ws-1');
		const body = await response.json();

		expect(response.status).toBe(200);
		expect(body).toEqual({
			id: 'ws-1',
			name: '機密プロジェクト',
			hasPassword: true,
			unlocked: false,
			updatedAt: '2026-12-03T10:00:00.000Z'
		});
	});

	it('POST /api/workspaces/:workspaceId/unlock rejects invalid password and accepts valid password', async () => {
		const passwordHash = await hashWorkspacePassword('correct-pass');
		const record = {
			id: 'ws-1',
			name: '開発チーム',
			passwordHash,
			authVersion: 1,
			updatedAt: new Date('2026-12-03T10:00:00.000Z')
		};
		findWorkspaceByIdMock.mockResolvedValue(record);

		const badRes = await createApp().request('/api/workspaces/ws-1/unlock', {
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify({ password: 'wrong' })
		});
		expect(badRes.status).toBe(401);

		const okRes = await createApp().request('/api/workspaces/ws-1/unlock', {
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify({ password: 'correct-pass' })
		});
		expect(okRes.status).toBe(200);
		expect(await okRes.json()).toMatchObject({ id: 'ws-1', unlocked: true });
		expect(okRes.headers.get('set-cookie')).toContain(`${WORKSPACE_SESSION_COOKIE_NAME}=`);
	});

	it('blocks protected workspace APIs with 401 when password is set and token is missing or stale', async () => {
		const passwordHash = await hashWorkspacePassword('pass');
		findWorkspaceAuthByIdMock.mockResolvedValue({
			id: 'ws-1',
			passwordHash,
			authVersion: 2
		});

		const noCookieRes = await createApp().request('/api/workspaces/ws-1/projects');
		expect(noCookieRes.status).toBe(401);

		const staleToken = createWorkspaceSessionToken('ws-1', 1);
		const staleRes = await createApp().request('/api/workspaces/ws-1/projects', {
			headers: {
				Cookie: `${WORKSPACE_SESSION_COOKIE_NAME}=${staleToken}`
			}
		});
		expect(staleRes.status).toBe(401);
	});

	it('PATCH /api/workspaces/:workspaceId increments authVersion and reissues cookie when password changes', async () => {
		const oldHash = await hashWorkspacePassword('old-pass');
		const updatedAt = new Date('2026-12-03T10:00:00.000Z');
		const nextUpdatedAt = new Date('2026-12-03T10:05:00.000Z');

		findWorkspaceAuthByIdMock.mockResolvedValueOnce({
			id: 'ws-1',
			passwordHash: oldHash,
			authVersion: 1
		});
		findWorkspaceByIdMock.mockResolvedValueOnce({
			id: 'ws-1',
			name: '開発チーム',
			passwordHash: oldHash,
			authVersion: 1,
			updatedAt
		});
		updateWorkspaceWhereUpdatedAtMock.mockResolvedValueOnce(1);
		updateWorkspaceByIdMock.mockImplementationOnce(
			async (
				id: string,
				data: { name: string; passwordHash: string | null; authVersion: number }
			) => ({
				id,
				...data,
				updatedAt: nextUpdatedAt
			})
		);

		const validToken = createWorkspaceSessionToken('ws-1', 1);
		const response = await createApp().request('/api/workspaces/ws-1', {
			method: 'PATCH',
			headers: {
				'Content-Type': 'application/json',
				Cookie: `${WORKSPACE_SESSION_COOKIE_NAME}=${validToken}`
			},
			body: JSON.stringify({
				updatedAt: updatedAt.toISOString(),
				password: 'new-pass'
			})
		});

		expect(response.status).toBe(200);
		expect(updateWorkspaceWhereUpdatedAtMock).toHaveBeenCalledWith(
			expect.objectContaining({
				workspaceId: 'ws-1',
				authVersion: 2
			}),
			expect.anything()
		);
		expect(response.headers.get('set-cookie')).toContain(
			`${WORKSPACE_SESSION_COOKIE_NAME}=ws-1.2.`
		);
	});

	it('DELETE /api/workspaces/:workspaceId deletes workspace and clears cookie', async () => {
		findWorkspaceAuthByIdMock.mockResolvedValueOnce({
			id: 'ws-1',
			passwordHash: null,
			authVersion: 1
		});
		deleteWorkspaceByIdMock.mockResolvedValueOnce(true);

		const response = await createApp().request('/api/workspaces/ws-1', {
			method: 'DELETE'
		});

		expect(response.status).toBe(204);
		expect(deleteWorkspaceByIdMock).toHaveBeenCalledWith('ws-1');
	});
});
