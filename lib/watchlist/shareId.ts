const BASE62 = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';

// 62^22 is the smallest power of 62 above 2^128, so every UUID fits.
export const SHARE_ID_LENGTH = 22;

const SHARE_ID_PATTERN = /^[0-9A-Za-z]{22}$/;

export const isShareId = (value: string): boolean => SHARE_ID_PATTERN.test(value);

// Letters and digits only, so the whole ID selects with a double-click and a
// messaging app can't drop trailing punctuation from the link.
export const encodeShareId = (uuid: string): string => {
	let value = BigInt(`0x${uuid.replace(/-/g, '')}`);
	let encoded = '';
	while (value > BigInt(0)) {
		encoded = BASE62[Number(value % BigInt(62))] + encoded;
		value /= BigInt(62);
	}
	return encoded.padStart(SHARE_ID_LENGTH, '0');
};

export const generateShareId = (): string => encodeShareId(crypto.randomUUID());
