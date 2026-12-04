import axios from 'axios';
import {
	workspaceMetaSchema,
	workspaceSchema,
	type CreateWorkspaceInput,
	type UpdateWorkspaceInput,
	type Workspace,
	type WorkspaceMeta
} from '@simple-gantt/shared/tasks';
import { normalizeClientEnvValue, readClientEnv } from '$lib/shared/env';
import {
	notifyWorkspaceUnauthorized,
	WorkspaceNotFoundError,
	WorkspaceUnauthorizedError
} from './errors';

export type { CreateWorkspaceInput, UpdateWorkspaceInput, Workspace, WorkspaceMeta };

const apiBaseUrl = normalizeClientEnvValue(
	readClientEnv('VITE_API_BASE_URL', 'PUBLIC_API_BASE_URL') ?? 'http://localhost:8787'
).replace(/\/$/, '');

const apiClient = axios.create({
	baseURL: apiBaseUrl,
	timeout: 10_000,
	withCredentials: true,
	headers: {
		'Content-Type': 'application/json'
	}
});

function handleApiError(
	error: unknown,
	options?: { notifyUnauthorizedWorkspaceId?: string }
): never {
	if (axios.isAxiosError(error)) {
		const status = error.response?.status;
		const responseData = error.response?.data as { error?: string; message?: string } | undefined;
		const message =
			responseData?.message ??
			responseData?.error ??
			error.message ??
			'バックエンドAPIへのリクエストに失敗しました。';

		if (status === 401) {
			if (options?.notifyUnauthorizedWorkspaceId) {
				notifyWorkspaceUnauthorized(options.notifyUnauthorizedWorkspaceId, message);
			}
			throw new WorkspaceUnauthorizedError(message);
		}
		if (status === 404) {
			throw new WorkspaceNotFoundError(message);
		}
		throw new Error(message);
	}
	throw error instanceof Error ? error : new Error('バックエンドAPIへのリクエストに失敗しました。');
}

function parseApiResponse<T>(
	parser: { safeParse: (data: unknown) => { success: true; data: T } | { success: false } },
	data: unknown
): T {
	const parsed = parser.safeParse(data);
	if (!parsed.success) {
		throw new Error('APIレスポンスの形式が不正です。');
	}
	return parsed.data;
}

export type WorkspacesRepo = {
	getMeta: (workspaceId: string) => Promise<WorkspaceMeta>;
	create: (input: CreateWorkspaceInput) => Promise<Workspace>;
	unlock: (workspaceId: string, password: string) => Promise<WorkspaceMeta>;
	update: (workspaceId: string, input: UpdateWorkspaceInput) => Promise<Workspace>;
	remove: (workspaceId: string) => Promise<void>;
};

export const workspacesRepo: WorkspacesRepo = {
	async getMeta(workspaceId: string): Promise<WorkspaceMeta> {
		try {
			const response = await apiClient.get(`/api/workspaces/${encodeURIComponent(workspaceId)}`);
			return parseApiResponse(workspaceMetaSchema, response.data);
		} catch (error) {
			handleApiError(error);
		}
	},

	async create(input: CreateWorkspaceInput): Promise<Workspace> {
		try {
			const response = await apiClient.post('/api/workspaces', input);
			return parseApiResponse(workspaceSchema, response.data);
		} catch (error) {
			handleApiError(error);
		}
	},

	async unlock(workspaceId: string, password: string): Promise<WorkspaceMeta> {
		try {
			const response = await apiClient.post(
				`/api/workspaces/${encodeURIComponent(workspaceId)}/unlock`,
				{ password }
			);
			return parseApiResponse(workspaceMetaSchema, response.data);
		} catch (error) {
			handleApiError(error);
		}
	},

	async update(workspaceId: string, input: UpdateWorkspaceInput): Promise<Workspace> {
		try {
			const response = await apiClient.patch(
				`/api/workspaces/${encodeURIComponent(workspaceId)}`,
				input
			);
			return parseApiResponse(workspaceSchema, response.data);
		} catch (error) {
			handleApiError(error, { notifyUnauthorizedWorkspaceId: workspaceId });
		}
	},

	async remove(workspaceId: string): Promise<void> {
		try {
			await apiClient.delete(`/api/workspaces/${encodeURIComponent(workspaceId)}`);
		} catch (error) {
			handleApiError(error, { notifyUnauthorizedWorkspaceId: workspaceId });
		}
	}
};
