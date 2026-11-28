import { onSchedule } from 'firebase-functions/v2/scheduler';
import { logger } from 'firebase-functions/v2';
import { db, COL, Timestamp } from './lib/admin';
import { config } from './lib/config';
import { closeAndFinalize } from './lib/sessions-core';

/** Auto-closes expired sessions and records absences. */
export const closeExpiredSessions = onSchedule({ schedule: 'every 2 minutes', timeZone: config.timezone }, async () => {
  const expired = await db
    .collection(COL.sessions)
    .where('status', '==', 'active')
    .where('expiresAt', '<=', Timestamp.now())
    .limit(50)
    .get();
  for (const d of expired.docs) {
    try {
      await closeAndFinalize(d.id, 'system');
    } catch (e) {
      logger.error('auto close failed', { id: d.id, e });
    }
  }
  // Closed sessions whose finalization failed earlier.
  const pending = await db.collection(COL.sessions).where('status', '==', 'closed').where('finalized', '==', false).limit(20).get();
  for (const d of pending.docs) await closeAndFinalize(d.id, 'system').catch((e) => logger.error('finalize retry', e));
});
