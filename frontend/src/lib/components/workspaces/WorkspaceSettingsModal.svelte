<script lang="ts">
	import { workspacesRepo, type Workspace } from '$lib/data/workspaces/repo';
	import { backdropOut, modalOut } from '$lib/features/gantt/motion';
	import { buildWorkspaceInviteUrl } from '$lib/features/workspaces/historyStorage';

	type Props = {
		open: boolean;
		workspace: Workspace;
		onClose: () => void;
		onUpdated: (workspace: Workspace) => void;
		onDeleted: (workspaceId: string) => void;
	};

	let { open, workspace, onClose, onUpdated, onDeleted }: Props = $props();

	let nameInput = $state('');
	let newPasswordInput = $state('');
	let showPassword = $state(false);
	let isSubmitting = $state(false);
	let error = $state('');
	let success = $state('');
	let copied = $state(false);
	let showDeleteConfirm = $state(false);
	let deleteConfirmInput = $state('');

	const inviteUrl = $derived(buildWorkspaceInviteUrl(workspace.id));
	const canSaveName = $derived(
		nameInput.trim().length > 0 && nameInput.trim() !== workspace.name && !isSubmitting
	);
	const canSavePassword = $derived(newPasswordInput.length > 0 && !isSubmitting);
	const canDelete = $derived(deleteConfirmInput.trim() === workspace.name && !isSubmitting);

	$effect(() => {
		if (!open) {
			nameInput = '';
			newPasswordInput = '';
			showPassword = false;
			error = '';
			success = '';
			copied = false;
			showDeleteConfirm = false;
			deleteConfirmInput = '';
			isSubmitting = false;
			return;
		}
		nameInput = workspace.name;
	});

	async function copyInviteUrl(): Promise<void> {
		try {
			await navigator.clipboard.writeText(inviteUrl);
			copied = true;
			setTimeout(() => {
				copied = false;
			}, 1800);
		} catch {
			error = 'クリップボードへのコピーに失敗しました。URLを選択してコピーしてください。';
		}
	}

	async function handleSaveName(event: SubmitEvent): Promise<void> {
		event.preventDefault();
		const trimmed = nameInput.trim();
		if (!trimmed) {
			error = 'ワークスペース名は必須です。';
			return;
		}
		isSubmitting = true;
		error = '';
		success = '';
		try {
			const updated = await workspacesRepo.update(workspace.id, {
				updatedAt: workspace.updatedAt,
				name: trimmed
			});
			onUpdated(updated);
			success = 'ワークスペース名を更新しました。';
		} catch (updateError) {
			error = updateError instanceof Error ? updateError.message : '更新に失敗しました。';
		} finally {
			isSubmitting = false;
		}
	}

	async function handleSavePassword(event: SubmitEvent): Promise<void> {
		event.preventDefault();
		if (!newPasswordInput) {
			error = '新しいパスワードを入力してください。';
			return;
		}
		isSubmitting = true;
		error = '';
		success = '';
		try {
			const updated = await workspacesRepo.update(workspace.id, {
				updatedAt: workspace.updatedAt,
				password: newPasswordInput
			});
			newPasswordInput = '';
			showPassword = false;
			onUpdated(updated);
			success = workspace.hasPassword
				? 'パスワードを変更しました。他のメンバーには再入力が求められます。'
				: 'パスワード保護を有効にしました。';
		} catch (updateError) {
			error =
				updateError instanceof Error ? updateError.message : 'パスワードの更新に失敗しました。';
		} finally {
			isSubmitting = false;
		}
	}

	async function handleRemovePassword(): Promise<void> {
		isSubmitting = true;
		error = '';
		success = '';
		try {
			const updated = await workspacesRepo.update(workspace.id, {
				updatedAt: workspace.updatedAt,
				password: null
			});
			newPasswordInput = '';
			onUpdated(updated);
			success = 'パスワード保護を解除しました。';
		} catch (updateError) {
			error =
				updateError instanceof Error ? updateError.message : 'パスワードの解除に失敗しました。';
		} finally {
			isSubmitting = false;
		}
	}

	async function handleDeleteWorkspace(event: SubmitEvent): Promise<void> {
		event.preventDefault();
		if (deleteConfirmInput.trim() !== workspace.name) {
			error = 'ワークスペース名が一致しません。';
			return;
		}
		isSubmitting = true;
		error = '';
		try {
			await workspacesRepo.remove(workspace.id);
			onDeleted(workspace.id);
		} catch (deleteError) {
			error = deleteError instanceof Error ? deleteError.message : '削除に失敗しました。';
			isSubmitting = false;
		}
	}

	function handleKeyDown(event: KeyboardEvent): void {
		if (event.key === 'Escape' && open && !isSubmitting) {
			onClose();
		}
	}
</script>

<svelte:window onkeydown={handleKeyDown} />

{#if open}
	<div
		class="motion-backdrop fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/35 p-4"
		role="presentation"
		out:backdropOut
		onclick={(event) => {
			if (event.target === event.currentTarget && !isSubmitting) {
				onClose();
			}
		}}
	>
		<div
			class="motion-modal flex max-h-[88vh] w-full max-w-[480px] flex-col rounded-2xl border border-zinc-200/90 bg-white shadow-[0_16px_40px_-8px_rgb(0_0_0/0.16)]"
			role="dialog"
			aria-modal="true"
			aria-labelledby="workspace-settings-title"
			out:modalOut
		>
			<div class="flex shrink-0 items-center justify-between border-b border-zinc-100 px-5 py-4">
				<h2
					id="workspace-settings-title"
					class="text-[15px] font-semibold tracking-tight text-zinc-950"
				>
					ワークスペース設定
				</h2>
				<button
					type="button"
					class="inline-flex h-7 w-7 items-center justify-center rounded-md text-zinc-400 transition hover:bg-zinc-100 hover:text-zinc-700"
					aria-label="閉じる"
					onclick={onClose}
				>
					<i class="bi bi-x-lg text-xs" aria-hidden="true"></i>
				</button>
			</div>

			<div class="space-y-5 overflow-y-auto p-5">
				{#if error}
					<div
						class="rounded-lg border border-red-200 bg-red-50/80 px-3 py-2 text-xs text-red-700"
						role="alert"
					>
						{error}
					</div>
				{/if}

				{#if success}
					<div
						class="rounded-lg border border-teal-200 bg-teal-50/70 px-3 py-2 text-xs text-teal-800"
						role="status"
					>
						{success}
					</div>
				{/if}

				<section class="space-y-2">
					<label for="ws-settings-name" class="block text-xs font-medium text-zinc-700">
						ワークスペース名
					</label>
					<form class="flex items-center gap-2" onsubmit={(event) => void handleSaveName(event)}>
						<input
							id="ws-settings-name"
							type="text"
							aria-label="ワークスペース名"
							maxlength="100"
							class="h-9 min-w-0 flex-1 rounded-md border border-zinc-300 bg-white px-3 text-sm text-zinc-900 transition focus:border-teal-700 focus:outline-none"
							bind:value={nameInput}
						/>
						<button
							type="submit"
							class="motion-press h-9 shrink-0 rounded-lg bg-zinc-900 px-3.5 text-xs font-medium text-white shadow-2xs transition hover:bg-zinc-800 disabled:opacity-40"
							disabled={!canSaveName}
						>
							保存
						</button>
					</form>
				</section>

				<section class="rounded-xl border border-zinc-200/80 bg-zinc-50/60 p-3.5">
					<div class="mb-1.5 flex items-center justify-between">
						<h3 class="text-xs font-medium text-zinc-800">招待リンク</h3>
						<span class="text-[11px] text-zinc-400">URLを知っている人のみ参加可能</span>
					</div>
					<div class="flex gap-2">
						<input
							type="text"
							readonly
							value={inviteUrl}
							aria-label="招待リンク"
							class="h-8.5 min-w-0 flex-1 rounded-lg border border-zinc-200 bg-white px-2.5 font-mono text-xs text-zinc-600 focus:border-teal-700 focus:outline-none"
							onclick={(event) => (event.currentTarget as HTMLInputElement).select()}
						/>
						<button
							type="button"
							class="motion-press inline-flex h-8.5 shrink-0 items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 text-xs font-medium text-zinc-700 shadow-2xs transition hover:bg-zinc-50"
							onclick={() => void copyInviteUrl()}
						>
							<i
								class={`bi ${copied ? 'bi-check2 text-teal-700' : 'bi-clipboard text-zinc-500'} text-xs`}
								aria-hidden="true"
							></i>
							<span class={copied ? 'text-teal-700' : ''}>{copied ? 'コピー済み' : 'コピー'}</span>
						</button>
					</div>
				</section>

				<section class="space-y-2.5 border-t border-zinc-100 pt-4">
					<div class="flex items-center justify-between">
						<div>
							<h3 class="text-xs font-medium text-zinc-800">パスワード保護</h3>
							<p class="mt-0.5 text-[11px] text-zinc-500">
								変更すると他メンバーのブラウザでは再入力が必要になります。
							</p>
						</div>
						{#if workspace.hasPassword}
							<span
								class="inline-flex shrink-0 items-center gap-1 rounded-full bg-teal-50 px-2 py-0.5 text-[11px] font-medium text-teal-800 ring-1 ring-teal-200/80"
							>
								<i class="bi bi-lock-fill text-[9px]" aria-hidden="true"></i>
								有効
							</span>
						{:else}
							<span
								class="inline-flex shrink-0 items-center rounded-full bg-zinc-100 px-2 py-0.5 text-[11px] font-medium text-zinc-500"
							>
								未設定
							</span>
						{/if}
					</div>

					<form class="flex gap-2" onsubmit={(event) => void handleSavePassword(event)}>
						<div class="relative min-w-0 flex-1">
							<input
								type={showPassword ? 'text' : 'password'}
								aria-label="新しいパスワード"
								maxlength="128"
								autocomplete="new-password"
								placeholder={workspace.hasPassword
									? '新しいパスワードを入力'
									: '設定するパスワードを入力'}
								class="h-9 w-full rounded-lg border border-zinc-200 bg-zinc-50/50 pr-8 pl-3 text-sm text-zinc-900 transition placeholder:text-zinc-400 focus:border-teal-700 focus:bg-white focus:outline-none"
								bind:value={newPasswordInput}
							/>
							{#if newPasswordInput.length > 0}
								<button
									type="button"
									class="absolute top-1/2 right-2 inline-flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded text-zinc-400 transition hover:text-zinc-700"
									aria-label={showPassword ? 'パスワードを隠す' : 'パスワードを表示'}
									onclick={() => (showPassword = !showPassword)}
								>
									<i
										class={`bi ${showPassword ? 'bi-eye-slash' : 'bi-eye'} text-xs`}
										aria-hidden="true"
									></i>
								</button>
							{/if}
						</div>
						<button
							type="submit"
							class="motion-press h-9 shrink-0 rounded-lg bg-zinc-900 px-3.5 text-xs font-medium text-white shadow-2xs transition hover:bg-zinc-800 disabled:opacity-40"
							disabled={!canSavePassword}
						>
							{workspace.hasPassword ? '変更' : '設定'}
						</button>
					</form>

					{#if workspace.hasPassword}
						<div>
							<button
								type="button"
								class="motion-press text-xs font-medium text-zinc-500 transition hover:text-zinc-900"
								disabled={isSubmitting}
								onclick={() => void handleRemovePassword()}
							>
								パスワード保護を解除する
							</button>
						</div>
					{/if}
				</section>

				<section class="border-t border-zinc-100 pt-4">
					{#if !showDeleteConfirm}
						<div class="flex items-center justify-between gap-3">
							<div>
								<h3 class="text-xs font-medium text-zinc-800">ワークスペースの削除</h3>
								<p class="mt-0.5 text-[11px] text-zinc-500">
									配下のプロジェクト・タスク・メンバーがすべて削除されます。
								</p>
							</div>
							<button
								type="button"
								class="motion-press h-8 shrink-0 rounded-lg border border-red-200 bg-white px-3 text-xs font-medium text-red-600 transition hover:bg-red-50"
								onclick={() => (showDeleteConfirm = true)}
							>
								削除...
							</button>
						</div>
					{:else}
						<form
							class="space-y-3 rounded-xl border border-red-200/90 bg-red-50/40 p-3.5"
							onsubmit={(event) => void handleDeleteWorkspace(event)}
						>
							<p class="text-xs leading-relaxed text-zinc-700">
								元に戻せません。確認のためワークスペース名
								<strong class="font-semibold text-zinc-950">{workspace.name}</strong>
								を入力してください。
							</p>
							<input
								type="text"
								aria-label="削除確認のワークスペース名"
								placeholder={workspace.name}
								class="h-8.5 w-full rounded-lg border border-red-200 bg-white px-3 text-sm text-zinc-900 focus:border-red-500 focus:outline-none"
								bind:value={deleteConfirmInput}
							/>
							<div class="flex items-center justify-end gap-2">
								<button
									type="button"
									class="motion-press h-8 rounded-lg border border-zinc-200 bg-white px-3 text-xs font-medium text-zinc-700 hover:bg-zinc-50"
									disabled={isSubmitting}
									onclick={() => {
										showDeleteConfirm = false;
										deleteConfirmInput = '';
									}}
								>
									キャンセル
								</button>
								<button
									type="submit"
									class="motion-press h-8 rounded-lg bg-red-600 px-3 text-xs font-medium text-white shadow-2xs hover:bg-red-700 disabled:opacity-40"
									disabled={!canDelete}
								>
									{isSubmitting ? '削除中...' : '完全に削除する'}
								</button>
							</div>
						</form>
					{/if}
				</section>
			</div>
		</div>
	</div>
{/if}
