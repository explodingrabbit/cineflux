import { vi } from 'vitest';

// `import "server-only"` throws unconditionally under vitest's default
// module resolution (no `react-server` condition set) — not a no-op here
// like it is under Next's actual server runtime. Stubbed globally so every
// server-side module can be imported under test without repeating this in
// each test file.
vi.mock('server-only', () => ({}));

// jsdom gaps, filled for every test. Assigned directly rather than with
// vi.stubGlobal, since tests call vi.unstubAllGlobals() after each case.
//
// jsdom implements <dialog> but not showModal()/close(). These mirror the
// parts components rely on: the `open` attribute (which also makes the
// dialog's contents visible to role queries), the `close` event, and focus
// going back to where it was when the dialog opened.
const focusBeforeDialog = new WeakMap<HTMLDialogElement, Element | null>();
HTMLDialogElement.prototype.showModal = function (this: HTMLDialogElement) {
	focusBeforeDialog.set(this, document.activeElement);
	this.setAttribute('open', '');
};
HTMLDialogElement.prototype.close = function (this: HTMLDialogElement) {
	if (!this.hasAttribute('open')) return;
	this.removeAttribute('open');
	const previous = focusBeforeDialog.get(this);
	if (previous instanceof HTMLElement && previous.isConnected) previous.focus();
	this.dispatchEvent(new Event('close'));
};

// jsdom does no layout, so there's nothing to observe or scroll.
globalThis.ResizeObserver = class {
	observe() {}
	unobserve() {}
	disconnect() {}
};
window.scrollTo = () => {};
Element.prototype.scrollTo = () => {};
Element.prototype.scrollIntoView = () => {};

// Never matches, i.e. the desktop layout.
window.matchMedia = (query: string) => ({
	matches: false,
	media: query,
	onchange: null,
	addEventListener: () => {},
	removeEventListener: () => {},
	addListener: () => {},
	removeListener: () => {},
	dispatchEvent: () => false,
});
