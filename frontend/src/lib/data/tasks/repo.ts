import { apiTasksRepo } from '$lib/data/tasks/repoApi';
import type {
	CreateProjectInput,
	CreateTaskInput,
	CreateUserInput,
	ImportTaskItem,
	ImportTasksInput,
	ImportTasksResult,
	Project,
	ProjectSummary,
	ReorderProjectsInput,
	SetProjectMembersInput,
	Task,
	UpdateProjectInput,
	UpdateTaskInput,
	UpdateUserInput,
	User,
	UserSummary
} from '@simple-gantt/shared/tasks';

export type {
	CreateProjectInput,
	CreateTaskInput,
	CreateUserInput,
	ImportTaskItem,
	ImportTasksInput,
	ImportTasksResult,
	Project,
	ProjectSummary,
	ReorderProjectsInput,
	SetProjectMembersInput,
	Task,
	UpdateProjectInput,
	UpdateTaskInput,
	UpdateUserInput,
	User,
	UserSummary
};

export type TasksRepo = {
	listProjects: () => Promise<Project[]>;
	listProjectSummaries: () => Promise<ProjectSummary[]>;
	createProject: (input: CreateProjectInput) => Promise<Project>;
	updateProject: (id: string, input: UpdateProjectInput) => Promise<Project>;
	reorderProjects: (ids: ReorderProjectsInput['ids']) => Promise<Project[]>;
	removeProject: (id: string) => Promise<void>;
	listProjectMembers: (projectId: string) => Promise<User[]>;
	setProjectMembers: (
		projectId: string,
		userIds: SetProjectMembersInput['userIds']
	) => Promise<User[]>;
	listUsers: () => Promise<User[]>;
	listUserSummaries: () => Promise<UserSummary[]>;
	createUser: (input: CreateUserInput) => Promise<User>;
	updateUser: (id: string, input: UpdateUserInput) => Promise<User>;
	list: (projectId: string) => Promise<Task[]>;
	create: (projectId: string, input: CreateTaskInput) => Promise<Task>;
	update: (projectId: string, id: string, input: UpdateTaskInput) => Promise<Task>;
	reorder: (projectId: string, ids: string[]) => Promise<Task[]>;
	importTasks: (projectId: string, items: ImportTaskItem[]) => Promise<ImportTasksResult>;
	remove: (projectId: string, id: string) => Promise<void>;
};

export const tasksRepo: TasksRepo = apiTasksRepo;
