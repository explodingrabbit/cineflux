import { describe, expect, it } from 'vitest';
import { afterAnimations } from './animations';

const settle = () => new Promise(resolve => setTimeout(resolve, 0));

const deferred = () => {
	let resolve!: () => void;
	let reject!: (reason: unknown) => void;
	const promise = new Promise<void>((res, rej) => {
		resolve = res;
		reject = rej;
	});
	return { promise, resolve, reject };
};

const withAnimations = (finished: Promise<void>[]) => {
	const element = document.createElement('div');
	element.getAnimations = () => finished.map(promise => ({ finished: promise }) as unknown as Animation);
	return element;
};

describe('afterAnimations', () => {
	it('resolves at once without the Web Animations API', async () => {
		await expect(afterAnimations(document.createElement('div'))).resolves.toBeUndefined();
	});

	it('waits for every running animation, a cancelled one included', async () => {
		const opacity = deferred();
		const translate = deferred();
		let done = false;
		afterAnimations(withAnimations([opacity.promise, translate.promise])).then(() => {
			done = true;
		});

		opacity.resolve();
		await settle();
		expect(done).toBe(false);

		translate.reject(new DOMException('Cancelled', 'AbortError'));
		await settle();
		expect(done).toBe(true);
	});
});
