import Tag from './Tag';
import MoodTag from './MoodTag';
import type { FilmRowTag } from './FilmRow';

type FilmRowTagsProps = {
	tags?: FilmRowTag[];
	// Each caller's own .tags class — same markup, different surrounding
	// layout, so this doesn't own the class.
	className: string;
};

// The mood/genre tag chip row: a Tag for a plain label, or a MoodTag where
// the tag is a mood with a strength to show.
export default function FilmRowTags({ tags, className }: FilmRowTagsProps) {
	if (!tags || tags.length === 0) return null;

	return (
		<span className={className}>
			{tags.map(tag => (
				tag.mood === undefined
					? <Tag key={tag.label} variant={tag.variant} size="sm">{tag.label}</Tag>
					: <MoodTag key={tag.label} label={tag.label} icon={tag.mood.icon} strength={tag.mood.strength} variant={tag.variant} />
			))}
		</span>
	);
}
