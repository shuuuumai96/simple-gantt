export type VisitedWorkspace = {
	id: string;
	name: string;
	hasPassword: boolean;
	lastVisitedAt: string;
};

const WORKSPACES_HISTORY_KEY = 'simple-gantt:workspaces:v1';
const JUST_CREATED_KEY = 'simple-gantt:just-created-workspace';

function getStorage(): Storage | undefined {
	return typeof localStorage === 'undefined' ? undefined : localStorage;
}

export function loadWorkspaceHistory(
	storage: Storage | undefined = getStorage()
): VisitedWorkspace[] {
	if (!storage) {
		return [];
	}
	try {
		const raw = storage.getItem(WORKSPACES_HISTORY_KEY);
		if (!raw) {
			return [];
		}
		const parsed: unknown = JSON.parse(raw);
		if (!Array.isArray(parsed)) {
			return [];
		}
		return parsed
			.filter(
				(item): item is VisitedWorkspace =>
					typeof item === 'object' &&
					item !== null &&
					typeof (item as VisitedWorkspace).id === 'string' &&
					(item as VisitedWorkspace).id.length > 0 &&
					typeof (item as VisitedWorkspace).name === 'string' &&
					typeof (item as VisitedWorkspace).hasPassword === 'boolean' &&
					typeof (item as VisitedWorkspace).lastVisitedAt === 'string'
			)
			.sort((a, b) => b.lastVisitedAt.localeCompare(a.lastVisitedAt));
	} catch {
		return [];
	}
}

function saveWorkspaceHistory(
	items: VisitedWorkspace[],
	storage: Storage | undefined = getStorage()
): void {
	if (!storage) {
		return;
	}
	try {
		storage.setItem(WORKSPACES_HISTORY_KEY, JSON.stringify(items));
	} catch {
		// ストレージ容量超過時は無視
	}
}

export function recordWorkspaceVisit(
	workspace: { id: string; name: string; hasPassword: boolean },
	storage: Storage | undefined = getStorage()
): VisitedWorkspace[] {
	const current = loadWorkspaceHistory(storage).filter((item) => item.id !== workspace.id);
	const next: VisitedWorkspace[] = [
		{
			id: workspace.id,
			name: workspace.name,
			hasPassword: workspace.hasPassword,
			lastVisitedAt: new Date().toISOString()
		},
		...current
	].slice(0, 30);
	saveWorkspaceHistory(next, storage);
	return next;
}

export function removeWorkspaceFromHistory(
	workspaceId: string,
	storage: Storage | undefined = getStorage()
): VisitedWorkspace[] {
	const next = loadWorkspaceHistory(storage).filter((item) => item.id !== workspaceId);
	saveWorkspaceHistory(next, storage);
	return next;
}

export function getLastVisitedWorkspaceId(
	storage: Storage | undefined = getStorage()
): string | null {
	const items = loadWorkspaceHistory(storage);
	return items[0]?.id ?? null;
}

export function buildWorkspaceInviteUrl(workspaceId: string): string {
	const path = `/w/${encodeURIComponent(workspaceId)}`;
	if (typeof window === 'undefined') {
		return path;
	}
	return `${window.location.origin}${path}`;
}

export function markJustCreatedWorkspace(workspaceId: string): void {
	if (typeof sessionStorage === 'undefined') {
		return;
	}
	try {
		sessionStorage.setItem(JUST_CREATED_KEY, workspaceId);
	} catch {
		// ignore
	}
}

export function consumeJustCreatedWorkspace(workspaceId: string): boolean {
	if (typeof sessionStorage === 'undefined') {
		return false;
	}
	try {
		const value = sessionStorage.getItem(JUST_CREATED_KEY);
		if (value === workspaceId) {
			sessionStorage.removeItem(JUST_CREATED_KEY);
			return true;
		}
		return false;
	} catch {
		return false;
	}
}
