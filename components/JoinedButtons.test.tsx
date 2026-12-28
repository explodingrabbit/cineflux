import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen, within } from '@testing-library/react';
import JoinedButtons from './JoinedButtons';

afterEach(cleanup);

describe('JoinedButtons', () => {
	it('renders its buttons in order inside a labelled group', () => {
		render(
			<JoinedButtons label="Energy">
				<button type="button">Calm</button>
				<span><button type="button">Intense</button></span>
			</JoinedButtons>
		);

		const buttons = within(screen.getByRole('group', { name: 'Energy' })).getAllByRole('button');
		expect(buttons.map(button => button.textContent)).toEqual(['Calm', 'Intense']);
	});
});
