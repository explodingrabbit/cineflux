import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import PathSection from './PathSection';

vi.mock('@/lib/watchlist/sync', () => ({
	useSyncedWatchlist: () => ({ watchStatus: () => undefined, setWatchStatus: () => {} }),
}));

vi.mock('./PathFilmCard', () => ({
	PathFilmCard: ({ film, onHighlightChange }: {
		film: { id: number; title: string; reason?: string };
		onHighlightChange: (highlighted: { anchorName: string; reason?: string; filmId: number }) => void;
	}) => (
		<button onMouseEnter={() => onHighlightChange({ anchorName: '--a', reason: film.reason, filmId: film.id })}>
			{film.title}
		</button>
	),
}));

vi.mock('./FilmHoverPanel', () => ({
	FilmHoverPanel: ({ highlighted }: { highlighted: unknown }) => (
		<div data-testid="panel">{JSON.stringify(highlighted)}</div>
	),
}));

afterEach(() => {
	cleanup();
});

const films = [{ id: 1, title: 'Thief', release_year: '1981' }];

describe('PathSection', () => {
	it('sets its accent colour for the hover panel to pick up', () => {
		const { container } = render(
			<PathSection eyebrow="Plot" films={films} isLoading={false} category="plot" accentColor="rebeccapurple" />
		);

		expect((container.firstElementChild as HTMLElement).style.getPropertyValue('--section-accent')).toBe('rebeccapurple');
	});

	it('leaves the accent unset when it has none', () => {
		const { container } = render(<PathSection eyebrow="Plot" films={films} isLoading={false} />);

		expect((container.firstElementChild as HTMLElement).style.getPropertyValue('--section-accent')).toBe('');
	});

	it('hands a highlighted film to the hover panel even when the films have no reasons', () => {
		render(<PathSection eyebrow="More from this series" films={films} isLoading={false} />);
		expect(screen.getByTestId('panel').textContent).toBe('null');

		fireEvent.mouseEnter(screen.getByRole('button', { name: 'Thief' }));

		expect(JSON.parse(screen.getByTestId('panel').textContent ?? '')).toEqual({ anchorName: '--a', filmId: 1 });
	});
});
