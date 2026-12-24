'use client';

import type { MouseEvent } from 'react';
import { ArrowFatUpIcon } from '@phosphor-icons/react';
import Tooltip from './Tooltip';
import styles from './UpvoteToggle.module.css';

type UpvoteToggleProps = {
	// What's being upvoted, for the label.
	title: string;
	// Everyone's upvotes, the viewer's included.
	count: number;
	// The viewer has upvoted it.
	mine: boolean;
	// Left out, it's a static indicator instead of a button, and shows nothing
	// at all without upvotes.
	onToggle?: () => void;
	// Shown briefly beside it, e.g. after a failed save.
	error?: string;
};

const upvotesLabel = (count: number) => `${count} upvote${count === 1 ? '' : 's'}`;

// Pinned to the top-left corner of a poster, the way the watch-status
// controls are to the top-right. With no upvotes it shows only while its
// parent is hovered or holds keyboard focus; with any it stays put, so
// upvoted films stand out at a glance. Orange when the viewer's own upvote
// is among them. The count shows from 2: a lone upvote is just the filled
// arrow.
export default function UpvoteToggle({ title, count, mine, onToggle, error }: UpvoteToggleProps) {
	if (!onToggle && count === 0) return null;

	let tone = styles.idle;
	if (mine) tone = styles.mine;
	else if (count > 0) tone = styles.others;

	const content = (
		<>
			<ArrowFatUpIcon weight={count > 0 ? 'fill' : 'regular'} aria-hidden="true" />
			{count >= 2 && <span className={styles.count}>{count}</span>}
		</>
	);
	const placement = `${styles.corner} ${count > 0 ? styles.pinned : ''}`;

	if (!onToggle) {
		return (
			<span className={placement}>
				<span className={`${styles.chip} ${tone}`} role="img" aria-label={`${title}, ${upvotesLabel(count)}`}>
					{content}
				</span>
			</span>
		);
	}

	const handleClick = (e: MouseEvent) => {
		// Laid over a card that's a link.
		e.preventDefault();
		e.stopPropagation();
		onToggle();
	};

	const label = count > 0 ? `Upvote ${title}, ${upvotesLabel(count)}` : `Upvote ${title}`;
	// The accessible name stays put, as a toggle's should, with aria-pressed
	// carrying its state; the tooltip names what a click will do.
	let tooltip = 'Upvote';
	if (mine) tooltip = `Remove upvote (${upvotesLabel(count)})`;
	else if (count > 0) tooltip = `Upvote (${upvotesLabel(count)})`;

	return (
		<span className={placement}>
			<Tooltip text={error ?? ''} isShown={!!error}>
				{describedBy => (
					<button
						type="button"
						className={`${styles.chip} ${styles.button} ${tone}`}
						aria-pressed={mine}
						aria-label={label}
						title={error ? undefined : tooltip}
						aria-describedby={error ? describedBy : undefined}
						onClick={handleClick}
					>
						{content}
					</button>
				)}
			</Tooltip>
		</span>
	);
}
