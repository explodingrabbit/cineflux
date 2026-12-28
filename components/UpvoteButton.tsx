'use client';

import { ArrowFatUpIcon } from '@phosphor-icons/react';
import Button from './Button';
import LiveAnnouncement from './LiveAnnouncement';
import Tooltip from './Tooltip';
import styles from './UpvoteButton.module.css';

type UpvoteButtonProps = {
	// Everyone's upvotes, the viewer's included.
	count: number;
	// The viewer has upvoted it.
	mine: boolean;
	onToggle: () => void;
	// Shown briefly over it and read out, e.g. after a failed save.
	error?: string;
};

const upvotesLabel = (count: number) => `${count} upvote${count === 1 ? '' : 's'}`;

// An upvote toggle for a row of joined buttons that says what it is, unlike
// the poster's corner chip: "Upvote", or "Upvoted" once the viewer has, with
// the count from 2 as the chip shows it. Orange when the viewer's own upvote
// is among them.
export default function UpvoteButton({ count, mine, onToggle, error }: UpvoteButtonProps) {
	const word = mine ? 'Upvoted' : 'Upvote';
	const visibleLabel = count >= 2 ? `${word} · ${count}` : word;
	const label = count > 0 ? `${word}, ${upvotesLabel(count)}` : word;

	return (
		<div className={styles.wrapper}>
			<Tooltip text={error ?? ''} align="end" isShown={!!error} className={styles.anchor}>
				{describedBy => (
					<Button
						stacked
						icon={<ArrowFatUpIcon size={24} weight={count > 0 ? 'fill' : 'regular'} aria-hidden="true" />}
						isActive={mine}
						aria-label={label}
						aria-describedby={error ? describedBy : undefined}
						onClick={onToggle}
					>
						{visibleLabel}
					</Button>
				)}
			</Tooltip>
			<LiveAnnouncement message={error ?? ''} />
		</div>
	);
}
