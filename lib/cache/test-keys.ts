// Keys the film-cache clean-up must never delete: everything Cineflux keeps
// that can't be refetched, a near-miss on a film cache prefix, and a key that
// isn't ours.
export const PRESERVED_KEYS = [
	'cineflux:watchlist',
	'cineflux:film-history-v3',
	'cineflux:shared-history',
	'cineflux:watchlist-mood-filter',
	'cineflux:watchlist-genre-filter',
	'cineflux:watchlist-provider-filter',
	'cineflux:watchlist-provider-enabled',
	'cineflux:watchlist-suggestions',
	'cineflux:user-region-v1',
	'cineflux:film-paths',
	'cineflux:film-paths-backup:1',
	'oidc.user:test',
];

export function seedPreservedKeys(): void {
	PRESERVED_KEYS.forEach(key => window.localStorage.setItem(key, `"${key}"`));
}

// Returns the preserved keys that were deleted or changed; empty when all survived.
export function missingPreservedKeys(): string[] {
	return PRESERVED_KEYS.filter(key => window.localStorage.getItem(key) !== `"${key}"`);
}
