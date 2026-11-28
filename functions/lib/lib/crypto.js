"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.TOKEN_RE = void 0;
exports.newSecret = newSecret;
exports.signWindow = signWindow;
exports.safeEqual = safeEqual;
exports.generatePassword = generatePassword;
const node_crypto_1 = require("node:crypto");
/** Token: ATD1.<sessionId>.<window>.<signature>. Must match src/lib/qr-token.ts on the web app. */
exports.TOKEN_RE = /^ATD1\.([A-Za-z0-9]{10,40})\.(\d{1,12})\.([A-Za-z0-9_-]{22})$/;
function newSecret() {
    return (0, node_crypto_1.randomBytes)(32).toString('hex');
}
function signWindow(secretHex, sessionId, window) {
    return (0, node_crypto_1.createHmac)('sha256', Buffer.from(secretHex, 'hex'))
        .update(`${sessionId}.${window}`)
        .digest('base64url')
        .slice(0, 22);
}
function safeEqual(a, b) {
    const ab = Buffer.from(a);
    const bb = Buffer.from(b);
    return ab.length === bb.length && (0, node_crypto_1.timingSafeEqual)(ab, bb);
}
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789';
function generatePassword(length = 10) {
    const bytes = (0, node_crypto_1.randomBytes)(length);
    let out = '';
    for (let i = 0; i < length; i++)
        out += ALPHABET[bytes[i] % ALPHABET.length];
    return out;
}
//# sourceMappingURL=crypto.js.map