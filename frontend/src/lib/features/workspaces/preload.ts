import { tasksRepo, type Project, type Task, type User } from '$lib/data/tasks/repo';
import { getActiveWorkspaceId, setActiveWorkspaceId } from '$lib/data/tasks/repoApi';
import type { WorkspaceMeta } from '$lib/data/workspaces/repo';
import { loadTaskFilters, type TaskFilters } from '$lib/features/gantt/filterStorage';
import { loadSelectedProjectId } from '$lib/features/gantt/projectStorage';

export type WorkspaceBootstrapData = {
	workspaceId: string;
	projects: Project[];
	users: User[];
	selectedProjectId: string;
	tasks: Task[];
	filters: TaskFilters;
};

const DEFAULT_FILTERS: TaskFilters = {
	query: '',
	assignee: '',
	status: 'all',
	rangeStart: '',
	rangeEnd: ''
};

const bootstrapCache = new Map<string, WorkspaceBootstrapData>();
const metaCache = new Map<string, WorkspaceMeta>();

export function getCachedWorkspaceMeta(workspaceId: string): WorkspaceMeta | undefined {
	return metaCache.get(workspaceId);
}

export function setCachedWorkspaceMeta(meta: WorkspaceMeta): void {
	metaCache.set(meta.id, meta);
}

export function clearCachedWorkspaceMeta(workspaceId: string): void {
	metaCache.delete(workspaceId);
}

export function workspaceFiltersStorageKey(workspaceId: string): string {
	return `simple-gantt:task-filters:v2:${workspaceId}`;
}

export function workspaceProjectStorageKey(workspaceId: string): string {
	return `simple-gantt:selected-project:v2:${workspaceId}`;
}

export function getCachedWorkspaceBootstrap(
	workspaceId: string
): WorkspaceBootstrapData | undefined {
	return bootstrapCache.get(workspaceId);
}

export function setCachedWorkspaceBootstrap(data: WorkspaceBootstrapData): void {
	bootstrapCache.set(data.workspaceId, data);
}

export function clearCachedWorkspaceBootstrap(workspaceId: string): void {
	bootstrapCache.delete(workspaceId);
}

export async function preloadWorkspaceBootstrap(
	workspaceId: string
): Promise<WorkspaceBootstrapData> {
	const previousWorkspaceId = getActiveWorkspaceId();
	setActiveWorkspaceId(workspaceId);

	try {
		const storage = typeof localStorage === 'undefined' ? undefined : localStorage;
		const filters = storage
			? loadTaskFilters(storage, workspaceFiltersStorageKey(workspaceId))
			: { ...DEFAULT_FILTERS };
		const storedProjectId = storage
			? loadSelectedProjectId(storage, workspaceProjectStorageKey(workspaceId))
			: '';

		const [projects, users] = await Promise.all([tasksRepo.listProjects(), tasksRepo.listUsers()]);
		const selectedProjectId =
			projects.length === 0
				? ''
				: projects.some((project) => project.id === storedProjectId)
					? storedProjectId
					: projects[0].id;

		const tasks = selectedProjectId ? await tasksRepo.list(selectedProjectId) : [];

		const data: WorkspaceBootstrapData = {
			workspaceId,
			projects,
			users,
			selectedProjectId,
			tasks,
			filters
		};
		bootstrapCache.set(workspaceId, data);
		return data;
	} catch (error) {
		if (previousWorkspaceId) {
			setActiveWorkspaceId(previousWorkspaceId);
		}
		throw error;
	}
}
