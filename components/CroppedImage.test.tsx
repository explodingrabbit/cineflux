import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import CroppedImage from './CroppedImage';

const IMAGE = { src: '/crop.png', width: 832, height: 360 };

afterEach(() => {
	cleanup();
});

const cropAspect = (container: HTMLElement) =>
	(container.firstElementChild as HTMLElement).style.getPropertyValue('--crop-aspect');

describe('CroppedImage', () => {
	it('renders the image with its alt text', () => {
		render(<CroppedImage src={IMAGE} alt="A search for Stalker" />);
		expect(screen.getByRole('img', { name: 'A search for Stalker' })).toBeTruthy();
	});

	it('frames the whole image by default, or the top cropHeight pixels of it', () => {
		const { container, rerender } = render(<CroppedImage src={IMAGE} alt="Crop" />);
		expect(cropAspect(container)).toBe('832 / 360');

		rerender(<CroppedImage src={IMAGE} alt="Crop" cropHeight={240} />);
		expect(cropAspect(container)).toBe('832 / 240');
	});
});
