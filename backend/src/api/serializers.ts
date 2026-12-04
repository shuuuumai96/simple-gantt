import type { ProjectRecord } from '../features/projects/repository';
import type { TaskWithAssignees } from '../features/tasks/repository';
import type { WorkspaceRecord } from '../features/workspaces/repository';
import type {
	ApiProject,
	ApiProjectSummary,
	ApiTask,
	ApiUser,
	ApiUserSummary,
	ApiWorkspace,
	ApiWorkspaceMeta
} from './types';

export function toApiWorkspace(workspace: WorkspaceRecord): ApiWorkspace {
	return {
		id: workspace.id,
		name: workspace.name,
		hasPassword: workspace.passwordHash !== null,
		updatedAt: workspace.updatedAt.toISOString()
	};
}

export function toApiWorkspaceMeta(
	workspace: WorkspaceRecord,
	unlocked: boolean
): ApiWorkspaceMeta {
	return {
		...toApiWorkspace(workspace),
		unlocked
	};
}

export function toApiUser(user: {
	id: string;
	name: string;
	isArchived: boolean;
	updatedAt: Date;
}): ApiUser {
	return {
		id: user.id,
		name: user.name,
		isArchived: user.isArchived,
		updatedAt: user.updatedAt.toISOString()
	};
}

export function toApiUserSummary(user: {
	id: string;
	name: string;
	isArchived: boolean;
	updatedAt: Date;
	taskCount: number;
}): ApiUserSummary {
	return {
		id: user.id,
		name: user.name,
		isArchived: user.isArchived,
		updatedAt: user.updatedAt.toISOString(),
		taskCount: user.taskCount
	};
}

export function toApiProject(project: ProjectRecord): ApiProject {
	return {
		id: project.id,
		name: project.name,
		sortOrder: project.sortOrder,
		updatedAt: project.updatedAt.toISOString()
	};
}

export function toApiProjectSummary(project: {
	id: string;
	name: string;
	sortOrder: number;
	updatedAt: Date;
	taskCount: number;
}): ApiProjectSummary {
	return {
		id: project.id,
		name: project.name,
		sortOrder: project.sortOrder,
		updatedAt: project.updatedAt.toISOString(),
		taskCount: project.taskCount
	};
}

export function toApiTask(task: TaskWithAssignees): ApiTask {
	return {
		id: task.id,
		projectId: task.projectId,
		title: task.title,
		note: task.note,
		startDate: task.startDate,
		endDate: task.endDate,
		progress: task.progress,
		sortOrder: task.sortOrder,
		version: task.version,
		updatedAt: task.updatedAt.toISOString(),
		assigneeIds: task.assignees.map((assignee) => assignee.userId),
		predecessorTaskIds: task.predecessors.map((predecessor) => predecessor.predecessorTaskId)
	};
}
