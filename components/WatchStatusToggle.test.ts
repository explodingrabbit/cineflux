import { describe, expect, it } from 'vitest';
import { nextWatchStatus } from './WatchStatusToggle';

describe('nextWatchStatus', () => {
	it('flips between to-watch and watched for the watched variant', () => {
		expect(nextWatchStatus('toWatch', 'watched')).toBe('watched');
		expect(nextWatchStatus('watched', 'watched')).toBe('toWatch');
	});

	it('cycles not listed → to watch → watched → not listed for the full variant', () => {
		expect(nextWatchStatus(undefined, 'full')).toBe('toWatch');
		expect(nextWatchStatus('toWatch', 'full')).toBe('watched');
		expect(nextWatchStatus('watched', 'full')).toBeUndefined();
	});
});
