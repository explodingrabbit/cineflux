import useSWR, { type Key, type SWRConfiguration, type SWRResponse } from 'swr';
import { useAuth } from '@/lib/cognito/client';

export function useAuthedSWR<Data, K extends readonly unknown[]>(
	key: K | null,
	fetcher: (key: K, accessToken: string | undefined) => Promise<Data>,
	config?: SWRConfiguration<Data>
): SWRResponse<Data> {
	const auth = useAuth();
	const accessToken = auth.user?.access_token;

	// accessToken rides as the last key element so SWR treats login/logout as a
	// new cache entry and auto-revalidates — keyed on this narrow primitive
	// specifically, not `auth` or `auth.user` as a whole, since
	// react-oidc-context's returned object changes identity on every reducer
	// dispatch (including unrelated isLoading toggles at startup), which would
	// otherwise cause spurious refetches.
	const swrKey = key ? ([...key, accessToken] as const) : null;

	return useSWR(swrKey as Key, () => fetcher(key as K, accessToken), config);
}
