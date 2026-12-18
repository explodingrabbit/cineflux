import { describe, expect, it } from 'vitest';
import { inDailyOrder, localDayKey } from './daily-order';

describe('localDayKey', () => {
	it('uses the local calendar date, zero-padded', () => {
		expect(localDayKey(new Date(2026, 0, 5, 23, 59))).toBe('2026-01-05');
		expect(localDayKey(new Date(2026, 10, 8, 0, 1))).toBe('2026-11-08');
	});
});

describe('inDailyOrder', () => {
	const keys = Array.from({ length: 30 }, (_, i) => `film-${i}`);
	const identity = (key: string) => key;

	it('gives the same order for the same day', () => {
		expect(inDailyOrder(keys, '2026-11-08', identity)).toEqual(inDailyOrder([...keys].reverse(), '2026-11-08', identity));
	});

	it('gives a different order on another day', () => {
		expect(inDailyOrder(keys, '2026-11-09', identity)).not.toEqual(inDailyOrder(keys, '2026-11-08', identity));
	});

	it('keeps the others in order when an item is removed', () => {
		const full = inDailyOrder(keys, '2026-11-08', identity);
		const without = inDailyOrder(keys.filter(key => key !== full[3]), '2026-11-08', identity);
		expect(without).toEqual(full.filter(key => key !== full[3]));
	});
});
