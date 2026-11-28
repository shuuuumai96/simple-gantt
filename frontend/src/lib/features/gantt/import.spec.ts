import { describe, expect, it, vi } from 'vitest';
import type { Task, User } from '$lib/data/tasks/repo';
import {
	planTaskImport,
	parseTaskImportFile,
	TaskImportContractError,
	parseTaskImportCsv,
	parseTaskImportSheetData,
	toTaskImportItems
} from './import';

const xlsxMocks = vi.hoisted(() => ({
	read: vi.fn(),
	sheetToJson: vi.fn()
}));

vi.mock('xlsx', () => ({
	read: xlsxMocks.read,
	utils: {
		sheet_to_json: xlsxMocks.sheetToJson
	}
}));

const users: User[] = [
	{ id: 'user-1', name: '伊藤', isArchived: false, updatedAt: '2026-02-20T00:00:00.000Z' },
	{ id: 'user-2', name: '佐藤', isArchived: false, updatedAt: '2026-02-20T00:00:00.000Z' }
];

function taskFixture(partial: Partial<Task> = {}): Task {
	return {
		id: 'existing-task',
		projectId: 'project-1',
		title: '既存タスク',
		note: '',
		startDate: '2026-02-18',
		endDate: '2026-02-19',
		progress: 100,
		sortOrder: 0,
		version: 1,
		updatedAt: '2026-02-20T00:00:00.000Z',
		assigneeIds: [],
		predecessorTaskIds: [],
		...partial
	};
}

describe('task import helpers', () => {
	it('parseTaskImportCsv should parse UTF-8 BOM and escaped csv cells', () => {
		const csv = [
			'\uFEFFタスクID,タイトル,開始日,終了日,進捗(%),担当者,先行タスクID,メモ',
			'task-1,要件確認,2026-02-20,2026-02-21,40,"伊藤, 佐藤",,"相談, ""要確認"""',
			'task-2,実装,2026-02-22,2026-02-23,20,未割り当て,task-1,'
		].join('\r\n');

		const rows = parseTaskImportCsv(csv);
		expect(rows).toEqual([
			{
				rowNumber: 2,
				taskId: 'task-1',
				title: '要件確認',
				startDate: '2026-02-20',
				endDate: '2026-02-21',
				progress: '40',
				assignees: '伊藤, 佐藤',
				predecessorTaskIds: '',
				note: '相談, "要確認"'
			},
			{
				rowNumber: 3,
				taskId: 'task-2',
				title: '実装',
				startDate: '2026-02-22',
				endDate: '2026-02-23',
				progress: '20',
				assignees: '未割り当て',
				predecessorTaskIds: 'task-1',
				note: ''
			}
		]);
	});

	it('parseTaskImportSheetData should parse header aliases with key names', () => {
		const rows = parseTaskImportSheetData([
			[
				'taskId',
				'title',
				'startDate',
				'endDate',
				'progress',
				'assignees',
				'predecessorTaskIds',
				'note'
			],
			['task-10', '実装', '2026-03-01', '2026-03-05', 70, '伊藤', 'task-1, task-2', '作業中']
		]);

		expect(rows).toEqual([
			{
				rowNumber: 2,
				taskId: 'task-10',
				title: '実装',
				startDate: '2026-03-01',
				endDate: '2026-03-05',
				progress: '70',
				assignees: '伊藤',
				predecessorTaskIds: 'task-1, task-2',
				note: '作業中'
			}
		]);
	});

	it('parseTaskImportSheetData should skip empty rows and fill missing optional columns', () => {
		const rows = parseTaskImportSheetData([
			['タイトル', '開始日', '終了日', '進捗(%)'],
			[],
			[' 実装 ', '2026-03-01', '2026-03-05', 70, null],
			[undefined, undefined, undefined, undefined]
		]);

		expect(rows).toEqual([
			{
				rowNumber: 3,
				taskId: '',
				title: '実装',
				startDate: '2026-03-01',
				endDate: '2026-03-05',
				progress: '70',
				assignees: '',
				predecessorTaskIds: '',
				note: ''
			}
		]);
	});

	it('toTaskImportItems should map assignee names and multiple Finish-to-Start predecessors', () => {
		const rows = parseTaskImportCsv(
			[
				'タスクID,タイトル,開始日,終了日,進捗(%),担当者,先行タスクID,メモ',
				'task-1,要件確認,2026-02-20,2026-02-21,40,伊藤,,',
				'task-2,実装,2026-02-22,2026-02-23,20,佐藤,"task-1, existing-task",'
			].join('\n')
		);

		const items = toTaskImportItems({
			rows,
			users,
			existingTaskIds: new Set<string>(['existing-task'])
		});

		expect(items).toEqual([
			{
				taskId: 'task-1',
				title: '要件確認',
				startDate: '2026-02-20',
				endDate: '2026-02-21',
				progress: 40,
				note: '',
				assigneeIds: ['user-1'],
				predecessorTaskIds: []
			},
			{
				taskId: 'task-2',
				title: '実装',
				startDate: '2026-02-22',
				endDate: '2026-02-23',
				progress: 20,
				note: '',
				assigneeIds: ['user-2'],
				predecessorTaskIds: ['task-1', 'existing-task']
			}
		]);
	});

	it('toTaskImportItems should retain archived assignees already assigned to an existing task on re-import', () => {
		const archivedUser: User = {
			id: 'user-archived',
			name: '退職者',
			isArchived: true,
			updatedAt: '2026-02-20T00:00:00.000Z'
		};
		const existingTask = taskFixture({
			id: 'task-1',
			assigneeIds: ['user-archived']
		});
		const rows = parseTaskImportCsv(
			[
				'タスクID,タイトル,開始日,終了日,進捗(%),担当者,先行タスクID,メモ',
				'task-1,要件確認更新,2026-02-20,2026-02-21,60,退職者,,'
			].join('\n')
		);

		const items = toTaskImportItems({
			rows,
			users,
			allUsers: [...users, archivedUser],
			existingTasks: [existingTask]
		});

		expect(items).toEqual([
			{
				taskId: 'task-1',
				title: '要件確認更新',
				startDate: '2026-02-20',
				endDate: '2026-02-21',
				progress: 60,
				note: '',
				assigneeIds: ['user-archived'],
				predecessorTaskIds: []
			}
		]);
	});

	it('toTaskImportItems should reject Finish-to-Start violations and dependency cycles in import rows', () => {
		const fsViolationRows = parseTaskImportCsv(
			[
				'タスクID,タイトル,開始日,終了日,進捗(%),担当者,先行タスクID,メモ',
				'task-1,要件確認,2026-02-20,2026-02-22,40,伊藤,,',
				'task-2,実装,2026-02-22,2026-02-23,20,佐藤,task-1,'
			].join('\n')
		);
		expect(() =>
			toTaskImportItems({
				rows: fsViolationRows,
				users,
				existingTaskIds: new Set<string>()
			})
		).toThrow('開始日は先行タスクの終了日の翌日以降にしてください。');

		const cyclicRows = parseTaskImportCsv(
			[
				'タスクID,タイトル,開始日,終了日,進捗(%),担当者,先行タスクID,メモ',
				'task-1,A,2026-02-24,2026-02-25,0,伊藤,task-2,',
				'task-2,B,2026-02-22,2026-02-23,0,佐藤,task-1,'
			].join('\n')
		);
		expect(() =>
			toTaskImportItems({
				rows: cyclicRows,
				users,
				existingTaskIds: new Set<string>()
			})
		).toThrow(TaskImportContractError);
	});

	it('toTaskImportItems should fail fast on unknown assignee names', () => {
		const rows = parseTaskImportCsv(
			[
				'タスクID,タイトル,開始日,終了日,進捗(%),担当者,先行タスクID,メモ',
				'task-1,要件確認,2026-02-20,2026-02-21,40,伊藤,,',
				'task-2,実装,2026-02-22,2026-02-23,20,未知ユーザー,,'
			].join('\n')
		);

		expect(() =>
			toTaskImportItems({
				rows,
				users,
				existingTaskIds: new Set<string>()
			})
		).toThrowError(TaskImportContractError);
	});

	it('planTaskImport should return missing assignees when allow mode is enabled', () => {
		const rows = parseTaskImportCsv(
			[
				'タスクID,タイトル,開始日,終了日,進捗(%),担当者,先行タスクID,メモ',
				'task-1,要件確認,2026-02-20,2026-02-21,40,伊藤,,',
				'task-2,実装,2026-02-22,2026-02-23,20,新規ユーザーA,task-1,',
				'task-3,検証,2026-02-24,2026-02-24,0,新規ユーザーB,,'
			].join('\n')
		);

		const plan = planTaskImport({
			rows,
			users,
			existingTaskIds: new Set<string>(),
			allowMissingAssignees: true
		});

		expect(plan).toEqual({
			kind: 'missing_assignees',
			missingAssigneeNames: ['新規ユーザーA', '新規ユーザーB']
		});
	});

	it('helpers should reject missing required headers and dangling predecessor ids', () => {
		expect(() =>
			parseTaskImportCsv(
				[
					'タスクID,タイトル,開始日,終了日,担当者,先行タスクID,メモ',
					'task-1,要件確認,2026-02-20,2026-02-21,伊藤,,'
				].join('\n')
			)
		).toThrowError(TaskImportContractError);

		const rows = parseTaskImportCsv(
			[
				'タスクID,タイトル,開始日,終了日,進捗(%),担当者,先行タスクID,メモ',
				'task-1,要件確認,2026-02-20,2026-02-21,40,伊藤,missing-task,'
			].join('\n')
		);

		expect(() =>
			toTaskImportItems({
				rows,
				users,
				existingTaskIds: new Set<string>()
			})
		).toThrowError(TaskImportContractError);
	});

	it('helpers should reject empty files, unclosed quotes, duplicate ids, self predecessors, and duplicate user names', () => {
		expect(() => parseTaskImportCsv('   ')).toThrowError(TaskImportContractError);
		expect(() =>
			parseTaskImportCsv(
				[
					'タスクID,タイトル,開始日,終了日,進捗(%),担当者,先行タスクID,メモ',
					'task-1,"要件確認,2026-02-20,2026-02-21,40,伊藤,,'
				].join('\n')
			)
		).toThrowError(TaskImportContractError);

		const duplicateRows = parseTaskImportCsv(
			[
				'タスクID,タイトル,開始日,終了日,進捗(%),担当者,先行タスクID,メモ',
				'task-1,要件確認,2026-02-20,2026-02-21,40,,,',
				'task-1,実装,2026-02-22,2026-02-23,20,,,'
			].join('\n')
		);
		expect(() =>
			toTaskImportItems({
				rows: duplicateRows,
				users,
				existingTaskIds: new Set<string>()
			})
		).toThrowError(TaskImportContractError);

		const selfPredecessorRows = parseTaskImportCsv(
			[
				'タスクID,タイトル,開始日,終了日,進捗(%),担当者,先行タスクID,メモ',
				'task-1,要件確認,2026-02-20,2026-02-21,40,,task-1,'
			].join('\n')
		);
		expect(() =>
			toTaskImportItems({
				rows: selfPredecessorRows,
				users,
				existingTaskIds: new Set<string>()
			})
		).toThrowError(TaskImportContractError);

		expect(() =>
			toTaskImportItems({
				rows: parseTaskImportCsv(
					[
						'タスクID,タイトル,開始日,終了日,進捗(%),担当者,先行タスクID,メモ',
						'task-1,要件確認,2026-02-20,2026-02-21,40,伊藤,,'
					].join('\n')
				),
				users: [
					...users,
					{
						id: 'user-3',
						name: '伊藤',
						isArchived: false,
						updatedAt: '2026-02-20T00:00:00.000Z'
					}
				],
				existingTaskIds: new Set<string>()
			})
		).toThrowError(TaskImportContractError);
	});

	it('parseTaskImportFile should parse xlsx content and reject unsupported or broken workbooks', async () => {
		xlsxMocks.read.mockReturnValueOnce({
			SheetNames: ['Sheet1'],
			Sheets: {
				Sheet1: { A1: 'dummy' }
			}
		});
		xlsxMocks.sheetToJson.mockReturnValueOnce([
			['タイトル', '開始日', '終了日', '進捗(%)'],
			['実装', '2026-03-01', '2026-03-05', 70]
		]);

		const parsed = await parseTaskImportFile(
			new File(['dummy'], 'tasks.xlsx', {
				type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
			})
		);
		expect(parsed).toEqual([
			{
				rowNumber: 2,
				taskId: '',
				title: '実装',
				startDate: '2026-03-01',
				endDate: '2026-03-05',
				progress: '70',
				assignees: '',
				predecessorTaskIds: '',
				note: ''
			}
		]);

		xlsxMocks.read.mockReturnValueOnce({
			SheetNames: [],
			Sheets: {}
		});
		await expect(
			parseTaskImportFile(
				new File(['dummy'], 'broken.xlsx', {
					type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
				})
			)
		).rejects.toThrow(TaskImportContractError);

		xlsxMocks.read.mockReturnValueOnce({
			SheetNames: ['Sheet1'],
			Sheets: {}
		});
		await expect(
			parseTaskImportFile(
				new File(['dummy'], 'missing-sheet.xlsx', {
					type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
				})
			)
		).rejects.toThrow(TaskImportContractError);

		await expect(parseTaskImportFile(new File(['{}'], 'tasks.json'))).rejects.toThrow(
			TaskImportContractError
		);
	});
});
