import { useId } from 'react';
import { GitForkIcon, MagnifyingGlassIcon, SlidersHorizontalIcon } from '@phosphor-icons/react';
import type { StaticImageData } from 'next/image';
import CroppedImage from './CroppedImage';
import StepList, { type Step } from './StepList';
import moodScreenshot from './how-it-works/mood.png';
import pathsScreenshot from './how-it-works/paths.png';
import searchScreenshot from './how-it-works/search.png';
import styles from './HowItWorks.module.css';

// The screenshots are 2x crops of the phone layout; each cropHeight (in
// their own pixels) keeps its key UI above the fade.
// Frames fill the step's width (the viewport less the page gutters and the
// icon rail on phones), capped by .crop's max-width.
const SCREENSHOT_SIZES = '(max-width: 528px) calc(100vw - 88px), 440px';

const screenshot = (src: StaticImageData, alt: string, cropHeight: number) => (
	<CroppedImage
		src={src}
		alt={alt}
		cropHeight={cropHeight}
		sizes={SCREENSHOT_SIZES}
		className={styles.crop}
	/>
);

const STEPS: Step[] = [
	{
		icon: <MagnifyingGlassIcon size={20} />,
		title: 'Start with a film you love',
		body: 'Search for any film to begin.',
		media: screenshot(searchScreenshot, 'The search field with “stalker” typed and Stalker (1979) as the first result', 330),
	},
	{
		icon: <GitForkIcon size={20} />,
		title: 'Follow the thread',
		body: 'See what connects to it: shared themes, influences, and the people behind it.',
		media: screenshot(pathsScreenshot, 'A themed path from Stalker, “Threshold journeys”, explaining what its films share, above posters for Solaris and The Sacrifice', 640),
	},
	{
		icon: <SlidersHorizontalIcon size={20} />,
		title: 'Pick by mood',
		body: 'Save films to your watchlist, then filter by how you feel like watching tonight.',
		media: screenshot(moodScreenshot, 'Mood filters with slow burn selected', 250),
	},
];

// What a first-time visitor can do here, in three illustrated steps — shown
// on the new-user landing page. The caller places it (spacing, rules).
export default function HowItWorks({ className }: { className?: string }) {
	const headingId = useId();
	return (
		<section className={`${styles.section} ${className ?? ''}`} aria-labelledby={headingId}>
			<h2 id={headingId} className={styles.heading}>How it works</h2>
			<StepList steps={STEPS} />
		</section>
	);
}
