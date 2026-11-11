import { createClient } from '@/lib/tmdb/client';

export type CollectionDetails = {
	id: number;
	name: string;
	parts: Array<{
		id: number;
		title?: string;
		release_date?: string;
		poster_path?: string | null;
	}>;
};

export async function getCollectionDetails(collectionId: number): Promise<CollectionDetails> {
	const client = await createClient();

	const { data, error, response } = await client.GET('/3/collection/{collection_id}', {
		params: { path: { collection_id: collectionId } },
	});

	if (error) {
		const status = (response as Response | undefined)?.status ?? 502;
		throw new Error(`TMDB API error: ${status} - ${JSON.stringify(error)}`);
	}

	return { id: data.id, name: data.name ?? '', parts: data.parts ?? [] };
}
