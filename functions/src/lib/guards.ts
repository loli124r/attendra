import type { CallableRequest } from 'firebase-functions/v2/https';
import { fail } from './errors';

export type Role = 'admin' | 'doctor' | 'student';

export interface Caller {
  uid: string;
  role: Role;
  name: string;
}

export function requireRole(req: CallableRequest, ...roles: Role[]): Caller {
  if (!req.auth) fail('unauthenticated', 'unauthenticated', 'Sign in required.');
  const role = req.auth.token.role as Role | undefined;
  if (!role || !roles.includes(role)) fail('permission-denied', 'forbidden', 'You do not have access to this action.');
  return { uid: req.auth.uid, role, name: (req.auth.token.name as string) || '' };
}
