import type { SuggestionGroup } from './types';

// Each suggestion mode's accent colour, as a CSS colour value.
export const MODE_COLORS: Record<SuggestionGroup['category'], string> = {
	thematic: 'var(--color-mode-theme)',
	lineage: 'var(--color-mode-lineage)',
	people: 'var(--color-mode-people)',
};
