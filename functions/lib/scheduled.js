"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.closeExpiredSessions = void 0;
const scheduler_1 = require("firebase-functions/v2/scheduler");
const v2_1 = require("firebase-functions/v2");
const admin_1 = require("./lib/admin");
const config_1 = require("./lib/config");
const sessions_core_1 = require("./lib/sessions-core");
/** Auto-closes expired sessions and records absences. */
exports.closeExpiredSessions = (0, scheduler_1.onSchedule)({ schedule: 'every 2 minutes', timeZone: config_1.config.timezone }, async () => {
    const expired = await admin_1.db
        .collection(admin_1.COL.sessions)
        .where('status', '==', 'active')
        .where('expiresAt', '<=', admin_1.Timestamp.now())
        .limit(50)
        .get();
    for (const d of expired.docs) {
        try {
            await (0, sessions_core_1.closeAndFinalize)(d.id, 'system');
        }
        catch (e) {
            v2_1.logger.error('auto close failed', { id: d.id, e });
        }
    }
    // Closed sessions whose finalization failed earlier.
    const pending = await admin_1.db.collection(admin_1.COL.sessions).where('status', '==', 'closed').where('finalized', '==', false).limit(20).get();
    for (const d of pending.docs)
        await (0, sessions_core_1.closeAndFinalize)(d.id, 'system').catch((e) => v2_1.logger.error('finalize retry', e));
});
//# sourceMappingURL=scheduled.js.map