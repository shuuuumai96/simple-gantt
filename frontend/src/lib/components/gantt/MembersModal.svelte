<script lang="ts">
	import { tasksRepo, type UserSummary } from '$lib/data/tasks/repo';
	import { backdropOut, modalOut } from '$lib/features/gantt/motion';

	type MemberTab = 'all' | 'active' | 'archived';
	type Props = {
		open: boolean;
		onClose: () => void;
		onChanged: () => Promise<void> | void;
	};

	let { open, onClose, onChanged }: Props = $props();

	let users = $state<UserSummary[]>([]);
	let isLoading = $state(false);
	let isSubmitting = $state(false);
	let error = $state('');
	let success = $state('');

	let createName = $state('');
	let editingUserId = $state<string | null>(null);
	let editingName = $state('');
	let searchQuery = $state('');
	let statusTab = $state<MemberTab>('all');

	const canCreate = $derived(createName.trim().length > 0 && !isSubmitting);
	const activeCount = $derived(users.filter((user) => !user.isArchived).length);
	const archivedCount = $derived(users.filter((user) => user.isArchived).length);

	const filteredUsers = $derived.by(() => {
		const query = searchQuery.trim().toLowerCase();
		return users.filter((user) => {
			if (statusTab === 'active' && user.isArchived) {
				return false;
			}
			if (statusTab === 'archived' && !user.isArchived) {
				return false;
			}
			if (query && !user.name.toLowerCase().includes(query)) {
				return false;
			}
			return true;
		});
	});

	$effect(() => {
		if (!open) {
			createName = '';
			editingUserId = null;
			editingName = '';
			searchQuery = '';
			statusTab = 'all';
			error = '';
			success = '';
			return;
		}
		void loadUsers();
	});

	async function loadUsers(): Promise<void> {
		isLoading = true;
		error = '';
		try {
			users = await tasksRepo.listUserSummaries();
		} catch (loadError) {
			error =
				loadError instanceof Error ? loadError.message : 'メンバー一覧の読み込みに失敗しました。';
		} finally {
			isLoading = false;
		}
	}

	function beginEdit(user: UserSummary): void {
		editingUserId = user.id;
		editingName = user.name;
		error = '';
		success = '';
	}

	function cancelEdit(): void {
		editingUserId = null;
		editingName = '';
	}

	async function submitCreate(event: SubmitEvent): Promise<void> {
		event.preventDefault();
		const name = createName.trim();
		if (!name) {
			error = 'メンバー名は必須です。';
			return;
		}

		isSubmitting = true;
		error = '';
		success = '';
		try {
			await tasksRepo.createUser({ name });
			createName = '';
			success = 'メンバーを追加しました。';
			await loadUsers();
			await onChanged();
		} catch (createError) {
			error = createError instanceof Error ? createError.message : 'メンバー追加に失敗しました。';
		} finally {
			isSubmitting = false;
		}
	}

	async function submitEdit(user: UserSummary): Promise<void> {
		const name = editingName.trim();
		if (!name) {
			error = 'メンバー名は必須です。';
			return;
		}

		isSubmitting = true;
		error = '';
		success = '';
		try {
			await tasksRepo.updateUser(user.id, {
				name,
				updatedAt: user.updatedAt
			});
			success = 'メンバーを更新しました。';
			cancelEdit();
			await loadUsers();
			await onChanged();
		} catch (updateError) {
			error = updateError instanceof Error ? updateError.message : 'メンバー更新に失敗しました。';
		} finally {
			isSubmitting = false;
		}
	}

	async function toggleArchiveUser(user: UserSummary): Promise<void> {
		if (!user.isArchived) {
			if (typeof window === 'undefined') {
				return;
			}
			const confirmed = window.confirm(
				`"${user.name}" をアーカイブします。担当候補から除外されますが、過去の担当履歴は保持されます。よろしいですか？`
			);
			if (!confirmed) {
				return;
			}
		}

		isSubmitting = true;
		error = '';
		success = '';
		try {
			await tasksRepo.updateUser(user.id, {
				isArchived: !user.isArchived,
				updatedAt: user.updatedAt
			});
			success = user.isArchived
				? 'メンバーのアーカイブを解除しました。'
				: 'メンバーをアーカイブしました。';
			await loadUsers();
			await onChanged();
		} catch (archiveError) {
			error = archiveError instanceof Error ? archiveError.message : 'メンバー更新に失敗しました。';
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
			if (event.target === event.currentTarget && !isSubmitting) {
				onClose();
			}
		}}
	>
		<div
			class="motion-modal flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-xl border border-zinc-200 bg-white shadow-xl"
			out:modalOut
			role="dialog"
			aria-modal="true"
			aria-labelledby="members-modal-title"
		>
			<div class="flex items-center justify-between border-b border-zinc-200 px-5 py-4">
				<div>
					<h2 id="members-modal-title" class="text-base font-bold text-zinc-950">メンバー管理</h2>
					<p class="mt-0.5 text-sm text-zinc-500">
						追加したメンバーはすべてのプロジェクトで担当者として選択できます
					</p>
				</div>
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
						<span>新規メンバー名</span>
						<input
							type="text"
							name="createMemberName"
							class="h-10 rounded-md border border-zinc-300 bg-white px-3 text-sm font-normal text-zinc-900 transition placeholder:text-zinc-400 focus:border-teal-700 focus:outline-none"
							placeholder="例: 田中"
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
						<div
							class="inline-flex items-center rounded-md border border-zinc-200 bg-zinc-100/80 p-0.5"
							role="tablist"
							aria-label="メンバーステータス絞り込み"
						>
							<button
								type="button"
								role="tab"
								aria-selected={statusTab === 'all'}
								class={`rounded px-2.5 py-1 text-xs font-medium transition ${
									statusTab === 'all'
										? 'bg-white font-semibold text-zinc-950 shadow-2xs'
										: 'text-zinc-600 hover:text-zinc-950'
								}`}
								onclick={() => (statusTab = 'all')}
							>
								すべて ({users.length})
							</button>
							<button
								type="button"
								role="tab"
								aria-selected={statusTab === 'active'}
								class={`rounded px-2.5 py-1 text-xs font-medium transition ${
									statusTab === 'active'
										? 'bg-white font-semibold text-zinc-950 shadow-2xs'
										: 'text-zinc-600 hover:text-zinc-950'
								}`}
								onclick={() => (statusTab = 'active')}
							>
								有効 ({activeCount})
							</button>
							<button
								type="button"
								role="tab"
								aria-selected={statusTab === 'archived'}
								class={`rounded px-2.5 py-1 text-xs font-medium transition ${
									statusTab === 'archived'
										? 'bg-white font-semibold text-zinc-950 shadow-2xs'
										: 'text-zinc-600 hover:text-zinc-950'
								}`}
								onclick={() => (statusTab = 'archived')}
							>
								アーカイブ ({archivedCount})
							</button>
						</div>

						<div class="relative">
							<i
								class="bi bi-search pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-xs text-zinc-400"
								aria-hidden="true"
							></i>
							<input
								type="search"
								name="memberSearch"
								class="h-8 w-52 rounded-md border border-zinc-300 bg-white pr-3 pl-8 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-teal-700 focus:outline-none"
								placeholder="名前で検索"
								value={searchQuery}
								oninput={(event) => (searchQuery = (event.currentTarget as HTMLInputElement).value)}
								aria-label="メンバー検索"
							/>
						</div>
					</div>

					{#if isLoading}
						<div class="px-4 py-6 text-sm text-zinc-500">読み込み中...</div>
					{:else if users.length === 0}
						<div class="px-4 py-6 text-sm text-zinc-500">メンバーがまだ登録されていません。</div>
					{:else if filteredUsers.length === 0}
						<div class="px-4 py-6 text-sm text-zinc-500">
							検索条件に一致するメンバーがありません。
						</div>
					{:else}
						<div class="max-h-96 overflow-y-auto">
							<table class="min-w-full text-sm">
								<thead
									class="sticky top-0 z-10 border-b border-zinc-200 bg-[#fafafa] text-left text-xs font-semibold text-zinc-600"
								>
									<tr>
										<th class="px-4 py-2.5">名前</th>
										<th class="px-4 py-2.5 text-right">担当タスク</th>
										<th class="px-4 py-2.5 text-right">操作</th>
									</tr>
								</thead>
								<tbody class="divide-y divide-zinc-200/70">
									{#each filteredUsers as user (user.id)}
										<tr class="hover:bg-zinc-50/70">
											<td class="px-4 py-2.5">
												{#if editingUserId === user.id}
													<input
														type="text"
														name="editMemberName"
														class="h-9 w-full rounded-md border border-zinc-300 bg-white px-3 text-sm text-zinc-900 focus:border-teal-700 focus:outline-none"
														value={editingName}
														oninput={(event) =>
															(editingName = (event.currentTarget as HTMLInputElement).value)}
													/>
												{:else}
													<div class="flex items-center gap-2">
														<span class="font-medium text-zinc-900">{user.name}</span>
														{#if user.isArchived}
															<span
																class="rounded bg-zinc-100 px-2 py-0.5 text-xs font-medium text-zinc-600"
															>
																アーカイブ済み
															</span>
														{/if}
													</div>
												{/if}
											</td>
											<td class="px-4 py-2.5 text-right text-zinc-600 tabular-nums">
												{user.taskCount}
											</td>
											<td class="px-4 py-2.5">
												<div class="flex flex-wrap items-center justify-end gap-2">
													{#if editingUserId === user.id}
														<button
															type="button"
															class="rounded-md bg-zinc-900 px-3 py-1.5 text-xs font-medium text-white transition hover:bg-zinc-800 disabled:cursor-not-allowed disabled:opacity-45"
															onclick={() => void submitEdit(user)}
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
															onclick={() => beginEdit(user)}
															disabled={isSubmitting}
														>
															編集
														</button>
														<button
															type="button"
															class={user.isArchived
																? 'rounded-md border border-emerald-300 bg-emerald-50 px-3 py-1.5 text-xs font-medium text-emerald-800 transition hover:bg-emerald-100 disabled:cursor-not-allowed disabled:opacity-45'
																: 'rounded-md border border-zinc-300 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 transition hover:border-amber-300 hover:bg-amber-50 hover:text-amber-900 disabled:cursor-not-allowed disabled:opacity-45'}
															onclick={() => void toggleArchiveUser(user)}
															disabled={isSubmitting}
														>
															{user.isArchived ? '有効に戻す' : 'アーカイブ'}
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
