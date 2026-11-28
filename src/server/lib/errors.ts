export type ErrorCode =
  | 'invalid-argument' | 'not-found' | 'already-exists' | 'permission-denied' | 'unauthenticated'
  | 'failed-precondition' | 'deadline-exceeded' | 'internal';

const STATUS: Record<ErrorCode, number> = {
  'invalid-argument': 400, 'not-found': 404, 'already-exists': 409, 'permission-denied': 403,
  unauthenticated: 401, 'failed-precondition': 412, 'deadline-exceeded': 410, internal: 500,
};

/** Error with a stable machine-readable `reason` (mapped to errors.* i18n keys on the client). */
export class ApiError extends Error {
  constructor(public status: number, public reason: string, message?: string) {
    super(message || reason);
  }
  /** Mirrors the Firebase callable error shape so existing callers keep working. */
  get details() {
    return { reason: this.reason };
  }
}

export function fail(code: ErrorCode, reason: string, message?: string): never {
  throw new ApiError(STATUS[code], reason, message);
}
