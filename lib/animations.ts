// Resolves once the element's running transitions and animations have
// finished, or been cancelled. At once where there are none: motion is
// reduced, or the browser has no Web Animations API.
export function afterAnimations(element: Element): Promise<void> {
	if (typeof element.getAnimations !== 'function') return Promise.resolve();
	const animations = element.getAnimations().map(animation => animation.finished.catch(() => undefined));
	return Promise.all(animations).then(() => undefined);
}
