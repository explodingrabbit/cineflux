import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { shareOrCopy } from '@/lib/share';
import ShareFilmButton from './ShareFilmButton';

vi.mock('@/lib/share', () => ({ shareOrCopy: vi.fn() }));

afterEach(() => {
	cleanup();
	vi.useRealTimers();
	vi.resetAllMocks();
});

const announcement = () => document.querySelector('[aria-live]')?.textContent;

const share = async () => {
	render(<ShareFilmButton filmId={593} title="Solaris" variant="plain" />);
	await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Share Solaris' })));
};

describe('ShareFilmButton', () => {
	it('shares the film\'s page without a tab on the end', async () => {
		vi.mocked(shareOrCopy).mockResolvedValue('shared');
		await share();

		expect(shareOrCopy).toHaveBeenCalledExactlyOnceWith(`${window.location.origin}/film/593-solaris`);
	});

	it('says when the link was copied, then stops saying so', async () => {
		vi.useFakeTimers();
		vi.mocked(shareOrCopy).mockResolvedValue('copied');
		await share();

		const button = screen.getByRole('button', { name: 'Share Solaris' });
		expect(document.getElementById(button.getAttribute('aria-describedby')!)?.textContent).toBe('Link copied');
		expect(announcement()).toBe('Link copied');

		act(() => vi.advanceTimersByTime(2000));
		expect(button.getAttribute('aria-describedby')).toBeNull();
		expect(announcement()).toBe('');
	});

	it('says when the link couldn\'t be copied', async () => {
		vi.mocked(shareOrCopy).mockResolvedValue('failed');
		await share();

		expect(announcement()).toBe('Couldn’t copy the link');
	});

	it.each(['shared', 'cancelled'] as const)('says nothing once %s', async outcome => {
		vi.mocked(shareOrCopy).mockResolvedValue(outcome);
		await share();

		expect(screen.getByRole('button', { name: 'Share Solaris' }).getAttribute('aria-describedby')).toBeNull();
	});
});
