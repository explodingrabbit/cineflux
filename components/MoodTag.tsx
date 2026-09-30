import { CircleHalfIcon, CircleIcon } from '@phosphor-icons/react';
import Tag from './Tag';

type MoodTagProps = {
	label: string;
	// How strongly a film leans on this mood axis (1 or 2 — see
	// describeFilmTone/matchedMoodTags), rendered as a half/full circle icon.
	strength: number;
	variant?: 'filled' | 'muted';
};

export default function MoodTag({ label, strength, variant }: MoodTagProps) {
	return (
		<Tag
			variant={variant}
			size="sm"
			icon={strength >= 2
				? <CircleIcon size={10} weight="fill" aria-hidden="true" />
				: <CircleHalfIcon size={10} weight="fill" aria-hidden="true" />}
		>
			{label}
		</Tag>
	);
}
