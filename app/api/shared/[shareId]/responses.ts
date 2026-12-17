import { NextResponse } from 'next/server';

// The list must be current on every load, so no response is cached.
export const NO_STORE = { 'Cache-Control': 'no-store' };

// The same generic reply for a malformed link as for an unknown one.
export const sharedLinkNotFound = () =>
	NextResponse.json({ error: 'Not found' }, { status: 404, headers: NO_STORE });
