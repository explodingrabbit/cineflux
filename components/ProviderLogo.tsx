'use client';

import Image from 'next/image';

type ProviderLogoProps = {
	name: string;
	logoPath: string | null;
	size: number;
	className?: string;
};

// w92 covers every size this component is actually asked to render at
// (16–20px tiles) with plenty of headroom — same base URL FilmLinks uses
// for its own, larger tiles.
const PROVIDER_LOGO_BASE = 'https://image.tmdb.org/t/p/w92';

// A provider's logo, or its initials if TMDB has none on file — shared by
// the provider filter chip and the watchlist row's inline icons, which both
// need exactly this fallback behavior at a small size (unlike FilmLinks'
// own, larger where-to-watch tiles, which stay independent of this).
export default function ProviderLogo({ name, logoPath, size, className }: ProviderLogoProps) {
	if (!logoPath) {
		return (
			<span className={className} style={{ fontSize: size * 0.4 }} aria-hidden="true">
				{name.slice(0, 2)}
			</span>
		);
	}

	return (
		<Image
			src={`${PROVIDER_LOGO_BASE}${logoPath}`}
			alt=""
			width={size}
			height={size}
			className={className}
		/>
	);
}
