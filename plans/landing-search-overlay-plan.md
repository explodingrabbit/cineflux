# Landing page search: list as a focus-only overlay — plan

Source: design canvas "Cineflux Landing: How It Works" (https://claude.ai/artifact/TiuvgSjd8LhcVAsMkkdrU9), artboard **C2: Search focused, list as overlay**. D2 assumes the same behaviour.

## Today vs. C2

**Today:** the inline `FilmSearchPanel` on `NewUserHome` is a framed card (`.inlinePanel`). It always shows its Recently viewed / Popular films / Search results list in the page flow, and it auto-focuses on mount.

**C2:** the field stands on its own. The list is a separate floating card 10px below the field (`--color-ink-850`, a 1px `--color-ink-700` border, a large drop shadow) that covers the content beneath. With nothing focused, only the field shows.

## Scope: the header search must not change

Only the `inline` variant changes. The `modal` variant — the search dialog opened by the search button in `FilmHeaderBar` — must keep exactly what it does today.

**What the modal does today, which must stay the same:**
- When it opens (`isOpen` → true), the input is focused and any leftover query is cleared.
- The list is always shown while the dialog is open, whatever has focus, including the dialog's title and close button.
- Escape, a backdrop click, the close button, and clicking a result all close it through the native `<dialog>` `close` event (`useControlledDialog`). Clicking a result calls `dialogRef.current?.close()`.
- Its styling comes from `DialogPanel` + `.results`, which bleeds to the panel edges with negative margins.

**How the plan protects it:**
- Step 1 adds tests that lock in the modal's current behaviour *before* any change. Every later step must keep them passing unchanged.
- All the new wiring applies only when `!isModal`: focus tracking, the mousedown guard, the Escape handler, and the gate on whether the list renders. Nothing new is attached to the shared `body` JSX unconditionally. Variant-specific handlers are passed as `isModal ? undefined : handler`, or attached to the inline `<section>`, which the modal never renders.
- CSS: the existing `.results` rules are left alone. The inline overlay styling goes in a new class that only the inline variant applies.
- Each step's manual check includes opening the header search on a film page.

All steps go on a single branch, `landing-search-overlay`, with one commit per numbered item. Each commit leaves the app in a shippable state.

## Steps

### 1. Lock in the modal search's current behaviour with tests
- New `components/FilmSearchPanel.test.tsx`, `describe('modal variant')`. Mock `fetch`, `useFilmHistory` and `useWatchlist`. Stub `HTMLDialogElement.prototype.showModal`/`close`, since jsdom doesn't implement them: `showModal` sets `open`, and `close` clears it and dispatches `close`.
- Cases:
  - Opening (`isOpen` false → true) focuses the input.
  - Reopening after typing clears the query.
  - The list renders while open, even after focus moves to the dialog's close button.
  - Pressing Escape on the input isn't `defaultPrevented`, so native dialog dismissal still works.
  - A mousedown on a result isn't `defaultPrevented`.
  - Clicking a result row closes the dialog, which calls `onClose`.
- No production code changes. This should pass on `main` as it is.

### 2. Stop auto-focusing the inline search
- In `FilmSearchPanel`, the focus effect becomes `if (isModal && isOpen)`. Otherwise the list would open on every page load as soon as step 3 lands.
- Modal: unchanged, because the condition is still true whenever the modal opens. The step 1 test covers this.
- Trade-off: a new visitor has to click or tab into the field before typing. This is what makes "not open by default" possible.

### 3. Show the inline list only while the panel has focus
- Add `const [hasFocus, setHasFocus] = useState(false)`, set from `onFocus`/`onBlur` on the inline `<section>`. The modal doesn't render that section. React's `onBlur` bubbles like `focusout`. Close only when `!e.currentTarget.contains(e.relatedTarget)`, so moving between the input, the clear button and the result links keeps it open.
- Add `onMouseDown={isModal ? undefined : preventDefault}` on `.results`. Safari doesn't focus links on click, so `relatedTarget` would be `null` and the list would close on mousedown before the click registered. This keeps focus in the input until the link navigates.
- Escape on the inline input closes the list (`setHasFocus(false)`) and keeps focus in the input. Typing or clicking the field opens it again. The handler is only attached when `!isModal`, so in the modal Escape still goes to the native `<dialog>`.
- Render `.results` only when `isModal || hasFocus`. The list still sits in the page flow at this step, so it pushes content down. Even so, this ships on its own.
- Tests, `describe('inline variant')` in the same file:
  - with no focus there's no list
  - focusing the input shows the list
  - blurring to outside the panel hides it
  - focus moving to a result link keeps it open
  - Escape hides it
- The step 1 modal tests pass unchanged.

### 4. Make the inline list a floating overlay
- `.inlinePanel` drops its card styling (background, border, padding) and becomes a `position: relative` anchor around the field. Only the inline variant uses `.inlinePanel`.
- Wrap `.results` in a new `.resultsOverlay` card, which only the inline variant renders. It's a wrapper rather than an extra class on `.results`, because `.results`' edge-fade `mask-image` would also fade the card's border and clip its shadow. The card has:
  - `position: absolute; top: calc(100% + 0.625rem); inset-inline: 0`, with `z-index: 5`, the same as SortMenu's popover. At 10 it would paint over the sticky `FilmHeaderBar`, which is also 10, once the page scrolls.
  - `--color-ink-850` background, a 1px `--color-ink-700` border, `--radius-md`, and SortMenu's drop shadow
  - `display: none` when `.results` is `:empty`, so it never shows an empty card
  - on the `.results` inside it: `margin: 0` (cancelling the modal's bleed margins), `padding-block: 0.75rem` and `max-height: min(28rem, 60dvh)`
- The existing `.results` rules aren't edited, so the modal renders exactly as before.
- Covered by the step 1 and 3 tests. Check by eye at 1360, 768 and 390. Also open the header search on a film page at desktop and phone widths, and compare it with `main`.

### 5. (Optional) A larger hero field, as in C2/D2
- The field is about 68–72px tall with a 2px border, a 16–18px radius and a 20px font. Keep the existing accent focus ring.
- Scope it with an inline-only class on `.inputWrapper`/`.input` (for example `.inputHero`). Don't change the base `.input` rule the modal uses.
- This is purely cosmetic and can be done any time, or skipped.

### 6. Arrow-key navigation through the results (both variants)
- Added after review, and deliberately for the header search too. It's the one change here that alters the modal's behaviour, at the user's request.
- Up/Down move real focus through [input, ...result links] and wrap round through the input. The results stay plain links, so Enter follows them natively. Typing or Backspace while a result has focus moves focus back to the input during keydown, so the keystroke lands there.
- The handler sits on the input and on `.results`, not on the dialog or the inline `<section>`, so the modal's Escape still goes to the native `<dialog>`. In the inline variant, when the list is closed after Escape, the first Up/Down just reopens it.
- Tests run for both variants (`describe.each`): stepping down and wrapping, stepping up, arrows are `defaultPrevented`, and typing on a result refocuses the input. One inline-only test checks that an arrow reopens the list after Escape.
