import { onCall } from 'firebase-functions/v2/https';
import { db, COL, FieldValue, Timestamp, enrollmentId, recordId } from './lib/admin';
import { config, LIMITS } from './lib/config';
import { requireRole } from './lib/guards';
import { fail } from './lib/errors';
import { asObject } from './lib/validate';
import { TOKEN_RE, signWindow, safeEqual } from './lib/crypto';

/**
 * Student check-in. The student is identified ONLY by the authenticated UID.
 * The QR payload carries nothing but the session ID, time window and HMAC signature.
 */
export const markAttendance = onCall({ enforceAppCheck: config.enforceAppCheck, concurrency: 80 }, async (req) => {
  const caller = requireRole(req, 'student');
  const raw = asObject(req.data).token;
  if (typeof raw !== 'string' || raw.length > 120) fail('invalid-argument', 'invalid_token');
  const m = TOKEN_RE.exec(raw.trim());
  if (!m) fail('invalid-argument', 'invalid_token');
  const [, sessionId, windowStr, signature] = m;
  const window = Number(windowStr);

  const sRef = db.collection(COL.sessions).doc(sessionId);
  const secretSnap = await sRef.collection('private').doc('secret').get();
  if (!secretSnap.exists) fail('not-found', 'invalid_token');

  const result = await db.runTransaction(async (tx) => {
    const sSnap = await tx.get(sRef);
    if (!sSnap.exists) fail('not-found', 'invalid_token');
    const s = sSnap.data()!;
    const nowMs = Date.now();

    if (s.status !== 'active' || (s.expiresAt as Timestamp).toMillis() <= nowMs) fail('failed-precondition', 'session_closed');

    const current = Math.floor(nowMs / (s.rotationSeconds * 1000));
    if (window > current || window < current - LIMITS.graceWindows) fail('deadline-exceeded', 'expired_token');
    if (!safeEqual(signWindow(secretSnap.get('secret'), sessionId, window), signature)) fail('permission-denied', 'invalid_token');

    const [student, enrollment, existing] = await Promise.all([
      tx.get(db.collection(COL.students).doc(caller.uid)),
      tx.get(db.collection(COL.enrollments).doc(enrollmentId(s.subjectId, caller.uid))),
      tx.get(db.collection(COL.records).doc(recordId(sessionId, caller.uid))),
    ]);
    if (!student.exists || student.get('active') === false) fail('permission-denied', 'account_inactive');
    if (!enrollment.exists || enrollment.get('sectionId') !== s.sectionId) fail('permission-denied', 'not_enrolled');
    if (existing.exists) {
      if (existing.get('status') === 'present') fail('already-exists', 'already_marked');
      fail('failed-precondition', 'status_locked'); // doctor already set absent/excused manually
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
      checkedInAt: FieldValue.serverTimestamp(),
      timestamp: FieldValue.serverTimestamp(),
    });
    tx.update(sRef, { presentCount: FieldValue.increment(1) });
    return {
      sessionId,
      subjectCode: s.subjectCode as string,
      subjectNameAr: s.subjectNameAr as string,
      subjectNameEn: s.subjectNameEn as string,
      doctorName: s.doctorName as string,
      sectionName: s.sectionName as string,
      checkedInAt: nowMs,
    };
  });
  return result;
});
