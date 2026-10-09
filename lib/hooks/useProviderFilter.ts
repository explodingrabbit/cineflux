'use client';

import { useState } from 'react';
import { isProviderIds, type ProviderFilter } from '@/lib/watchlist';
import { useLocalStorageState } from './useLocalStorageState';

// Shared by both call sites that own a ProviderFilter (WatchlistPanel's own
// list view and the returning-user landing page) — previously each ran its
// own identical useLocalStorageState call under this same key, persisting
// the whole {enabled, ids} object together.
const PROVIDER_IDS_STORAGE_KEY = 'cineflux:watchlist-provider-filter';

/**
 * Per plans/filter-by-provider.md: which providers are picked is remembered
 * independently of whether the filter is actually switched on. The picks
 * persist in localStorage; `enabled` doesn't — it starts fresh (off) each
 * session, same as the mood and genre filters.
 */
export function useProviderFilter() {
	const [ids, setIds] = useLocalStorageState<number[]>(PROVIDER_IDS_STORAGE_KEY, [], isProviderIds);
	const [enabled, setEnabled] = useState(false);

	const providerFilter: ProviderFilter = { enabled, ids };

	const setProviderFilter = (updater: ProviderFilter | ((prev: ProviderFilter) => ProviderFilter)) => {
		const next = typeof updater === 'function' ? (updater as (prev: ProviderFilter) => ProviderFilter)(providerFilter) : updater;
		setEnabled(next.enabled);
		setIds(next.ids);
	};

	return [providerFilter, setProviderFilter] as const;
}
