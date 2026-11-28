import { onCall } from 'firebase-functions/v2/https';
import { db, COL, FieldValue, Timestamp, enrollmentId, recordId } from './lib/admin';
import { config, LIMITS, DEFAULTS } from './lib/config';
import { requireRole } from './lib/guards';
import { fail } from './lib/errors';
import { asObject, str, int } from './lib/validate';
import { newSecret } from './lib/crypto';
import { lectureDateOf } from './lib/time';
import { readSettings } from './lib/academics';
import { closeAndFinalize } from './lib/sessions-core';

const callOpts = { enforceAppCheck: config.enforceAppCheck };

export const startSession = onCall(callOpts, async (req) => {
  const caller = requireRole(req, 'doctor');
  const o = asObject(req.data);
  const subjectId = str(o, 'subjectId', { max: 64 });
  const sectionId = str(o, 'sectionId', { max: 64 });
  const settings = await readSettings();
  const durationMinutes = int(o, 'durationMinutes', LIMITS.minDurationMinutes, LIMITS.maxDurationMinutes, settings.defaultDurationMinutes ?? DEFAULTS.durationMinutes);
  const rotationSeconds = int(o, 'rotationSeconds', LIMITS.minRotationSeconds, LIMITS.maxRotationSeconds, settings.defaultRotationSeconds ?? DEFAULTS.rotationSeconds);
  const topic = typeof o.topic === 'string' ? o.topic.trim().slice(0, 140) : '';

  const [subject, section, doctor] = await Promise.all([
    db.collection(COL.subjects).doc(subjectId).get(),
    db.collection(COL.sections).doc(sectionId).get(),
    db.collection(COL.doctors).doc(caller.uid).get(),
  ]);
  if (!subject.exists) fail('not-found', 'subject_not_found');
  if (!(subject.get('doctorIds') as string[]).includes(caller.uid)) fail('permission-denied', 'not_assigned');
  if (!section.exists || !(subject.get('sectionIds') as string[]).includes(sectionId)) fail('invalid-argument', 'section_mismatch');
  if (!doctor.exists || doctor.get('active') === false) fail('permission-denied', 'account_inactive');

  const existing = await db.collection(COL.sessions).where('doctorUid', '==', caller.uid).where('status', '==', 'active').limit(1).get();
  if (!existing.empty) fail('failed-precondition', 'active_session_exists', 'Close your active session first.');

  const enrolled = await db.collection(COL.enrollments).where('subjectId', '==', subjectId).where('sectionId', '==', sectionId).count().get();

  const now = new Date();
  const ref = db.collection(COL.sessions).doc();
  const batch = db.batch();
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
    startedAt: FieldValue.serverTimestamp(),
    expiresAt: Timestamp.fromMillis(now.getTime() + durationMinutes * 60_000),
    closedAt: null,
    durationMinutes,
    rotationSeconds,
    lectureDate: lectureDateOf(now),
    enrolledCount: enrolled.data().count,
    presentCount: 0,
    absentCount: 0,
    finalized: false,
  });
  batch.set(ref.collection('private').doc('secret'), { secret: newSecret(), createdAt: FieldValue.serverTimestamp() });
  await batch.commit();
  return { sessionId: ref.id };
});

/** Returns the HMAC secret + server clock so the presentation screen can derive rotating tokens. */
export const getQrContext = onCall(callOpts, async (req) => {
  const caller = requireRole(req, 'doctor');
  const sessionId = str(asObject(req.data), 'sessionId', { max: 64 });
  const ref = db.collection(COL.sessions).doc(sessionId);
  const snap = await ref.get();
  if (!snap.exists) fail('not-found', 'session_not_found');
  if (snap.get('doctorUid') !== caller.uid) fail('permission-denied', 'forbidden');
  if (snap.get('status') !== 'active') fail('failed-precondition', 'session_closed');
  const secret = await ref.collection('private').doc('secret').get();
  return {
    secret: secret.get('secret') as string,
    serverNow: Date.now(),
    rotationSeconds: snap.get('rotationSeconds') as number,
    expiresAt: (snap.get('expiresAt') as Timestamp).toMillis(),
  };
});

export const closeSession = onCall(callOpts, async (req) => {
  const caller = requireRole(req, 'doctor', 'admin');
  const sessionId = str(asObject(req.data), 'sessionId', { max: 64 });
  const snap = await db.collection(COL.sessions).doc(sessionId).get();
  if (!snap.exists) fail('not-found', 'session_not_found');
  if (caller.role === 'doctor' && snap.get('doctorUid') !== caller.uid) fail('permission-denied', 'forbidden');
  return closeAndFinalize(sessionId, caller.uid);
});

export const extendSession = onCall(callOpts, async (req) => {
  const caller = requireRole(req, 'doctor');
  const o = asObject(req.data);
  const sessionId = str(o, 'sessionId', { max: 64 });
  const minutes = int(o, 'minutes', 1, 60);
  const ref = db.collection(COL.sessions).doc(sessionId);
  return db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists) fail('not-found', 'session_not_found');
    if (snap.get('doctorUid') !== caller.uid) fail('permission-denied', 'forbidden');
    if (snap.get('status') !== 'active') fail('failed-precondition', 'session_closed');
    const started = (snap.get('startedAt') as Timestamp).toMillis();
    const current = Math.max((snap.get('expiresAt') as Timestamp).toMillis(), Date.now());
    const next = Math.min(current + minutes * 60_000, started + LIMITS.maxDurationMinutes * 60_000);
    tx.update(ref, { expiresAt: Timestamp.fromMillis(next) });
    return { expiresAt: next };
  });
});

/** Manual override by the owning doctor (e.g. phone without camera, excused absence). */
export const setAttendanceStatus = onCall(callOpts, async (req) => {
  const caller = requireRole(req, 'doctor');
  const o = asObject(req.data);
  const sessionId = str(o, 'sessionId', { max: 64 });
  const studentUid = str(o, 'studentUid', { max: 128 });
  const status = str(o, 'status', { max: 10 });
  if (!['present', 'absent', 'excused'].includes(status)) fail('invalid-argument', 'invalid_status');

  const sRef = db.collection(COL.sessions).doc(sessionId);
  const rRef = db.collection(COL.records).doc(recordId(sessionId, studentUid));
  await db.runTransaction(async (tx) => {
    const [s, r] = await Promise.all([tx.get(sRef), tx.get(rRef)]);
    if (!s.exists) fail('not-found', 'session_not_found');
    if (s.get('doctorUid') !== caller.uid) fail('permission-denied', 'forbidden');
    const e = await tx.get(db.collection(COL.enrollments).doc(enrollmentId(s.get('subjectId'), studentUid)));
    if (!e.exists || e.get('sectionId') !== s.get('sectionId')) fail('failed-precondition', 'not_enrolled');

    const prev = r.exists ? (r.get('status') as string) : null;
    if (prev === status) return;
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
      checkedInAt: isPresent ? (r.exists && r.get('checkedInAt') ? r.get('checkedInAt') : FieldValue.serverTimestamp()) : null,
      timestamp: FieldValue.serverTimestamp(),
      modifiedBy: caller.uid,
    }, { merge: false });
    tx.update(sRef, {
      presentCount: FieldValue.increment(isPresent - wasPresent),
      ...(absentDelta ? { absentCount: FieldValue.increment(absentDelta) } : {}),
    });
  });
  return { ok: true };
});
