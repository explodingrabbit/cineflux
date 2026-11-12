import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { useFilmPanelMeta } from '@/lib/hooks/useFilmPanelMeta';
import { FilmHoverPanel } from './FilmHoverPanel';

vi.mock('@/lib/hooks/useFilmPanelMeta', () => ({ useFilmPanelMeta: vi.fn() }));

const HIGHLIGHTED = { anchorName: '--pfr-a', reason: 'Directed · Shares Crime and Drama with Heat', filmId: 7 };
const META = { genres: ['Crime', 'Drama'], overview: 'A safecracker takes one last job.' };

beforeEach(() => {
	vi.mocked(useFilmPanelMeta).mockReturnValue({ meta: null, isLoading: false });
});

afterEach(() => {
	cleanup();
	vi.resetAllMocks();
});

describe('FilmHoverPanel', () => {
	it('shows the highlighted film\'s reason and looks up that film\'s details', () => {
		render(<FilmHoverPanel highlighted={HIGHLIGHTED} />);

		expect(screen.getByText(HIGHLIGHTED.reason)).toBeTruthy();
		expect(useFilmPanelMeta).toHaveBeenLastCalledWith(7);
	});

	it('looks up nothing while no film is highlighted', () => {
		render(<FilmHoverPanel highlighted={null} />);

		expect(useFilmPanelMeta).toHaveBeenLastCalledWith(null);
	});

	it('shows a spinner in place of the details while they load', () => {
		vi.mocked(useFilmPanelMeta).mockReturnValue({ meta: null, isLoading: true });
		const { container } = render(<FilmHoverPanel highlighted={HIGHLIGHTED} />);

		expect(container.querySelector('[data-meta="loading"]')).not.toBeNull();
		expect(container.querySelector('[data-meta="ready"]')).toBeNull();
		expect(screen.getByText(HIGHLIGHTED.reason)).toBeTruthy();
	});

	it('shows the genres and synopsis under the reason once they arrive', () => {
		vi.mocked(useFilmPanelMeta).mockReturnValue({ meta: META, isLoading: false });
		const { container } = render(<FilmHoverPanel highlighted={HIGHLIGHTED} />);

		expect(container.querySelector('[data-meta="ready"]')).not.toBeNull();
		expect(container.querySelector('[data-meta="loading"]')).toBeNull();
		expect(screen.getByText('Crime')).toBeTruthy();
		expect(screen.getByText('Drama')).toBeTruthy();
		expect(screen.getByText(META.overview)).toBeTruthy();

		const follows = (a: HTMLElement, b: HTMLElement) =>
			Boolean(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);
		expect(follows(screen.getByText(HIGHLIGHTED.reason), screen.getByText('Crime'))).toBe(true);
		expect(follows(screen.getByText('Crime'), screen.getByText(META.overview))).toBe(true);
	});

	it('shows only the part TMDB has', () => {
		vi.mocked(useFilmPanelMeta).mockReturnValue({ meta: { genres: [], overview: META.overview }, isLoading: false });
		const { rerender } = render(<FilmHoverPanel highlighted={HIGHLIGHTED} />);

		expect(screen.getByText(META.overview)).toBeTruthy();
		expect(screen.queryByText('Crime')).toBeNull();

		vi.mocked(useFilmPanelMeta).mockReturnValue({ meta: { genres: ['Crime'], overview: null }, isLoading: false });
		rerender(<FilmHoverPanel highlighted={HIGHLIGHTED} />);

		expect(screen.getByText('Crime')).toBeTruthy();
		expect(screen.queryByText(META.overview)).toBeNull();
	});

	it('shows the reason alone when there are no details to show', () => {
		const { container } = render(<FilmHoverPanel highlighted={HIGHLIGHTED} />);

		expect(screen.getByText(HIGHLIGHTED.reason)).toBeTruthy();
		expect(container.querySelector('[data-meta]')).toBeNull();
	});

	describe('for a film with no reason', () => {
		const NO_REASON = { anchorName: '--pfr-a', filmId: 7 };
		const isShown = (container: HTMLElement) => container.firstElementChild?.className.includes('panelVisible');

		it('shows just the genres and synopsis, with no reason heading', () => {
			vi.mocked(useFilmPanelMeta).mockReturnValue({ meta: META, isLoading: false });
			const { container } = render(<FilmHoverPanel highlighted={NO_REASON} />);

			expect(screen.queryByText('Why this film')).toBeNull();
			expect(screen.getByText('Crime')).toBeTruthy();
			expect(screen.getByText(META.overview)).toBeTruthy();
			expect(isShown(container)).toBe(true);
		});

		it('stays hidden, with no spinner, while the details load', () => {
			vi.mocked(useFilmPanelMeta).mockReturnValue({ meta: null, isLoading: true });
			const { container } = render(<FilmHoverPanel highlighted={NO_REASON} />);

			expect(container.querySelector('[data-meta]')).toBeNull();
			expect(isShown(container)).toBe(false);
		});

		it('stays hidden when there are no details to show', () => {
			const { container } = render(<FilmHoverPanel highlighted={NO_REASON} />);

			expect(container.querySelector('[data-meta]')).toBeNull();
			expect(isShown(container)).toBe(false);
		});
	});

	it('is shown as soon as a film with a reason is highlighted, details or not', () => {
		const { container } = render(<FilmHoverPanel highlighted={HIGHLIGHTED} />);

		expect(container.firstElementChild?.className.includes('panelVisible')).toBe(true);
	});

	it('is hidden while no film is highlighted', () => {
		const { container } = render(<FilmHoverPanel highlighted={null} />);

		expect(container.firstElementChild?.className.includes('panelVisible')).toBe(false);
	});

	describe('fading in', () => {
		it('fades the details in under a reason, where they replace a spinner', () => {
			vi.mocked(useFilmPanelMeta).mockReturnValue({ meta: META, isLoading: false });
			const { container } = render(<FilmHoverPanel highlighted={HIGHLIGHTED} />);

			expect(container.querySelector('[data-meta="ready"]')?.className).toContain('factsFadeIn');
			expect(container.firstElementChild?.className).not.toContain('panelDeferred');
		});

		it('fades the whole panel in slowly instead when the film has no reason', () => {
			vi.mocked(useFilmPanelMeta).mockReturnValue({ meta: META, isLoading: false });
			const { container } = render(<FilmHoverPanel highlighted={{ anchorName: '--pfr-a', filmId: 7 }} />);

			expect(container.querySelector('[data-meta="ready"]')?.className).not.toContain('factsFadeIn');
			expect(container.firstElementChild?.className).toContain('panelDeferred');
		});

		it('fades out at the normal speed once the film is no longer highlighted', () => {
			const { container } = render(<FilmHoverPanel highlighted={null} />);

			expect(container.firstElementChild?.className).not.toContain('panelDeferred');
		});
	});
});
