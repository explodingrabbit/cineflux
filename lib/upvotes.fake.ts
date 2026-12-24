import { BatchWriteCommand, DeleteCommand, GetCommand, PutCommand, QueryCommand } from '@aws-sdk/lib-dynamodb';
import type { UpvoteItem } from './upvotes';

type Row = UpvoteItem & Record<string, unknown>;
type Share = { shareId: string; userId: string; createdAt: string };

const conditionFailure = () => Object.assign(new Error('condition'), { name: 'ConditionalCheckFailedException' });

// An in-memory stand-in for the Upvotes and WatchlistShares tables, for a
// route test's mocked `ddb.send`. Rows can carry any extra attributes.
export function fakeUpvoteTables({ shares = [] as Share[], rows = [] as Row[] } = {}) {
	const table: Row[] = [...rows];
	const keyOf = (key: Record<string, unknown>) => (row: Row) => row.ownerId === key.ownerId && row.filmVoter === key.filmVoter;

	const send = async (command: unknown) => {
		if (command instanceof GetCommand) {
			return { Item: shares.find(share => share.shareId === command.input.Key?.shareId) };
		}
		if (command instanceof QueryCommand) {
			const values = command.input.ExpressionAttributeValues ?? {};
			const prefix = values[':prefix'] as string | undefined;
			return {
				Items: table.filter(row => row.ownerId === values[':ownerId'] && (!prefix || row.filmVoter.startsWith(prefix))),
			};
		}
		if (command instanceof PutCommand) {
			const item = command.input.Item as Row;
			if (table.some(keyOf(item))) throw conditionFailure();
			table.push(item);
			return {};
		}
		if (command instanceof DeleteCommand) {
			const index = table.findIndex(keyOf(command.input.Key ?? {}));
			if (index >= 0) table.splice(index, 1);
			return {};
		}
		if (command instanceof BatchWriteCommand) {
			for (const requests of Object.values(command.input.RequestItems ?? {})) {
				for (const request of requests) {
					const index = table.findIndex(keyOf(request.DeleteRequest?.Key ?? {}));
					if (index >= 0) table.splice(index, 1);
				}
			}
			return {};
		}
		throw new Error(`Unexpected command ${String(command)}`);
	};

	return { send, rows: table };
}

export const upvoteRow = (ownerId: string, filmId: number, voterId: string, extra: Record<string, unknown> = {}): Row => ({
	ownerId,
	filmVoter: `${filmId}#${voterId}`,
	filmId,
	voterId,
	createdAt: '2026-01-01T00:00:00.000Z',
	...extra,
});
