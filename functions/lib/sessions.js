"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.setAttendanceStatus = exports.extendSession = exports.closeSession = exports.getQrContext = exports.startSession = void 0;
const https_1 = require("firebase-functions/v2/https");
const admin_1 = require("./lib/admin");
const config_1 = require("./lib/config");
const guards_1 = require("./lib/guards");
const errors_1 = require("./lib/errors");
const validate_1 = require("./lib/validate");
const crypto_1 = require("./lib/crypto");
const time_1 = require("./lib/time");
const academics_1 = require("./lib/academics");
const sessions_core_1 = require("./lib/sessions-core");
const callOpts = { enforceAppCheck: config_1.config.enforceAppCheck };
exports.startSession = (0, https_1.onCall)(callOpts, async (req) => {
    const caller = (0, guards_1.requireRole)(req, 'doctor');
    const o = (0, validate_1.asObject)(req.data);
    const subjectId = (0, validate_1.str)(o, 'subjectId', { max: 64 });
    const sectionId = (0, validate_1.str)(o, 'sectionId', { max: 64 });
    const settings = await (0, academics_1.readSettings)();
    const durationMinutes = (0, validate_1.int)(o, 'durationMinutes', config_1.LIMITS.minDurationMinutes, config_1.LIMITS.maxDurationMinutes, settings.defaultDurationMinutes ?? config_1.DEFAULTS.durationMinutes);
    const rotationSeconds = (0, validate_1.int)(o, 'rotationSeconds', config_1.LIMITS.minRotationSeconds, config_1.LIMITS.maxRotationSeconds, settings.defaultRotationSeconds ?? config_1.DEFAULTS.rotationSeconds);
    const topic = typeof o.topic === 'string' ? o.topic.trim().slice(0, 140) : '';
    const [subject, section, doctor] = await Promise.all([
        admin_1.db.collection(admin_1.COL.subjects).doc(subjectId).get(),
        admin_1.db.collection(admin_1.COL.sections).doc(sectionId).get(),
        admin_1.db.collection(admin_1.COL.doctors).doc(caller.uid).get(),
    ]);
    if (!subject.exists)
        (0, errors_1.fail)('not-found', 'subject_not_found');
    if (!subject.get('doctorIds').includes(caller.uid))
        (0, errors_1.fail)('permission-denied', 'not_assigned');
    if (!section.exists || !subject.get('sectionIds').includes(sectionId))
        (0, errors_1.fail)('invalid-argument', 'section_mismatch');
    if (!doctor.exists || doctor.get('active') === false)
        (0, errors_1.fail)('permission-denied', 'account_inactive');
    const existing = await admin_1.db.collection(admin_1.COL.sessions).where('doctorUid', '==', caller.uid).where('status', '==', 'active').limit(1).get();
    if (!existing.empty)
        (0, errors_1.fail)('failed-precondition', 'active_session_exists', 'Close your active session first.');
    const enrolled = await admin_1.db.collection(admin_1.COL.enrollments).where('subjectId', '==', subjectId).where('sectionId', '==', sectionId).count().get();
    const now = new Date();
    const ref = admin_1.db.collection(admin_1.COL.sessions).doc();
    const batch = admin_1.db.batch();
    batch.set(ref, {
        subjectId,
        subjectCode: subject.get('code'),
        subjectNameAr: subject.get('nameAr'),
        subjectNameEn: subject.get('nameEn'),
        departmentId: subject.get('departmentId'),
        stageId: subject.get('stageId'),
        sectionId,
        sectionName: section.get('name'),
        doctorUid: caller.uid,
        doctorName: doctor.get('fullName'),
        doctorTitle: doctor.get('title') || null,
        topic,
        status: 'active',
        startedAt: admin_1.FieldValue.serverTimestamp(),
        expiresAt: admin_1.Timestamp.fromMillis(now.getTime() + durationMinutes * 60_000),
        closedAt: null,
        durationMinutes,
        rotationSeconds,
        lectureDate: (0, time_1.lectureDateOf)(now),
        enrolledCount: enrolled.data().count,
        presentCount: 0,
        absentCount: 0,
        finalized: false,
    });
    batch.set(ref.collection('private').doc('secret'), { secret: (0, crypto_1.newSecret)(), createdAt: admin_1.FieldValue.serverTimestamp() });
    await batch.commit();
    return { sessionId: ref.id };
});
/** Returns the HMAC secret + server clock so the presentation screen can derive rotating tokens. */
exports.getQrContext = (0, https_1.onCall)(callOpts, async (req) => {
    const caller = (0, guards_1.requireRole)(req, 'doctor');
    const sessionId = (0, validate_1.str)((0, validate_1.asObject)(req.data), 'sessionId', { max: 64 });
    const ref = admin_1.db.collection(admin_1.COL.sessions).doc(sessionId);
    const snap = await ref.get();
    if (!snap.exists)
        (0, errors_1.fail)('not-found', 'session_not_found');
    if (snap.get('doctorUid') !== caller.uid)
        (0, errors_1.fail)('permission-denied', 'forbidden');
    if (snap.get('status') !== 'active')
        (0, errors_1.fail)('failed-precondition', 'session_closed');
    const secret = await ref.collection('private').doc('secret').get();
    return {
        secret: secret.get('secret'),
        serverNow: Date.now(),
        rotationSeconds: snap.get('rotationSeconds'),
        expiresAt: snap.get('expiresAt').toMillis(),
    };
});
exports.closeSession = (0, https_1.onCall)(callOpts, async (req) => {
    const caller = (0, guards_1.requireRole)(req, 'doctor', 'admin');
    const sessionId = (0, validate_1.str)((0, validate_1.asObject)(req.data), 'sessionId', { max: 64 });
    const snap = await admin_1.db.collection(admin_1.COL.sessions).doc(sessionId).get();
    if (!snap.exists)
        (0, errors_1.fail)('not-found', 'session_not_found');
    if (caller.role === 'doctor' && snap.get('doctorUid') !== caller.uid)
        (0, errors_1.fail)('permission-denied', 'forbidden');
    return (0, sessions_core_1.closeAndFinalize)(sessionId, caller.uid);
});
exports.extendSession = (0, https_1.onCall)(callOpts, async (req) => {
    const caller = (0, guards_1.requireRole)(req, 'doctor');
    const o = (0, validate_1.asObject)(req.data);
    const sessionId = (0, validate_1.str)(o, 'sessionId', { max: 64 });
    const minutes = (0, validate_1.int)(o, 'minutes', 1, 60);
    const ref = admin_1.db.collection(admin_1.COL.sessions).doc(sessionId);
    return admin_1.db.runTransaction(async (tx) => {
        const snap = await tx.get(ref);
        if (!snap.exists)
            (0, errors_1.fail)('not-found', 'session_not_found');
        if (snap.get('doctorUid') !== caller.uid)
            (0, errors_1.fail)('permission-denied', 'forbidden');
        if (snap.get('status') !== 'active')
            (0, errors_1.fail)('failed-precondition', 'session_closed');
        const started = snap.get('startedAt').toMillis();
        const current = Math.max(snap.get('expiresAt').toMillis(), Date.now());
        const next = Math.min(current + minutes * 60_000, started + config_1.LIMITS.maxDurationMinutes * 60_000);
        tx.update(ref, { expiresAt: admin_1.Timestamp.fromMillis(next) });
        return { expiresAt: next };
    });
});
/** Manual override by the owning doctor (e.g. phone without camera, excused absence). */
exports.setAttendanceStatus = (0, https_1.onCall)(callOpts, async (req) => {
    const caller = (0, guards_1.requireRole)(req, 'doctor');
    const o = (0, validate_1.asObject)(req.data);
    const sessionId = (0, validate_1.str)(o, 'sessionId', { max: 64 });
    const studentUid = (0, validate_1.str)(o, 'studentUid', { max: 128 });
    const status = (0, validate_1.str)(o, 'status', { max: 10 });
    if (!['present', 'absent', 'excused'].includes(status))
        (0, errors_1.fail)('invalid-argument', 'invalid_status');
    const sRef = admin_1.db.collection(admin_1.COL.sessions).doc(sessionId);
    const rRef = admin_1.db.collection(admin_1.COL.records).doc((0, admin_1.recordId)(sessionId, studentUid));
    await admin_1.db.runTransaction(async (tx) => {
        const [s, r] = await Promise.all([tx.get(sRef), tx.get(rRef)]);
        if (!s.exists)
            (0, errors_1.fail)('not-found', 'session_not_found');
        if (s.get('doctorUid') !== caller.uid)
            (0, errors_1.fail)('permission-denied', 'forbidden');
        const e = await tx.get(admin_1.db.collection(admin_1.COL.enrollments).doc((0, admin_1.enrollmentId)(s.get('subjectId'), studentUid)));
        if (!e.exists || e.get('sectionId') !== s.get('sectionId'))
            (0, errors_1.fail)('failed-precondition', 'not_enrolled');
        const prev = r.exists ? r.get('status') : null;
        if (prev === status)
            return;
        const wasPresent = prev === 'present' ? 1 : 0;
        const isPresent = status === 'present' ? 1 : 0;
        const finalized = s.get('finalized') === true;
        const absentDelta = finalized ? (prev && prev !== 'present' ? -1 : 0) + (isPresent ? 0 : 1) : 0;
        tx.set(rRef, {
            sessionId,
            studentUid,
            subjectId: s.get('subjectId'),
            subjectCode: s.get('subjectCode'),
            subjectNameAr: s.get('subjectNameAr'),
            subjectNameEn: s.get('subjectNameEn'),
            sectionId: s.get('sectionId'),
            stageId: s.get('stageId'),
            departmentId: s.get('departmentId'),
            doctorUid: s.get('doctorUid'),
            studentName: e.get('studentName'),
            universityId: e.get('universityId'),
            lectureDate: s.get('lectureDate'),
            status,
            method: 'manual',
            checkedInAt: isPresent ? (r.exists && r.get('checkedInAt') ? r.get('checkedInAt') : admin_1.FieldValue.serverTimestamp()) : null,
            timestamp: admin_1.FieldValue.serverTimestamp(),
            modifiedBy: caller.uid,
        }, { merge: false });
        tx.update(sRef, {
            presentCount: admin_1.FieldValue.increment(isPresent - wasPresent),
            ...(absentDelta ? { absentCount: admin_1.FieldValue.increment(absentDelta) } : {}),
        });
    });
    return { ok: true };
});
//# sourceMappingURL=sessions.js.map