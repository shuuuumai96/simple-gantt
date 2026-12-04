export class WorkspaceUnauthorizedError extends Error {
	constructor(message = 'ワークスペースのパスワード認証が必要です。') {
		super(message);
		this.name = 'WorkspaceUnauthorizedError';
	}
}

export class WorkspaceNotFoundError extends Error {
	constructor(message = 'ワークスペースが見つかりません。') {
		super(message);
		this.name = 'WorkspaceNotFoundError';
	}
}

type UnauthorizedListener = (workspaceId: string, message: string) => void;

const unauthorizedListeners = new Set<UnauthorizedListener>();

export function onWorkspaceUnauthorized(listener: UnauthorizedListener): () => void {
	unauthorizedListeners.add(listener);
	return () => {
		unauthorizedListeners.delete(listener);
	};
}

export function notifyWorkspaceUnauthorized(workspaceId: string, message: string): void {
	for (const listener of unauthorizedListeners) {
		listener(workspaceId, message);
	}
}
