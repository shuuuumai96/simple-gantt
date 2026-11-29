<script lang="ts">
	import type { Task, User } from '$lib/data/tasks/repo';
	import { drawerOut } from '$lib/features/gantt/motion';
	import { collectUnavailablePredecessorIds } from '$lib/features/gantt/state';

	type ModalMode = 'create' | 'edit';
	type Props = {
		open: boolean;
		mode: ModalMode;
		title: string;
		note: string;
		startDate: string;
		endDate: string;
		progress: number;
		users: readonly User[];
		projectAssigneeIds?: ReadonlySet<string>;
		tasks: readonly Task[];
		currentTaskId: string | null;
		assigneeIds: string[];
		predecessorTaskIds: string[];
		error: string;
		isSubmitting: boolean;
		onClose: () => void;
		onSubmit: (event: SubmitEvent) => void;
		onDelete?: () => void;
		onTitleChange: (value: string) => void;
		onNoteChange: (value: string) => void;
		onStartDateChange: (value: string) => void;
		onEndDateChange: (value: string) => void;
		onProgressChange: (value: number) => void;
		onToggleAssignee: (userId: string) => void;
		onCreateUser?: (name: string) => Promise<void>;
		onTogglePredecessor: (taskId: string) => void;
	};

	let {
		open,
		mode,
		title,
		note,
		startDate,
		endDate,
		progress,
		users,
		projectAssigneeIds,
		tasks,
		currentTaskId,
		assigneeIds,
		predecessorTaskIds,
		error,
		isSubmitting,
		onClose,
		onSubmit,
		onDelete,
		onTitleChange,
		onNoteChange,
		onStartDateChange,
		onEndDateChange,
		onProgressChange,
		onToggleAssignee,
		onCreateUser,
		onTogglePredecessor
	}: Props = $props();

	let newAssigneeName = $state('');
	let assigneeSearchQuery = $state('');
	let predecessorSearchQuery = $state('');
	let isCreatingUser = $state(false);

	$effect(() => {
		if (!open) {
			newAssigneeName = '';
			assigneeSearchQuery = '';
			predecessorSearchQuery = '';
			isCreatingUser = false;
		}
	});

	async function handleCreateAssignee(): Promise<void> {
		const trimmed = newAssigneeName.trim();
		if (!trimmed || !onCreateUser || isCreatingUser) {
			return;
		}
		isCreatingUser = true;
		try {
			await onCreateUser(trimmed);
			newAssigneeName = '';
		} finally {
			isCreatingUser = false;
		}
	}

	const assigneeOptions = $derived.by(() => {
		const activeUsers = users.filter((user: User) => !user.isArchived);
		const activeUserIds = new Set(activeUsers.map((user: User) => user.id));
		const retainedUsers = users.filter(
			(user: User) => assigneeIds.includes(user.id) && !activeUserIds.has(user.id)
		);
		const entries = [
			...activeUsers.map((user: User) => ({ user, suffix: '' })),
			...retainedUsers.map((user: User) => ({
				user,
				suffix: ' (アーカイブ済み)'
			}))
		];

		return entries.sort((a, b) => {
			const aSelected = assigneeIds.includes(a.user.id) ? 0 : 1;
			const bSelected = assigneeIds.includes(b.user.id) ? 0 : 1;
			if (aSelected !== bSelected) {
				return aSelected - bSelected;
			}
			const aInProject = projectAssigneeIds?.has(a.user.id) ? 0 : 1;
			const bInProject = projectAssigneeIds?.has(b.user.id) ? 0 : 1;
			if (aInProject !== bInProject) {
				return aInProject - bInProject;
			}
			return a.user.name.localeCompare(b.user.name, 'ja');
		});
	});

	const filteredAssigneeOptions = $derived.by(() => {
		const query = assigneeSearchQuery.trim().toLowerCase();
		if (!query) {
			return assigneeOptions;
		}
		return assigneeOptions.filter((entry) => entry.user.name.toLowerCase().includes(query));
	});

	const selectedUsers = $derived.by(() =>
		assigneeOptions
			.filter((entry) => assigneeIds.includes(entry.user.id))
			.map((entry) => ({ ...entry.user, label: `${entry.user.name}${entry.suffix}` }))
	);

	const unavailablePredecessorIds = $derived.by(() =>
		collectUnavailablePredecessorIds(tasks, currentTaskId)
	);
	const availablePredecessors = $derived.by(() =>
		tasks.filter((task: Task) => !unavailablePredecessorIds.has(task.id))
	);
	const filteredPredecessors = $derived.by(() => {
		const query = predecessorSearchQuery.trim().toLowerCase();
		if (!query) {
			return availablePredecessors;
		}
		return availablePredecessors.filter((task) => task.title.toLowerCase().includes(query));
	});
	const selectedPredecessors = $derived.by(() =>
		tasks.filter((task: Task) => predecessorTaskIds.includes(task.id))
	);
</script>

{#if open}
	<div
		class="motion-drawer fixed inset-y-0 right-0 z-40 flex w-full max-w-lg flex-col border-l border-zinc-200 bg-white shadow-2xl"
		out:drawerOut
		role="dialog"
		aria-modal="false"
		aria-labelledby="task-inspector-title"
	>
		<div class="flex h-14 shrink-0 items-center justify-between border-b border-zinc-200 px-5">
			<h2 id="task-inspector-title" class="text-base font-bold text-zinc-950">
				{mode === 'create' ? 'タスク追加' : 'タスク詳細'}
			</h2>
			<button
				type="button"
				class="inline-flex h-8 w-8 items-center justify-center rounded-md text-zinc-500 transition hover:bg-zinc-100 hover:text-zinc-900"
				onclick={onClose}
				aria-label="閉じる"
			>
				<i class="bi bi-x-lg text-sm" aria-hidden="true"></i>
			</button>
		</div>

		<form class="flex min-h-0 flex-1 flex-col" onsubmit={onSubmit}>
			<div class="flex-1 space-y-5 overflow-y-auto px-5 py-5">
				<label class="grid gap-1.5 text-sm font-semibold text-zinc-800">
					<span>タイトル</span>
					<input
						type="text"
						name="taskTitle"
						class="h-10 rounded-md border border-zinc-300 bg-white px-3 text-sm font-normal text-zinc-900 transition focus:border-teal-700 focus:outline-none"
						value={title}
						oninput={(event) => onTitleChange((event.currentTarget as HTMLInputElement).value)}
						required
					/>
				</label>

				<div class="grid grid-cols-2 gap-3">
					<label class="grid gap-1.5 text-sm font-semibold text-zinc-800">
						<span>開始日</span>
						<input
							type="date"
							name="taskStartDate"
							class="h-10 rounded-md border border-zinc-300 bg-white px-3 text-sm font-normal text-zinc-900 transition focus:border-teal-700 focus:outline-none"
							value={startDate}
							oninput={(event) =>
								onStartDateChange((event.currentTarget as HTMLInputElement).value)}
							required
						/>
					</label>
					<label class="grid gap-1.5 text-sm font-semibold text-zinc-800">
						<span>終了日</span>
						<input
							type="date"
							name="taskEndDate"
							class="h-10 rounded-md border border-zinc-300 bg-white px-3 text-sm font-normal text-zinc-900 transition focus:border-teal-700 focus:outline-none"
							value={endDate}
							oninput={(event) => onEndDateChange((event.currentTarget as HTMLInputElement).value)}
							required
						/>
					</label>
				</div>

				<div class="grid gap-2 text-sm font-semibold text-zinc-800">
					<div class="flex items-center justify-between">
						<label for="task-progress-number">進捗 (%)</label>
						<span class="text-sm font-semibold text-zinc-900 tabular-nums">
							{progress}%
						</span>
					</div>
					<div class="flex items-center gap-3">
						<input
							type="range"
							min="0"
							max="100"
							step="5"
							class="h-2 flex-1 cursor-pointer accent-teal-700"
							value={progress}
							oninput={(event) =>
								onProgressChange(Number((event.currentTarget as HTMLInputElement).value))}
							aria-label="進捗スライダー"
						/>
						<input
							id="task-progress-number"
							type="number"
							name="taskProgress"
							min="0"
							max="100"
							class="h-9 w-20 rounded-md border border-zinc-300 bg-white px-2.5 text-right text-sm font-normal text-zinc-900 tabular-nums transition focus:border-teal-700 focus:outline-none"
							value={progress}
							oninput={(event) =>
								onProgressChange(Number((event.currentTarget as HTMLInputElement).value))}
							required
						/>
					</div>
				</div>

				<div class="grid gap-2 text-sm font-semibold text-zinc-800">
					<div class="flex items-center justify-between">
						<span>担当者 ({assigneeIds.length})</span>
						<span class="text-xs font-normal text-zinc-500">全 {assigneeOptions.length} 名</span>
					</div>

					<div class="flex min-h-8 flex-wrap items-center gap-1.5">
						{#if selectedUsers.length === 0}
							<span class="text-sm font-normal text-zinc-400">未割り当て</span>
						{:else}
							{#each selectedUsers as user (user.id)}
								<span
									class="inline-flex items-center gap-1 rounded-md border border-teal-700/25 bg-teal-50 px-2.5 py-1 text-xs font-medium text-teal-900"
								>
									<span>{user.label}</span>
									<button
										type="button"
										class="inline-flex h-4 w-4 items-center justify-center rounded text-teal-800/70 transition hover:bg-teal-100 hover:text-teal-950"
										onclick={() => onToggleAssignee(user.id)}
										aria-label={`${user.name} を担当から外す`}
									>
										<i class="bi bi-x text-sm" aria-hidden="true"></i>
									</button>
								</span>
							{/each}
						{/if}
					</div>

					<div class="overflow-hidden rounded-lg border border-zinc-200 bg-white">
						<div class="border-b border-zinc-200 bg-[#fafafa] p-2">
							<div class="relative">
								<i
									class="bi bi-search pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-xs text-zinc-400"
									aria-hidden="true"
								></i>
								<input
									type="search"
									name="assigneeSearchQuery"
									class="h-8 w-full rounded-md border border-zinc-200 bg-white pr-3 pl-8 text-sm font-normal text-zinc-900 placeholder:text-zinc-400 focus:border-teal-700 focus:outline-none"
									placeholder="メンバーを検索..."
									aria-label="担当者を検索"
									value={assigneeSearchQuery}
									oninput={(event) =>
										(assigneeSearchQuery = (event.currentTarget as HTMLInputElement).value)}
								/>
							</div>
						</div>

						<div class="max-h-48 overflow-y-auto p-1.5">
							{#if assigneeOptions.length === 0}
								<p class="px-2.5 py-3 text-sm font-normal text-zinc-500">
									メンバーがまだいません。下の欄から追加できます。
								</p>
							{:else if filteredAssigneeOptions.length === 0}
								<p class="px-2.5 py-3 text-sm font-normal text-zinc-500">
									一致するメンバーがいません。
								</p>
							{:else}
								<div class="grid grid-cols-1 gap-0.5 sm:grid-cols-2">
									{#each filteredAssigneeOptions as entry (entry.user.id)}
										{@const isChecked = assigneeIds.includes(entry.user.id)}
										<label
											class={`flex cursor-pointer items-center gap-2 rounded-md px-2.5 py-1.5 text-sm font-normal transition ${
												isChecked
													? 'bg-teal-50/70 font-medium text-teal-950'
													: 'text-zinc-800 hover:bg-zinc-50'
											}`}
										>
											<input
												type="checkbox"
												name="taskAssigneeIds"
												value={entry.user.id}
												class="h-4 w-4 rounded border-zinc-300 accent-teal-700"
												checked={isChecked}
												onchange={() => onToggleAssignee(entry.user.id)}
											/>
											<span class="truncate">{entry.user.name}{entry.suffix}</span>
										</label>
									{/each}
								</div>
							{/if}
						</div>
					</div>

					{#if onCreateUser}
						<div class="flex items-center gap-2">
							<input
								type="text"
								name="quickCreateAssigneeName"
								class="h-9 min-w-0 flex-1 rounded-md border border-zinc-300 bg-white px-3 text-sm font-normal text-zinc-900 transition placeholder:text-zinc-400 focus:border-teal-700 focus:outline-none"
								placeholder="新しい担当者名を追加"
								value={newAssigneeName}
								oninput={(event) =>
									(newAssigneeName = (event.currentTarget as HTMLInputElement).value)}
								onkeydown={(event) => {
									if (event.key === 'Enter') {
										event.preventDefault();
										void handleCreateAssignee();
									}
								}}
							/>
							<button
								type="button"
								class="h-9 rounded-md border border-zinc-300 bg-white px-3.5 text-sm font-medium text-zinc-800 transition hover:bg-zinc-50 disabled:cursor-not-allowed disabled:opacity-45"
								onclick={() => void handleCreateAssignee()}
								disabled={newAssigneeName.trim().length === 0 || isCreatingUser || isSubmitting}
							>
								{isCreatingUser ? '追加中...' : '追加'}
							</button>
						</div>
					{/if}
				</div>

				<div class="grid gap-2 text-sm font-semibold text-zinc-800">
					<span>先行タスク ({predecessorTaskIds.length})</span>
					{#if selectedPredecessors.length > 0}
						<div class="flex flex-wrap gap-1.5">
							{#each selectedPredecessors as task (task.id)}
								<span
									class="inline-flex max-w-60 items-center gap-1 rounded-md border border-zinc-200 bg-zinc-100 px-2.5 py-1 text-xs font-medium text-zinc-800"
								>
									<span class="truncate">{task.title}</span>
									<button
										type="button"
										class="inline-flex h-4 w-4 shrink-0 items-center justify-center rounded text-zinc-500 transition hover:bg-zinc-200 hover:text-zinc-900"
										onclick={() => onTogglePredecessor(task.id)}
										aria-label={`${task.title} を先行タスクから外す`}
									>
										<i class="bi bi-x text-sm" aria-hidden="true"></i>
									</button>
								</span>
							{/each}
						</div>
					{/if}

					<div class="overflow-hidden rounded-lg border border-zinc-200 bg-white">
						{#if availablePredecessors.length > 5}
							<div class="border-b border-zinc-200 bg-[#fafafa] p-2">
								<div class="relative">
									<i
										class="bi bi-search pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-xs text-zinc-400"
										aria-hidden="true"
									></i>
									<input
										type="search"
										name="predecessorSearchQuery"
										class="h-8 w-full rounded-md border border-zinc-200 bg-white pr-3 pl-8 text-sm font-normal text-zinc-900 placeholder:text-zinc-400 focus:border-teal-700 focus:outline-none"
										placeholder="先行タスクを検索..."
										aria-label="先行タスクを検索"
										value={predecessorSearchQuery}
										oninput={(event) =>
											(predecessorSearchQuery = (event.currentTarget as HTMLInputElement).value)}
									/>
								</div>
							</div>
						{/if}

						<div class="grid max-h-44 gap-0.5 overflow-y-auto p-1.5">
							{#if availablePredecessors.length === 0}
								<span class="px-2.5 py-3 text-sm font-normal text-zinc-500">
									選択可能なタスクがありません
								</span>
							{:else if filteredPredecessors.length === 0}
								<span class="px-2.5 py-3 text-sm font-normal text-zinc-500">
									一致するタスクがありません
								</span>
							{:else}
								{#each filteredPredecessors as task (task.id)}
									{@const isChecked = predecessorTaskIds.includes(task.id)}
									<label
										class={`flex cursor-pointer items-center gap-2 rounded-md px-2.5 py-1.5 text-sm font-normal transition ${
											isChecked
												? 'bg-zinc-100 font-medium text-zinc-950'
												: 'text-zinc-800 hover:bg-zinc-50'
										}`}
									>
										<input
											type="checkbox"
											name="taskPredecessorTaskIds"
											value={task.id}
											class="h-4 w-4 rounded border-zinc-300 accent-teal-700"
											checked={isChecked}
											onchange={() => onTogglePredecessor(task.id)}
										/>
										<span class="min-w-0 flex-1 truncate">{task.title}</span>
										<span class="shrink-0 text-xs text-zinc-500 tabular-nums">
											{task.endDate} · {task.progress}%
										</span>
									</label>
								{/each}
							{/if}
						</div>
					</div>
				</div>

				<label class="grid gap-1.5 text-sm font-semibold text-zinc-800">
					<span>メモ</span>
					<textarea
						name="taskNote"
						class="min-h-28 resize-y rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm font-normal text-zinc-900 transition placeholder:text-zinc-400 focus:border-teal-700 focus:outline-none"
						value={note}
						oninput={(event) => onNoteChange((event.currentTarget as HTMLTextAreaElement).value)}
						placeholder="メモを入力"
					></textarea>
				</label>

				{#if error}
					<p class="rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-800">
						{error}
					</p>
				{/if}
			</div>

			<div
				class="flex shrink-0 items-center justify-between border-t border-zinc-200 bg-[#fafafa] px-5 py-3.5"
			>
				<div>
					{#if mode === 'edit' && onDelete}
						<button
							type="button"
							class="motion-press rounded-md px-3 py-2 text-sm font-medium text-rose-700 hover:bg-rose-50 disabled:cursor-not-allowed disabled:opacity-45"
							onclick={onDelete}
							disabled={isSubmitting}
						>
							タスクを削除
						</button>
					{/if}
				</div>
				<div class="flex items-center gap-2">
					<button
						type="button"
						class="motion-press h-9 rounded-md border border-zinc-300 bg-white px-4 text-sm font-medium text-zinc-700 hover:bg-zinc-50"
						onclick={onClose}
					>
						キャンセル
					</button>
					<button
						type="submit"
						class="motion-press h-9 rounded-md bg-zinc-900 px-4 text-sm font-medium text-white hover:bg-zinc-800 disabled:cursor-not-allowed disabled:opacity-45"
						disabled={isSubmitting}
					>
						{isSubmitting ? '保存中...' : '保存'}
					</button>
				</div>
			</div>
		</form>
	</div>
{/if}
