const DAY_MS = 86_400_000;

function formatUtcIsoDate(date: Date): string {
	const year = date.getUTCFullYear();
	const month = String(date.getUTCMonth() + 1).padStart(2, '0');
	const day = String(date.getUTCDate()).padStart(2, '0');
	return `${year}-${month}-${day}`;
}

export function toIsoDate(date: Date = new Date()): string {
	const year = date.getFullYear();
	const month = String(date.getMonth() + 1).padStart(2, '0');
	const day = String(date.getDate()).padStart(2, '0');
	return `${year}-${month}-${day}`;
}

export function fromIsoDate(isoDate: string): Date {
	const [year, month, day] = isoDate.split('-').map(Number);
	return new Date(Date.UTC(year, month - 1, day));
}

export function addDays(isoDate: string, days: number): string {
	const date = fromIsoDate(isoDate);
	date.setUTCDate(date.getUTCDate() + days);
	return formatUtcIsoDate(date);
}

export function diffDays(startIso: string, endIso: string): number {
	return Math.round((fromIsoDate(endIso).getTime() - fromIsoDate(startIso).getTime()) / DAY_MS);
}
