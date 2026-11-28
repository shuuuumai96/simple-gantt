<script lang="ts">
	import { tasksRepo, type UserSummary } from '$lib/data/tasks/repo';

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

	const canCreate = $derived(createName.trim().length > 0 && !isSubmitting);
	const filteredUsers = $derived.by(() => {
		const query = searchQuery.trim().toLowerCase();
		if (!query) {
			return users;
		}
		return users.filter((user) => user.name.toLowerCase().includes(query));
	});

	$effect(() => {
		if (!open) {
			createName = '';
			editingUserId = null;
			editingName = '';
			searchQuery = '';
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
		class="fixed inset-0 z-40 grid place-items-center bg-slate-900/35 p-4"
		role="presentation"
		onclick={(event) => {
			if (event.target === event.currentTarget && !isSubmitting) {
				onClose();
			}
		}}
	>
		<div
			class="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-slate-300 bg-white shadow-xl"
			role="dialog"
			aria-modal="true"
			aria-labelledby="members-modal-title"
		>
			<div class="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
				<div>
					<h2 id="members-modal-title" class="text-base font-semibold text-slate-900">メンバー</h2>
					<p class="text-xs text-slate-500">
						追加したメンバーはすべてのプロジェクトで担当者として選択できます
					</p>
				</div>
				<button
					type="button"
					class="rounded-md px-2 py-1 text-slate-500 transition hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-45"
					onclick={onClose}
					disabled={isSubmitting}
					aria-label="閉じる"
				>
					×
				</button>
			</div>

			<div class="flex-1 space-y-4 overflow-y-auto p-5">
				<form class="flex flex-wrap items-end gap-2" onsubmit={submitCreate}>
					<label class="grid min-w-48 flex-1 gap-1 text-sm font-semibold text-slate-700">
						<span>新規メンバー名</span>
						<input
							type="text"
							name="createMemberName"
							class="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-normal text-slate-800 ring-slate-400/35 transition outline-none focus:ring-2"
							placeholder="例: 田中"
							value={createName}
							oninput={(event) => (createName = (event.currentTarget as HTMLInputElement).value)}
						/>
					</label>
					<button
						type="submit"
						class="h-10 rounded-xl bg-slate-800 px-4 text-sm font-semibold text-stone-50 transition hover:bg-slate-900 disabled:cursor-not-allowed disabled:opacity-45"
						disabled={!canCreate}
					>
						追加
					</button>
				</form>

				{#if error}
					<p class="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700">{error}</p>
				{/if}
				{#if success}
					<p class="rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-700">{success}</p>
				{/if}

				<div class="overflow-hidden rounded-xl border border-slate-200">
					<div
						class="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-stone-50/70 px-4 py-2.5"
					>
						<span class="text-xs font-semibold text-slate-600">メンバー一覧 ({users.length})</span>
						<input
							type="search"
							name="memberSearch"
							class="w-48 rounded-lg border border-slate-200 bg-white px-3 py-1 text-sm text-slate-800 ring-slate-400/35 transition outline-none focus:ring-2"
							placeholder="名前で検索"
							value={searchQuery}
							oninput={(event) => (searchQuery = (event.currentTarget as HTMLInputElement).value)}
							aria-label="メンバー検索"
						/>
					</div>

					{#if isLoading}
						<div class="px-4 py-6 text-sm text-slate-500">読み込み中...</div>
					{:else if users.length === 0}
						<div class="px-4 py-6 text-sm text-slate-500">メンバーがまだ登録されていません。</div>
					{:else if filteredUsers.length === 0}
						<div class="px-4 py-6 text-sm text-slate-500">
							検索条件に一致するメンバーがありません。
						</div>
					{:else}
						<table class="min-w-full text-sm">
							<thead
								class="bg-stone-50 text-left text-[11px] tracking-[0.14em] text-slate-400 uppercase"
							>
								<tr>
									<th class="px-4 py-2">名前</th>
									<th class="px-4 py-2 text-right">担当タスク</th>
									<th class="px-4 py-2 text-right">操作</th>
								</tr>
							</thead>
							<tbody>
								{#each filteredUsers as user (user.id)}
									<tr class="border-t border-slate-200">
										<td class="px-4 py-2">
											{#if editingUserId === user.id}
												<input
													type="text"
													name="editMemberName"
													class="w-full rounded-lg border border-slate-200 bg-white px-3 py-1 text-sm ring-slate-400/35 transition outline-none focus:ring-2"
													value={editingName}
													oninput={(event) =>
														(editingName = (event.currentTarget as HTMLInputElement).value)}
												/>
											{:else}
												<div class="flex items-center gap-2">
													<span class="font-medium text-slate-800">{user.name}</span>
													{#if user.isArchived}
														<span
															class="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600"
														>
															アーカイブ済み
														</span>
													{/if}
												</div>
											{/if}
										</td>
										<td class="px-4 py-2 text-right text-slate-600 tabular-nums">
											{user.taskCount}
										</td>
										<td class="px-4 py-2">
											<div class="flex flex-wrap items-center justify-end gap-2">
												{#if editingUserId === user.id}
													<button
														type="button"
														class="rounded-lg bg-slate-800 px-3 py-1 text-xs font-semibold text-stone-50 transition hover:bg-slate-900 disabled:cursor-not-allowed disabled:opacity-45"
														onclick={() => void submitEdit(user)}
														disabled={editingName.trim().length === 0 || isSubmitting}
													>
														保存
													</button>
													<button
														type="button"
														class="rounded-lg border border-slate-200 bg-white px-3 py-1 text-xs font-medium text-slate-700 transition hover:bg-stone-50"
														onclick={cancelEdit}
													>
														取消
													</button>
												{:else}
													<button
														type="button"
														class="rounded-lg border border-slate-200 bg-white px-3 py-1 text-xs font-medium text-slate-700 transition hover:bg-stone-50 disabled:cursor-not-allowed disabled:opacity-45"
														onclick={() => beginEdit(user)}
														disabled={isSubmitting}
													>
														編集
													</button>
													<button
														type="button"
														class={user.isArchived
															? 'rounded-lg border border-emerald-200 bg-emerald-50/70 px-3 py-1 text-xs font-medium text-emerald-700 transition hover:bg-emerald-100/70 disabled:cursor-not-allowed disabled:opacity-45'
															: 'rounded-lg border border-slate-200 bg-white px-3 py-1 text-xs font-medium text-slate-700 transition hover:border-amber-200 hover:bg-amber-50/70 hover:text-amber-800 disabled:cursor-not-allowed disabled:opacity-45'}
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
					{/if}
				</div>
			</div>
		</div>
	</div>
{/if}
