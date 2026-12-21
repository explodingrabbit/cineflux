import { beforeEach, describe, expect, it, vi } from 'vitest';
import { getShare } from '@/lib/watchlist/shares';
import { generateMetadata } from './page';

vi.mock('@/lib/watchlist/shares', () => ({ getShare: vi.fn() }));
vi.mock('@/components/SharedWatchlistBar', () => ({ default: () => null }));
vi.mock('@/components/SharedWatchlistHome', () => ({ default: () => null }));

const mockedGetShare = vi.mocked(getShare);

const SHARE_ID = '7RKE2sawAICsEsyZKHWW6r';

const metadataFor = (shareId: string) => generateMetadata({
	params: Promise.resolve({ shareId }),
	searchParams: Promise.resolve({}),
} as Parameters<typeof generateMetadata>[0]);

beforeEach(() => {
	mockedGetShare.mockReset().mockResolvedValue(null);
});

describe('shared watchlist metadata', () => {
	it('titles the page and its link preview with the list\'s name, and keeps it out of search results', async () => {
		mockedGetShare.mockResolvedValue({ shareId: SHARE_ID, userId: 'user-1', createdAt: '2026-01-01T00:00:00.000Z', name: 'Sam’s watchlist' });

		const metadata = await metadataFor(SHARE_ID);
		expect(metadata).toMatchObject({ title: 'Sam’s watchlist', robots: { index: false } });
		expect(metadata.openGraph).toMatchObject({ title: 'Sam’s watchlist', url: `/shared/${SHARE_ID}` });
		expect(mockedGetShare).toHaveBeenCalledWith(SHARE_ID);
	});

	it('falls back to "A shared watchlist" without a name', async () => {
		mockedGetShare.mockResolvedValue({ shareId: SHARE_ID, userId: 'user-1', createdAt: '2026-01-01T00:00:00.000Z' });

		expect((await metadataFor(SHARE_ID)).title).toBe('A shared watchlist');
	});

	it('keeps the unnamed title for an unknown link, and doesn\'t look up a malformed one', async () => {
		expect((await metadataFor(SHARE_ID)).title).toBe('A shared watchlist');
		expect((await metadataFor('nope')).title).toBe('A shared watchlist');
		expect(mockedGetShare).toHaveBeenCalledTimes(1);
	});
});
