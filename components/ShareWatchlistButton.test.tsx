import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { __resetShareLinkForTests } from '@/lib/watchlist/shareLink';
import { __resetSyncedAccessTokenForTests } from '@/lib/watchlist/signInSync';
import WatchlistHomeHeading from './WatchlistHomeHeading';

type TestUser = { access_token: string; profile: { given_name?: string } };

const auth = vi.hoisted(() => ({
	isAuthenticated: true,
	isLoading: false,
	isRestoring: false,
	user: null as TestUser | null,
}));

const signIn = vi.hoisted(() => vi.fn<() => Promise<'signedIn' | 'cancelled' | 'failed' | 'ignored'>>(() => Promise.resolve('cancelled')));

vi.mock('@/lib/cognito/client', async () => {
	const { fakeAuthClient } = await import('@/lib/cognito/client.fake');
	return fakeAuthClient(auth, signIn);
});

const SHARE_ID = '7RKE2sawAICsEsyZKHWW6r';
const NEW_SHARE_ID = '1wHZ5Ruo3kBcDgy9EjMuLM';
const SHARE_URL = `${window.location.origin}/shared/${SHARE_ID}`;
const NEW_SHARE_URL = `${window.location.origin}/shared/${NEW_SHARE_ID}`;

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

let fetchMock: ReturnType<typeof vi.fn>;
let writeText: ReturnType<typeof vi.fn>;

type Server = {
	link: { shareId: string; name: string | null } | null;
	createStatus: number;
	renameStatus: number;
	deleteStatus: number;
};
let server: Server;

const stubFetch = (overrides: Partial<Server> = {}) => {
	server = { link: null, createStatus: 200, renameStatus: 200, deleteStatus: 204, ...overrides };
	fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
		if (url === '/api/watchlist/sync') return json({ entries: [] });
		const body = init?.body ? JSON.parse(String(init.body)) : undefined;
		switch (init?.method) {
			case 'POST':
				if (server.createStatus !== 200) return json({ error: 'down' }, server.createStatus);
				server.link ??= { shareId: NEW_SHARE_ID, name: body.name || null };
				return json(server.link);
			case 'PATCH':
				if (server.renameStatus !== 200) return json({ error: 'down' }, server.renameStatus);
				server.link = { ...server.link!, name: body.name || null };
				return json({ name: body.name || null });
			case 'DELETE':
				if (server.deleteStatus !== 204) return json({ error: 'down' }, server.deleteStatus);
				server.link = null;
				return new Response(null, { status: 204 });
			default:
				return json({ shareId: server.link?.shareId ?? null, name: server.link?.name ?? null });
		}
	});
	vi.stubGlobal('fetch', fetchMock);
};

const requests = () => fetchMock.mock.calls.map(([url, init]) => `${init?.method ?? 'GET'} ${url}`);
const bodiesOf = (method: string) => fetchMock.mock.calls
	.filter(([, init]) => init?.method === method)
	.map(([, init]) => JSON.parse(String(init.body)));

const shareButton = () => screen.getByRole('button', { name: 'Share' });
const dialog = (name: string) => screen.getByRole('dialog', { name });
const queryDialog = (name: string) => screen.queryByRole('dialog', { name });
const nameField = () => screen.getByRole('textbox', { name: 'Watchlist name' }) as HTMLInputElement;
const announcement = () => document.querySelector('[aria-live="polite"]')?.textContent;

const renderHeading = async () => {
	render(<WatchlistHomeHeading unwatchedCount={3} canShare />);
	await waitFor(() => expect(fetchMock).toHaveBeenCalled());
	await act(async () => {});
};

const click = async (element: HTMLElement) => {
	await act(async () => {
		fireEvent.click(element);
	});
};

const typeName = (value: string) => {
	fireEvent.change(nameField(), { target: { value } });
};

beforeEach(() => {
	auth.isAuthenticated = true;
	auth.isRestoring = false;
	auth.user = { access_token: 'token', profile: { given_name: 'Sam' } };
	signIn.mockReset();
	__resetShareLinkForTests();
	__resetSyncedAccessTokenForTests();
	writeText = vi.fn(() => Promise.resolve());
	Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
	stubFetch();
});

afterEach(() => {
	cleanup();
	vi.unstubAllGlobals();
	delete (navigator as { share?: unknown }).share;
});

describe('Share button', () => {
	it('isn\'t rendered with nothing unwatched', () => {
		render(<WatchlistHomeHeading unwatchedCount={0} canShare />);

		expect(screen.queryByRole('button', { name: /Share/ })).toBeNull();
	});

	it('isn\'t offered on a heading that doesn\'t ask for it', () => {
		render(<WatchlistHomeHeading unwatchedCount={3} />);

		expect(screen.queryByRole('button', { name: /Share/ })).toBeNull();
	});

	it('looks up an existing link when it shows, without creating one', async () => {
		render(<WatchlistHomeHeading unwatchedCount={3} canShare />);

		await waitFor(() => expect(requests()).toEqual(['GET /api/watchlist/share']));
	});

	it('is the only sharing control on the page', async () => {
		stubFetch({ link: { shareId: SHARE_ID, name: 'Sam’s watchlist' } });
		await renderHeading();

		expect(screen.getAllByRole('button').map(button => button.textContent)).toEqual(['Share']);
		expect(screen.queryByText(/Rename|Stop sharing/)).toBeNull();
	});
});

describe('Share button with no link', () => {
	it('opens the name dialog, with "<first name>’s watchlist" selected', async () => {
		await renderHeading();

		await click(shareButton());

		expect(dialog('Share your watchlist')).toBeTruthy();
		expect(nameField().value).toBe('Sam’s watchlist');
		expect(nameField().maxLength).toBe(40);
		expect(document.activeElement).toBe(nameField());
		expect([nameField().selectionStart, nameField().selectionEnd]).toEqual([0, 'Sam’s watchlist'.length]);
		expect(screen.getByText('Anyone with the link will see this name. The link stays up to date as your watchlist changes.')).toBeTruthy();
		expect(requests()).toEqual(['GET /api/watchlist/share']);
	});

	it('starts the name empty without a first name from the sign-in', async () => {
		auth.user = { access_token: 'token', profile: {} };
		await renderHeading();

		await click(shareButton());

		expect(nameField().value).toBe('');
	});

	it('creates the link with the name, copies it, closes and says so', async () => {
		await renderHeading();
		await click(shareButton());
		typeName('Film night');

		await click(within(dialog('Share your watchlist')).getByRole('button', { name: 'Share' }));

		expect(bodiesOf('POST')).toEqual([{ name: 'Film night' }]);
		expect(writeText).toHaveBeenCalledWith(NEW_SHARE_URL);
		expect(queryDialog('Share your watchlist')).toBeNull();
		expect(shareButton().textContent).toBe('Share');
		expect(screen.getByRole('tooltip', { hidden: true }).textContent).toBe('Link copied');
		expect(announcement()).toBe('Link copied');
	});

	it('submits with Enter', async () => {
		await renderHeading();
		await click(shareButton());

		await act(async () => {
			fireEvent.submit(nameField().form!);
		});

		expect(bodiesOf('POST')).toEqual([{ name: 'Sam’s watchlist' }]);
	});

	it('closes on Cancel without creating a link', async () => {
		await renderHeading();
		await click(shareButton());

		await click(screen.getByRole('button', { name: 'Cancel' }));

		expect(queryDialog('Share your watchlist')).toBeNull();
		expect(requests()).toEqual(['GET /api/watchlist/share']);
	});

	it('shows a short error when the link can\'t be created, and stays open', async () => {
		stubFetch({ createStatus: 500 });
		await renderHeading();
		await click(shareButton());

		await click(within(dialog('Share your watchlist')).getByRole('button', { name: 'Share' }));

		expect(within(dialog('Share your watchlist')).getByRole('alert').textContent).toBe('Couldn’t create the link. Try again.');
	});

	it('asks for another tap when the browser refuses to copy after waiting for the link', async () => {
		writeText.mockRejectedValue(Object.assign(new Error('not allowed'), { name: 'NotAllowedError' }));
		await renderHeading();
		await click(shareButton());
		const submit = within(dialog('Share your watchlist')).getByRole('button', { name: 'Share' });

		await click(submit);

		expect(submit.textContent).toContain('Tap to share');
		expect(nameField().readOnly).toBe(true);
		writeText.mockResolvedValue(undefined);
		await click(submit);
		expect(writeText).toHaveBeenLastCalledWith(NEW_SHARE_URL);
		expect(bodiesOf('POST')).toHaveLength(1);
		expect(queryDialog('Share your watchlist')).toBeNull();
	});

	it('shows the new link to copy by hand when copying fails for another reason', async () => {
		writeText.mockRejectedValue(new Error('no clipboard'));
		await renderHeading();
		await click(shareButton());

		await click(within(dialog('Share your watchlist')).getByRole('button', { name: 'Share' }));

		expect((screen.getByRole('textbox', { name: 'Link' }) as HTMLInputElement).value).toBe(NEW_SHARE_URL);
	});

	it('opens the share sheet on a touch screen', async () => {
		const share = vi.fn(() => Promise.resolve());
		Object.defineProperty(navigator, 'share', { value: share, configurable: true });
		vi.stubGlobal('matchMedia', (query: string) => ({ matches: query === '(pointer: coarse)', media: query, addEventListener: () => {}, removeEventListener: () => {} }));
		await renderHeading();
		await click(shareButton());

		await click(within(dialog('Share your watchlist')).getByRole('button', { name: 'Share' }));

		expect(share).toHaveBeenCalledWith({ url: NEW_SHARE_URL });
		expect(writeText).not.toHaveBeenCalled();
		expect(queryDialog('Share your watchlist')).toBeNull();
	});
});

describe('Share button with a link', () => {
	beforeEach(() => {
		stubFetch({ link: { shareId: SHARE_ID, name: 'Sam’s watchlist' } });
	});

	it('opens the options, with the name and the link', async () => {
		await renderHeading();

		await click(shareButton());

		expect(dialog('Share your watchlist')).toBeTruthy();
		expect(screen.getByText('Anyone with the link can see your unwatched films, including ones you add later.')).toBeTruthy();
		expect(nameField().value).toBe('Sam’s watchlist');
		expect((screen.getByRole('textbox', { name: 'Link' }) as HTMLInputElement).value).toBe(SHARE_URL);
		expect(writeText).not.toHaveBeenCalled();
	});

	it('copies the full link and says so', async () => {
		await renderHeading();
		await click(shareButton());

		await click(screen.getByRole('button', { name: 'Copy link' }));

		expect(writeText).toHaveBeenCalledWith(SHARE_URL);
		expect(within(dialog('Share your watchlist')).getByText('Link copied', { selector: '[aria-live]' })).toBeTruthy();
	});

	it('saves a changed name when it closes', async () => {
		await renderHeading();
		await click(shareButton());
		typeName('Film night');

		await click(screen.getByRole('button', { name: 'Done' }));

		expect(bodiesOf('PATCH')).toEqual([{ name: 'Film night' }]);
		expect(queryDialog('Share your watchlist')).toBeNull();
		await click(shareButton());
		expect(nameField().value).toBe('Film night');
	});

	it('doesn\'t save an unchanged name', async () => {
		await renderHeading();
		await click(shareButton());
		typeName('  Sam’s   watchlist ');

		await click(screen.getByRole('button', { name: 'Close' }));

		expect(bodiesOf('PATCH')).toEqual([]);
		expect(queryDialog('Share your watchlist')).toBeNull();
	});

	it('stays open with the edited name when the save fails', async () => {
		stubFetch({ link: { shareId: SHARE_ID, name: 'Sam’s watchlist' }, renameStatus: 500 });
		await renderHeading();
		await click(shareButton());
		typeName('Film night');

		await click(screen.getByRole('button', { name: 'Done' }));

		expect(dialog('Share your watchlist')).toBeTruthy();
		expect(screen.getByRole('alert').textContent).toBe('Couldn’t save the name. Try again.');
		expect(nameField().value).toBe('Film night');
	});
});

describe('Stop sharing', () => {
	beforeEach(() => {
		stubFetch({ link: { shareId: SHARE_ID, name: 'Film night' } });
	});

	const openConfirm = async () => {
		await renderHeading();
		await click(shareButton());
		await click(screen.getByRole('button', { name: 'Stop sharing' }));
	};

	it('asks first, and Cancel goes back to the options without saving or stopping', async () => {
		await openConfirm();
		const confirm = dialog('Stop sharing your watchlist?');
		expect(within(confirm).getByText('The link will stop working for everyone who has it. If you share again, you’ll get a new link.')).toBeTruthy();

		await click(within(confirm).getByRole('button', { name: 'Cancel' }));

		expect(queryDialog('Stop sharing your watchlist?')).toBeNull();
		expect(dialog('Share your watchlist')).toBeTruthy();
		expect(requests()).toEqual(['GET /api/watchlist/share']);
	});

	it('doesn\'t save a half-edited name on Cancel', async () => {
		await renderHeading();
		await click(shareButton());
		typeName('Half');
		await click(screen.getByRole('button', { name: 'Stop sharing' }));

		await click(within(dialog('Stop sharing your watchlist?')).getByRole('button', { name: 'Cancel' }));

		expect(bodiesOf('PATCH')).toEqual([]);
		expect(nameField().value).toBe('Half');
	});

	it('stops, closes both dialogs, returns focus to Share, and the next share is a first share', async () => {
		await openConfirm();

		await click(within(dialog('Stop sharing your watchlist?')).getByRole('button', { name: 'Stop sharing' }));

		expect(requests()).toEqual(['GET /api/watchlist/share', 'DELETE /api/watchlist/share']);
		expect(screen.queryByRole('dialog')).toBeNull();
		expect(document.activeElement).toBe(shareButton());
		expect(announcement()).toBe('Stopped sharing');

		await click(shareButton());
		expect(nameField().value).toBe('Sam’s watchlist');
		expect(screen.queryByRole('textbox', { name: 'Link' })).toBeNull();
	});

	it('shows a short error and changes nothing when stopping fails', async () => {
		stubFetch({ link: { shareId: SHARE_ID, name: 'Film night' }, deleteStatus: 500 });
		await openConfirm();
		const confirm = dialog('Stop sharing your watchlist?');

		await click(within(confirm).getByRole('button', { name: 'Stop sharing' }));

		expect(within(confirm).getByRole('alert').textContent).toBe('Couldn’t stop sharing. Try again.');
		expect(dialog('Share your watchlist')).toBeTruthy();
		await click(within(confirm).getByRole('button', { name: 'Cancel' }));
		expect((screen.getByRole('textbox', { name: 'Link' }) as HTMLInputElement).value).toBe(SHARE_URL);
	});
});

describe('Share button signed out', () => {
	const signOut = () => {
		auth.isAuthenticated = false;
		auth.user = null;
	};
	// A new element each time, so a rerender reaches the button.
	const heading = () => <WatchlistHomeHeading unwatchedCount={3} canShare />;
	const prompt = () => queryDialog('Sign in to share your watchlist');

	// Signs in from the open prompt, then renders the signed-in account.
	const signInFromPrompt = async (rerender: (ui: React.ReactElement) => void) => {
		signIn.mockResolvedValue('signedIn');
		await click(within(prompt()!).getByRole('button', { name: 'Continue with Google' }));
		auth.isAuthenticated = true;
		auth.user = { access_token: 'token', profile: { given_name: 'Sam' } };
		await act(async () => rerender(heading()));
	};

	it('shows the same button, asking to sign in when pressed, without any request', async () => {
		signOut();
		render(heading());

		await click(shareButton());

		expect(prompt()?.textContent).toContain('Sharing uses your account, so the link stays up to date as your list changes.');
		expect(fetchMock).not.toHaveBeenCalled();
	});

	it('after signing in, syncs and looks up the link, then names a first share without creating it', async () => {
		signOut();
		const { rerender } = render(heading());
		await click(shareButton());

		await signInFromPrompt(rerender);

		await waitFor(() => expect(dialog('Share your watchlist')).toBeTruthy());
		expect(prompt()).toBeNull();
		expect(requests()).toContain('POST /api/watchlist/sync');
		expect(requests()).toContain('GET /api/watchlist/share');
		expect(requests()).not.toContain('POST /api/watchlist/share');
	});

	it('after signing in, opens the options when the account already shares a link', async () => {
		signOut();
		stubFetch({ link: { shareId: SHARE_ID, name: 'Sam’s watchlist' } });
		const { rerender } = render(heading());
		await click(shareButton());

		await signInFromPrompt(rerender);

		await waitFor(() => expect(queryDialog('Share your watchlist')).not.toBeNull());
		expect(screen.getByRole('textbox', { name: 'Link' })).toBeTruthy();
		expect(requests()).not.toContain('POST /api/watchlist/share');
	});

	it('holds a press while the sign-in restores, then acts normally', async () => {
		auth.isRestoring = true;
		const { rerender } = render(heading());

		await click(shareButton());
		expect(prompt()).toBeNull();

		auth.isRestoring = false;
		await act(async () => rerender(heading()));

		await waitFor(() => expect(dialog('Share your watchlist')).toBeTruthy());
		expect(nameField().value).toBe('Sam’s watchlist');
	});
});
