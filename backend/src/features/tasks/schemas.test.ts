import { describe, expect, it } from 'vitest';
import {
	createTaskSchema,
	importTasksSchema,
	reorderTasksSchema,
	updateTaskSchema
} from './schemas';

describe('task schemas', () => {
	it('should parse valid task payloads', () => {
		expect(
			createTaskSchema.parse({
				title: '実装',
				note: '',
				startDate: '2026-03-01',
				endDate: '2026-03-02',
				progress: 0,
				assigneeIds: ['user-1'],
				predecessorTaskIds: ['task-0', 'task-0']
			})
		).toEqual({
			title: '実装',
			note: '',
			startDate: '2026-03-01',
			endDate: '2026-03-02',
			progress: 0,
			assigneeIds: ['user-1'],
			predecessorTaskIds: ['task-0']
		});
		expect(
			updateTaskSchema.parse({
				title: '更新',
				version: 2
			})
		).toEqual({
			title: '更新',
			version: 2
		});
		expect(reorderTasksSchema.parse({ ids: ['task-1', 'task-2'] })).toEqual({
			ids: ['task-1', 'task-2']
		});
		expect(
			importTasksSchema.parse({
				items: [
					{
						taskId: ' ',
						title: '設計',
						startDate: '2026-03-01',
						endDate: '2026-03-02',
						progress: 10
					},
					{
						taskId: 'task-1',
						title: '実装',
						startDate: '2026-03-03',
						endDate: '2026-03-04',
						progress: 0,
						assigneeIds: ['user-1', 'user-1'],
						predecessorTaskIds: ['task-0', 'task-0']
					}
				]
			})
		).toEqual({
			items: [
				{
					taskId: null,
					title: '設計',
					startDate: '2026-03-01',
					endDate: '2026-03-02',
					progress: 10,
					note: '',
					assigneeIds: [],
					predecessorTaskIds: []
				},
				{
					taskId: 'task-1',
					title: '実装',
					startDate: '2026-03-03',
					endDate: '2026-03-04',
					progress: 0,
					note: '',
					assigneeIds: ['user-1'],
					predecessorTaskIds: ['task-0']
				}
			]
		});
	});

	it('should reject invalid task payloads', () => {
		expect(() =>
			createTaskSchema.parse({
				title: '',
				note: '',
				startDate: '2026-03-01',
				endDate: '2026-03-02',
				progress: 0,
				assigneeIds: [],
				predecessorTaskIds: []
			})
		).toThrow();
		expect(() => updateTaskSchema.parse({ title: '更新', version: 0 })).toThrow();
		expect(() => reorderTasksSchema.parse({ ids: [] })).toThrow();
		expect(() => importTasksSchema.parse({ items: [] })).toThrow();
		expect(() =>
			importTasksSchema.parse({
				items: [
					{
						taskId: 'dup-1',
						title: 'A',
						startDate: '2026-03-01',
						endDate: '2026-03-02',
						progress: 0
					},
					{
						taskId: 'dup-1',
						title: 'B',
						startDate: '2026-03-03',
						endDate: '2026-03-04',
						progress: 0
					}
				]
			})
		).toThrow();
	});
});
