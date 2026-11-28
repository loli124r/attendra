import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';

/** Token: ATD1.<sessionId>.<window>.<signature>. Must match src/lib/qr-token.ts on the web app. */
export const TOKEN_RE = /^ATD1\.([A-Za-z0-9]{10,40})\.(\d{1,12})\.([A-Za-z0-9_-]{22})$/;

export function newSecret(): string {
  return randomBytes(32).toString('hex');
}

export function signWindow(secretHex: string, sessionId: string, window: number): string {
  return createHmac('sha256', Buffer.from(secretHex, 'hex'))
    .update(`${sessionId}.${window}`)
    .digest('base64url')
    .slice(0, 22);
}

export function safeEqual(a: string, b: string): boolean {
  const ab = Buffer.from(a);
  const bb = Buffer.from(b);
  return ab.length === bb.length && timingSafeEqual(ab, bb);
}

const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789';
export function generatePassword(length = 10): string {
  const bytes = randomBytes(length);
  let out = '';
  for (let i = 0; i < length; i++) out += ALPHABET[bytes[i] % ALPHABET.length];
  return out;
}
