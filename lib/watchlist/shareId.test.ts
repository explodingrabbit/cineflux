import { describe, expect, it } from 'vitest';
import { encodeShareId, generateShareId, isShareId } from './shareId';

describe('encodeShareId', () => {
	it('gives a known output for a known UUID', () => {
		expect(encodeShareId('f47ac10b-58cc-4372-a567-0e02b2c3d479')).toBe('7RKE2sawAICsEsyZKHWW6r');
	});

	it('left-pads with 0 to 22 characters', () => {
		expect(encodeShareId('00000000-0000-4000-8000-000000000001')).toBe('000000001VgEh72lXvTXkH');
	});

	it('fits the largest possible UUID in 22 characters', () => {
		expect(encodeShareId('ffffffff-ffff-ffff-ffff-ffffffffffff')).toBe('7n42DGM5Tflk9n8mt7Fhc7');
	});
});

describe('generateShareId', () => {
	it('matches the share ID format', () => {
		for (let i = 0; i < 20; i++) expect(isShareId(generateShareId())).toBe(true);
	});
});

describe('isShareId', () => {
	it('rejects the wrong length or other characters', () => {
		expect(isShareId('7RKE2sawAICsEsyZKHWW6')).toBe(false);
		expect(isShareId('7RKE2sawAICsEsyZKHWW6rr')).toBe(false);
		expect(isShareId('7RKE2sawAICsEsyZKHWW6-')).toBe(false);
		expect(isShareId('')).toBe(false);
	});
});
