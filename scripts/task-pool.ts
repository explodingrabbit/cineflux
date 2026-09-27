// Shared concurrency/retry helpers for the developer-run data scripts under
// scripts/ — extracted here once a second script needed the same logic as
// import-letterboxd-watchlist.ts, rather than duplicating it.

export const RETRY_BASE_DELAY_MS = 750;

export function sleep(ms: number): Promise<void> {
	return new Promise(resolve => setTimeout(resolve, ms));
}

export async function retryOnThrow<T>(fn: () => Promise<T>, attempts: number): Promise<T> {
	let lastError: unknown;
	for (let attempt = 0; attempt < attempts; attempt++) {
		try {
			return await fn();
		} catch (error) {
			lastError = error;
			if (attempt < attempts - 1) await sleep(RETRY_BASE_DELAY_MS * (attempt + 1));
		}
	}
	throw lastError;
}

export async function runPool<T>(items: T[], concurrency: number, worker: (item: T) => Promise<void>): Promise<void> {
	let nextIndex = 0;
	async function runWorker() {
		while (nextIndex < items.length) {
			const item = items[nextIndex++];
			await worker(item);
		}
	}
	await Promise.all(Array.from({ length: Math.min(concurrency, items.length) }, runWorker));
}
