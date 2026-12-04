import { z } from 'zod';
import { isoDateTimeSchema } from './common';

const workspaceNameSchema = z.string().trim().min(1, 'name は必須です。').max(100);
const workspacePasswordSchema = z
	.string()
	.min(1, 'パスワードは1文字以上で入力してください。')
	.max(128, 'パスワードは128文字以内で入力してください。');

export const workspaceSchema = z.object({
	id: z.string().min(1),
	name: workspaceNameSchema,
	hasPassword: z.boolean(),
	updatedAt: isoDateTimeSchema
});

export const workspaceMetaSchema = workspaceSchema.extend({
	unlocked: z.boolean()
});

export const createWorkspaceSchema = z.object({
	name: workspaceNameSchema,
	password: workspacePasswordSchema.optional()
});

export const updateWorkspaceSchema = z
	.object({
		updatedAt: isoDateTimeSchema,
		name: workspaceNameSchema.optional(),
		password: workspacePasswordSchema.nullable().optional()
	})
	.refine((value) => value.name !== undefined || value.password !== undefined, {
		message: '更新対象の項目がありません。'
	});

export const unlockWorkspaceSchema = z.object({
	password: z.string().min(1, 'パスワードを入力してください。')
});

export type Workspace = z.infer<typeof workspaceSchema>;
export type WorkspaceMeta = z.infer<typeof workspaceMetaSchema>;
export type CreateWorkspaceInput = z.infer<typeof createWorkspaceSchema>;
export type UpdateWorkspaceInput = z.infer<typeof updateWorkspaceSchema>;
export type UnlockWorkspaceInput = z.infer<typeof unlockWorkspaceSchema>;
