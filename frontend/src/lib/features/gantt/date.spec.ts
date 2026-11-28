import { describe, expect, it } from 'vitest';
import { addDays, diffDays, formatDay, fromIsoDate, isWeekend, toIsoDate } from './date';

describe('gantt date utilities', () => {
	it('toIsoDate should format the local calendar date rather than shifting UTC morning hours', () => {
		const earlyMorningLocal = new Date(2026, 2, 15, 0, 30, 0);
		expect(toIsoDate(earlyMorningLocal)).toBe('2026-03-15');
	});

	it('addDays and diffDays should compute calendar days without DST/timezone drift', () => {
		expect(addDays('2026-02-27', 2)).toBe('2026-03-01');
		expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
		expect(diffDays('2026-02-27', '2026-03-01')).toBe(2);
	});

	it('isWeekend and formatDay should use parsed UTC calendar date fields', () => {
		const saturday = fromIsoDate('2026-03-07');
		const monday = fromIsoDate('2026-03-09');
		expect(isWeekend(saturday)).toBe(true);
		expect(isWeekend(monday)).toBe(false);
		expect(formatDay(saturday)).toBe('3/7');
	});
});
