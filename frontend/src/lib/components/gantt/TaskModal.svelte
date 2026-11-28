<script lang="ts">
	import type { Task, User } from '$lib/data/tasks/repo';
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
		allUsers?: readonly User[];
		tasks: readonly Task[];
		currentTaskId: string | null;
		assigneeIds: string[];
		predecessorTaskIds: string[];
		error: string;
		isSubmitting: boolean;
		onClose: () => void;
		onSubmit: (event: SubmitEvent) => void;
		onTitleChange: (value: string) => void;
		onNoteChange: (value: string) => void;
		onStartDateChange: (value: string) => void;
		onEndDateChange: (value: string) => void;
		onProgressChange: (value: number) => void;
		onToggleAssignee: (userId: string) => void;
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
		allUsers,
		tasks,
		currentTaskId,
		assigneeIds,
		predecessorTaskIds,
		error,
		isSubmitting,
		onClose,
		onSubmit,
		onTitleChange,
		onNoteChange,
		onStartDateChange,
		onEndDateChange,
		onProgressChange,
		onToggleAssignee,
		onTogglePredecessor
	}: Props = $props();

	const assigneeOptions = $derived.by(() => {
		const activeMembers = users.filter((user: User) => !user.isArchived);
		const activeMemberIds = new Set(activeMembers.map((user: User) => user.id));
		const fallbackPool = allUsers ?? users;
		const retainedUsers = fallbackPool.filter(
			(user: User) => assigneeIds.includes(user.id) && !activeMemberIds.has(user.id)
		);
		return [
			...activeMembers.map((user: User) => ({ user, suffix: '' })),
			...retainedUsers.map((user: User) => ({
				user,
				suffix: user.isArchived ? ' (アーカイブ済み)' : ' (メンバー外)'
			}))
		];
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
	const selectedPredecessors = $derived.by(() =>
		tasks.filter((task: Task) => predecessorTaskIds.includes(task.id))
	);
</script>

{#if open}
	<div
		class="fixed inset-0 z-40 grid place-items-center bg-slate-900/35 p-4"
		role="presentation"
		onclick={(event) => {
			if (event.target === event.currentTarget) {
				onClose();
			}
		}}
	>
		<div
			class="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-xl border border-slate-300 bg-white p-4 shadow-xl"
			role="dialog"
			aria-modal="true"
			aria-labelledby="task-modal-title"
		>
			<div class="mb-3 flex items-center justify-between">
				<h2 id="task-modal-title" class="text-base font-semibold">
					{mode === 'create' ? 'タスク追加' : 'タスク編集'}
				</h2>
				<button
					type="button"
					class="rounded-md px-2 py-1 text-slate-500 transition hover:bg-slate-100"
					onclick={onClose}
					aria-label="close"
				>
					×
				</button>
			</div>

			<form class="grid gap-3" onsubmit={onSubmit}>
				<label class="grid gap-1 text-sm font-semibold text-slate-700">
					<span>タイトル</span>
					<input
						type="text"
						name="taskTitle"
						class="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-normal text-slate-800 ring-sky-500/40 transition outline-none focus:ring-2"
						value={title}
						oninput={(event) => onTitleChange((event.currentTarget as HTMLInputElement).value)}
						required
					/>
				</label>
				<label class="grid gap-1 text-sm font-semibold text-slate-700">
					<span>メモ</span>
					<textarea
						name="taskNote"
						class="min-h-24 resize-y rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-normal text-slate-800 ring-sky-500/40 transition outline-none focus:ring-2"
						value={note}
						oninput={(event) => onNoteChange((event.currentTarget as HTMLTextAreaElement).value)}
						placeholder="メモを入力"
					></textarea>
				</label>
				<div class="grid gap-3 sm:grid-cols-2">
					<label class="grid gap-1 text-sm font-semibold text-slate-700">
						<span>開始日</span>
						<input
							type="date"
							name="taskStartDate"
							class="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-normal text-slate-800 ring-sky-500/40 transition outline-none focus:ring-2"
							value={startDate}
							oninput={(event) =>
								onStartDateChange((event.currentTarget as HTMLInputElement).value)}
							required
						/>
					</label>
					<label class="grid gap-1 text-sm font-semibold text-slate-700">
						<span>終了日</span>
						<input
							type="date"
							name="taskEndDate"
							class="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-normal text-slate-800 ring-sky-500/40 transition outline-none focus:ring-2"
							value={endDate}
							oninput={(event) => onEndDateChange((event.currentTarget as HTMLInputElement).value)}
							required
						/>
					</label>
				</div>
				<label class="grid gap-1 text-sm font-semibold text-slate-700">
					<span>進捗 (%)</span>
					<input
						type="number"
						name="taskProgress"
						min="0"
						max="100"
						class="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-normal text-slate-800 ring-sky-500/40 transition outline-none focus:ring-2"
						value={progress}
						oninput={(event) =>
							onProgressChange(Number((event.currentTarget as HTMLInputElement).value))}
						required
					/>
				</label>
				<div class="grid gap-1 text-sm font-semibold text-slate-700">
					<span>先行タスク ({predecessorTaskIds.length})</span>
					<div
						class="flex min-h-8 flex-wrap gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1"
					>
						{#if selectedPredecessors.length === 0}
							<span class="text-xs font-normal text-slate-500">なし</span>
						{:else}
							{#each selectedPredecessors as task (task.id)}
								<span
									class="max-w-44 truncate rounded bg-slate-100 px-1.5 py-0.5 text-[11px] font-medium text-slate-700"
								>
									{task.title}
								</span>
							{/each}
						{/if}
					</div>
					<div
						class="grid max-h-32 gap-1.5 overflow-y-auto rounded-lg border border-slate-200 bg-slate-50 p-2"
					>
						{#if availablePredecessors.length === 0}
							<span class="text-xs font-normal text-slate-500">選択可能なタスクがありません</span>
						{:else}
							{#each availablePredecessors as task (task.id)}
								<label class="flex items-center gap-2 text-sm font-normal text-slate-700">
									<input
										type="checkbox"
										name="taskPredecessorTaskIds"
										value={task.id}
										class="h-4 w-4 rounded border-slate-300 text-sky-700 focus:ring-sky-500"
										checked={predecessorTaskIds.includes(task.id)}
										onchange={() => onTogglePredecessor(task.id)}
									/>
									<span class="truncate">
										{task.title} (終了: {task.endDate}, {task.progress}%)
									</span>
								</label>
							{/each}
						{/if}
					</div>
				</div>

				<div class="grid gap-1 text-sm font-semibold text-slate-700">
					<span>担当者 ({assigneeIds.length})</span>
					<div
						class="flex min-h-8 flex-wrap gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1"
					>
						{#if selectedUsers.length === 0}
							<span class="text-xs font-normal text-slate-500">未割り当て</span>
						{:else}
							{#each selectedUsers as user (user.id)}
								<span
									class="max-w-32 truncate rounded bg-sky-100 px-1.5 py-0.5 text-[11px] font-medium text-sky-800"
								>
									{user.label}
								</span>
							{/each}
						{/if}
					</div>
					<div class="grid grid-cols-2 gap-2 rounded-lg border border-slate-200 bg-slate-50 p-2">
						{#each assigneeOptions as entry (entry.user.id)}
							<label class="flex items-center gap-2 text-sm font-normal text-slate-700">
								<input
									type="checkbox"
									name="taskAssigneeIds"
									value={entry.user.id}
									class="h-4 w-4 rounded border-slate-300 text-sky-700 focus:ring-sky-500"
									checked={assigneeIds.includes(entry.user.id)}
									onchange={() => onToggleAssignee(entry.user.id)}
								/>
								<span class="truncate">{entry.user.name}{entry.suffix}</span>
							</label>
						{/each}
					</div>
				</div>

				{#if error}
					<p class="rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-700">{error}</p>
				{/if}

				<div class="mt-1 flex justify-end gap-2">
					<button
						type="button"
						class="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-100"
						onclick={onClose}
					>
						キャンセル
					</button>
					<button
						type="submit"
						class="rounded-lg bg-sky-700 px-4 py-2 text-sm font-semibold text-white transition hover:bg-sky-800 disabled:cursor-not-allowed disabled:opacity-45"
						disabled={isSubmitting}
					>
						{isSubmitting ? '保存中...' : '保存'}
					</button>
				</div>
			</form>
		</div>
	</div>
{/if}
