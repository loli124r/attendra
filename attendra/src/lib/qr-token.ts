/**
 * Rotating QR token: ATD1.<sessionId>.<window>.<sig>
 * sig = base64url(HMAC-SHA256(secret, "<sessionId>.<window>"))[0..22]
 * window = floor(serverTimeMs / (rotationSeconds * 1000)).
 * Must stay identical to functions/src/lib/crypto.ts.
 */
function hexToBytes(hex: string): Uint8Array {
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i++) out[i] = parseInt(hex.substr(i * 2, 2), 16);
  return out;
}

function toBase64Url(buf: ArrayBuffer): string {
  let s = '';
  new Uint8Array(buf).forEach((b) => (s += String.fromCharCode(b)));
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export async function importSecret(secretHex: string): Promise<CryptoKey> {
  return crypto.subtle.importKey('raw', hexToBytes(secretHex) as BufferSource, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
}

export async function buildToken(key: CryptoKey, sessionId: string, window: number): Promise<string> {
  const sig = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(`${sessionId}.${window}`));
  return `ATD1.${sessionId}.${window}.${toBase64Url(sig).slice(0, 22)}`;
}

export function looksLikeToken(text: string): boolean {
  return /^ATD1\.[A-Za-z0-9]{10,40}\.\d{1,12}\.[A-Za-z0-9_-]{22}$/.test(text.trim());
}
