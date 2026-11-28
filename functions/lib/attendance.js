"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.markAttendance = void 0;
const https_1 = require("firebase-functions/v2/https");
const admin_1 = require("./lib/admin");
const config_1 = require("./lib/config");
const guards_1 = require("./lib/guards");
const errors_1 = require("./lib/errors");
const validate_1 = require("./lib/validate");
const crypto_1 = require("./lib/crypto");
/**
 * Student check-in. The student is identified ONLY by the authenticated UID.
 * The QR payload carries nothing but the session ID, time window and HMAC signature.
 */
exports.markAttendance = (0, https_1.onCall)({ enforceAppCheck: config_1.config.enforceAppCheck, concurrency: 80 }, async (req) => {
    const caller = (0, guards_1.requireRole)(req, 'student');
    const raw = (0, validate_1.asObject)(req.data).token;
    if (typeof raw !== 'string' || raw.length > 120)
        (0, errors_1.fail)('invalid-argument', 'invalid_token');
    const m = crypto_1.TOKEN_RE.exec(raw.trim());
    if (!m)
        (0, errors_1.fail)('invalid-argument', 'invalid_token');
    const [, sessionId, windowStr, signature] = m;
    const window = Number(windowStr);
    const sRef = admin_1.db.collection(admin_1.COL.sessions).doc(sessionId);
    const secretSnap = await sRef.collection('private').doc('secret').get();
    if (!secretSnap.exists)
        (0, errors_1.fail)('not-found', 'invalid_token');
    const result = await admin_1.db.runTransaction(async (tx) => {
        const sSnap = await tx.get(sRef);
        if (!sSnap.exists)
            (0, errors_1.fail)('not-found', 'invalid_token');
        const s = sSnap.data();
        const nowMs = Date.now();
        if (s.status !== 'active' || s.expiresAt.toMillis() <= nowMs)
            (0, errors_1.fail)('failed-precondition', 'session_closed');
        const current = Math.floor(nowMs / (s.rotationSeconds * 1000));
        if (window > current || window < current - config_1.LIMITS.graceWindows)
            (0, errors_1.fail)('deadline-exceeded', 'expired_token');
        if (!(0, crypto_1.safeEqual)((0, crypto_1.signWindow)(secretSnap.get('secret'), sessionId, window), signature))
            (0, errors_1.fail)('permission-denied', 'invalid_token');
        const [student, enrollment, existing] = await Promise.all([
            tx.get(admin_1.db.collection(admin_1.COL.students).doc(caller.uid)),
            tx.get(admin_1.db.collection(admin_1.COL.enrollments).doc((0, admin_1.enrollmentId)(s.subjectId, caller.uid))),
            tx.get(admin_1.db.collection(admin_1.COL.records).doc((0, admin_1.recordId)(sessionId, caller.uid))),
        ]);
        if (!student.exists || student.get('active') === false)
            (0, errors_1.fail)('permission-denied', 'account_inactive');
        if (!enrollment.exists || enrollment.get('sectionId') !== s.sectionId)
            (0, errors_1.fail)('permission-denied', 'not_enrolled');
        if (existing.exists) {
            if (existing.get('status') === 'present')
                (0, errors_1.fail)('already-exists', 'already_marked');
            (0, errors_1.fail)('failed-precondition', 'status_locked'); // doctor already set absent/excused manually
        }
        tx.create(existing.ref, {
            sessionId,
            studentUid: caller.uid,
            subjectId: s.subjectId,
            subjectCode: s.subjectCode,
            subjectNameAr: s.subjectNameAr,
            subjectNameEn: s.subjectNameEn,
            sectionId: s.sectionId,
            stageId: s.stageId,
            departmentId: s.departmentId,
            doctorUid: s.doctorUid,
            studentName: student.get('fullName'),
            universityId: student.get('universityId'),
            lectureDate: s.lectureDate,
            status: 'present',
            method: 'qr',
            checkedInAt: admin_1.FieldValue.serverTimestamp(),
            timestamp: admin_1.FieldValue.serverTimestamp(),
        });
        tx.update(sRef, { presentCount: admin_1.FieldValue.increment(1) });
        return {
            sessionId,
            subjectCode: s.subjectCode,
            subjectNameAr: s.subjectNameAr,
            subjectNameEn: s.subjectNameEn,
            doctorName: s.doctorName,
            sectionName: s.sectionName,
            checkedInAt: nowMs,
        };
    });
    return result;
});
//# sourceMappingURL=attendance.js.map