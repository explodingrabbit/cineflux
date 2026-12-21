import type { Metadata } from 'next';
import { buildFilmPath } from '@/lib/film-routes';
import { absoluteUrl, pageMetadata } from '@/lib/site-metadata';
import type { Credits, FilmDetails } from '@/lib/tmdb/film';

const TMDB_IMAGE_BASE = 'https://image.tmdb.org/t/p';
const DESCRIPTION_MAX_LENGTH = 200;

function filmYear(film: FilmDetails): number | null {
	return film.release_date ? new Date(film.release_date).getFullYear() : null;
}

export function filmTitle(film: FilmDetails): string {
	const year = filmYear(film);
	return year ? `${film.title} (${year})` : film.title;
}

// Link previews show a line or two, so a long synopsis is cut at a word.
function shortDescription(text: string): string {
	if (text.length <= DESCRIPTION_MAX_LENGTH) return text;
	const cut = text.slice(0, DESCRIPTION_MAX_LENGTH - 1);
	return `${cut.slice(0, cut.lastIndexOf(' ')).replace(/[\s,;:.]+$/, '')}…`;
}

function filmDescription(film: FilmDetails): string | null {
	return film.overview.trim() || film.tagline.trim() || null;
}

// The suggestions tabs all describe the same film, so they share the first
// tab's URL; the bare film path only redirects to it.
function filmCanonicalPath(film: FilmDetails): string {
	return buildFilmPath(film.id, film.title, 'theme');
}

// Link previews crop to roughly 1.91:1, which suits the backdrop far better
// than the portrait poster.
function filmShareImage(film: FilmDetails) {
	if (film.backdrop_path) {
		return { url: `${TMDB_IMAGE_BASE}/w1280${film.backdrop_path}`, width: 1280, height: 720, alt: film.title };
	}
	if (film.poster_path) {
		return { url: `${TMDB_IMAGE_BASE}/w500${film.poster_path}`, width: 500, height: 750, alt: film.title };
	}
	return undefined;
}

export function filmMetadata(film: FilmDetails): Metadata {
	const description = filmDescription(film);
	return pageMetadata({
		title: filmTitle(film),
		description: description ? shortDescription(description) : filmTitle(film),
		path: filmCanonicalPath(film),
		type: 'video.movie',
		image: filmShareImage(film),
	});
}

export function filmJsonLd(film: FilmDetails, credits: Credits) {
	const year = filmYear(film);
	const directors = credits.crew.filter(member => member.job === 'Director');
	const sameAs = [
		film.imdb_id ? `https://www.imdb.com/title/${film.imdb_id}/` : null,
		film.wikidata_id ? `https://www.wikidata.org/wiki/${film.wikidata_id}` : null,
	].filter(url => url !== null);

	return {
		'@context': 'https://schema.org',
		'@type': 'Movie',
		name: film.title,
		url: absoluteUrl(filmCanonicalPath(film)),
		...(film.poster_path ? { image: `${TMDB_IMAGE_BASE}/w500${film.poster_path}` } : {}),
		...(filmDescription(film) ? { description: filmDescription(film) } : {}),
		...(year ? { datePublished: String(year) } : {}),
		...(film.runtime > 0 ? { duration: `PT${film.runtime}M` } : {}),
		...(film.genres.length > 0 ? { genre: film.genres.map(genre => genre.name) } : {}),
		...(directors.length > 0 ? { director: directors.map(d => ({ '@type': 'Person', name: d.name })) } : {}),
		...(sameAs.length > 0 ? { sameAs } : {}),
	};
}
