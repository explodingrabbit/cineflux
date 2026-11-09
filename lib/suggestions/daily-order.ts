export const localDayKey = (date: Date): string => (
	`${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
);

// 32-bit FNV-1a.
const hashString = (text: string): number => {
	let hash = 0x811c9dc5;
	for (let i = 0; i < text.length; i++) {
		hash ^= text.charCodeAt(i);
		hash = Math.imul(hash, 0x01000193);
	}
	return hash >>> 0;
};

// Puts items in a random order that holds for the day (`day` is any string
// that changes daily). Ranking each item by a hash of the day and its own
// key, rather than shuffling the list, means other items coming and going
// never reorder the rest.
export const inDailyOrder = <T>(items: T[], day: string, keyOf: (item: T) => string): T[] => items
	.map(item => {
		const key = keyOf(item);
		return { item, key, rank: hashString(`${day}:${key}`) };
	})
	.sort((a, b) => a.rank - b.rank || a.key.localeCompare(b.key))
	.map(({ item }) => item);
