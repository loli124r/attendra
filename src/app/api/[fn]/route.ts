import { NextResponse, type NextRequest } from 'next/server';
import { auth } from '@/server/lib/admin';
import { ApiError } from '@/server/lib/errors';
import type { ApiRequest, Handler } from '@/server/lib/guards';
import * as accounts from '@/server/accounts';
import * as subjects from '@/server/subjects';
import * as sessions from '@/server/sessions';
import * as attendance from '@/server/attendance';
import { sweepSessions, sweepExpiredSessions } from '@/server/scheduled';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

const HANDLERS: Record<string, Handler> = {
  createStudent: accounts.createStudent,
  updateStudent: accounts.updateStudent,
  importStudents: accounts.importStudents,
  createDoctor: accounts.createDoctor,
  updateDoctor: accounts.updateDoctor,
  setUserStatus: accounts.setUserStatus,
  resetUserPassword: accounts.resetUserPassword,
  deleteUserAccount: accounts.deleteUserAccount,
  upsertSubject: subjects.upsertSubject,
  deleteSubject: subjects.deleteSubject,
  startSession: sessions.startSession,
  getQrContext: sessions.getQrContext,
  closeSession: sessions.closeSession,
  extendSession: sessions.extendSession,
  setAttendanceStatus: sessions.setAttendanceStatus,
  markAttendance: attendance.markAttendance,
  sweepSessions,
};

// Throttled background sweep of expired sessions (replaces Cloud Scheduler on the free plan).
let lastSweep = 0;
function maybeSweep(role: unknown) {
  if (role !== 'admin' && role !== 'doctor') return;
  if (Date.now() - lastSweep < 60_000) return;
  lastSweep = Date.now();
  sweepExpiredSessions().catch((e) => console.error('[sweep]', e));
}

const json = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: { 'Cache-Control': 'no-store' } });

export async function POST(request: NextRequest, ctx: { params: Promise<{ fn: string }> }) {
  const { fn } = await ctx.params;
  const h = Object.prototype.hasOwnProperty.call(HANDLERS, fn) ? HANDLERS[fn] : undefined;
  if (!h) return json({ error: { reason: 'not_found' } }, 404);

  try {
    let data: unknown = {};
    try {
      data = await request.json();
    } catch {
      data = {};
    }
    // Identity comes ONLY from a verified Firebase ID token (signature, expiry, revocation).
    let reqAuth: ApiRequest['auth'] = null;
    const header = request.headers.get('authorization') || '';
    if (header.startsWith('Bearer ')) {
      try {
        const decoded = await auth.verifyIdToken(header.slice(7), true);
        reqAuth = { uid: decoded.uid, token: decoded as unknown as Record<string, unknown> };
      } catch (e) {
        if (e instanceof ApiError) throw e;
        const code = String((e as { code?: unknown })?.code || '');
        const msg = String((e as { message?: unknown })?.message || e);
        console.error(`[api/${fn}] verifyIdToken failed:`, code, msg);
        // Only genuine token problems mean "sign in again"; anything else is a server-side config problem.
        const tokenProblem = /^auth\/(id-token-expired|id-token-revoked|argument-error|invalid-id-token|user-disabled|user-not-found)$/.test(code)
          && !/aud|audience|project/i.test(msg);
        if (tokenProblem) return json({ error: { reason: 'unauthenticated' } }, 401);
        return json({ error: { reason: 'server_not_configured', message: `${code} ${msg}`.trim() } }, 500);
      }
    }
    const result = await h({ data, auth: reqAuth });
    maybeSweep(reqAuth?.token.role);
    return json({ result: result ?? null });
  } catch (e) {
    if (e instanceof ApiError) return json({ error: { reason: e.reason, message: e.message } }, e.status);
    const code = (e as { code?: unknown })?.code;
    if (code === 9 || code === 'failed-precondition') {
      console.error(`[api/${fn}] missing index`, e);
      return json({ error: { reason: 'missing_index' } }, 412);
    }
    console.error(`[api/${fn}]`, e);
    return json({ error: { reason: 'unknown_error' } }, 500);
  }
}
