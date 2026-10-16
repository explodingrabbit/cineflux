import type { Icon } from '@phosphor-icons/react';
import SplitFillIcon from './SplitFillIcon';
import Tag from './Tag';

type MoodTagProps = {
	label: string;
	icon: Icon;
	// How strongly a film leans on this mood axis (1 or 2), rendered as a
	// half/full fill of the icon.
	strength: number;
	variant?: 'filled' | 'muted';
};

export default function MoodTag({ label, icon, strength, variant }: MoodTagProps) {
	return (
		<Tag
			variant={variant}
			size="sm"
			icon={<SplitFillIcon icon={icon} fill={strength >= 2 ? 'full' : 'half'} size={12} />}
		>
			{label}
		</Tag>
	);
}
