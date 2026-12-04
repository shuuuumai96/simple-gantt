import axios from 'axios';
import {
	importTasksResultSchema,
	projectSchema,
	projectSummarySchema,
	taskSchema,
	userSchema,
	userSummarySchema
} from '@simple-gantt/shared/tasks';
import type {
	CreateUserInput,
	CreateTaskInput,
	ImportTaskItem,
	ImportTasksResult,
	Project,
	ProjectSummary,
	Task,
	TasksRepo,
	UpdateUserInput,
	UpdateTaskInput,
	User,
	UserSummary
} from '$lib/data/tasks/repo';
import {
	notifyWorkspaceUnauthorized,
	WorkspaceUnauthorizedError
} from '$lib/data/workspaces/errors';
import { normalizeClientEnvValue, readClientEnv } from '$lib/shared/env';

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

let activeWorkspaceId = '';

export function setActiveWorkspaceId(workspaceId: string): void {
	activeWorkspaceId = workspaceId.trim();
}

export function getActiveWorkspaceId(): string {
	return activeWorkspaceId;
}

function workspaceApiPrefix(): string {
	if (!activeWorkspaceId) {
		throw new Error('ワークスペースが選択されていません。');
	}
	return `/api/workspaces/${encodeURIComponent(activeWorkspaceId)}`;
}

const projectsSchema = projectSchema.array();
const projectSummariesSchema = projectSummarySchema.array();
const usersSchema = userSchema.array();
const userSummariesSchema = userSummarySchema.array();
const tasksSchema = taskSchema.array();

function toApiError(error: unknown): Error {
	if (axios.isAxiosError(error)) {
		const responseData = error.response?.data as { error?: string; message?: string } | undefined;
		const message =
			responseData?.message ??
			responseData?.error ??
			error.message ??
			'バックエンドAPIへのリクエストに失敗しました。';
		if (error.response?.status === 401) {
			if (activeWorkspaceId) {
				notifyWorkspaceUnauthorized(activeWorkspaceId, message);
			}
			return new WorkspaceUnauthorizedError(message);
		}
		return new Error(message);
	}
	return error instanceof Error
		? error
		: new Error('バックエンドAPIへのリクエストに失敗しました。');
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

export const apiTasksRepo: TasksRepo = {
	async listProjects(): Promise<Project[]> {
		try {
			const response = await apiClient.get(`${workspaceApiPrefix()}/projects`);
			return parseApiResponse(projectsSchema, response.data);
		} catch (error) {
			throw toApiError(error);
		}
	},

	async listProjectSummaries(): Promise<ProjectSummary[]> {
		try {
			const response = await apiClient.get(`${workspaceApiPrefix()}/projects/summary`);
			return parseApiResponse(projectSummariesSchema, response.data);
		} catch (error) {
			throw toApiError(error);
		}
	},

	async createProject(input) {
		try {
			const response = await apiClient.post(`${workspaceApiPrefix()}/projects`, input);
			return parseApiResponse(projectSchema, response.data);
		} catch (error) {
			throw toApiError(error);
		}
	},

	async updateProject(id, input) {
		try {
			const response = await apiClient.patch(`${workspaceApiPrefix()}/projects/${id}`, input);
			return parseApiResponse(projectSchema, response.data);
		} catch (error) {
			throw toApiError(error);
		}
	},

	async reorderProjects(ids) {
		try {
			const response = await apiClient.post(`${workspaceApiPrefix()}/projects/reorder`, { ids });
			return parseApiResponse(projectsSchema, response.data);
		} catch (error) {
			throw toApiError(error);
		}
	},

	async removeProject(id) {
		try {
			await apiClient.delete(`${workspaceApiPrefix()}/projects/${id}`);
		} catch (error) {
			throw toApiError(error);
		}
	},

	async listUsers(): Promise<User[]> {
		try {
			const response = await apiClient.get(`${workspaceApiPrefix()}/users`);
			return parseApiResponse(usersSchema, response.data);
		} catch (error) {
			throw toApiError(error);
		}
	},

	async listUserSummaries(): Promise<UserSummary[]> {
		try {
			const response = await apiClient.get(`${workspaceApiPrefix()}/users/summary`);
			return parseApiResponse(userSummariesSchema, response.data);
		} catch (error) {
			throw toApiError(error);
		}
	},

	async createUser(input: CreateUserInput): Promise<User> {
		try {
			const response = await apiClient.post(`${workspaceApiPrefix()}/users`, input);
			return parseApiResponse(userSchema, response.data);
		} catch (error) {
			throw toApiError(error);
		}
	},

	async updateUser(id: string, input: UpdateUserInput): Promise<User> {
		try {
			const response = await apiClient.patch(`${workspaceApiPrefix()}/users/${id}`, input);
			return parseApiResponse(userSchema, response.data);
		} catch (error) {
			throw toApiError(error);
		}
	},

	async list(projectId: string): Promise<Task[]> {
		try {
			const response = await apiClient.get(`${workspaceApiPrefix()}/tasks`, {
				params: {
					projectId
				}
			});
			return parseApiResponse(tasksSchema, response.data);
		} catch (error) {
			throw toApiError(error);
		}
	},

	async create(projectId: string, input: CreateTaskInput): Promise<Task> {
		try {
			const response = await apiClient.post(`${workspaceApiPrefix()}/tasks`, input, {
				params: {
					projectId
				}
			});
			return parseApiResponse(taskSchema, response.data);
		} catch (error) {
			throw toApiError(error);
		}
	},

	async update(projectId: string, id: string, input: UpdateTaskInput): Promise<Task> {
		try {
			const response = await apiClient.patch(`${workspaceApiPrefix()}/tasks/${id}`, input, {
				params: {
					projectId
				}
			});
			return parseApiResponse(taskSchema, response.data);
		} catch (error) {
			throw toApiError(error);
		}
	},

	async reorder(projectId: string, ids: string[]): Promise<Task[]> {
		try {
			const response = await apiClient.post(
				`${workspaceApiPrefix()}/tasks/reorder`,
				{ ids },
				{
					params: {
						projectId
					}
				}
			);
			return parseApiResponse(tasksSchema, response.data);
		} catch (error) {
			throw toApiError(error);
		}
	},

	async importTasks(projectId: string, items: ImportTaskItem[]): Promise<ImportTasksResult> {
		try {
			const response = await apiClient.post(
				`${workspaceApiPrefix()}/tasks/import`,
				{ items },
				{
					params: {
						projectId
					}
				}
			);
			return parseApiResponse(importTasksResultSchema, response.data);
		} catch (error) {
			throw toApiError(error);
		}
	},

	async remove(projectId: string, id: string): Promise<void> {
		try {
			await apiClient.delete(`${workspaceApiPrefix()}/tasks/${id}`, {
				params: {
					projectId
				}
			});
		} catch (error) {
			throw toApiError(error);
		}
	}
};
