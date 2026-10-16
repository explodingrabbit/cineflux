import { NextResponse, type NextRequest } from 'next/server';
import { serverErrorResponse } from '@/lib/api-error';
import { getWatchProviders, type WatchProviders } from '@/lib/tmdb/film';

export type { WatchProviders };

export const GET = async (req: NextRequest, { params }: RouteContext<'/api/film/[id]/watch-providers'>) => {
	const { id } = await params;
	const region = req.nextUrl.searchParams.get('region') || 'AU';

	try {
		const providers = await getWatchProviders(id, region);
		return NextResponse.json(providers, { status: 200 });
	} catch (error) {
		return serverErrorResponse(req, 'Failed to fetch watch providers', error);
	}
}
