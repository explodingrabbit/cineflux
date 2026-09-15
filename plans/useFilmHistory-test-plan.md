# useFilmHistory — test cases to implement

Behavior cases for the deferred-reorder / trail-order / visibility-fork
design (see `history-strip-deferred-reorder-plan.md` and
`history-strip-deferred-reorder-plan-changes.md`). No test code here —
each case below is a scenario + expected outcome for Claude Code to turn
into an actual test, using whatever runner/conventions the project settles
on.

**Not covered:** age-based pruning — the retention window was never pinned
to a concrete number in the plan, so there's nothing fixed to assert
against yet. Add a case for it once that constant exists.

## 1. Empty state
No stored history → `history` is empty. Baseline sanity check, not a
behavior unique to this design, but worth having as a starting point.

## 2. New films order oldest-left, newest-right
Add several genuinely new films in sequence → they appear in the same
order they were added, oldest first. Confirms the "trail behind you"
ordering decision actually lands the way it's supposed to, not reversed.

## 3. Revisiting a currently-visible film bumps its timestamp but does not move it
Add a few films, then revisit one that's within the display window →
its position in the returned order is unchanged, but its `viewedAt`
timestamp is newer than before. This is the core fix for the original
complaint — a tile must never jump out from under the user while they're
looking at it.

## 4. A deferred bump catches up once a genuinely new film is added
Revisit a visible film (no reorder, per case 3), then add a different,
genuinely new film → the revisited film's position now reflects its
updated recency, alongside the new film landing at the newest position.
Confirms the "sync point" mechanism actually reconciles pending bumps
rather than losing them.

## 5. Revisiting a film outside the display window resyncs immediately
Build up enough history that an early film falls outside the display cap,
then revisit that buried film → it reappears immediately at the newest
position, without needing another unrelated new film to trigger it first.
This is the edge case fix: the fork must key on current visibility, not
mere existence in storage, or a buried revisit only shows up prompted by
some later, unrelated action — which is the exact bug that was found.

## 6. Storage is capped, oldest entries dropped first
Add enough genuinely new films to exceed the storage cap → the oldest
entries are the ones removed, never anything from the middle. Confirms
pruning only ever runs against a freshly-sorted array (see case 2 for why
that ordering matters) and only trims the true oldest edge.

## 7. Only the most recent films are returned for display
Add enough genuinely new films to exceed the display cap (but stay under
the storage cap) → the returned history is limited to the most recent
films, oldest-of-the-visible-set at one end. Distinguishes the display cap
from the storage cap — case 6 is about what's persisted, this is about
what's shown.
