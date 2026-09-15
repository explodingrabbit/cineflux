# History strip deferred-reorder plan — edge case fix

Change to `history-strip-deferred-reorder-plan.md`, below. Read against that
document — this only covers what moved.

## Revisit fork re-keyed: current visibility, not mere existence in storage

Found via an edge case: a film already in the 100-entry store but pushed
outside the ~20-item display window got its `viewedAt` bumped on revisit but
never resynced, since the original fork treated "exists anywhere in storage"
as the revisit case and always deferred. It stayed invisible until some
unrelated new film happened to trigger the next sync point. Deferring only
protects against a *visible* tile jumping — a buried entry has nothing on
screen to jump, so it should resync immediately instead.

**New constant, single source of truth for the display cap:**

```ts
const HISTORY_DISPLAY_CAP = 20;
```

**`addEntry`'s fork condition — changed:**

```ts
// before
if (existingIdx !== -1) {
	// bump in place, never reorder
}

// after
const isCurrentlyVisible =
	existingIdx !== -1 &&
	existingIdx >= prev.entries.length - HISTORY_DISPLAY_CAP;

if (isCurrentlyVisible) {
	// bump in place, never reorder
}
// else: full sync (bump/insert, resort, prune) — now covers both a
// genuinely new film AND a buried revisit, not just new films
```

**Hook's return — display cap moved out of the component and into the hook:**

```ts
// before
return { history: state.entries, addEntry, removeEntry };

// after
return { history: state.entries.slice(-HISTORY_DISPLAY_CAP), addEntry, removeEntry };
```

`HISTORY_DISPLAY_CAP` now has to live in the hook regardless, to drive the
visibility check — so it made sense to also be the one place deciding what
`history` gets returned, rather than duplicating the number in
`FilmHistoryStrip` as well.

**Verification checklist — one case added:**

- Revisit a film that's in storage but currently outside the display window
  (e.g. via a link from an unrelated film's page) → resyncs immediately and
  reappears at the far right, without waiting for some other new film to be
  opened first.
