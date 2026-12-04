import { beforeEach, describe, expect, it, vi } from 'vitest';

const { prismaMock } = vi.hoisted(() => ({
	prismaMock: {
		project: {
			aggregate: vi.fn(),
			create: vi.fn(),
			deleteMany: vi.fn(),
			findFirst: vi.fn(),
			findMany: vi.fn(),
			update: vi.fn(),
			updateMany: vi.fn()
		}
	}
}));

vi.mock('../../platform/prisma', () => ({
	prisma: prismaMock
}));

import {
	createProjectRecord,
	deleteProjectById,
	findProjectById,
	findProjectTaskCountById,
	findProjectUpdatedAtById,
	listProjectIds,
	nextProjectSortOrder,
	updateProjectById,
	updateProjectSortOrder,
	updateProjectWhereUpdatedAt
} from './repository';

describe('projects repository additional coverage', () => {
	beforeEach(() => {
		vi.clearAllMocks();
	});

	it('nextProjectSortOrder should return zero when no project exists', async () => {
		prismaMock.project.aggregate.mockResolvedValueOnce({ _max: { sortOrder: null } });

		await expect(nextProjectSortOrder('ws-1')).resolves.toBe(0);
	});

	it('createProjectRecord should persist and map a project', async () => {
		prismaMock.project.create.mockResolvedValueOnce({
			id: 'project-1',
			name: '開発',
			sortOrder: 2,
			updatedAt: new Date('2026-03-01T00:00:00.000Z')
		});

		await expect(
			createProjectRecord({
				id: 'project-1',
				workspaceId: 'ws-1',
				name: '開発',
				sortOrder: 2
			})
		).resolves.toEqual({
			id: 'project-1',
			name: '開発',
			sortOrder: 2,
			updatedAt: new Date('2026-03-01T00:00:00.000Z')
		});
	});

	it('findProjectById should request the selected fields', async () => {
		prismaMock.project.findFirst.mockResolvedValueOnce({
			id: 'project-1',
			name: '開発',
			sortOrder: 1,
			updatedAt: new Date('2026-03-01T00:00:00.000Z')
		});

		await findProjectById('ws-1', 'project-1');

		expect(prismaMock.project.findFirst).toHaveBeenCalledWith({
			where: {
				id: 'project-1',
				workspaceId: 'ws-1'
			},
			select: {
				id: true,
				name: true,
				sortOrder: true,
				updatedAt: true
			}
		});
	});

	it('updateProjectWhereUpdatedAt should return the updated count', async () => {
		prismaMock.project.updateMany.mockResolvedValueOnce({ count: 1 });

		await expect(
			updateProjectWhereUpdatedAt({
				workspaceId: 'ws-1',
				projectId: 'project-1',
				expectedUpdatedAt: new Date('2026-03-01T00:00:00.000Z'),
				name: '更新'
			})
		).resolves.toBe(1);
	});

	it('updateProjectById should return the selected record', async () => {
		prismaMock.project.update.mockResolvedValueOnce({
			id: 'project-1',
			name: '更新',
			sortOrder: 1,
			updatedAt: new Date('2026-03-02T00:00:00.000Z')
		});

		await expect(updateProjectById('project-1', '更新')).resolves.toEqual({
			id: 'project-1',
			name: '更新',
			sortOrder: 1,
			updatedAt: new Date('2026-03-02T00:00:00.000Z')
		});
	});

	it('findProjectUpdatedAtById should return updatedAt or null', async () => {
		prismaMock.project.findFirst
			.mockResolvedValueOnce({ updatedAt: new Date('2026-03-02T00:00:00.000Z') })
			.mockResolvedValueOnce(null);

		await expect(findProjectUpdatedAtById('ws-1', 'project-1')).resolves.toEqual(
			new Date('2026-03-02T00:00:00.000Z')
		);
		await expect(findProjectUpdatedAtById('ws-1', 'project-missing')).resolves.toBeNull();
	});

	it('findProjectTaskCountById should return task counts or null', async () => {
		prismaMock.project.findFirst
			.mockResolvedValueOnce({ id: 'project-1', _count: { tasks: 3 } })
			.mockResolvedValueOnce(null);

		await expect(findProjectTaskCountById('ws-1', 'project-1')).resolves.toBe(3);
		await expect(findProjectTaskCountById('ws-1', 'project-missing')).resolves.toBeNull();
	});

	it('deleteProjectById should convert delete counts to booleans', async () => {
		prismaMock.project.deleteMany.mockResolvedValueOnce({ count: 1 }).mockResolvedValueOnce({
			count: 0
		});

		await expect(deleteProjectById('ws-1', 'project-1')).resolves.toBe(true);
		await expect(deleteProjectById('ws-1', 'project-missing')).resolves.toBe(false);
	});

	it('listProjectIds should map project ids', async () => {
		prismaMock.project.findMany.mockResolvedValueOnce([{ id: 'project-1' }, { id: 'project-2' }]);

		await expect(listProjectIds('ws-1')).resolves.toEqual(['project-1', 'project-2']);
	});

	it('updateProjectSortOrder should persist the new sort order', async () => {
		prismaMock.project.update.mockResolvedValueOnce({ id: 'project-1' });

		await updateProjectSortOrder('project-1', 3);

		expect(prismaMock.project.update).toHaveBeenCalledWith({
			where: {
				id: 'project-1'
			},
			data: {
				sortOrder: 3
			}
		});
	});
});
