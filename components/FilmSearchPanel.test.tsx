import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import type { FilmHistoryEntry } from '@/lib/hooks/useFilmHistory';
import FilmSearchPanel from './FilmSearchPanel';

const historyEntry = (id: number, title: string): FilmHistoryEntry => ({
	id,
	title,
	poster_path: null,
	release_date: '1979-05-25',
	viewedAt: '2026-01-01T00:00:00.000Z',
});

// Enough recents that the empty field never tops up with popular films, so
// nothing fetches until a query is typed.
const HISTORY = [historyEntry(1, 'Stalker'), historyEntry(2, 'Heat'), historyEntry(3, 'Alien')];

vi.mock('@/lib/hooks/useFilmHistory', async importOriginal => ({
	...await importOriginal<typeof import('@/lib/hooks/useFilmHistory')>(),
	useFilmHistory: () => ({ history: HISTORY, allHistory: HISTORY }),
}));

vi.mock('@/lib/watchlist', async importOriginal => ({
	...await importOriginal<typeof import('@/lib/watchlist')>(),
	useWatchlist: () => ({ watchStatus: () => undefined }),
}));

// jsdom implements <dialog> but not showModal()/close(). These mirror the
// parts the component relies on: the `open` attribute (which also makes
// the dialog's contents visible to role queries) and the `close` event.
beforeAll(() => {
	HTMLDialogElement.prototype.showModal = function (this: HTMLDialogElement) {
		this.setAttribute('open', '');
	};
	HTMLDialogElement.prototype.close = function (this: HTMLDialogElement) {
		if (!this.hasAttribute('open')) return;
		this.removeAttribute('open');
		this.dispatchEvent(new Event('close'));
	};
});

beforeEach(() => {
	vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ results: [] }))));
	// The results list's edge fade watches its size; jsdom
	// has no ResizeObserver and does no layout anyway.
	vi.stubGlobal('ResizeObserver', class {
		observe() {}
		unobserve() {}
		disconnect() {}
	});
});

afterEach(() => {
	cleanup();
	vi.unstubAllGlobals();
});

const input = () => screen.getByPlaceholderText('Enter film title') as HTMLInputElement;
const resultLink = (title: string) => screen.getByRole('link', { name: new RegExp(title) });

// The search on the new-user landing page.
describe('FilmSearchPanel inline variant', () => {
	const renderInline = () => render(
		<>
			<FilmSearchPanel variant="inline" />
			<button type="button">Elsewhere</button>
		</>
	);
	const list = () => screen.queryByText('Recently viewed');
	const focus = (el: HTMLElement) => act(() => el.focus());

	it('leaves the input unfocused on mount', () => {
		renderInline();
		expect(document.activeElement).not.toBe(input());
	});

	it('hides the list until the input is focused', () => {
		renderInline();
		expect(list()).toBeNull();

		focus(input());
		expect(list()).not.toBeNull();
	});

	it('hides the list once focus leaves the panel', () => {
		renderInline();
		focus(input());

		focus(screen.getByRole('button', { name: 'Elsewhere' }));
		expect(list()).toBeNull();
	});

	it('keeps the list open while focus moves to a result', () => {
		renderInline();
		focus(input());

		focus(resultLink('Stalker'));
		expect(list()).not.toBeNull();
	});

	it('closes the list on Escape, keeping focus in the input, and reopens it on typing', () => {
		renderInline();
		focus(input());

		fireEvent.keyDown(input(), { key: 'Escape' });
		expect(list()).toBeNull();
		expect(document.activeElement).toBe(input());

		fireEvent.change(input(), { target: { value: 'st' } });
		expect(list()).not.toBeNull();
	});

	it('reopens the list when the focused input is clicked after Escape', () => {
		renderInline();
		focus(input());
		fireEvent.keyDown(input(), { key: 'Escape' });

		fireEvent.click(input());
		expect(list()).not.toBeNull();
	});

	it('returns focus to the input on Escape from a result', () => {
		renderInline();
		focus(input());
		focus(resultLink('Stalker'));

		fireEvent.keyDown(resultLink('Stalker'), { key: 'Escape' });
		expect(list()).toBeNull();
		expect(document.activeElement).toBe(input());
	});

	it('keeps focus in the input when a result is pressed', () => {
		renderInline();
		focus(input());
		expect(fireEvent.mouseDown(resultLink('Stalker'))).toBe(false);
	});
});

// The search dialog opened from the header. These pin its behaviour so
// changes aimed at the inline (landing page) variant can't leak into it.
describe('FilmSearchPanel modal variant', () => {
	const renderModal = (isOpen: boolean, onClose = vi.fn()) =>
		render(<FilmSearchPanel variant="modal" isOpen={isOpen} onClose={onClose} />);

	it('focuses the input when it opens', () => {
		const { rerender } = renderModal(false);
		expect(document.activeElement).not.toBe(input());

		rerender(<FilmSearchPanel variant="modal" isOpen onClose={vi.fn()} />);
		expect(document.activeElement).toBe(input());
	});

	it('clears the previous query when it reopens', () => {
		const onClose = vi.fn();
		const { rerender } = render(<FilmSearchPanel variant="modal" isOpen onClose={onClose} />);
		fireEvent.change(input(), { target: { value: 'heat' } });
		expect(input().value).toBe('heat');

		rerender(<FilmSearchPanel variant="modal" isOpen={false} onClose={onClose} />);
		rerender(<FilmSearchPanel variant="modal" isOpen onClose={onClose} />);
		expect(input().value).toBe('');
	});

	it('opens with the initial query, then clears it on a plain reopen', () => {
		const onClose = vi.fn();
		const { rerender } = render(<FilmSearchPanel variant="modal" isOpen onClose={onClose} initialQuery="stalker" />);
		expect(input().value).toBe('stalker');
		expect(screen.getByText('Search results')).toBeTruthy();

		rerender(<FilmSearchPanel variant="modal" isOpen={false} onClose={onClose} />);
		rerender(<FilmSearchPanel variant="modal" isOpen onClose={onClose} />);
		expect(input().value).toBe('');
	});

	it('keeps the list showing while focus is elsewhere in the dialog', () => {
		renderModal(true);
		act(() => screen.getByRole('button', { name: 'Close' }).focus());

		expect(screen.getByText('Recently viewed')).toBeTruthy();
		expect(resultLink('Stalker')).toBeTruthy();
	});

	it('leaves Escape on the input to the native dialog', () => {
		renderModal(true);
		expect(fireEvent.keyDown(input(), { key: 'Escape' })).toBe(true);
	});

	it('leaves mousedown on a result alone', () => {
		renderModal(true);
		expect(fireEvent.mouseDown(resultLink('Stalker'))).toBe(true);
	});

	it('closes when a result is clicked', () => {
		const onClose = vi.fn();
		renderModal(true, onClose);
		// Stops jsdom attempting the link's navigation, which it doesn't
		// implement. Runs after React's own handlers, so the row's onClick
		// still sees an untouched event.
		const preventNavigation = (e: Event) => e.preventDefault();
		document.addEventListener('click', preventNavigation);

		fireEvent.click(resultLink('Stalker'));
		document.removeEventListener('click', preventNavigation);

		expect(onClose).toHaveBeenCalledTimes(1);
		expect(screen.getByRole('dialog', { hidden: true }).hasAttribute('open')).toBe(false);
	});
});

// Up/Down through the results — the same in both variants.
describe.each(['inline', 'modal'] as const)('FilmSearchPanel arrow keys (%s)', variant => {
	const renderOpen = () => {
		render(<FilmSearchPanel variant={variant} isOpen onClose={vi.fn()} />);
		act(() => input().focus());
	};
	// Most recently viewed first, so the reverse of HISTORY.
	const links = () => screen.getAllByRole('link');
	const press = (key: string) => fireEvent.keyDown(document.activeElement!, { key });

	it('steps down through the results and wraps back to the input', () => {
		renderOpen();
		const [alien, heat, stalker] = links();

		press('ArrowDown');
		expect(document.activeElement).toBe(alien);
		press('ArrowDown');
		expect(document.activeElement).toBe(heat);
		press('ArrowDown');
		expect(document.activeElement).toBe(stalker);
		press('ArrowDown');
		expect(document.activeElement).toBe(input());
	});

	it('steps up from the input to the last result, and back up to the input', () => {
		renderOpen();
		const [alien, , stalker] = links();

		press('ArrowUp');
		expect(document.activeElement).toBe(stalker);
		act(() => alien.focus());
		press('ArrowUp');
		expect(document.activeElement).toBe(input());
	});

	it('stops the arrow keys moving the caret or scrolling the page', () => {
		renderOpen();
		expect(press('ArrowDown')).toBe(false);
		expect(press('ArrowUp')).toBe(false);
	});

	it('hands focus back to the input when typing on a result', () => {
		renderOpen();
		act(() => links()[0].focus());

		press('s');
		expect(document.activeElement).toBe(input());
	});
});

describe('FilmSearchPanel inline arrow keys after Escape', () => {
	it('reopens the list on the first press, leaving focus in the input', () => {
		render(<FilmSearchPanel variant="inline" />);
		act(() => input().focus());
		fireEvent.keyDown(input(), { key: 'Escape' });
		expect(screen.queryByText('Recently viewed')).toBeNull();

		fireEvent.keyDown(input(), { key: 'ArrowDown' });
		expect(screen.queryByText('Recently viewed')).not.toBeNull();
		expect(document.activeElement).toBe(input());
	});
});
