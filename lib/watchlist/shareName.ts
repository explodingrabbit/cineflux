// UTF-16 code units, the same unit as an input's maxlength.
export const SHARE_NAME_MAX_LENGTH = 40;

// A watchlist name as stored: one line, single-spaced, trimmed. '' means no
// name. null means it can't be stored (too long, or not text).
export function cleanShareName(raw: unknown): string | null {
	if (typeof raw !== 'string') return null;
	const cleaned = raw
		.replace(/\s+/g, ' ')
		.replace(/\p{Cc}/gu, '')
		.replace(/ {2,}/g, ' ')
		.trim();
	return cleaned.length > SHARE_NAME_MAX_LENGTH ? null : cleaned;
}
