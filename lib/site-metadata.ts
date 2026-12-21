import type { Metadata } from 'next';

export const SITE_NAME = 'Cineflux';

export const SITE_DESCRIPTION = 'Explore films through what connects them, and keep a watchlist you can filter by mood.';

// Link previews and JSON-LD need absolute URLs. NEXT_PUBLIC_ so it's inlined
// at build time and doesn't depend on the host passing env vars to the
// server at runtime.
export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000').replace(/\/+$/, '');

export function absoluteUrl(path: string): string {
	return new URL(path, SITE_URL).toString();
}

// Served by the root opengraph-image route.
const DEFAULT_IMAGE = { url: '/opengraph-image', width: 1200, height: 630, alt: SITE_NAME };

type PageMetadataOptions = {
	title: string;
	description: string;
	path: string;
	type?: 'website' | 'video.movie';
	image?: { url: string; width: number; height: number; alt: string };
};

// A child segment's openGraph and twitter objects replace the parent's
// wholesale rather than merging, so each page sets them in full.
export function pageMetadata({ title, description, path, type = 'website', image = DEFAULT_IMAGE }: PageMetadataOptions): Metadata {
	return {
		title,
		description,
		alternates: { canonical: path },
		openGraph: {
			siteName: SITE_NAME,
			locale: 'en_AU',
			type,
			url: path,
			title,
			description,
			images: [image],
		},
		twitter: {
			card: 'summary_large_image',
			title,
			description,
			images: [image.url],
		},
	};
}

export function websiteJsonLd() {
	return {
		'@context': 'https://schema.org',
		'@type': 'WebSite',
		name: SITE_NAME,
		url: absoluteUrl('/'),
		description: SITE_DESCRIPTION,
	};
}

export function webPageJsonLd(name: string, path: string) {
	return {
		'@context': 'https://schema.org',
		'@type': 'WebPage',
		name,
		url: absoluteUrl(path),
		isPartOf: { '@type': 'WebSite', name: SITE_NAME, url: absoluteUrl('/') },
	};
}
