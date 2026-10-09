import Tag from './Tag';
import MoodTag from './MoodTag';
import type { FilmRowTag } from './FilmRow';

type FilmRowTagsProps = {
	tags?: FilmRowTag[];
	// Each caller's own .tags class (FilmRow.module.css, FilmGridCard.module.css)
	// — same markup, different surrounding layout, so this doesn't own the class.
	className: string;
};

// The mood/genre tag chip row shared by FilmRow and FilmGridCard: a Tag for
// a plain label, or a MoodTag where the match has a strength to show.
export default function FilmRowTags({ tags, className }: FilmRowTagsProps) {
	if (!tags || tags.length === 0) return null;

	return (
		<span className={className}>
			{tags.map(tag => (
				tag.strength === undefined
					? <Tag key={tag.label} variant={tag.variant} size="sm">{tag.label}</Tag>
					: <MoodTag key={tag.label} label={tag.label} strength={tag.strength} variant={tag.variant} />
			))}
		</span>
	);
}
