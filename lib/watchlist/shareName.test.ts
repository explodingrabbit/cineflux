import { describe, expect, it } from 'vitest';
import { cleanShareName } from './shareName';

describe('cleanShareName', () => {
	it('trims and collapses whitespace to single spaces', () => {
		expect(cleanShareName('  Sam’s \t\n  watchlist  ')).toBe('Sam’s watchlist');
	});

	it('strips control characters', () => {
		expect(cleanShareName('Sam\u0000’s\u0007 \u001b watchlist')).toBe('Sam’s watchlist');
	});

	it('allows 40 characters and rejects more', () => {
		expect(cleanShareName('a'.repeat(40))).toBe('a'.repeat(40));
		expect(cleanShareName('a'.repeat(41))).toBeNull();
	});

	it('counts length after cleaning', () => {
		expect(cleanShareName(`  ${'a'.repeat(40)}  `)).toBe('a'.repeat(40));
	});

	it('gives an empty string for a name that cleans to nothing', () => {
		expect(cleanShareName(' \u0000 \n ')).toBe('');
	});

	it('rejects anything but text', () => {
		expect(cleanShareName(undefined)).toBeNull();
		expect(cleanShareName(42)).toBeNull();
	});
});
