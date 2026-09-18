export function authFetch(
	input: string,
	accessToken: string | null | undefined,
	init?: RequestInit
): Promise<Response> {
	const headers = new Headers(init?.headers);
	if (accessToken) headers.set('Authorization', `Bearer ${accessToken}`);
	return fetch(input, { ...init, headers });
}
