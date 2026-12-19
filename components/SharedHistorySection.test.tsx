import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, render, screen, within } from '@testing-library/react';
import { renderToString } from 'react-dom/server';
import { recordVisit, STORAGE_KEY, __resetSharedHistoryForTests, type SharedHistoryEntry } from '@/lib/hooks/useSharedHistory';
import { __resetShareLinkForTests, createShareLink } from '@/lib/watchlist/shareLink';
import SharedHistorySection from './SharedHistorySection';

vi.mock('@/lib/cognito/client', () => ({ onSignOut: () => () => {}, useAuth: () => ({}) }));

const idFor = (n: number) => String(n).padStart(22, 'A');

const visit = (n: number, extra: Partial<SharedHistoryEntry> = {}) =>
	recordVisit({ shareId: idFor(n), name: `List ${n}`, filmCount: 5, posterPaths: ['/a.jpg', null], ...extra });

// Monday 15 June 2026, mid-afternoon local time.
const NOW = new Date(2026, 5, 15, 15, 0);

const cards = () => screen.queryAllByRole('link');
const cardDetail = (n: number) => within(screen.getByRole('link', { name: new RegExp(`List ${n}`) })).getByText(/viewed/).textContent;

const visitAt = (date: Date, n: number, extra: Partial<SharedHistoryEntry> = {}) => {
	vi.setSystemTime(date);
	visit(n, extra);
	vi.setSystemTime(NOW);
};

beforeEach(() => {
	__resetSharedHistoryForTests();
	__resetShareLinkForTests();
	window.localStorage.clear();
	vi.useFakeTimers();
	vi.setSystemTime(NOW);
});

afterEach(() => {
	cleanup();
	vi.useRealTimers();
});

describe('SharedHistorySection', () => {
	it('renders nothing with no entries', () => {
		const { container } = render(<SharedHistorySection />);

		expect(container.innerHTML).toBe('');
	});

	it('renders nothing on the server', () => {
		visit(1);

		expect(renderToString(<SharedHistorySection />)).toBe('');
	});

	it('lists the newest first, each card one link to its list', () => {
		visit(1);
		visit(2);
		render(<SharedHistorySection />);

		expect(screen.getByRole('heading', { level: 2, name: 'Watchlists you’ve viewed' })).toBeTruthy();
		expect(screen.getByText('Shared with you')).toBeTruthy();
		expect(screen.getByText('Saved in this browser only.')).toBeTruthy();
		expect(cards().map(link => link.getAttribute('href'))).toEqual([`/shared/${idFor(2)}`, `/shared/${idFor(1)}`]);
	});

	it('gives each card a single tab stop, with decorative posters', () => {
		visit(1);
		const { container } = render(<SharedHistorySection />);

		const focusable = container.querySelectorAll('a, button, input, [tabindex]');
		expect(focusable).toHaveLength(1);
		expect([...container.querySelectorAll('img')].map(img => img.getAttribute('alt'))).toEqual(['', '']);
	});

	it('names a list without a name "A shared watchlist"', () => {
		visit(1, { name: null });
		visit(2, { name: '' });
		render(<SharedHistorySection />);

		expect(screen.getAllByText('A shared watchlist')).toHaveLength(2);
	});

	it('counts "1 film" and "N films"', () => {
		visit(1, { filmCount: 1 });
		visit(2, { filmCount: 32 });
		render(<SharedHistorySection />);

		expect(cardDetail(1)).toBe('1 film · viewed today');
		expect(cardDetail(2)).toBe('32 films · viewed today');
	});

	it('says how long ago each list was viewed, in calendar days', () => {
		visitAt(new Date(2026, 5, 14, 23, 30), 1);
		visitAt(new Date(2026, 5, 12, 9, 0), 2);
		visitAt(new Date(2026, 5, 1, 9, 0), 3);
		visitAt(new Date(2026, 4, 10, 9, 0), 4);
		render(<SharedHistorySection />);

		expect(cardDetail(1)).toBe('5 films · viewed yesterday');
		expect(cardDetail(2)).toBe('5 films · viewed 3 days ago');
		expect(cardDetail(3)).toBe('5 films · viewed 2 weeks ago');
		expect(cardDetail(4)).toBe('5 films · viewed last month');
	});

	it('offers no way to remove an entry', () => {
		visit(1);
		render(<SharedHistorySection />);

		expect(screen.queryByRole('button')).toBeNull();
	});

	it('never shows the viewer\'s own link, and forgets it', async () => {
		vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ shareId: idFor(1), name: null }))));
		visit(1);
		visit(2);
		await act(() => createShareLink('token', 'Mine').then(() => {}));
		render(<SharedHistorySection />);

		expect(cards().map(link => link.getAttribute('href'))).toEqual([`/shared/${idFor(2)}`]);
		expect(JSON.parse(window.localStorage.getItem(STORAGE_KEY)!).entries.map((e: SharedHistoryEntry) => e.shareId)).toEqual([idFor(2)]);
		vi.unstubAllGlobals();
	});
});
