export function slugify(title: string): string {
	return title
		.normalize('NFKD')
		.replace(/[̀-ͯ]/g, '')
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, '-')
		.replace(/^-+|-+$/g, '');
}

export function buildFilmPath(id: number, title?: string | null, tab?: 'theme' | 'lineage' | 'people'): string {
	const slug = title ? slugify(title) : '';
	const base = slug ? `/film/${id}-${slug}` : `/film/${id}`;
	return tab ? `${base}/${tab}` : base;
}

export function parseFilmId(idParam: string): string {
	return idParam.split('-')[0];
}
