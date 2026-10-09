'use client';

import { useMemo } from 'react';
import { isProviderIds, type ProviderFilter } from '@/lib/watchlist';
import { useLocalStorageState } from './useLocalStorageState';

// Shared by both call sites that own a ProviderFilter (WatchlistPanel's own
// list view and the returning-user landing page) — previously each ran its
// own identical useLocalStorageState call under this same key, persisting
// the whole {enabled, ids} object together.
const PROVIDER_IDS_STORAGE_KEY = 'cineflux:watchlist-provider-filter';
// Separate key, and separate useLocalStorageState entry, from the ids above
// — per plans/filter-by-provider.md, which providers are picked is
// remembered independently of whether the filter is actually switched on,
// so a reset/clear of one is never forced to touch the other.
const PROVIDER_ENABLED_STORAGE_KEY = 'cineflux:watchlist-provider-enabled';

const isBoolean = (value: unknown): value is boolean => typeof value === 'boolean';

export function useProviderFilter() {
	const [ids, setIds] = useLocalStorageState<number[]>(PROVIDER_IDS_STORAGE_KEY, [], isProviderIds);
	const [enabled, setEnabled] = useLocalStorageState<boolean>(PROVIDER_ENABLED_STORAGE_KEY, false, isBoolean);

	// Memoized so callers that depend on it by reference (a useMemo/useEffect
	// dependency array, React.memo, ...) don't see it change on every render
	// — without this it was a fresh object every call, even when neither
	// enabled nor ids actually changed.
	const providerFilter: ProviderFilter = useMemo(() => ({ enabled, ids }), [enabled, ids]);

	const setProviderFilter = (updater: ProviderFilter | ((prev: ProviderFilter) => ProviderFilter)) => {
		const next = typeof updater === 'function' ? (updater as (prev: ProviderFilter) => ProviderFilter)(providerFilter) : updater;
		setEnabled(next.enabled);
		setIds(next.ids);
	};

	return [providerFilter, setProviderFilter] as const;
}
