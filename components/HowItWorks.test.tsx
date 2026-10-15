import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen, within } from '@testing-library/react';
import HowItWorks from './HowItWorks';

afterEach(() => {
	cleanup();
});

describe('HowItWorks', () => {
	it('is a section labelled by its heading', () => {
		render(<HowItWorks />);
		expect(screen.getByRole('region', { name: 'How it works' })).toBeTruthy();
		expect(screen.getByRole('heading', { level: 2, name: 'How it works' })).toBeTruthy();
	});

	it('lists the three steps in order', () => {
		render(<HowItWorks />);
		const items = within(screen.getByRole('list')).getAllByRole('listitem');

		expect(items).toHaveLength(3);
		['Start with a film you love', 'Follow the thread', 'Pick by mood'].forEach((title, i) => {
			expect(within(items[i]).getByText(title)).toBeTruthy();
		});
	});

	it('frames each screenshot at its own crop of its real size', () => {
		const { container } = render(<HowItWorks />);
		const aspects = [...container.querySelectorAll<HTMLElement>('[style*="--crop-aspect"]')]
			.map(frame => frame.style.getPropertyValue('--crop-aspect'));

		expect(aspects).toEqual(['832 / 330', '832 / 548', '832 / 250']);
	});

	it('describes each screenshot in its alt text', () => {
		render(<HowItWorks />);
		const alts = screen.getAllByRole('img').map(img => img.getAttribute('alt'));

		expect(alts).toEqual([
			'The search field with “stalker” typed and Stalker (1979) as the first result',
			'A themed path from Stalker, “Threshold journeys”, explaining what its films share, above posters for Solaris and The Sacrifice',
			'Mood filters with slow burn selected',
		]);
	});
});
