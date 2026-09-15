# History strip: deferred reorder on revisit

## Problem being fixed

`useFilmHistory` is currently a branching/path model: `currentIndex` tracks a
pointer, revisits just move the pointer, and new films splice in at
`currentIndex + 1`. That's being replaced with a recency-ordered (MRU) list so
that timestamp-based pruning has a coherent "oldest edge" to trim from.

But a naive MRU implementation — re-sort the array immediately whenever a
film's `viewedAt` bumps — makes the strip visibly reorder the instant the user
clicks an older tile. Clicking back and forth between two tiles makes them
swap places on every click. This plan avoids that by splitting "record that
this was viewed" from "reflect that in the display order" into two separate
moments.

## Data model changes

```ts
type FilmHistoryEntry = {
	id: number;
	title: string;
	poster_path: string | null;
	release_date: string | null;
	viewedAt: string; // ISO timestamp, bumped on every view, not just first add
};

type FilmHistoryState = {
	entries: FilmHistoryEntry[]; // committed DISPLAY order — see below
};
```

`currentIndex` goes away entirely. It existed to support positional insertion
and adjacency-on-removal, neither of which need an index once order is
recency-driven — `removeEntry`'s landing logic can work directly off the
entries array (see "What doesn't change").

Bump the storage key: `cineflux:film-history-v3` (shape changed again — drops
`currentIndex`, adds `viewedAt`), following the existing versioning
convention.

**Important framing:** `entries` is not "the array sorted by `viewedAt`" at
all times. It's the last-committed display order. `viewedAt` on an individual
entry can be more recent than its position implies, until the next sync
point catches it up. That gap is the whole mechanism.

## `addEntry` — two paths

```ts
const addEntry = useCallback((entry: Omit<FilmHistoryEntry, 'viewedAt'>) => {
	setStore(prev => {
		const now = new Date().toISOString();
		const existingIdx = prev.entries.findIndex(e => e.id === entry.id);

		if (existingIdx !== -1) {
			// REVISIT — bump the timestamp in place, do not reorder.
			// Pruning eligibility becomes accurate immediately; the tile
			// does not move.
			const entries = prev.entries.map((e, i) =>
				i === existingIdx ? { ...e, viewedAt: now } : e
			);
			return { entries };
		}

		// GENUINELY NEW FILM — this is the sync point. Every bump that's
		// accumulated silently since the last sync gets caught up here,
		// in the same pass that inserts the new entry and prunes.
		const withNew = [...prev.entries, { ...entry, viewedAt: now }];
		const resorted = withNew.sort((a, b) => a.viewedAt.localeCompare(b.viewedAt));
		const pruned = pruneHistory(resorted); // see below
		return { entries: pruned };
	});
}, []);
```

Sorted **ascending** — oldest first, newest last — so the array's index order
matches display left-to-right directly, with no reversal needed at render
time. The new entry's `viewedAt` is `now`, so it's guaranteed the largest
value and lands last in the sort — i.e. rightmost, extending the trail
forward. No separate "append" step needed; it falls out of the sort.

## Pruning — only runs at the sync point

```ts
const MAX_ENTRIES = 100; // storage cap
const MAX_AGE_MS = /* whatever retention window has been settled on */;

function pruneHistory(entries: FilmHistoryEntry[]): FilmHistoryEntry[] {
	const cutoff = Date.now() - MAX_AGE_MS;
	const notExpired = entries.filter(e => new Date(e.viewedAt).getTime() >= cutoff);
	return notExpired.slice(-MAX_ENTRIES); // entries is sorted asc (oldest first), so this drops from the front
}
```

Pruning deliberately does **not** run on the revisit path. A revisit can't
push the list over the storage cap (nothing is added), and running an
age-based sweep against a not-yet-resorted array would risk trimming from the
middle again — the exact bug this plan exists to avoid. Pruning only ever
looks at an array that was just freshly sorted, so it only ever trims the
real oldest edge — which, with the trail reading left-to-right, is the far
left of the strip. That reads naturally: the trail fades from behind you as
it gets too long, not from wherever you happen to be standing.

The 20-item **display** cap is a separate, cheaper concern — a `.slice(0, 20)`
at render time in `FilmHistoryStrip` (or wherever the strip consumes
`history`), not part of storage pruning. No need to couple it to this change.

## What doesn't change

- **Active-tile highlighting** — `FilmHistoryStrip` already matches
  `entry.id === currentId`, where `currentId` comes from the loaded film's id
  via the route, not from the hook's internal state. Unaffected.
- **Scroll-into-view effect** — keyed off `currentId` and `history`. Since a
  revisit no longer changes array order or entry count, the existing item's
  DOM position is stable and this effect won't misfire mid-browse. This is a
  direct side benefit of the change, not something that needs touching.
- **`removeEntry`** — the "land on the adjacent film" behavior when removing
  the currently-viewed entry can be rebuilt directly off array position
  instead of `prev.currentIndex`:

  ```ts
  const idx = prev.entries.findIndex(e => e.id === id);
  const entries = prev.entries.filter(e => e.id !== id);
  const isCurrent = id === currentIdParam; // passed in from the caller, same as FilmHeaderBar does today
  const landingIdx = Math.min(idx, entries.length - 1);
  const adjacent = isCurrent ? (entries[landingIdx] ?? null) : null;
  ```

  Manual removal is a direct user action, not subject to the deferred-sync
  concern — it can mutate `entries` immediately.

## Display order: a trail, not a shelf

Oldest on the left, newest on the right — the strip reads as a trail you've
left behind you as you browse, not a shelf of recent picks. This is why the
sort above is ascending rather than descending; no reversal happens at
render time, `entries[0]` is simply the leftmost tile.

One consequence worth flagging explicitly: the currently-active tile is now
almost always the rightmost one (since opening any new film puts it last).
The existing scroll-into-view effect in `FilmHistoryStrip` already handles
this with no code changes — it scrolls whenever the active tile is outside
the visible range — but the practical effect is that it'll now fire on
nearly every new-film navigation once the strip is wider than the viewport,
not just when a user deliberately clicks back into older history. Previously
(newest-left) a new film would usually land in view for free. That trade is
the direct cost of the trail metaphor, and matches the "extending forward"
feel rather than the "resting at a fixed landmark" feel.

## Accepted tradeoff (worth stating plainly, not smoothing over)

If a user bounces between the same handful of films for a long session
without ever opening a genuinely new one, no sync point occurs — so an entry
that's technically past the age cutoff won't get swept until the next real
navigation. Nothing is displayed incorrectly (the visible order is still
whatever was last committed) and nothing exceeds the storage cap in the
meantime, since the cap is only ever at risk of being breached by an
*addition*. This is a direct consequence of tying pruning to the same event
that makes reordering safe to do — the alternative (sweeping on every
revisit) reintroduces the original bug.

## Quick verification checklist

- Click an older tile → tile stays in place, becomes active, no slide/jump.
- Click back and forth rapidly between two older tiles → no shuffling at all.
- Open a genuinely new film → array re-sorts once, new entry lands at the
  far right (end), any films revisited since the last new film land at their
  correct recency position in the same pass, and the strip auto-scrolls to
  reveal it.
- Push past 100 stored entries via new films only → oldest (leftmost, by the
  now-synced order) drop off, never from the middle.
- Remove the currently-viewed film via the X button → redirects to the
  adjacent entry, same as today.
