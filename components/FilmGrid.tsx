import type { ReactNode } from 'react';
import styles from './FilmGrid.module.css';

// Matches .grid's own widest breakpoint (FilmGrid.module.css) — this many
// cards are already on screen at first paint, so callers mark them
// `priority` rather than lazy-loading them behind the rest of a long,
// unpaginated list.
export const FILM_GRID_PRIORITY_COUNT = 6;

type FilmGridProps = {
	// <li> items, one per card.
	children: ReactNode;
};

// The landing page's poster grid (6/4/2 columns) — FilmGridCard's own
// POSTER_SIZES mirrors these breakpoints.
export default function FilmGrid({ children }: FilmGridProps) {
	return <ul className={styles.grid}>{children}</ul>;
}
