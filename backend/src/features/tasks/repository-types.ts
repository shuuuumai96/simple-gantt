import type {
	Prisma as PrismaType,
	PrismaClient as PrismaClientType
} from '../../generated/prisma/client';

export type DbClient = PrismaClientType | PrismaType.TransactionClient;

export type TaskScheduleNode = {
	id: string;
	startDate: string;
	endDate: string;
	predecessors: Array<{
		predecessorTaskId: string;
	}>;
};

export const taskInclude = {
	assignees: {
		select: {
			userId: true
		},
		orderBy: {
			userId: 'asc' as const
		}
	},
	predecessors: {
		select: {
			predecessorTaskId: true
		},
		orderBy: {
			predecessorTaskId: 'asc' as const
		}
	}
} as const;

export type TaskWithAssignees = PrismaType.TaskGetPayload<{
	include: typeof taskInclude;
}>;
