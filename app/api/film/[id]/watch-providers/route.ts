import { NextResponse, type NextRequest } from 'next/server';
import { getWatchProviders, type WatchProviders } from '@/lib/tmdb/film';

// Re-export types for API consumers
export type { WatchProviders };

export const GET = async (req: NextRequest, { params }: RouteContext<'/api/film/[id]/watch-providers'>) => {
	const { id } = await params;
	const region = req.nextUrl.searchParams.get('region') || 'AU';

	try {
		const providers = await getWatchProviders(id, region);
		return NextResponse.json(providers, { status: 200 });
	} catch (error) {
		return NextResponse.json(
			{
				error: 'Failed to fetch watch providers',
				details: error instanceof Error ? error.message : String(error)
			},
			{ status: 500 }
		);
	}
}
