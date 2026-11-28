import { fail } from './errors';

export type Role = 'admin' | 'doctor' | 'student';

/** Minimal request shape shared by all handlers (verified ID token + JSON body). */
export interface ApiRequest {
  data: unknown;
  auth: { uid: string; token: Record<string, unknown> } | null;
}

export interface Caller {
  uid: string;
  role: Role;
  name: string;
}

export function requireRole(req: ApiRequest, ...roles: Role[]): Caller {
  if (!req.auth) fail('unauthenticated', 'unauthenticated', 'Sign in required.');
  const role = req.auth.token.role as Role | undefined;
  if (!role || !roles.includes(role)) fail('permission-denied', 'forbidden', 'You do not have access to this action.');
  return { uid: req.auth.uid, role, name: (req.auth.token.name as string) || '' };
}

export type Handler = (req: ApiRequest) => Promise<unknown>;
export const handler = (fn: Handler): Handler => fn;
