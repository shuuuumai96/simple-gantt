import { z } from 'zod';
import { isoDateSchema, isoDateTimeSchema } from './common';

const taskTitleSchema = z.string().trim().min(1, 'title は必須です。');
const taskProgressSchema = z.number().int().min(0).max(100);
const taskNoteSchema = z.string();
const taskAssigneesSchema = z.array(z.string().min(1)).transform((ids) => [...new Set(ids)]);
const predecessorTaskIdsSchema = z
	.array(z.string().trim().min(1))
	.transform((ids) => [...new Set(ids)]);

export const taskSchema = z.object({
	id: z.string().min(1),
	projectId: z.string().min(1),
	title: taskTitleSchema,
	startDate: isoDateSchema,
	endDate: isoDateSchema,
	progress: taskProgressSchema,
	note: taskNoteSchema,
	sortOrder: z.number().int().min(0),
	version: z.number().int().min(1),
	updatedAt: isoDateTimeSchema,
	assigneeIds: taskAssigneesSchema,
	predecessorTaskIds: predecessorTaskIdsSchema
});

export const createTaskSchema = z
	.object({
		title: taskTitleSchema,
		startDate: isoDateSchema,
		endDate: isoDateSchema,
		progress: taskProgressSchema,
		note: taskNoteSchema.optional().default(''),
		sortOrder: z.number().int().min(0).optional(),
		assigneeIds: taskAssigneesSchema.optional().default([]),
		predecessorTaskIds: predecessorTaskIdsSchema.optional().default([])
	})
	.superRefine((value, ctx) => {
		if (value.startDate > value.endDate) {
			ctx.addIssue({
				code: 'custom',
				path: ['startDate'],
				message: 'startDate は endDate 以下にしてください。'
			});
		}
	});

export const updateTaskSchema = z
	.object({
		version: z.number().int().min(1),
		title: taskTitleSchema.optional(),
		startDate: isoDateSchema.optional(),
		endDate: isoDateSchema.optional(),
		progress: taskProgressSchema.optional(),
		note: taskNoteSchema.optional(),
		sortOrder: z.number().int().min(0).optional(),
		assigneeIds: taskAssigneesSchema.optional(),
		predecessorTaskIds: predecessorTaskIdsSchema.optional()
	})
	.refine(
		(value) =>
			value.title !== undefined ||
			value.startDate !== undefined ||
			value.endDate !== undefined ||
			value.progress !== undefined ||
			value.note !== undefined ||
			value.sortOrder !== undefined ||
			value.assigneeIds !== undefined ||
			value.predecessorTaskIds !== undefined,
		{
			message: '更新対象の項目がありません。'
		}
	);

export const reorderTasksSchema = z
	.object({
		ids: z.array(z.string().min(1)).min(1)
	})
	.superRefine((value, ctx) => {
		if (new Set(value.ids).size !== value.ids.length) {
			ctx.addIssue({
				code: 'custom',
				path: ['ids'],
				message: 'ids に重複があります。'
			});
		}
	});

export const importTaskItemSchema = z
	.object({
		taskId: z
			.string()
			.trim()
			.nullish()
			.transform((value) => (value && value.length > 0 ? value : null)),
		title: taskTitleSchema,
		startDate: isoDateSchema,
		endDate: isoDateSchema,
		progress: taskProgressSchema,
		note: taskNoteSchema.optional().default(''),
		assigneeIds: taskAssigneesSchema.optional().default([]),
		predecessorTaskIds: predecessorTaskIdsSchema.optional().default([])
	})
	.superRefine((value, ctx) => {
		if (value.startDate > value.endDate) {
			ctx.addIssue({
				code: 'custom',
				path: ['startDate'],
				message: 'startDate は endDate 以下にしてください。'
			});
		}
	});

export const importTasksSchema = z
	.object({
		items: z.array(importTaskItemSchema).min(1, '取込対象のタスクがありません。')
	})
	.superRefine((value, ctx) => {
		const seenTaskIds = new Set<string>();
		for (let index = 0; index < value.items.length; index += 1) {
			const taskId = value.items[index]?.taskId;
			if (!taskId) {
				continue;
			}
			if (seenTaskIds.has(taskId)) {
				ctx.addIssue({
					code: 'custom',
					path: ['items', index, 'taskId'],
					message: `taskId "${taskId}" が重複しています。`
				});
			}
			seenTaskIds.add(taskId);
		}
	});

export const importTasksResultSchema = z.object({
	importedCount: z.number().int().min(0),
	createdCount: z.number().int().min(0),
	updatedCount: z.number().int().min(0),
	tasks: z.array(taskSchema)
});

export type Task = z.infer<typeof taskSchema>;
export type CreateTaskInput = z.infer<typeof createTaskSchema>;
export type UpdateTaskInput = z.infer<typeof updateTaskSchema>;
export type ReorderTasksInput = z.infer<typeof reorderTasksSchema>;
export type ImportTaskItem = z.infer<typeof importTaskItemSchema>;
export type ImportTasksInput = z.infer<typeof importTasksSchema>;
export type ImportTasksResult = z.infer<typeof importTasksResultSchema>;
