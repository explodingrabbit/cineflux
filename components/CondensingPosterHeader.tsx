'use client';

import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import styles from './CondensingPosterHeader.module.css';

// The condensed bar: CONDENSED_INSET above and below a CONDENSED_POSTER_HEIGHT
// poster.
const CONDENSED_INSET = 12;
const CONDENSED_POSTER_HEIGHT = 69;
const CONDENSED_HEIGHT = CONDENSED_INSET * 2 + CONDENSED_POSTER_HEIGHT;
// Scroll past full condense over which the small title and the bar's edge
// fade in: roughly how long the full-size title takes to pass under the bar.
const FADE_DISTANCE = 36;
// Below this poster width (px), overlays on the poster no longer fit.
const OVERLAY_MIN_WIDTH = 120;

const SCROLL_VARS = ['--condense-height', '--condense-pull', '--condense-top-inset', '--condense-bottom-inset', '--condense-progress', '--condense-fade'];

type CondensingPosterHeaderProps = {
	// `thumbnail` is true once the poster is too small to carry overlays.
	renderPoster: (state: { thumbnail: boolean }) => ReactNode;
	title: string;
	meta?: ReactNode;
	className?: string;
};

// A full-width poster that, as the page scrolls, shrinks in place into a
// compact bar pinned at the top of its column, then fades in a small title
// beside it. Renders two flex items for a column container: the pinned bar,
// and an in-flow spacer reserving the poster's full height so the content
// after it scrolls at normal speed and stays attached to the poster's bottom.
// The bar is sticky, so it stays pinned as far as its parent's box reaches.
// Phone widths get a plain, static poster.
export default function CondensingPosterHeader({ renderPoster, title, meta, className }: CondensingPosterHeaderProps) {
	const barRef = useRef<HTMLDivElement>(null);
	const spacerRef = useRef<HTMLDivElement>(null);
	const [thumbnail, setThumbnail] = useState(false);

	// Driven straight from scroll position rather than animated, so scrolling
	// back up reverses it exactly and a restored scroll position (back/forward)
	// lands in the matching state. Writes custom properties rather than React
	// state so a scroll frame never re-renders.
	useLayoutEffect(() => {
		const bar = barRef.current;
		const spacer = spacerRef.current;
		const parent = spacer?.parentElement;
		if (!bar || !spacer || !parent) return;

		// The parent may be a display: contents wrapper, whose own gap isn't
		// the one spacing the bar and spacer, and which can gain or lose its
		// box as the page lays out differently.
		const layoutContainer = () => {
			let el: HTMLElement = parent;
			while (getComputedStyle(el).display === 'contents' && el.parentElement) {
				el = el.parentElement;
			}
			return el;
		};

		let frame = 0;
		let lastThumbnail = false;
		const showThumbnail = (next: boolean) => {
			if (next === lastThumbnail) return;
			lastThumbnail = next;
			setThumbnail(next);
		};

		const update = () => {
			frame = 0;
			const barStyle = getComputedStyle(bar);
			if (barStyle.position !== 'sticky') {
				for (const name of SCROLL_VARS) bar.style.removeProperty(name);
				showThumbnail(false);
				return;
			}

			// Read live each frame: the pin offset follows the global header,
			// whose height changes once it has film history to show.
			const pinTop = parseFloat(barStyle.top) || 0;
			const gap = parseFloat(getComputedStyle(layoutContainer()).rowGap) || 0;
			const restInset = parseFloat(getComputedStyle(spacer).paddingTop) || 0;
			const fullHeight = spacer.offsetHeight + gap;
			const shrinkDistance = Math.max(1, fullHeight - CONDENSED_HEIGHT);

			const scrolled = Math.max(0, pinTop - spacer.getBoundingClientRect().top);
			const progress = Math.min(1, scrolled / shrinkDistance);
			const fade = Math.min(1, Math.max(0, (scrolled - shrinkDistance) / FADE_DISTANCE));
			// At rest the bar stops at the poster, so content may reach up into the gap below it.
			const uncoveredGap = gap * (1 - progress);
			const height = Math.max(CONDENSED_HEIGHT, fullHeight - scrolled - uncoveredGap);
			const topInset = restInset - (restInset - CONDENSED_INSET) * progress;
			const bottomInset = CONDENSED_INSET * progress;

			bar.style.setProperty('--condense-height', `${height}px`);
			bar.style.setProperty('--condense-pull', `${height + gap}px`);
			bar.style.setProperty('--condense-top-inset', `${topInset}px`);
			bar.style.setProperty('--condense-bottom-inset', `${bottomInset}px`);
			bar.style.setProperty('--condense-progress', `${progress}`);
			bar.style.setProperty('--condense-fade', `${fade}`);

			const posterWidth = ((height - topInset - bottomInset) * 2) / 3;
			showThumbnail(posterWidth < OVERLAY_MIN_WIDTH);
		};

		const schedule = () => {
			if (!frame) frame = requestAnimationFrame(update);
		};

		update();
		window.addEventListener('scroll', schedule, { passive: true });
		window.addEventListener('resize', schedule);
		const observer = new ResizeObserver(schedule);
		observer.observe(spacer);
		observer.observe(parent);
		observer.observe(layoutContainer());
		return () => {
			cancelAnimationFrame(frame);
			window.removeEventListener('scroll', schedule);
			window.removeEventListener('resize', schedule);
			observer.disconnect();
		};
	}, []);

	return (
		<>
			<div ref={barRef} className={`${styles.bar} ${className ?? ''}`}>
				<div className={styles.poster}>{renderPoster({ thumbnail })}</div>
				{/* A visual duplicate of the page's own heading. */}
				<div className={styles.smallTitle} aria-hidden="true">
					<span className={styles.smallTitleText}>{title}</span>
					{meta && <span className={styles.smallTitleMeta}>{meta}</span>}
				</div>
			</div>
			<div ref={spacerRef} className={styles.spacer} aria-hidden="true" />
		</>
	);
}
