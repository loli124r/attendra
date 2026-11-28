import { db, COL, Timestamp } from './lib/admin';
import { closeAndFinalize } from './lib/sessions-core';
import { handler, requireRole } from './lib/guards';

/**
 * Closes expired sessions and writes absences. Without Cloud Scheduler (free plan) this runs:
 *  - opportunistically on staff API calls (throttled, see app/api/[fn]/route.ts),
 *  - when a doctor's monitor/presentation screen reaches the end of the countdown,
 *  - optionally from a cron hitting GET /api/cron with CRON_SECRET.
 * Students can never check in after expiry regardless (markAttendance checks expiresAt).
 */
export async function sweepExpiredSessions(): Promise<number> {
  let closed = 0;
  const expired = await db.collection(COL.sessions).where('status', '==', 'active').where('expiresAt', '<=', Timestamp.now()).limit(25).get();
  for (const d of expired.docs) {
    try {
      await closeAndFinalize(d.id, 'system');
      closed++;
    } catch (e) {
      console.error('auto close failed', d.id, e);
    }
  }
  const pending = await db.collection(COL.sessions).where('status', '==', 'closed').where('finalized', '==', false).limit(10).get();
  for (const d of pending.docs) await closeAndFinalize(d.id, 'system').catch((e) => console.error('finalize retry', e));
  return closed;
}

export const sweepSessions = handler(async (req) => {
  requireRole(req, 'admin', 'doctor');
  return { closed: await sweepExpiredSessions() };
});
