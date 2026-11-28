import { beforeEach, describe, expect, it, vi } from 'vitest';

const {
	txMock,
	prismaMock,
	listUsersMock,
	listUsersWithTaskCountMock,
	createUserRecordMock,
	findUserByIdMock,
	updateUserWhereUpdatedAtMock,
	updateUserByIdMock,
	findUserUpdatedAtByIdMock,
	deleteProjectMembershipsByUserIdMock
} = vi.hoisted(() => {
	const txMock = { tx: true };
	return {
		txMock,
		prismaMock: {
			$transaction: vi.fn()
		},
		listUsersMock: vi.fn(),
		listUsersWithTaskCountMock: vi.fn(),
		createUserRecordMock: vi.fn(),
		findUserByIdMock: vi.fn(),
		updateUserWhereUpdatedAtMock: vi.fn(),
		updateUserByIdMock: vi.fn(),
		findUserUpdatedAtByIdMock: vi.fn(),
		deleteProjectMembershipsByUserIdMock: vi.fn()
	};
});

vi.mock('../../platform/prisma', () => ({
	prisma: prismaMock
}));

vi.mock('./repository', () => ({
	listUsers: listUsersMock,
	listUsersWithTaskCount: listUsersWithTaskCountMock,
	createUserRecord: createUserRecordMock,
	findUserById: findUserByIdMock,
	updateUserWhereUpdatedAt: updateUserWhereUpdatedAtMock,
	updateUserById: updateUserByIdMock,
	findUserUpdatedAtById: findUserUpdatedAtByIdMock,
	deleteProjectMembershipsByUserId: deleteProjectMembershipsByUserIdMock
}));

import {
	createUserUseCase,
	listUserSummariesUseCase,
	listUsersUseCase,
	updateUserUseCase,
	UserOptimisticLockError
} from './usecases';

describe('users usecases', () => {
	beforeEach(() => {
		vi.clearAllMocks();
		prismaMock.$transaction.mockImplementation(async (callback: (tx: unknown) => unknown) =>
			callback(txMock)
		);
	});

	it('listUsersUseCase should return users', async () => {
		const rows = [
			{
				id: 'user-1',
				name: '伊藤',
				isArchived: false,
				updatedAt: new Date('2026-02-19T00:00:00.000Z')
			}
		];
		listUsersMock.mockResolvedValueOnce(rows);

		await expect(listUsersUseCase()).resolves.toEqual(rows);
		expect(listUsersMock).toHaveBeenCalledTimes(1);
	});

	it('listUserSummariesUseCase should return user summaries', async () => {
		const rows = [
			{
				id: 'user-1',
				name: '伊藤',
				isArchived: false,
				updatedAt: new Date('2026-02-19T00:00:00.000Z'),
				taskCount: 2
			}
		];
		listUsersWithTaskCountMock.mockResolvedValueOnce(rows);

		await expect(listUserSummariesUseCase()).resolves.toEqual(rows);
		expect(listUsersWithTaskCountMock).toHaveBeenCalledTimes(1);
	});

	it('createUserUseCase should create user with generated id', async () => {
		const randomUUIDMock = vi
			.spyOn(globalThis.crypto, 'randomUUID')
			.mockReturnValueOnce('uuid-1' as ReturnType<typeof crypto.randomUUID>);
		createUserRecordMock.mockResolvedValueOnce({
			id: 'user-uuid-1',
			name: '田中',
			isArchived: false,
			updatedAt: new Date('2026-02-19T00:00:00.000Z')
		});

		const actual = await createUserUseCase({ name: '田中' });

		expect(createUserRecordMock).toHaveBeenCalledWith({
			id: 'user-uuid-1',
			name: '田中'
		});
		expect(actual).toEqual({
			id: 'user-uuid-1',
			name: '田中',
			isArchived: false,
			updatedAt: new Date('2026-02-19T00:00:00.000Z')
		});
		randomUUIDMock.mockRestore();
	});

	it('updateUserUseCase should return null when user does not exist', async () => {
		findUserByIdMock.mockResolvedValueOnce(null);

		await expect(
			updateUserUseCase('user-missing', {
				name: '更新',
				updatedAt: '2026-02-19T00:00:00.000Z'
			})
		).resolves.toBeNull();
		expect(updateUserWhereUpdatedAtMock).not.toHaveBeenCalled();
	});

	it('updateUserUseCase should return existing user for no-op update', async () => {
		const existing = {
			id: 'user-1',
			name: '田中',
			isArchived: false,
			updatedAt: new Date('2026-02-19T00:00:00.000Z')
		};
		findUserByIdMock.mockResolvedValueOnce(existing);

		await expect(
			updateUserUseCase('user-1', {
				name: '田中',
				updatedAt: '2026-02-19T00:00:00.000Z'
			})
		).resolves.toEqual(existing);
		expect(updateUserWhereUpdatedAtMock).not.toHaveBeenCalled();
		expect(updateUserByIdMock).not.toHaveBeenCalled();
	});

	it('updateUserUseCase should throw optimistic lock error on timestamp mismatch', async () => {
		findUserByIdMock.mockResolvedValueOnce({
			id: 'user-1',
			name: '伊藤',
			isArchived: false,
			updatedAt: new Date('2026-02-20T00:00:00.000Z')
		});

		await expect(
			updateUserUseCase('user-1', {
				name: '更新',
				updatedAt: '2026-02-19T00:00:00.000Z'
			})
		).rejects.toBeInstanceOf(UserOptimisticLockError);
		expect(updateUserWhereUpdatedAtMock).not.toHaveBeenCalled();
	});

	it('updateUserUseCase should throw optimistic lock error on concurrent update', async () => {
		findUserByIdMock.mockResolvedValueOnce({
			id: 'user-1',
			name: '伊藤',
			isArchived: false,
			updatedAt: new Date('2026-02-19T00:00:00.000Z')
		});
		updateUserWhereUpdatedAtMock.mockResolvedValueOnce(0);
		findUserUpdatedAtByIdMock.mockResolvedValueOnce(new Date('2026-02-20T00:00:00.000Z'));

		await expect(
			updateUserUseCase('user-1', {
				name: '更新',
				updatedAt: '2026-02-19T00:00:00.000Z'
			})
		).rejects.toBeInstanceOf(UserOptimisticLockError);
		expect(updateUserByIdMock).not.toHaveBeenCalled();
	});

	it('updateUserUseCase should remove project memberships when archiving a user', async () => {
		findUserByIdMock.mockResolvedValueOnce({
			id: 'user-1',
			name: '伊藤',
			isArchived: false,
			updatedAt: new Date('2026-02-19T00:00:00.000Z')
		});
		updateUserWhereUpdatedAtMock.mockResolvedValueOnce(1);
		updateUserByIdMock.mockResolvedValueOnce({
			id: 'user-1',
			name: '伊藤',
			isArchived: true,
			updatedAt: new Date('2026-02-20T00:00:00.000Z')
		});

		const actual = await updateUserUseCase('user-1', {
			isArchived: true,
			updatedAt: '2026-02-19T00:00:00.000Z'
		});

		expect(deleteProjectMembershipsByUserIdMock).toHaveBeenCalledWith('user-1', txMock);
		expect(updateUserByIdMock).toHaveBeenCalledWith(
			'user-1',
			{ name: '伊藤', isArchived: true },
			txMock
		);
		expect(actual).toEqual({
			id: 'user-1',
			name: '伊藤',
			isArchived: true,
			updatedAt: new Date('2026-02-20T00:00:00.000Z')
		});
	});

	it('updateUserUseCase should allow restoring an archived user without deleting memberships', async () => {
		findUserByIdMock.mockResolvedValueOnce({
			id: 'user-1',
			name: '伊藤',
			isArchived: true,
			updatedAt: new Date('2026-02-19T00:00:00.000Z')
		});
		updateUserWhereUpdatedAtMock.mockResolvedValueOnce(1);
		updateUserByIdMock.mockResolvedValueOnce({
			id: 'user-1',
			name: '伊藤',
			isArchived: false,
			updatedAt: new Date('2026-02-20T00:00:00.000Z')
		});

		const actual = await updateUserUseCase('user-1', {
			isArchived: false,
			updatedAt: '2026-02-19T00:00:00.000Z'
		});

		expect(deleteProjectMembershipsByUserIdMock).not.toHaveBeenCalled();
		expect(actual?.isArchived).toBe(false);
	});
});
