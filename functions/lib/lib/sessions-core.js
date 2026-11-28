"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.closeAndFinalize = closeAndFinalize;
const v2_1 = require("firebase-functions/v2");
const admin_1 = require("./admin");
/**
 * Closes a session (idempotent) and writes an "absent" record for every enrolled
 * student who has no record yet, so reports always include both present and absent.
 */
async function closeAndFinalize(sessionId, closedBy) {
    const ref = admin_1.db.collection(admin_1.COL.sessions).doc(sessionId);
    const session = await admin_1.db.runTransaction(async (tx) => {
        const snap = await tx.get(ref);
        if (!snap.exists)
            return null;
        if (snap.get('status') === 'active') {
            tx.update(ref, { status: 'closed', closedAt: admin_1.FieldValue.serverTimestamp(), closedBy });
        }
        return snap.data();
    });
    if (!session)
        return { present: 0, absent: 0 };
    if (session.finalized)
        return { present: session.presentCount || 0, absent: session.absentCount || 0 };
    const [enrollments, records] = await Promise.all([
        admin_1.db.collection(admin_1.COL.enrollments).where('subjectId', '==', session.subjectId).where('sectionId', '==', session.sectionId).get(),
        admin_1.db.collection(admin_1.COL.records).where('sessionId', '==', sessionId).get(),
    ]);
    const have = new Set(records.docs.map((d) => d.get('studentUid')));
    const writer = admin_1.db.bulkWriter();
    let absent = records.docs.filter((d) => d.get('status') !== 'present').length;
    for (const e of enrollments.docs) {
        const uid = e.get('studentUid');
        if (have.has(uid))
            continue;
        absent++;
        writer.create(admin_1.db.collection(admin_1.COL.records).doc((0, admin_1.recordId)(sessionId, uid)), {
            sessionId,
            studentUid: uid,
            subjectId: session.subjectId,
            subjectCode: session.subjectCode,
            subjectNameAr: session.subjectNameAr,
            subjectNameEn: session.subjectNameEn,
            sectionId: session.sectionId,
            stageId: session.stageId,
            departmentId: session.departmentId,
            doctorUid: session.doctorUid,
            studentName: e.get('studentName'),
            universityId: e.get('universityId'),
            lectureDate: session.lectureDate,
            status: 'absent',
            method: 'auto',
            checkedInAt: null,
            timestamp: admin_1.FieldValue.serverTimestamp(),
        });
    }
    writer.onWriteError((err) => {
        // ALREADY_EXISTS means the student checked in concurrently; skip it.
        if (err.code === 6)
            return false;
        return err.failedAttempts < 3;
    });
    await writer.close();
    const present = records.docs.filter((d) => d.get('status') === 'present').length;
    await ref.update({ finalized: true, presentCount: present, absentCount: absent, enrolledCount: enrollments.size });
    v2_1.logger.info('session finalized', { sessionId, present, absent });
    return { present, absent };
}
//# sourceMappingURL=sessions-core.js.map