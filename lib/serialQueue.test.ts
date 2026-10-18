import { describe, expect, it } from 'vitest';
import { createKeyedSerialQueue, createSerialQueue } from './serialQueue';

const deferred = () => {
	let resolve!: () => void;
	const promise = new Promise<void>(r => {
		resolve = r;
	});
	return { promise, resolve };
};

describe('createSerialQueue', () => {
	it('starts each task only once the one before it has settled', async () => {
		const queue = createSerialQueue();
		const first = deferred();
		const order: string[] = [];

		queue.run(async () => {
			order.push('first start');
			await first.promise;
			order.push('first end');
		});
		const second = queue.run(() => {
			order.push('second');
		});
		await Promise.resolve();
		expect(order).toEqual(['first start']);

		first.resolve();
		await second;
		expect(order).toEqual(['first start', 'first end', 'second']);
	});

	it('still runs the next task after one fails', async () => {
		const queue = createSerialQueue();
		let ran = false;

		queue.run(() => Promise.reject(new Error('failed'))).catch(() => {});
		await queue.run(() => {
			ran = true;
		});

		expect(ran).toBe(true);
	});
});

describe('createKeyedSerialQueue', () => {
	it('runs tasks for the same key in order, without holding up other keys', async () => {
		const queue = createKeyedSerialQueue<number>();
		const slow = deferred();
		const order: string[] = [];

		queue.run(1, async () => {
			await slow.promise;
			order.push('1a');
		});
		const sameKey = queue.run(1, () => {
			order.push('1b');
		});
		await queue.run(2, () => {
			order.push('2');
		});
		expect(order).toEqual(['2']);

		slow.resolve();
		await sameKey;
		expect(order).toEqual(['2', '1a', '1b']);
	});
});
