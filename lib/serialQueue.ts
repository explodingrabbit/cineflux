type Task = () => Promise<void> | void;

// Runs tasks one at a time: each starts once the one before it has settled,
// whether it succeeded or failed.
export function createSerialQueue() {
	let tail: Promise<void> = Promise.resolve();

	const run = (task: Task): Promise<void> => {
		tail = tail.then(task, task);
		return tail;
	};

	const reset = () => {
		tail = Promise.resolve();
	};

	return { run, reset };
}

// A separate serial queue per key: tasks for the same key run one at a time,
// while tasks for different keys don't wait on each other.
export function createKeyedSerialQueue<K>() {
	const tails = new Map<K, Promise<void>>();

	const run = (key: K, task: Task): Promise<void> => {
		const next = (tails.get(key) ?? Promise.resolve()).then(task, task);
		tails.set(key, next);
		next.finally(() => {
			if (tails.get(key) === next) tails.delete(key);
		});
		return next;
	};

	return { run };
}
