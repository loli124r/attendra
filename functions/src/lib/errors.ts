import { HttpsError, type FunctionsErrorCode } from 'firebase-functions/v2/https';

/**
 * All errors carry a stable machine-readable `reason` in `details` so the client
 * can show a localized message instead of the raw English text.
 */
export function fail(code: FunctionsErrorCode, reason: string, message?: string): never {
  throw new HttpsError(code, message || reason, { reason });
}
