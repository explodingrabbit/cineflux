import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import CroppedImage from './CroppedImage';

afterEach(() => {
	cleanup();
});

const cropAspect = (container: HTMLElement) =>
	(container.firstElementChild as HTMLElement).style.getPropertyValue('--crop-aspect');

describe('CroppedImage', () => {
	it('renders the image with its alt text', () => {
		render(<CroppedImage src="/how-it-works/search.png" alt="A search for Stalker" width={832} height={360} />);
		expect(screen.getByRole('img', { name: 'A search for Stalker' })).toBeTruthy();
	});

	it('frames the whole image by default, or the top cropHeight pixels of it', () => {
		const { container, rerender } = render(<CroppedImage src="/a.png" alt="Crop" width={832} height={360} />);
		expect(cropAspect(container)).toBe('832 / 360');

		rerender(<CroppedImage src="/a.png" alt="Crop" width={832} height={360} cropHeight={240} />);
		expect(cropAspect(container)).toBe('832 / 240');
	});
});
