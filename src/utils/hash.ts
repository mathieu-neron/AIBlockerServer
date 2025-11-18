import * as crypto from 'crypto';

export function sha256(input: string): string {
    return crypto.createHash('sha256').update(input).digest('hex');
}

export function getHashPrefix(hash: string, length: number = 5): string {
    return hash.substring(0, length);
}

export function hashVideoID(videoID: string): { fullHash: string; prefix: string } {
    const fullHash = sha256(videoID);
    const prefix = getHashPrefix(fullHash);
    return { fullHash, prefix };
}

export function hashUserID(userID: string, salt: string): string {
    return sha256(userID + salt);
}

export function hashIP(ip: string): string {
    return sha256(ip);
}

// Generate UUIDv7 (time-ordered) without hyphens
export function generateUUIDv7(): string {
    // Get timestamp (milliseconds since epoch)
    const timestamp = BigInt(Date.now());

    // Generate random bytes
    const randomBytes = crypto.randomBytes(10);

    // UUIDv7 format (without hyphens):
    // - 48 bits: timestamp (ms)
    // - 4 bits: version (0111 = 7)
    // - 12 bits: random
    // - 2 bits: variant (10)
    // - 62 bits: random

    const timestampHex = timestamp.toString(16).padStart(12, '0');
    const randomHex = randomBytes.toString('hex');

    // Construct UUID: timestamp (48 bits) + version (4 bits) + random
    const uuid = timestampHex + '7' + randomHex.substring(1, 3) + randomHex.substring(3);

    // Set variant bits (10xx xxxx for the 17th hex char)
    const chars = uuid.split('');
    const variantChar = parseInt(chars[16], 16);
    chars[16] = ((variantChar & 0x3) | 0x8).toString(16);

    return chars.join('');
}

// Generate prefixed UUIDv7
export function generatePrefixedId(prefix: string): string {
    return `${prefix}_${generateUUIDv7()}`;
}