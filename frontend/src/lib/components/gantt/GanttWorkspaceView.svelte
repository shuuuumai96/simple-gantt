<script lang="ts">
	import { onMount, untrack } from 'svelte';
	import ActionFeedbackBanner from '$lib/components/gantt/ActionFeedbackBanner.svelte';
	import GanttTimelinePane from '$lib/components/gantt/GanttTimelinePane.svelte';
	import GanttToolbar from '$lib/components/gantt/GanttToolbar.svelte';
	import MembersModal from '$lib/components/gantt/MembersModal.svelte';
	import PendingImportAlert from '$lib/components/gantt/PendingImportAlert.svelte';
	import ProjectsModal from '$lib/components/gantt/ProjectsModal.svelte';
	import SettingsModal from '$lib/components/gantt/SettingsModal.svelte';
	import TaskInspector from '$lib/components/gantt/TaskInspector.svelte';
	import TaskListPane from '$lib/components/gantt/TaskListPane.svelte';
	import WorkspaceSidebar from '$lib/components/gantt/WorkspaceSidebar.svelte';
	import CreateWorkspaceModal from '$lib/components/workspaces/CreateWorkspaceModal.svelte';
	import WorkspaceSettingsModal from '$lib/components/workspaces/WorkspaceSettingsModal.svelte';
	import { type Workspace } from '$lib/data/workspaces/repo';
	import { type ModalMode } from '$lib/features/gantt/actions';
	import type { TaskImportRow } from '$lib/features/gantt/import';
	import type { TaskFilters } from '$lib/features/gantt/filterStorage';
	import { mountGanttPageLifecycle } from '$lib/features/gantt/lifecycle';
	import { LIST_COLUMN_DEFAULT_WIDTHS } from '$lib/features/gantt/listColumns';
	import { createGanttPageEffects } from '$lib/features/gantt/pageEffects';
	import {
		buildAssigneeNamesByTaskId,
		ensureSelectedTaskId,
		filterTasksByFilters,
		hasActiveTaskFilters,
		isTaskOverdue,
		indexTasksById,
		orderTasksForDisplay,
		type TaskFormInput
	} from '$lib/features/gantt/state';
	import { createGanttPageHandlers } from '$lib/features/gantt/pageHandlers';
	import { toastOut } from '$lib/features/gantt/motion';
	import { createGanttPageViewBindings } from '$lib/features/gantt/pageViewBindings';
	import {
		buildWorkspaceInviteUrl,
		consumeJustCreatedWorkspace,
		type VisitedWorkspace
	} from '$lib/features/workspaces/historyStorage';
	import {
		setCachedWorkspaceBootstrap,
		workspaceFiltersStorageKey,
		workspaceProjectStorageKey,
		type WorkspaceBootstrapData
	} from '$lib/features/workspaces/preload';
	import { resolvePollIntervalMs } from '$lib/shared/polling';
	import type { ListColumnWidths, TaskDateRange, ZoomLevel } from '$lib/features/gantt/types';
	import type { UndoTaskUpdate } from '$lib/features/gantt/undo';
	import { tasksStore } from '$lib/stores/tasksStore';
	import { tasksRepo, type Project, type Task, type User } from '$lib/data/tasks/repo';

	type Props = {
		workspace: Workspace;
		initialBootstrap?: WorkspaceBootstrapData;
		isSwitchingWorkspace?: boolean;
		visitedWorkspaces: readonly VisitedWorkspace[];
		onSelectWorkspace: (workspaceId: string) => void;
		onRemoveVisitedWorkspace: (workspaceId: string) => void;
		onWorkspaceUpdated: (workspace: Workspace) => void;
		onWorkspaceCreated: (workspace: Workspace) => void;
		onWorkspaceDeleted: (workspaceId: string) => void;
		onWorkspaceLocked: (reason: string) => void;
	};

	let {
		workspace,
		initialBootstrap,
		isSwitchingWorkspace = false,
		visitedWorkspaces,
		onSelectWorkspace,
		onRemoveVisitedWorkspace,
		onWorkspaceUpdated,
		onWorkspaceCreated,
		onWorkspaceDeleted,
		onWorkspaceLocked
	}: Props = $props();

	const SIDEBAR_STORAGE_KEY = 'simple-gantt:sidebar-collapsed:v1';
	const filtersStorageKey = $derived(workspaceFiltersStorageKey(workspace.id));
	const projectStorageKey = $derived(workspaceProjectStorageKey(workspace.id));

	const DEFAULT_GANTT_SYNC_POLL_INTERVAL_MS = resolvePollIntervalMs(
		15_000,
		'VITE_GANTT_SYNC_POLL_INTERVAL_MS',
		'PUBLIC_GANTT_SYNC_POLL_INTERVAL_MS',
		'VITE_SYNC_POLL_INTERVAL_MS',
		'PUBLIC_SYNC_POLL_INTERVAL_MS'
	);
	const EMPTY_TASK_FORM: TaskFormInput = {
		title: '',
		note: '',
		startDate: '',
		endDate: '',
		progress: 0,
		assigneeIds: [],
		predecessorTaskIds: []
	};
	const DEFAULT_TASK_FILTERS: TaskFilters = {
		query: '',
		assignee: '',
		status: 'all',
		rangeStart: '',
		rangeEnd: ''
	};

	const boot = untrack(() => initialBootstrap);
	let tasks = $state<Task[]>(boot ? [...boot.tasks] : []);
	let projects = $state<Project[]>(boot ? [...boot.projects] : []);
	let users = $state<User[]>(boot ? [...boot.users] : []);
	let selectedProjectId = $state(boot?.selectedProjectId ?? '');
	let selectedTaskId = $state<string | null>(boot ? ensureSelectedTaskId(boot.tasks, null) : null);
	let zoom = $state<ZoomLevel>('day');
	let actionError = $state('');
	let actionSuccess = $state('');

	let isModalOpen = $state(false);
	let isMembersModalOpen = $state(false);
	let isProjectsModalOpen = $state(false);
	let isSettingsModalOpen = $state(false);
	let isWorkspaceSettingsOpen = $state(false);
	let isCreateWorkspaceOpen = $state(false);
	let isSidebarCollapsed = $state(
		typeof localStorage !== 'undefined' && localStorage.getItem(SIDEBAR_STORAGE_KEY) === '1'
	);
	let isMobileSidebarOpen = $state(false);
	let modalMode = $state<ModalMode>('create');
	let taskForm = $state<TaskFormInput>({ ...EMPTY_TASK_FORM });
	let editingTaskId = $state<string | null>(null);
	let formError = $state('');
	let isSubmitting = $state(false);
	let isUndoing = $state(false);
	let isImporting = $state(false);
	let isExporting = $state(false);
	let listColumnWidths = $state<ListColumnWidths>([...LIST_COLUMN_DEFAULT_WIDTHS]);
	let isListColumnAuto = $state(false);

	let taskFilters = $state<TaskFilters>(boot ? { ...boot.filters } : { ...DEFAULT_TASK_FILTERS });
	let isFilterStorageReady = $state(Boolean(boot));
	let isProjectStorageReady = $state(Boolean(boot));
	let isInitialLoadCompleted = $state(Boolean(boot));

	let taskDatePreviews = $state<Record<string, TaskDateRange>>({});
	let pendingImportRows = $state<TaskImportRow[] | null>(null);
	let pendingImportFileName = $state('');
	let pendingMissingAssigneeNames = $state<string[]>([]);
	let lastUndoAction = $state<UndoTaskUpdate | null>(null);
	let scrollToTodayRequest = $state(0);

	let showJustCreatedToast = $state(false);
	let inviteCopied = $state(false);

	const orderedTasks = $derived.by(() => orderTasksForDisplay(tasks));
	const selectedProject = $derived.by(
		() => projects.find((project) => project.id === selectedProjectId) ?? null
	);
	const canExportTasks = $derived.by(
		() => selectedProjectId.length > 0 && orderedTasks.length > 0 && !isExporting
	);
	const hasActiveFilters = $derived.by(() => hasActiveTaskFilters(taskFilters));
	const visibleTasks = $derived.by(() => filterTasksByFilters(orderedTasks, taskFilters));
	const overdueCount = $derived.by(() => visibleTasks.filter((task) => isTaskOverdue(task)).length);

	const selectedTask = $derived.by(() => {
		if (!selectedTaskId) {
			return null;
		}
		return visibleTasks.find((task) => task.id === selectedTaskId) ?? null;
	});
	const taskById = $derived.by(() => indexTasksById(orderedTasks));
	const assigneeNamesByTaskId = $derived.by(() => buildAssigneeNamesByTaskId(orderedTasks, users));
	const activeUsers = $derived.by(() => users.filter((user) => !user.isArchived));
	const filterableUsers = $derived.by(() => {
		const activeUserIds = new Set(activeUsers.map((user) => user.id));
		const assignedUserIds = new Set(orderedTasks.flatMap((task) => task.assigneeIds));
		const extraUsers = users.filter(
			(user) => !activeUserIds.has(user.id) && assignedUserIds.has(user.id)
		);
		return [...activeUsers, ...extraUsers];
	});

	const taskCountByUserId = $derived.by(() => {
		const counts: Record<string, number> = {};
		for (const task of orderedTasks) {
			for (const assigneeId of task.assigneeIds) {
				counts[assigneeId] = (counts[assigneeId] ?? 0) + 1;
			}
		}
		return counts;
	});
	const unassignedTaskCount = $derived.by(
		() => orderedTasks.filter((task) => task.assigneeIds.length === 0).length
	);
	const projectAssigneeIds = $derived.by(
		() => new Set(orderedTasks.flatMap((task) => task.assigneeIds))
	);

	const taskListPaneWidth = $derived(listColumnWidths.reduce((total, width) => total + width, 0));

	function setSidebarCollapsed(nextCollapsed: boolean): void {
		isSidebarCollapsed = nextCollapsed;
		if (typeof localStorage !== 'undefined') {
			localStorage.setItem(SIDEBAR_STORAGE_KEY, nextCollapsed ? '1' : '0');
		}
	}

	async function copyJustCreatedInviteLink(): Promise<void> {
		try {
			await navigator.clipboard.writeText(buildWorkspaceInviteUrl(workspace.id));
			inviteCopied = true;
			setTimeout(() => {
				inviteCopied = false;
			}, 1800);
		} catch {
			isWorkspaceSettingsOpen = true;
		}
	}

	$effect(() => {
		if (!isInitialLoadCompleted) {
			return;
		}
		setCachedWorkspaceBootstrap({
			workspaceId: workspace.id,
			projects,
			users,
			selectedProjectId,
			tasks,
			filters: { ...taskFilters }
		});
	});

	onMount(() => {
		actionError = '';
		showJustCreatedToast = consumeJustCreatedWorkspace(workspace.id);
		if (boot) {
			tasksStore.hydrate?.({
				projectId: boot.selectedProjectId,
				projects: boot.projects,
				users: boot.users,
				tasks: boot.tasks
			});
		} else {
			tasksStore.reset?.();
		}

		return mountGanttPageLifecycle({
			store: tasksStore,
			refreshProject: (projectId) => tasksStore.refresh(projectId),
			filtersStorageKey,
			projectStorageKey,
			defaultSyncPollIntervalMs: DEFAULT_GANTT_SYNC_POLL_INTERVAL_MS,
			skipInitialLoad: Boolean(boot),
			getSyncState: () => ({
				selectedProjectId,
				isSubmitting:
					isSubmitting ||
					isModalOpen ||
					isMembersModalOpen ||
					isProjectsModalOpen ||
					isSettingsModalOpen ||
					isWorkspaceSettingsOpen ||
					isCreateWorkspaceOpen,
				isInitialized: isInitialLoadCompleted
			}),
			onTaskFiltersRestored: (filters) => (taskFilters = { ...filters }),
			onStorageReady: () => {
				isFilterStorageReady = true;
				isProjectStorageReady = true;
			},
			onTasks: (nextTasks) => {
				tasks = nextTasks;
				selectedTaskId = ensureSelectedTaskId(nextTasks, selectedTaskId);
			},
			onProjects: (nextProjects) => (projects = nextProjects),
			onUsers: (nextUsers) => (users = nextUsers),
			onSyncError: (message) => (actionError = message),
			onInitializeSuccess: (projectId) => {
				selectedProjectId = projectId;
				isInitialLoadCompleted = true;
			},
			onInitializeError: (message) => {
				selectedProjectId = '';
				selectedTaskId = null;
				actionError = message === '利用可能なプロジェクトがありません。' ? '' : message;
				isInitialLoadCompleted = true;
			},
			onUnauthorized: () => {
				onWorkspaceLocked('認証が切れました。パスワードを再入力してください。');
			}
		});
	});

	const pageEffects = createGanttPageEffects({
		state: {
			read: () => ({
				visibleTasks,
				selectedTaskId,
				isListColumnAuto,
				orderedTasks,
				users,
				filterableUsers,
				taskFilters,
				hasActiveFilters,
				isFilterStorageReady,
				isProjectStorageReady,
				selectedProjectId,
				taskDatePreviews
			}),
			setSelectedTaskId: (taskId) => (selectedTaskId = taskId),
			setListColumnWidths: (widths) => (listColumnWidths = widths),
			setTaskFilters: (filters) => (taskFilters = filters),
			setTaskDatePreviews: (previews) => (taskDatePreviews = previews)
		},
		storage: {
			getStorage: () => (typeof localStorage === 'undefined' ? undefined : localStorage),
			get filtersStorageKey() {
				return filtersStorageKey;
			},
			get projectStorageKey() {
				return projectStorageKey;
			}
		}
	});

	$effect(pageEffects.syncSelectedTask);
	$effect(pageEffects.syncAutoListColumns);
	$effect(pageEffects.persistTaskFilters);
	$effect(pageEffects.persistSelectedProject);
	$effect(pageEffects.sanitizeAssigneeFilter);
	$effect(pageEffects.trimTaskDatePreviews);

	function clearPendingImport(): void {
		pendingImportRows = null;
		pendingImportFileName = '';
		pendingMissingAssigneeNames = [];
	}

	function closeModal(): void {
		isModalOpen = false;
		formError = '';
		isSubmitting = false;
		editingTaskId = null;
	}

	function jumpToToday(): void {
		scrollToTodayRequest += 1;
	}

	async function handleMembersChanged(): Promise<void> {
		await tasksStore.loadUsers();
	}

	async function handleProjectsChanged(options?: { selectProjectId?: string }): Promise<void> {
		const loadedProjects = await tasksStore.loadProjects();
		if (options?.selectProjectId) {
			await changeProject(options.selectProjectId);
			return;
		}
		if (loadedProjects.length === 0) {
			selectedProjectId = '';
			selectedTaskId = null;
			tasks = [];
			return;
		}
		if (!loadedProjects.some((project) => project.id === selectedProjectId)) {
			await changeProject(loadedProjects[0].id);
		}
	}

	const {
		setZoom,
		resetFilters,
		setListColumnWidths,
		autoFitListColumns,
		selectTask,
		getAssigneeNames,
		getAssigneeSummary,
		hasDependencyViolation,
		getDisplayStart,
		getDisplayEnd
	} = createGanttPageViewBindings({
		state: {
			read: () => ({
				assigneeNamesByTaskId,
				orderedTasks,
				users,
				taskDatePreviews,
				taskById
			}),
			setIsListColumnAuto: (value) => (isListColumnAuto = value),
			setListColumnWidths: (widths) => (listColumnWidths = widths),
			setSelectedTaskId: (taskId) => (selectedTaskId = taskId),
			setTaskFilters: (filters) => (taskFilters = filters),
			setZoom: (nextZoom) => (zoom = nextZoom)
		},
		defaultTaskFilters: DEFAULT_TASK_FILTERS
	});

	const {
		changeProject,
		exportTasks,
		importTasks,
		cancelPendingImport,
		createMissingUsersAndContinue,
		createAssigneeInModal,
		quickCreateTask,
		reorderTasks,
		openCreateModal,
		openEditModal,
		submitTask,
		deleteSelectedTask,
		commitTaskDateRange,
		undoLastChange,
		toggleFormAssignee,
		toggleFormPredecessor,
		setTaskDatePreview,
		clearTaskDatePreview
	} = createGanttPageHandlers({
		state: {
			read: () => ({
				editingTaskId,
				lastUndoAction,
				modalMode,
				orderedTasks,
				pendingImportRows,
				pendingMissingAssigneeNames,
				selectedProjectId,
				selectedProjectName: selectedProject?.name ?? selectedProjectId,
				selectedTask,
				taskById,
				taskDatePreviews,
				taskForm,
				users
			}),
			clearPendingImport,
			closeModal,
			setActionError: (message) => (actionError = message),
			setActionSuccess: (message) => (actionSuccess = message),
			setEditingTaskId: (taskId) => (editingTaskId = taskId),
			setFormError: (message) => (formError = message),
			setIsExporting: (value) => (isExporting = value),
			setIsImporting: (value) => (isImporting = value),
			setIsModalOpen: (value) => (isModalOpen = value),
			setIsSubmitting: (value) => (isSubmitting = value),
			setIsUndoing: (value) => (isUndoing = value),
			setModalMode: (value) => (modalMode = value),
			setPendingImportState: (value) => {
				pendingImportRows = value.rows;
				pendingImportFileName = value.fileName;
				pendingMissingAssigneeNames = value.missingAssigneeNames;
			},
			setSelectedProjectId: (projectId) => (selectedProjectId = projectId),
			setSelectedTaskId: (taskId) => (selectedTaskId = taskId),
			setTaskDatePreviews: (previews) => (taskDatePreviews = previews),
			setTaskForm: (value) => (taskForm = value),
			setUndoAction: (value) => (lastUndoAction = value)
		},
		deps: {
			store: tasksStore,
			createUser: (input) => tasksRepo.createUser(input),
			isBrowser: () => typeof window !== 'undefined',
			confirmDelete: (taskTitle) => window.confirm(`"${taskTitle}" を削除します。よろしいですか？`),
			emptyTaskForm: EMPTY_TASK_FORM
		}
	});

	async function handleDeleteFromInspector(): Promise<void> {
		await deleteSelectedTask();
		closeModal();
	}
</script>

<div class="flex h-screen overflow-hidden bg-white text-zinc-900 select-none">
	<WorkspaceSidebar
		currentWorkspace={workspace}
		{isSwitchingWorkspace}
		{visitedWorkspaces}
		{projects}
		{selectedProjectId}
		activeMemberCount={activeUsers.length}
		isCollapsed={isSidebarCollapsed}
		isMobileOpen={isMobileSidebarOpen}
		onSelectProject={(projectId) => void changeProject(projectId)}
		{onSelectWorkspace}
		{onRemoveVisitedWorkspace}
		onOpenWorkspaceSettings={() => (isWorkspaceSettingsOpen = true)}
		onOpenCreateWorkspace={() => (isCreateWorkspaceOpen = true)}
		onOpenProjects={() => (isProjectsModalOpen = true)}
		onOpenMembers={() => (isMembersModalOpen = true)}
		onOpenSettings={() => (isSettingsModalOpen = true)}
		onToggleCollapse={() => setSidebarCollapsed(!isSidebarCollapsed)}
		onCloseMobile={() => (isMobileSidebarOpen = false)}
	/>

	<div class="flex min-w-0 flex-1 flex-col overflow-hidden">
		<GanttToolbar
			selectedProjectName={selectedProject?.name ?? ''}
			totalTasks={orderedTasks.length}
			matchedTasks={visibleTasks.length}
			{overdueCount}
			users={filterableUsers}
			{taskCountByUserId}
			unassignedCount={unassignedTaskCount}
			query={taskFilters.query}
			assignee={taskFilters.assignee}
			status={taskFilters.status}
			rangeStart={taskFilters.rangeStart}
			rangeEnd={taskFilters.rangeEnd}
			{zoom}
			{hasActiveFilters}
			hasProject={selectedProjectId.length > 0 && projects.length > 0}
			{isSidebarCollapsed}
			importDisabled={selectedProjectId.length === 0 || pendingMissingAssigneeNames.length > 0}
			{isImporting}
			exportDisabled={!canExportTasks}
			{isExporting}
			onOpenMobileSidebar={() => (isMobileSidebarOpen = true)}
			onExpandSidebar={() => setSidebarCollapsed(false)}
			onQueryChange={(value) => (taskFilters.query = value)}
			onAssigneeChange={(value) => (taskFilters.assignee = value)}
			onStatusChange={(value) => (taskFilters.status = value)}
			onRangeStartChange={(value) => (taskFilters.rangeStart = value)}
			onRangeEndChange={(value) => (taskFilters.rangeEnd = value)}
			onResetFilters={resetFilters}
			onJumpToToday={jumpToToday}
			onZoomChange={setZoom}
			onCreate={openCreateModal}
			onImport={(file) => void importTasks(file)}
			onExport={(format) => void exportTasks(format)}
			onAutoFit={autoFitListColumns}
			onOpenSettings={() => (isSettingsModalOpen = true)}
		/>

		<ActionFeedbackBanner {actionError} {actionSuccess} />
		{#if pendingMissingAssigneeNames.length > 0}
			<PendingImportAlert
				fileName={pendingImportFileName}
				missingAssigneeNames={pendingMissingAssigneeNames}
				{isImporting}
				onContinue={() => void createMissingUsersAndContinue()}
				onCancel={cancelPendingImport}
			/>
		{/if}

		<main class="min-h-0 flex-1 overflow-auto bg-white">
			<div
				class="grid min-h-full min-w-0 grid-cols-1 content-start lg:grid-cols-[var(--task-pane-width)_minmax(0,1fr)] lg:content-stretch"
				style={`--task-pane-width: ${taskListPaneWidth}px;`}
			>
				<TaskListPane
					tasks={visibleTasks}
					totalTasks={orderedTasks.length}
					isFiltered={hasActiveFilters}
					hasProject={selectedProjectId.length > 0 && projects.length > 0}
					{selectedTaskId}
					{getDisplayStart}
					{getDisplayEnd}
					{getAssigneeNames}
					{isTaskOverdue}
					{hasDependencyViolation}
					columnWidths={listColumnWidths}
					onSelect={selectTask}
					onEdit={openEditModal}
					onQuickCreate={quickCreateTask}
					onReorder={reorderTasks}
					onColumnWidthsChange={setListColumnWidths}
				/>
				<GanttTimelinePane
					tasks={visibleTasks}
					{selectedTaskId}
					{zoom}
					{scrollToTodayRequest}
					{getAssigneeSummary}
					{isTaskOverdue}
					{hasDependencyViolation}
					onSelect={selectTask}
					onEdit={openEditModal}
					onPreviewChange={setTaskDatePreview}
					onPreviewClear={clearTaskDatePreview}
					onCommitDates={commitTaskDateRange}
				/>
			</div>
		</main>
	</div>

	{#if showJustCreatedToast && lastUndoAction === null}
		<div
			class="motion-toast fixed bottom-4 left-1/2 z-40 flex items-center gap-3 rounded-xl border border-zinc-800 bg-zinc-900 px-4 py-2.5 text-sm text-zinc-100 shadow-lg"
			out:toastOut
			role="status"
			aria-live="polite"
		>
			<span class="text-xs font-medium text-zinc-200">ワークスペースを作成しました</span>
			<button
				type="button"
				class="motion-press inline-flex items-center gap-1.5 rounded-lg bg-teal-600 px-3 py-1 text-xs font-medium text-white transition hover:bg-teal-500"
				onclick={() => void copyJustCreatedInviteLink()}
			>
				<i class={`bi ${inviteCopied ? 'bi-check2' : 'bi-link-45deg'}`} aria-hidden="true"></i>
				<span>{inviteCopied ? 'コピー済み' : '招待リンクをコピー'}</span>
			</button>
			<button
				type="button"
				class="inline-flex h-6 w-6 items-center justify-center rounded text-zinc-400 transition hover:bg-zinc-800 hover:text-white"
				onclick={() => (showJustCreatedToast = false)}
				aria-label="通知を閉じる"
			>
				<i class="bi bi-x text-base" aria-hidden="true"></i>
			</button>
		</div>
	{/if}

	{#if lastUndoAction !== null}
		<div
			class="motion-toast fixed bottom-4 left-1/2 z-40 flex items-center gap-3 rounded-lg bg-zinc-900 px-4 py-2.5 text-sm text-zinc-100 shadow-lg"
			out:toastOut
			role="status"
			aria-live="polite"
		>
			<span>日程を更新しました</span>
			<button
				type="button"
				class="motion-press rounded-md bg-teal-600 px-3 py-1 text-sm font-medium text-white hover:bg-teal-500 disabled:opacity-45"
				onclick={() => void undoLastChange()}
				disabled={isUndoing}
				title="直前の変更を元に戻す"
			>
				{isUndoing ? '戻し中...' : '元に戻す'}
			</button>
			<button
				type="button"
				class="inline-flex h-6 w-6 items-center justify-center rounded text-zinc-400 transition hover:bg-zinc-800 hover:text-white"
				onclick={() => (lastUndoAction = null)}
				aria-label="通知を閉じる"
			>
				<i class="bi bi-x text-base" aria-hidden="true"></i>
			</button>
		</div>
	{/if}

	<TaskInspector
		open={isModalOpen}
		mode={modalMode}
		title={taskForm.title}
		note={taskForm.note}
		startDate={taskForm.startDate}
		endDate={taskForm.endDate}
		progress={taskForm.progress}
		{users}
		{projectAssigneeIds}
		tasks={orderedTasks}
		currentTaskId={editingTaskId}
		assigneeIds={taskForm.assigneeIds}
		predecessorTaskIds={taskForm.predecessorTaskIds}
		error={formError}
		{isSubmitting}
		onClose={closeModal}
		onSubmit={submitTask}
		onDelete={() => void handleDeleteFromInspector()}
		onTitleChange={(value) => (taskForm.title = value)}
		onNoteChange={(value) => (taskForm.note = value)}
		onStartDateChange={(value) => (taskForm.startDate = value)}
		onEndDateChange={(value) => (taskForm.endDate = value)}
		onProgressChange={(value) => (taskForm.progress = value)}
		onToggleAssignee={toggleFormAssignee}
		onCreateUser={createAssigneeInModal}
		onTogglePredecessor={toggleFormPredecessor}
	/>

	<MembersModal
		open={isMembersModalOpen}
		onClose={() => (isMembersModalOpen = false)}
		onChanged={handleMembersChanged}
	/>

	<ProjectsModal
		open={isProjectsModalOpen}
		onClose={() => (isProjectsModalOpen = false)}
		onChanged={handleProjectsChanged}
	/>

	<SettingsModal open={isSettingsModalOpen} onClose={() => (isSettingsModalOpen = false)} />

	<WorkspaceSettingsModal
		open={isWorkspaceSettingsOpen}
		{workspace}
		onClose={() => (isWorkspaceSettingsOpen = false)}
		onUpdated={onWorkspaceUpdated}
		onDeleted={onWorkspaceDeleted}
	/>

	<CreateWorkspaceModal
		open={isCreateWorkspaceOpen}
		onClose={() => (isCreateWorkspaceOpen = false)}
		onCreated={(created) => {
			isCreateWorkspaceOpen = false;
			onWorkspaceCreated(created);
		}}
	/>
</div>
