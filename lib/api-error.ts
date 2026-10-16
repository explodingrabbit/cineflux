import { NextResponse } from 'next/server';

// Upstream errors (OpenAI, AWS, TMDB) can carry request ids, account and
// table names, or prompt text, so the full error only goes to the server log
// and the client gets `message` alone.
export const serverErrorResponse = (
	req: Request,
	message: string,
	error: unknown,
	body: Record<string, unknown> = {}
) => {
	console.error(`[api] ${req.method} ${new URL(req.url).pathname}: ${message}`, error);
	return NextResponse.json({ ...body, error: message }, { status: 500 });
};
