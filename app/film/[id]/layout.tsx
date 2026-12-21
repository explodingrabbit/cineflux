import { cache, Suspense, type ReactNode } from 'react';
import type { Metadata } from 'next';
import JsonLd from '@/components/JsonLd';
import { filmJsonLd, filmMetadata } from '@/lib/film-metadata';
import { parseFilmId } from '@/lib/film-routes';
import { getFilmCredits, getFilmDetails } from '@/lib/tmdb/film';
import FilmDetailsLayout from './FilmDetailsLayout';

const loadFilmDetails = cache(getFilmDetails);

// The page itself loads the film in the browser and shows its own error, so
// a failed lookup here only leaves the site's default metadata in place.
export async function generateMetadata({ params }: LayoutProps<'/film/[id]'>): Promise<Metadata> {
	const { id } = await params;
	try {
		return filmMetadata(await loadFilmDetails(parseFilmId(id)));
	} catch {
		return {};
	}
}

async function FilmJsonLd({ filmId }: { filmId: string }) {
	try {
		const [film, credits] = await Promise.all([loadFilmDetails(filmId), getFilmCredits(filmId)]);
		return <JsonLd data={filmJsonLd(film, credits)} />;
	} catch {
		return null;
	}
}

export default async function FilmLayout({ children, params }: LayoutProps<'/film/[id]'>) {
	const { id } = await params;
	return (
		<>
			{/* Suspended so the TMDB lookups don't hold back the page's first paint. */}
			<Suspense fallback={null}>
				<FilmJsonLd filmId={parseFilmId(id)} />
			</Suspense>
			<FilmDetailsLayout>{children}</FilmDetailsLayout>
		</>
	);
}
