# AI Call Cost Tracking — Implementation Plan

## Context

The only OpenAI-backed generator (`generateThematicAndEchoesGroups` in
`lib/suggestions/generators/thematic.ts`) already logs call duration via a
`startedAt`/`Date.now()` pair, but nothing tracks what each call actually
costs. The Chat Completions response includes a `usage` object
(`prompt_tokens`, `completion_tokens`, and — for models that support it —
`prompt_tokens_details.cached_tokens`), but no dollar figure; OpenAI doesn't
expose price through the API itself, so turning tokens into cost means
maintaining a small rate table ourselves.

This matters here specifically because `FilmPathsCache` is the actual
cost-saving mechanism in this app (TMDB is free; avoided OpenAI calls are
where money is saved) — right now that saving is asserted but not visible.
Per-call cost logging makes it checkable.

## Goal

1. Add a small, explicit cost-estimation utility that turns a `usage` object
   into a USD estimate for a given model.
2. Wire it into the one live AI-backed generator so every call logs cost
   alongside the duration it already logs.
3. Shape the utility so it's a plain function with no generator-specific
   assumptions, so it's a drop-in dependency for future AI-backed generators
   and for `scripts/benchmark-suggestions.ts` once that's built, without
   rework.

## 1. New file — `lib/ai-cost.ts`

```ts
import type { CompletionUsage } from "openai/resources/completions";

// $ per 1,000,000 tokens. Source: OpenAI's pricing page — NOT fetched
// programmatically, since OpenAI doesn't expose price via the API. Treat
// this table as needing a manual check whenever a generator's model
// changes, not as a source of truth that stays correct on its own.
type ModelRate = { input: number; output: number; cachedInput?: number };

const AI_PRICING: Record<string, ModelRate> = {
	"gpt-5.4-mini": { input: 0.75, output: 4.5 }, // VERIFY before merging
};

/**
 * Returns a USD cost estimate for one completion, or `null` if `model`
 * isn't in the table — e.g. after a model swap that forgot to update it.
 * Returning `null` rather than throwing or silently returning 0 keeps a
 * stale table from either crashing generation or logging a confidently
 * wrong number.
 */
export function estimateCost(model: string, usage: CompletionUsage | undefined): number | null {
	if (!usage) return null;
	const rate = AI_PRICING[model];
	if (!rate) return null;

	const cachedTokens = usage.prompt_tokens_details?.cached_tokens ?? 0;
	const billableInput = usage.prompt_tokens - cachedTokens;

	return (
		(billableInput / 1_000_000) * rate.input +
		(cachedTokens / 1_000_000) * (rate.cachedInput ?? rate.input * 0.1) +
		(usage.completion_tokens / 1_000_000) * rate.output
	);
}
```

Kept as a standalone module rather than inline in `thematic.ts` so it has no
dependency on any one generator's shape — `usage` is the only input — and so
it can be imported by the benchmark script later without pulling in
generator-specific code.

## 2. Wire into `lib/suggestions/generators/thematic.ts`

Extract the model string to a constant, since it's currently typed twice
(once in the `create()` call, once wherever cost is logged) — a future model
swap that updates one and not the other would make cost tracking silently
wrong instead of failing loudly:

```ts
const MODEL = "gpt-5.4-mini";
```

Use it in the existing `create()` call (`model: MODEL`), then extend the
existing duration log:

```ts
const startedAt = Date.now();
const aiRes = await client.chat.completions.create({
	model: MODEL,
	// ...unchanged
});
const cost = estimateCost(MODEL, aiRes.usage);
const costLabel = cost === null ? "cost unknown" : `~$${cost.toFixed(5)}`;
console.info(
	`[film-suggestions] thematic+echoes OpenAI call for "${movie.title}" took ${Date.now() - startedAt}ms, ${costLabel}`
);
```

Five decimal places because a single call is sub-cent — fewer digits would
round most calls to `$0.00000` and defeat the point.

## Not doing (for now)

**Persisting cost per call to DynamoDB.** Console logging matches the
existing observability pattern (duration is only ever logged, not stored),
and there's no aggregate-reporting need yet to justify a schema change to
`FilmPathsCache`. Revisit if a running-total or dashboard need shows up.

**Wiring into `scripts/benchmark-suggestions.ts`.** That script is still
design-stage, not yet in the repo. `lib/ai-cost.ts` is written with this in
mind — no generator-specific assumptions — so when the script exists it
should call `estimateCost` per run and report total spend alongside hit-rate
directly. Nothing here needs to change to support that later.

**Automated/fetched pricing.** OpenAI doesn't return price via the API, so
there's no reliable source to poll. A manually-maintained table with an
occasional check against the pricing page is the accepted trade-off, same
as any other vendor rate card.

## Open questions to verify while implementing

- Confirm `prompt_tokens_details.cached_tokens` is actually present on
  `gpt-5.4-mini` responses in `openai@^7.10.0` — don't assume from the SDK's
  TypeScript types, since this field has moved between SDK versions before.
  If it's absent for this model, the `cachedTokens` branch is simply always
  `0`, which is harmless but worth confirming rather than assuming.
- Verify the `gpt-5.4-mini` input/output rates in `AI_PRICING` against
  OpenAI's current pricing page before merging — the table above is a
  placeholder, not a checked figure.
- Confirm the `cachedInput` fallback (`rate.input * 0.1`) is a reasonable
  default for this model's actual cached-input discount, rather than
  assuming OpenAI's typical ratio applies uniformly.

## Testing checklist

- Generate suggestions for a film not already cached; confirm the console
  log shows both a duration and a plausible non-zero, sub-cent cost.
- Temporarily point `MODEL` at a string not present in `AI_PRICING` and
  confirm the log reads "cost unknown" — not `NaN`, not a thrown error.
- Hand-check one call's logged cost against `aiRes.usage` and the rate table
  to confirm the arithmetic matches expectations.
