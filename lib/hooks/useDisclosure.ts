'use client';

import { useCallback, useState } from 'react';

/**
 * Whether something that opens in place is open, for one that eases out as
 * it closes: `close` leaves it `isClosing`, still to be shown, until it
 * reports through `closed` that it has finished. Opening it as it closes
 * turns it around; `closeAtOnce` skips the closing.
 */
export function useDisclosure() {
	const [isOpen, setIsOpen] = useState(false);
	const [isClosing, setIsClosing] = useState(false);

	const open = useCallback(() => {
		setIsClosing(false);
		setIsOpen(true);
	}, []);
	const close = useCallback(() => {
		setIsOpen(false);
		setIsClosing(true);
	}, []);
	const closeAtOnce = useCallback(() => {
		setIsOpen(false);
		setIsClosing(false);
	}, []);
	const closed = useCallback(() => setIsClosing(false), []);
	const toggle = () => {
		if (isOpen) close();
		else open();
	};

	return { isOpen, isClosing, isShown: isOpen || isClosing, open, close, closeAtOnce, closed, toggle };
}
