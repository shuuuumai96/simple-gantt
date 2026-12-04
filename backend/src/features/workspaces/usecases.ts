import crypto from 'node:crypto';
import type { CreateWorkspaceInput, UpdateWorkspaceInput } from '@simple-gantt/shared/tasks';
import { prisma } from '../../platform/prisma';
import { hashWorkspacePassword, verifyWorkspacePassword } from './auth';
import {
	createWorkspaceRecord,
	deleteWorkspaceById,
	findWorkspaceById,
	findWorkspaceUpdatedAtById,
	updateWorkspaceById,
	updateWorkspaceWhereUpdatedAt,
	type WorkspaceRecord
} from './repository';

export class WorkspaceOptimisticLockError extends Error {}
export class WorkspaceUnauthorizedError extends Error {}

function generateWorkspaceId(): string {
	return crypto.randomBytes(12).toString('base64url');
}

export async function getWorkspaceUseCase(workspaceId: string): Promise<WorkspaceRecord | null> {
	return findWorkspaceById(workspaceId);
}

export async function createWorkspaceUseCase(
	payload: CreateWorkspaceInput
): Promise<WorkspaceRecord> {
	const passwordHash = payload.password ? await hashWorkspacePassword(payload.password) : null;
	return createWorkspaceRecord({
		id: generateWorkspaceId(),
		name: payload.name,
		passwordHash
	});
}

export async function unlockWorkspaceUseCase(
	workspaceId: string,
	password: string
): Promise<WorkspaceRecord | null> {
	const workspace = await findWorkspaceById(workspaceId);
	if (!workspace) {
		return null;
	}
	if (workspace.passwordHash === null) {
		return workspace;
	}
	const ok = await verifyWorkspacePassword(password, workspace.passwordHash);
	if (!ok) {
		throw new WorkspaceUnauthorizedError('パスワードが正しくありません。');
	}
	return workspace;
}

export async function updateWorkspaceUseCase(
	workspaceId: string,
	payload: UpdateWorkspaceInput
): Promise<{ workspace: WorkspaceRecord; passwordChanged: boolean } | null> {
	const expectedUpdatedAt = new Date(payload.updatedAt);
	const existing = await findWorkspaceById(workspaceId);
	if (!existing) {
		return null;
	}

	if (existing.updatedAt.getTime() !== expectedUpdatedAt.getTime()) {
		throw new WorkspaceOptimisticLockError(
			'workspace は他ユーザーによって更新されました。再読み込みして再度お試しください。'
		);
	}

	const nextName = payload.name ?? existing.name;
	let nextPasswordHash = existing.passwordHash;
	let nextAuthVersion = existing.authVersion;
	let passwordChanged = false;

	if (payload.password !== undefined) {
		if (payload.password === null) {
			if (existing.passwordHash !== null) {
				nextPasswordHash = null;
				nextAuthVersion = existing.authVersion + 1;
				passwordChanged = true;
			}
		} else {
			nextPasswordHash = await hashWorkspacePassword(payload.password);
			nextAuthVersion = existing.authVersion + 1;
			passwordChanged = true;
		}
	}

	if (nextName === existing.name && !passwordChanged) {
		return { workspace: existing, passwordChanged: false };
	}

	const updated = await prisma.$transaction(async (tx) => {
		const updatedCount = await updateWorkspaceWhereUpdatedAt(
			{
				workspaceId,
				expectedUpdatedAt,
				name: nextName,
				passwordHash: nextPasswordHash,
				authVersion: nextAuthVersion
			},
			tx
		);

		if (updatedCount === 0) {
			const latestUpdatedAt = await findWorkspaceUpdatedAtById(workspaceId, tx);
			if (!latestUpdatedAt) {
				return null;
			}
			if (latestUpdatedAt.getTime() !== expectedUpdatedAt.getTime()) {
				throw new WorkspaceOptimisticLockError(
					'workspace は他ユーザーによって更新されました。再読み込みして再度お試しください。'
				);
			}
		}

		return updateWorkspaceById(
			workspaceId,
			{
				name: nextName,
				passwordHash: nextPasswordHash,
				authVersion: nextAuthVersion
			},
			tx
		);
	});

	if (!updated) {
		return null;
	}
	return { workspace: updated, passwordChanged };
}

export async function deleteWorkspaceUseCase(workspaceId: string): Promise<boolean> {
	return deleteWorkspaceById(workspaceId);
}
