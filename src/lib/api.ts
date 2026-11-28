import { fb } from './firebase';
import type { AttendanceStatus } from './types';

/** Error thrown by the API client; `details.reason` maps to errors.* i18n keys. */
export class ApiCallError extends Error {
  constructor(public code: string, public details: { reason: string }, message?: string) {
    super(message || details.reason);
  }
}

/** Calls a server handler at /api/<name>, authenticated with the user's Firebase ID token. */
function callable<I, O>(name: string) {
  return async (data: I): Promise<O> => {
    const user = fb().auth.currentUser;
    const token = user ? await user.getIdToken() : null;
    let res: Response;
    try {
      res = await fetch(`/api/${name}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
        body: JSON.stringify(data ?? {}),
        cache: 'no-store',
      });
    } catch {
      throw new ApiCallError('network', { reason: 'network' });
    }
    let body: { result?: O; error?: { reason?: string; message?: string } } | null = null;
    try {
      body = await res.json();
    } catch {
      body = null;
    }
    if (!res.ok) {
      const reason = body?.error?.reason || (res.status === 404 ? 'not_found' : res.status >= 500 ? 'unknown_error' : 'unknown_error');
      throw new ApiCallError(`api/${res.status}`, { reason }, body?.error?.message);
    }
    return body?.result as O;
  };
}

export interface StudentInput {
  universityId: string;
  fullName: string;
  email?: string | null;
  phone?: string | null;
  password?: string | null;
  departmentId: string;
  stageId: string;
  sectionId: string;
}
export interface DoctorInput {
  employeeId: string;
  fullName: string;
  email: string;
  title?: string | null;
  phone?: string | null;
  password?: string | null;
  departmentId: string;
}
export interface ImportRow {
  row: number;
  universityId: string;
  fullName: string;
  email?: string;
  phone?: string;
  departmentCode: string;
  stageLevel: number;
  sectionName: string;
}
export interface ImportResult {
  created: number;
  failed: number;
  results: Array<{ row: number; universityId: string; fullName: string; ok: boolean; email?: string; password?: string | null; error?: string }>;
}
export interface Credentials { uid: string; email: string; password: string | null }
export interface CheckInResult {
  sessionId: string;
  subjectCode: string;
  subjectNameAr: string;
  subjectNameEn: string;
  doctorName: string;
  sectionName: string;
  checkedInAt: number;
}

export const api = {
  createStudent: callable<StudentInput, Credentials>('createStudent'),
  updateStudent: callable<Omit<StudentInput, 'universityId' | 'password'> & { uid: string }, { ok: true }>('updateStudent'),
  importStudents: callable<{ rows: ImportRow[] }, ImportResult>('importStudents'),
  createDoctor: callable<DoctorInput, Credentials>('createDoctor'),
  updateDoctor: callable<Omit<DoctorInput, 'employeeId' | 'password'> & { uid: string }, { ok: true }>('updateDoctor'),
  setUserStatus: callable<{ uid: string; active: boolean }, { ok: true }>('setUserStatus'),
  resetUserPassword: callable<{ uid: string; password?: string | null }, { password: string }>('resetUserPassword'),
  deleteUserAccount: callable<{ uid: string }, { ok: true }>('deleteUserAccount'),
  upsertSubject: callable<
    { id?: string; code: string; nameAr: string; nameEn: string; departmentId: string; stageId: string; sectionIds: string[]; doctorIds: string[]; creditHours?: number },
    { id: string }
  >('upsertSubject'),
  deleteSubject: callable<{ id: string }, { ok: true }>('deleteSubject'),
  startSession: callable<{ subjectId: string; sectionId: string; durationMinutes?: number; rotationSeconds?: number; topic?: string }, { sessionId: string }>('startSession'),
  getQrContext: callable<{ sessionId: string }, { secret: string; serverNow: number; rotationSeconds: number; expiresAt: number }>('getQrContext'),
  closeSession: callable<{ sessionId: string }, { present: number; absent: number }>('closeSession'),
  extendSession: callable<{ sessionId: string; minutes: number }, { expiresAt: number }>('extendSession'),
  setAttendanceStatus: callable<{ sessionId: string; studentUid: string; status: AttendanceStatus }, { ok: true }>('setAttendanceStatus'),
  markAttendance: callable<{ token: string }, CheckInResult>('markAttendance'),
  sweepSessions: callable<Record<string, never>, { closed: number }>('sweepSessions'),
};

/** Stable error reason from a callable error (maps to errors.* i18n keys). */
export function errorReason(e: unknown): string {
  const err = e as { details?: { reason?: string }; code?: string };
  if (err?.details?.reason) return err.details.reason;
  const code = (err?.code || '').replace(/^(functions|auth|firestore)\//, '');
  if (code === 'permission-denied') return 'forbidden';
  if (code === 'unavailable' || code === 'network-request-failed') return 'network';
  if (code === 'invalid-credential' || code === 'wrong-password' || code === 'user-not-found' || code === 'invalid-login-credentials') return 'invalid_credentials';
  if (code === 'too-many-requests') return 'too_many_requests';
  if (code === 'user-disabled') return 'account_inactive';
  if (code === 'failed-precondition') return 'missing_index';
  if (code === 'resource-exhausted') return 'too_many_requests';
  if (code === 'deadline-exceeded') return 'network';
  if (typeof console !== 'undefined') console.error('[ATTENDRA] unmapped error', err);
  return 'unknown_error';
}
