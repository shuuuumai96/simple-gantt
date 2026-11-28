export { addDays, diffDays, fromIsoDate, toIsoDate } from '@simple-gantt/shared/tasks';

export function isWeekend(date: Date): boolean {
	const day = date.getUTCDay();
	return day === 0 || day === 6;
}

export function formatDay(date: Date): string {
	return `${date.getUTCMonth() + 1}/${date.getUTCDate()}`;
}
