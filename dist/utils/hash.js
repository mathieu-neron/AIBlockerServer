"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.sha256 = sha256;
exports.getHashPrefix = getHashPrefix;
exports.hashVideoID = hashVideoID;
exports.hashUserID = hashUserID;
exports.hashIP = hashIP;
exports.generateUUIDv7 = generateUUIDv7;
exports.generatePrefixedId = generatePrefixedId;
const crypto = __importStar(require("crypto"));
function sha256(input) {
    return crypto.createHash('sha256').update(input).digest('hex');
}
function getHashPrefix(hash, length = 5) {
    return hash.substring(0, length);
}
function hashVideoID(videoID) {
    const fullHash = sha256(videoID);
    const prefix = getHashPrefix(fullHash);
    return { fullHash, prefix };
}
function hashUserID(userID, salt) {
    return sha256(userID + salt);
}
function hashIP(ip) {
    return sha256(ip);
}
// Generate UUIDv7 (time-ordered) without hyphens
function generateUUIDv7() {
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
function generatePrefixedId(prefix) {
    return `${prefix}_${generateUUIDv7()}`;
}
