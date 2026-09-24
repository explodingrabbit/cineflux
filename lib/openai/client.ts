import "server-only";
import OpenAI from 'openai';
import type { CompletionUsage } from 'openai/resources/completions';
import { getParameter, SSM_PARAMS } from '@/lib/ssm';

export const createClient = async (): Promise<OpenAI> => {
	const apiKey = await getParameter(SSM_PARAMS.OPENAI_API_KEY);
	return new OpenAI({ apiKey });
};

// $ per 1,000,000 tokens. Source: OpenAI's pricing page — NOT fetched
// programmatically, since OpenAI doesn't expose price via the API. Treat
// this table as needing a manual check whenever a generator's model
// changes, not as a source of truth that stays correct on its own.
// Verified 2026-09-10.
type ModelRate = { input: number; output: number; cachedInput?: number };

const AI_PRICING: Record<string, ModelRate> = {
	"gpt-5.4-mini": { input: 0.75, output: 4.5, cachedInput: 0.075 },
	"gpt-5.4": { input: 2.5, output: 15, cachedInput: 0.25 },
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

/**
 * Logs the duration and estimated cost of one chat completion call.
 * `label` is the caller's full log-line prefix through the "took"/"in"
 * verb — e.g. `[film-suggestions] thematic OpenAI call for "${movie.title}" took`
 * — so each call site keeps its own exact existing wording; this only
 * appends the shared `${duration}ms, ${costLabel}` suffix.
 */
export function logCompletionCost(
	label: string,
	model: string,
	usage: CompletionUsage | undefined,
	startedAt: number,
): void {
	const cost = estimateCost(model, usage);
	const costLabel = cost === null ? "cost unknown" : `~$${cost.toFixed(5)}`;
	console.info(`${label} ${Date.now() - startedAt}ms, ${costLabel}`);
}
