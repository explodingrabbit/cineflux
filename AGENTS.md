# Agent instructions

## Region

Default to Australia (AU) for anything region-, locale- or currency-specific, not
the US.

## UI and design

- **An edge means pressable.** Borders and outlines are reserved for interactive
  elements (buttons, toggles, chips). To tell two non-interactive labels apart, vary
  fill, colour or font weight instead.
- **Keep film metadata minimal.** Title and year; runtime, rating and vote count
  where relevant. No release-status badge and no full day/month release date.
- **Phosphor icons:** import the non-deprecated `*Icon` names (`StarIcon`, not
  `Star`), even where surrounding code still uses the legacy bare names.

## Code structure

- Give a UI element with its own visual identity its own component, with a
  content-agnostic prop API — even when it has only one caller.
- Extract shared code rather than duplicate it, even if that means touching
  working files. Keep behaviour-neutral extractions in their own commits so the
  feature commit stays small.
- When a refactor leaves a small helper file with the new module as its only
  caller, fold the helper into that module.

## Git

- One branch per plan, one commit per step on it — not a branch per step.
- Commit only. Merge only when asked.
- Commit a plan file, in the `plans` folder, only once it has been implemented. Leave
  unimplemented plans uncommitted.
- Don't edit a plan file once it has been implemented. It records what was planned
  at the time.

## Dev environment

- A dev server is already running on `localhost:3000`; use it. Don't start
  another, and never stop one by name (`pkill -f "next dev"` kills it too).
- Don't run `next build` while that server is running — both write to `.next/`,
  and the build leaves the dev server serving errors until it's restarted. Verify
  with `yarn tsc --noEmit`, `yarn lint` and `yarn test` instead.

## Known pitfalls

- **Scroll on `/film/[id]`:** clicking through to another film resets scroll to
  the top via an explicit, popstate-aware reset (`usePopstateAwareScrollReset`)
  so back/forward keeps the browser's own restoration. Don't replace it with
  `template.tsx` or Next's built-in scroll handling; that broke once the page
  gained sticky columns.

## Comments

Default to writing no comment. Add one only when a reader who knows the language,
framework and APIs in use would still be missing something from the code itself.

### Worth a comment

- **The non-obvious why:** a hidden constraint, an invariant the code relies on, a
  workaround for a browser or library quirk, or behaviour that would otherwise look
  like a bug.
- **A deliberate choice a reader might "fix":** e.g. why a sort is strict `<`, why a
  write is conditional, why something is module-level rather than per-component.
- **Units, ranges or meanings a type can't express:** e.g. "Minutes", "1 or 2",
  "absent means unwatched".

### Not worth a comment

- **Restating the code** or naming what a well-known API does (`useId()`,
  `Promise.all`, a `never` exhaustiveness check, `margin-left: auto`).
- **Labels and dividers:** section banners (`// --- Step 1 ---`,
  `/* Responsive Design */`), or a doc comment that only repeats the function name
  ("Fetches movie details from TMDB").
- **Arithmetic spelled out:** e.g. `// 30 days` next to `30 * 24 * 60 * 60 * 1000`.
- **Reasons repeated:** a why already explained at the other end of the same
  coupling. Explain it once, where it's enforced.

### Never

- **No references to other files.** Don't name other components, hooks, CSS
  modules, routes-as-files, tests, scripts or plan docs ("see `useScrollLock`",
  "same as `WatchlistPanel`'s", "(lib/watchlist/sync.ts)",
  "per plans/foo.md"). They go stale on every rename and pull unrelated files into
  diffs. Describe the behaviour or constraint itself, in words that stand alone
  ("the background provider refresh", "the sticky header"). Names of things used in
  the same file are fine.
- **No lists of callers or consumers** ("shared by X and Y", "used by the PUT
  route"). Callers change; the comment won't.
- **No history:** no "now that…", "previously…", "used to…", "no longer…", and no
  changelog notes on constants (`VERSION = 8; // title is now model-written`). Why
  something changed belongs in the commit message.
- **No references to mockups, wireframes or design-rule numbers** ("wireframe 3a",
  "mockup 6b", "rule 9"). State the rule itself.
- **No commented-out code.** Delete it; git has it. If a feature is deliberately
  switched off, say so in one line next to the switch, not in a commented-out block.

### Keeping comments true

- When you change code, update or delete any comment in that code it makes wrong.
- Don't edit an unrelated file only to reword a comment.

### Style

- Match the surrounding file's comment density and form: `//` above the line in
  TS/TSX, `/* */` in CSS, JSDoc where the file already uses it for exported
  hooks/functions.
- Prefer one or two plain sentences over a paragraph. Lead with the constraint, then
  the consequence of ignoring it.
