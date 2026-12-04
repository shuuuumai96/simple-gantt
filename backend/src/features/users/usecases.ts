import type { CreateUserInput, UpdateUserInput } from '@simple-gantt/shared/tasks';
import { prisma } from '../../platform/prisma';
import {
	createUserRecord,
	findUserById,
	findUserUpdatedAtById,
	listUsers,
	listUsersWithTaskCount,
	updateUserById,
	updateUserWhereUpdatedAt,
	type UserRecord,
	type UserSummaryRecord
} from './repository';

/**
 * ユースケース層で検出した業務制約違反を、実行時障害と区別して扱うための例外。
 */
export class UserModelValidationError extends Error {}
/**
 * 同時編集で他ユーザーの更新を上書きしないための楽観ロック例外。
 */
export class UserOptimisticLockError extends Error {}

/**
 * ユーザー管理画面・履歴名解決用の全ユーザー一覧（アーカイブ済みを含む）を返す。
 */
export async function listUsersUseCase(workspaceId: string): Promise<UserRecord[]> {
	return listUsers(workspaceId);
}

/**
 * 一覧表示で task 件数を即時表示できるよう、集約済みユーザー情報を返す。
 */
export async function listUserSummariesUseCase(workspaceId: string): Promise<UserSummaryRecord[]> {
	return listUsersWithTaskCount(workspaceId);
}

/**
 * ユーザー作成時に種別接頭辞付き ID を統一し、他エンティティとの識別を簡潔にする。
 */
export async function createUserUseCase(
	workspaceId: string,
	payload: CreateUserInput
): Promise<UserRecord> {
	return createUserRecord({
		id: `user-${crypto.randomUUID()}`,
		workspaceId,
		name: payload.name
	});
}

/**
 * 楽観ロックで user 名およびアーカイブ状態の更新を保護する。
 */
export async function updateUserUseCase(
	workspaceId: string,
	userId: string,
	payload: UpdateUserInput
): Promise<UserRecord | null> {
	const expectedUpdatedAt = new Date(payload.updatedAt);
	const existing = await findUserById(workspaceId, userId);
	if (!existing) {
		return null;
	}

	if (existing.updatedAt.getTime() !== expectedUpdatedAt.getTime()) {
		throw new UserOptimisticLockError(
			'user は他ユーザーによって更新されました。再読み込みして再度お試しください。'
		);
	}

	const nextName = payload.name ?? existing.name;
	const nextIsArchived = payload.isArchived ?? existing.isArchived;
	if (nextName === existing.name && nextIsArchived === existing.isArchived) {
		return existing;
	}

	return prisma.$transaction(async (tx) => {
		const updatedCount = await updateUserWhereUpdatedAt(
			{
				workspaceId,
				userId,
				expectedUpdatedAt,
				name: nextName,
				isArchived: nextIsArchived
			},
			tx
		);

		if (updatedCount === 0) {
			const latestUpdatedAt = await findUserUpdatedAtById(workspaceId, userId, tx);
			if (!latestUpdatedAt) {
				return null;
			}

			if (latestUpdatedAt.getTime() !== expectedUpdatedAt.getTime()) {
				throw new UserOptimisticLockError(
					'user は他ユーザーによって更新されました。再読み込みして再度お試しください。'
				);
			}
		}

		return updateUserById(userId, { name: nextName, isArchived: nextIsArchived }, tx);
	});
}
