'use client';

import Button from './Button';

type ShowMoreButtonProps = {
	// Renders nothing once this reaches 0 — same contract as RevealMoreButton,
	// so a caller never needs a separate "already showing everything" check.
	hiddenCount: number;
	// How many more this click will reveal — capped by whatever's actually
	// left, so the last page reads "Show 4 more", not "Show 12 more".
	step: number;
	onClick: () => void;
};

// A prominent, centered "Show N more" button for revealing a batch of a
// longer list — distinct from RevealMoreButton's small dashed "+N more"
// chip, which is the right weight for a filter sheet's compact "more
// options" but too quiet for the bottom of a full results grid.
export default function ShowMoreButton({ hiddenCount, step, onClick }: ShowMoreButtonProps) {
	if (hiddenCount <= 0) return null;

	return (
		<Button onClick={onClick}>
			Show {Math.min(step, hiddenCount)} more
		</Button>
	);
}
