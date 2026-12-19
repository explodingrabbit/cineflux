'use client';

import { BookmarksIcon } from '@phosphor-icons/react';
import { SharedWatchlistNotFoundError, useOwnWatchlistLink, useSharedWatchlist } from '@/lib/hooks/useSharedWatchlist';
import NoticeBar from './NoticeBar';

type SharedWatchlistBarProps = {
	shareId: string;
};

// Says the list on the page is someone else's, by its name when it has one.
// Not shown for a link that doesn't open a list.
export default function SharedWatchlistBar({ shareId }: SharedWatchlistBarProps) {
	const { data, error } = useSharedWatchlist(shareId);
	const ownWatchlistLink = useOwnWatchlistLink();

	if (error instanceof SharedWatchlistNotFoundError) return null;

	const name = data?.name;
	if (name) {
		return (
			<NoticeBar
				icon={<BookmarksIcon aria-hidden="true" />}
				message={<>You’re viewing <strong>{name}</strong></>}
				shortMessage={<strong>{name}</strong>}
				title={name}
				action={ownWatchlistLink}
			/>
		);
	}

	return (
		<NoticeBar
			icon={<BookmarksIcon aria-hidden="true" />}
			message="You’re viewing a shared watchlist"
			shortMessage="Shared watchlist"
			action={ownWatchlistLink}
		/>
	);
}
