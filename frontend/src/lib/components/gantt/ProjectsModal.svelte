<script lang="ts">
	import { tasksRepo, type ProjectSummary } from '$lib/data/tasks/repo';
	import { backdropOut, modalOut } from '$lib/features/gantt/motion';

	type Props = {
		open: boolean;
		onClose: () => void;
		onChanged: (options?: { selectProjectId?: string }) => Promise<void> | void;
	};

	let { open, onClose, onChanged }: Props = $props();

	let projects = $state<ProjectSummary[]>([]);
	let isLoading = $state(false);
	let isSubmitting = $state(false);
	let error = $state('');
	let success = $state('');

	let createName = $state('');
	let editingProjectId = $state<string | null>(null);
	let editingName = $state('');
	let searchQuery = $state('');
	let pendingDeleteProject = $state<ProjectSummary | null>(null);
	let deleteProjectNameInput = $state('');
	let deleteDialogError = $state('');

	const canCreate = $derived(createName.trim().length > 0 && !isSubmitting);
	const filteredProjects = $derived.by(() => {
		const query = searchQuery.trim().toLowerCase();
		if (!query) {
			return projects;
		}
		return projects.filter((project) => project.name.toLowerCase().includes(query));
	});

	$effect(() => {
		if (!open) {
			createName = '';
			editingProjectId = null;
			editingName = '';
			searchQuery = '';
			pendingDeleteProject = null;
			deleteProjectNameInput = '';
			deleteDialogError = '';
			error = '';
			success = '';
			return;
		}
		void loadProjects();
	});

	async function loadProjects(): Promise<void> {
		isLoading = true;
		error = '';
		try {
			projects = await tasksRepo.listProjectSummaries();
		} catch (loadError) {
			error =
				loadError instanceof Error
					? loadError.message
					: 'プロジェクト一覧の読み込みに失敗しました。';
		} finally {
			isLoading = false;
		}
	}

	function beginEdit(project: ProjectSummary): void {
		editingProjectId = project.id;
		editingName = project.name;
		error = '';
		success = '';
	}

	function cancelEdit(): void {
		editingProjectId = null;
		editingName = '';
	}

	function findProjectIndex(projectId: string): number {
		return projects.findIndex((project) => project.id === projectId);
	}

	async function submitCreate(event: SubmitEvent): Promise<void> {
		event.preventDefault();
		const name = createName.trim();
		if (!name) {
			error = 'プロジェクト名は必須です。';
			return;
		}

		isSubmitting = true;
		error = '';
		success = '';
		try {
			const created = await tasksRepo.createProject({ name });
			createName = '';
			success = 'プロジェクトを作成しました。';
			await loadProjects();
			await onChanged({ selectProjectId: created.id });
		} catch (createError) {
			error =
				createError instanceof Error ? createError.message : 'プロジェクト作成に失敗しました。';
		} finally {
			isSubmitting = false;
		}
	}

	async function submitEdit(project: ProjectSummary): Promise<void> {
		const name = editingName.trim();
		if (!name) {
			error = 'プロジェクト名は必須です。';
			return;
		}

		isSubmitting = true;
		error = '';
		success = '';
		try {
			await tasksRepo.updateProject(project.id, {
				name,
				updatedAt: project.updatedAt
			});
			success = 'プロジェクトを更新しました。';
			cancelEdit();
			await loadProjects();
			await onChanged();
		} catch (updateError) {
			error =
				updateError instanceof Error ? updateError.message : 'プロジェクト更新に失敗しました。';
		} finally {
			isSubmitting = false;
		}
	}

	async function moveProject(projectId: string, direction: 'up' | 'down'): Promise<void> {
		const index = findProjectIndex(projectId);
		if (index < 0) {
			return;
		}
		const targetIndex = direction === 'up' ? index - 1 : index + 1;
		if (targetIndex < 0 || targetIndex >= projects.length) {
			return;
		}

		const reorderedIds = projects.map((project) => project.id);
		[reorderedIds[index], reorderedIds[targetIndex]] = [
			reorderedIds[targetIndex],
			reorderedIds[index]
		];

		isSubmitting = true;
		error = '';
		success = '';
		try {
			await tasksRepo.reorderProjects(reorderedIds);
			success = '並び順を更新しました。';
			await loadProjects();
			await onChanged();
		} catch (reorderError) {
			error = reorderError instanceof Error ? reorderError.message : '並び順の更新に失敗しました。';
		} finally {
			isSubmitting = false;
		}
	}

	function beginDeleteProject(project: ProjectSummary): void {
		pendingDeleteProject = project;
		deleteProjectNameInput = '';
		deleteDialogError = '';
	}

	function closeDeleteDialog(): void {
		pendingDeleteProject = null;
		deleteProjectNameInput = '';
		deleteDialogError = '';
	}

	async function confirmDeleteProject(): Promise<void> {
		const project = pendingDeleteProject;
		if (!project) {
			return;
		}
		if (deleteProjectNameInput !== project.name) {
			deleteDialogError = 'プロジェクト名が一致しません。';
			return;
		}

		isSubmitting = true;
		error = '';
		success = '';
		deleteDialogError = '';
		try {
			await tasksRepo.removeProject(project.id);
			closeDeleteDialog();
			success = 'プロジェクトを削除しました。';
			await loadProjects();
			await onChanged();
		} catch (removeError) {
			error =
				removeError instanceof Error ? removeError.message : 'プロジェクト削除に失敗しました。';
		} finally {
			isSubmitting = false;
		}
	}
</script>

{#if open}
	<div
		class="motion-backdrop fixed inset-0 z-50 grid place-items-center bg-zinc-950/40 p-4"
		out:backdropOut
		role="presentation"
		onclick={(event) => {
			if (event.target === event.currentTarget && !isSubmitting && !pendingDeleteProject) {
				onClose();
			}
		}}
	>
		<div
			class="motion-modal flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-xl border border-zinc-200 bg-white shadow-xl"
			out:modalOut
			role="dialog"
			aria-modal="true"
			aria-labelledby="projects-modal-title"
		>
			<div class="flex items-center justify-between border-b border-zinc-200 px-5 py-4">
				<h2 id="projects-modal-title" class="text-base font-bold text-zinc-950">
					プロジェクト管理
				</h2>
				<button
					type="button"
					class="inline-flex h-8 w-8 items-center justify-center rounded-md text-zinc-500 transition hover:bg-zinc-100 hover:text-zinc-900 disabled:cursor-not-allowed disabled:opacity-45"
					onclick={onClose}
					disabled={isSubmitting}
					aria-label="閉じる"
				>
					<i class="bi bi-x-lg text-sm" aria-hidden="true"></i>
				</button>
			</div>

			<div class="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-5">
				<form class="flex flex-wrap items-end gap-2.5" onsubmit={submitCreate}>
					<label class="grid min-w-52 flex-1 gap-1.5 text-sm font-semibold text-zinc-800">
						<span>新規プロジェクト名</span>
						<input
							type="text"
							name="createProjectName"
							class="h-10 rounded-md border border-zinc-300 bg-white px-3 text-sm font-normal text-zinc-900 transition placeholder:text-zinc-400 focus:border-teal-700 focus:outline-none"
							placeholder="例: Webサイト刷新"
							value={createName}
							oninput={(event) => (createName = (event.currentTarget as HTMLInputElement).value)}
						/>
					</label>
					<button
						type="submit"
						class="motion-press h-10 rounded-md bg-zinc-900 px-4 text-sm font-medium text-white hover:bg-zinc-800 disabled:cursor-not-allowed disabled:opacity-45"
						disabled={!canCreate}
					>
						追加
					</button>
				</form>

				{#if error}
					<p class="rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-800">
						{error}
					</p>
				{/if}
				{#if success}
					<p
						class="rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-800"
					>
						{success}
					</p>
				{/if}

				<div class="flex min-h-0 flex-col overflow-hidden rounded-lg border border-zinc-200">
					<div
						class="flex flex-wrap items-center justify-between gap-2.5 border-b border-zinc-200 bg-[#fafafa] px-4 py-2.5"
					>
						<span class="text-sm font-semibold text-zinc-700">
							プロジェクト一覧 ({projects.length})
						</span>
						<div class="relative">
							<i
								class="bi bi-search pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-xs text-zinc-400"
								aria-hidden="true"
							></i>
							<input
								type="search"
								name="projectSearch"
								class="h-8 w-52 rounded-md border border-zinc-300 bg-white pr-3 pl-8 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-teal-700 focus:outline-none"
								placeholder="プロジェクト名で検索"
								value={searchQuery}
								oninput={(event) => (searchQuery = (event.currentTarget as HTMLInputElement).value)}
								aria-label="プロジェクト検索"
							/>
						</div>
					</div>

					{#if isLoading}
						<div class="px-4 py-6 text-sm text-zinc-500">読み込み中...</div>
					{:else if projects.length === 0}
						<div class="px-4 py-6 text-sm text-zinc-500">プロジェクトがありません。</div>
					{:else if filteredProjects.length === 0}
						<div class="px-4 py-6 text-sm text-zinc-500">
							検索条件に一致するプロジェクトがありません。
						</div>
					{:else}
						<div class="max-h-96 overflow-y-auto">
							<table class="min-w-full text-sm">
								<thead
									class="sticky top-0 z-10 border-b border-zinc-200 bg-[#fafafa] text-left text-xs font-semibold text-zinc-600"
								>
									<tr>
										<th class="px-4 py-2.5">名前</th>
										<th class="px-4 py-2.5 text-right">タスク</th>
										<th class="px-4 py-2.5 text-right">操作</th>
									</tr>
								</thead>
								<tbody class="divide-y divide-zinc-200/70">
									{#each filteredProjects as project (project.id)}
										<tr class="hover:bg-zinc-50/70">
											<td class="px-4 py-2.5">
												{#if editingProjectId === project.id}
													<input
														type="text"
														name="editProjectName"
														class="h-9 w-full rounded-md border border-zinc-300 bg-white px-3 text-sm text-zinc-900 focus:border-teal-700 focus:outline-none"
														value={editingName}
														oninput={(event) =>
															(editingName = (event.currentTarget as HTMLInputElement).value)}
													/>
												{:else}
													<span class="font-medium text-zinc-900">{project.name}</span>
												{/if}
											</td>
											<td class="px-4 py-2.5 text-right text-zinc-600 tabular-nums">
												{project.taskCount}
											</td>
											<td class="px-4 py-2.5">
												<div class="flex flex-wrap items-center justify-end gap-1.5">
													<button
														type="button"
														class="rounded-md border border-zinc-300 bg-white px-2.5 py-1.5 text-xs font-medium text-zinc-700 transition hover:bg-zinc-50 disabled:cursor-not-allowed disabled:opacity-45"
														onclick={() => void moveProject(project.id, 'up')}
														disabled={findProjectIndex(project.id) === 0 || isSubmitting}
														aria-label="move up"
													>
														↑
													</button>
													<button
														type="button"
														class="rounded-md border border-zinc-300 bg-white px-2.5 py-1.5 text-xs font-medium text-zinc-700 transition hover:bg-zinc-50 disabled:cursor-not-allowed disabled:opacity-45"
														onclick={() => void moveProject(project.id, 'down')}
														disabled={findProjectIndex(project.id) === projects.length - 1 ||
															isSubmitting}
														aria-label="move down"
													>
														↓
													</button>
													{#if editingProjectId === project.id}
														<button
															type="button"
															class="rounded-md bg-zinc-900 px-3 py-1.5 text-xs font-medium text-white transition hover:bg-zinc-800 disabled:cursor-not-allowed disabled:opacity-45"
															onclick={() => void submitEdit(project)}
															disabled={editingName.trim().length === 0 || isSubmitting}
														>
															保存
														</button>
														<button
															type="button"
															class="rounded-md border border-zinc-300 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 transition hover:bg-zinc-50"
															onclick={cancelEdit}
														>
															取消
														</button>
													{:else}
														<button
															type="button"
															class="rounded-md border border-zinc-300 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 transition hover:bg-zinc-50 disabled:cursor-not-allowed disabled:opacity-45"
															onclick={() => beginEdit(project)}
															disabled={isSubmitting}
														>
															編集
														</button>
														<button
															type="button"
															class="rounded-md border border-zinc-300 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 transition hover:border-rose-300 hover:bg-rose-50 hover:text-rose-700 disabled:cursor-not-allowed disabled:opacity-45"
															onclick={() => beginDeleteProject(project)}
															disabled={isSubmitting}
														>
															削除
														</button>
													{/if}
												</div>
											</td>
										</tr>
									{/each}
								</tbody>
							</table>
						</div>
					{/if}
				</div>
			</div>
		</div>
	</div>
{/if}

{#if pendingDeleteProject}
	<div
		class="motion-backdrop fixed inset-0 z-50 grid place-items-center bg-zinc-950/50 p-4"
		out:backdropOut
		role="presentation"
		onclick={(event) => {
			if (event.target === event.currentTarget && !isSubmitting) {
				closeDeleteDialog();
			}
		}}
	>
		<div
			class="motion-modal w-full max-w-md rounded-xl border border-zinc-200 bg-white p-5 shadow-xl"
			out:modalOut
			role="dialog"
			aria-modal="true"
			aria-labelledby="delete-project-dialog-title"
		>
			<div class="mb-3 flex items-center justify-between">
				<h2 id="delete-project-dialog-title" class="text-base font-bold text-zinc-950">
					プロジェクトを削除
				</h2>
				<button
					type="button"
					class="inline-flex h-8 w-8 items-center justify-center rounded-md text-zinc-500 transition hover:bg-zinc-100 hover:text-zinc-900 disabled:cursor-not-allowed disabled:opacity-45"
					onclick={closeDeleteDialog}
					disabled={isSubmitting}
					aria-label="close delete dialog"
				>
					<i class="bi bi-x-lg text-sm" aria-hidden="true"></i>
				</button>
			</div>
			<div class="grid gap-3.5">
				<p class="text-sm text-zinc-700">
					この操作は取り消せません。削除を続行するには、
					<span class="rounded bg-zinc-100 px-1.5 py-0.5 font-semibold text-zinc-950">
						{pendingDeleteProject.name}
					</span>
					を入力してください。
				</p>
				{#if pendingDeleteProject.taskCount > 0}
					<p
						class="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900"
					>
						このプロジェクトの {pendingDeleteProject.taskCount} 件のタスクも削除されます。
					</p>
				{/if}
				<label class="grid gap-1.5 text-sm font-semibold text-zinc-800">
					<span>プロジェクト名</span>
					<input
						type="text"
						name="deleteProjectConfirmName"
						class="h-10 rounded-md border border-zinc-300 bg-white px-3 text-sm font-normal text-zinc-900 focus:border-teal-700 focus:outline-none"
						value={deleteProjectNameInput}
						oninput={(event) => {
							deleteProjectNameInput = (event.currentTarget as HTMLInputElement).value;
							deleteDialogError = '';
						}}
						placeholder={pendingDeleteProject.name}
					/>
				</label>
				{#if deleteDialogError}
					<p class="rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-800">
						{deleteDialogError}
					</p>
				{/if}
				<div class="mt-1 flex justify-end gap-2">
					<button
						type="button"
						class="h-9 rounded-md border border-zinc-300 bg-white px-4 text-sm font-medium text-zinc-700 transition hover:bg-zinc-50 disabled:cursor-not-allowed disabled:opacity-45"
						onclick={closeDeleteDialog}
						disabled={isSubmitting}
					>
						キャンセル
					</button>
					<button
						type="button"
						class="motion-press h-9 rounded-md bg-rose-700 px-4 text-sm font-medium text-white hover:bg-rose-800 disabled:cursor-not-allowed disabled:opacity-45"
						onclick={() => void confirmDeleteProject()}
						disabled={isSubmitting || deleteProjectNameInput !== pendingDeleteProject.name}
					>
						削除を確定
					</button>
				</div>
			</div>
		</div>
	</div>
{/if}
