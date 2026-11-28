import { beforeEach, describe, expect, it, vi } from 'vitest';

const { prismaMock } = vi.hoisted(() => ({
	prismaMock: {
		task: {
			aggregate: vi.fn()
		},
		taskAssignee: {
			createMany: vi.fn(),
			deleteMany: vi.fn()
		}
	}
}));

vi.mock('../../platform/prisma', () => ({
	prisma: prismaMock
}));

import { nextTaskSortOrder, replaceTaskAssignees } from './repository';

describe('tasks repository additional coverage', () => {
	beforeEach(() => {
		vi.clearAllMocks();
	});

	it('replaceTaskAssignees should skip inserts when the next assignee list is empty', async () => {
		await replaceTaskAssignees('task-1', []);

		expect(prismaMock.taskAssignee.deleteMany).toHaveBeenCalledWith({
			where: {
				taskId: 'task-1'
			}
		});
		expect(prismaMock.taskAssignee.createMany).not.toHaveBeenCalled();
	});

	it('nextTaskSortOrder should return zero when there are no tasks', async () => {
		prismaMock.task.aggregate.mockResolvedValueOnce({ _max: { sortOrder: null } });

		await expect(nextTaskSortOrder('project-1')).resolves.toBe(0);
	});
});
