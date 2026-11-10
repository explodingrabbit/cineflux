import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { useFilmPanelMeta } from '@/lib/hooks/useFilmPanelMeta';
import { PathFilmReasonPanel } from './PathFilmReasonPanel';

vi.mock('@/lib/hooks/useFilmPanelMeta', () => ({ useFilmPanelMeta: vi.fn() }));

const HIGHLIGHTED = { anchorName: '--pfr-a', reason: 'Directed · Shares Crime and Drama with Heat', filmId: 7 };
const META = { rating: 7.2, voteCount: 1400, runtime: 123, genres: ['Crime', 'Drama'], credit: 'Directed by Michael Mann', tagline: 'One last score' };

beforeEach(() => {
	vi.mocked(useFilmPanelMeta).mockReturnValue({ meta: null, isLoading: false });
});

afterEach(() => {
	cleanup();
	vi.resetAllMocks();
});

describe('PathFilmReasonPanel', () => {
	it('shows the highlighted film\'s reason and looks up that film\'s details', () => {
		render(<PathFilmReasonPanel highlighted={HIGHLIGHTED} />);

		expect(screen.getByText(HIGHLIGHTED.reason)).toBeTruthy();
		expect(useFilmPanelMeta).toHaveBeenLastCalledWith(7);
	});

	it('looks up nothing while no film is highlighted', () => {
		render(<PathFilmReasonPanel highlighted={null} />);

		expect(useFilmPanelMeta).toHaveBeenLastCalledWith(null);
	});

	it('shows a spinner in place of the details while they load', () => {
		vi.mocked(useFilmPanelMeta).mockReturnValue({ meta: null, isLoading: true });
		const { container } = render(<PathFilmReasonPanel highlighted={HIGHLIGHTED} />);

		expect(container.querySelector('[data-meta="loading"]')).not.toBeNull();
		expect(container.querySelector('[data-meta="ready"]')).toBeNull();
		expect(screen.getByText(HIGHLIGHTED.reason)).toBeTruthy();
	});

	it('shows the details above the reason once they arrive', () => {
		vi.mocked(useFilmPanelMeta).mockReturnValue({ meta: META, isLoading: false });
		const { container } = render(<PathFilmReasonPanel highlighted={HIGHLIGHTED} />);

		expect(container.querySelector('[data-meta="ready"]')).not.toBeNull();
		expect(container.querySelector('[data-meta="loading"]')).toBeNull();
		expect(screen.getByText('7.2')).toBeTruthy();
		expect(screen.getByText('2h 3m')).toBeTruthy();
		expect(screen.getByText('Crime')).toBeTruthy();
	});

	it('shows the director and tagline above the reason', () => {
		vi.mocked(useFilmPanelMeta).mockReturnValue({ meta: META, isLoading: false });
		render(<PathFilmReasonPanel highlighted={HIGHLIGHTED} />);

		const precedes = (a: HTMLElement, b: HTMLElement) =>
			Boolean(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);

		expect(precedes(screen.getByText('Directed by Michael Mann'), screen.getByText(HIGHLIGHTED.reason))).toBe(true);
		expect(precedes(screen.getByText('One last score'), screen.getByText('7.2'))).toBe(true);
		expect(precedes(screen.getByText('Crime'), screen.getByText(HIGHLIGHTED.reason))).toBe(true);
	});

	it('shows the reason alone when there are no details to show', () => {
		const { container } = render(<PathFilmReasonPanel highlighted={HIGHLIGHTED} />);

		expect(screen.getByText(HIGHLIGHTED.reason)).toBeTruthy();
		expect(container.querySelector('[data-meta]')).toBeNull();
	});

	describe('when the panel carries the title and year', () => {
		const WITH_TITLE = { ...HIGHLIGHTED, title: 'Thief', year: '1981' };

		it('shows the title and year straight away, with a spinner under them while the details load', () => {
			vi.mocked(useFilmPanelMeta).mockReturnValue({ meta: null, isLoading: true });
			const { container } = render(<PathFilmReasonPanel highlighted={WITH_TITLE} />);

			expect(screen.getByRole('heading', { level: 4, hidden: true }).textContent).toBe('Thief1981');
			expect(container.querySelector('[data-meta="loading"]')).not.toBeNull();
		});

		it('puts the title above the director, the details and the reason', () => {
			vi.mocked(useFilmPanelMeta).mockReturnValue({ meta: META, isLoading: false });
			render(<PathFilmReasonPanel highlighted={WITH_TITLE} />);

			const precedes = (a: HTMLElement, b: HTMLElement) =>
				Boolean(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);
			const heading = screen.getByRole('heading', { level: 4, hidden: true });

			expect(precedes(heading, screen.getByText('Directed by Michael Mann'))).toBe(true);
			expect(precedes(heading, screen.getByText(HIGHLIGHTED.reason))).toBe(true);
		});

		it('keeps the title and the reason when there are no details', () => {
			render(<PathFilmReasonPanel highlighted={WITH_TITLE} />);

			expect(screen.getByRole('heading', { level: 4, hidden: true }).textContent).toBe('Thief1981');
			expect(screen.getByText(HIGHLIGHTED.reason)).toBeTruthy();
		});
	});

	it('shows no title when the highlight carries none', () => {
		vi.mocked(useFilmPanelMeta).mockReturnValue({ meta: META, isLoading: false });
		render(<PathFilmReasonPanel highlighted={HIGHLIGHTED} />);

		expect(screen.queryByRole('heading', { hidden: true })).toBeNull();
	});
});
