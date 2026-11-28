import { onCall } from 'firebase-functions/v2/https';
import { db, COL, FieldValue } from './lib/admin';
import { config } from './lib/config';
import { requireRole } from './lib/guards';
import { fail } from './lib/errors';
import { asObject, str, optStr, strArray, int } from './lib/validate';
import { syncSubjectEnrollments } from './lib/enrollments';

const callOpts = { enforceAppCheck: config.enforceAppCheck, timeoutSeconds: 300 };

export const upsertSubject = onCall(callOpts, async (req) => {
  requireRole(req, 'admin');
  const o = asObject(req.data);
  const id = optStr(o, 'id', { max: 64 });
  const code = str(o, 'code', { min: 2, max: 20 }).toUpperCase();
  const nameAr = str(o, 'nameAr', { min: 2, max: 120 });
  const nameEn = str(o, 'nameEn', { min: 2, max: 120 });
  const departmentId = str(o, 'departmentId', { max: 64 });
  const stageId = str(o, 'stageId', { max: 64 });
  const sectionIds = strArray(o, 'sectionIds', 30);
  const doctorIds = strArray(o, 'doctorIds', 10);
  const creditHours = int(o, 'creditHours', 0, 12, 0);

  const stage = await db.collection(COL.stages).doc(stageId).get();
  if (!stage.exists || stage.get('departmentId') !== departmentId) fail('invalid-argument', 'stage_mismatch');
  if (sectionIds.length) {
    const secs = await db.getAll(...sectionIds.map((s) => db.collection(COL.sections).doc(s)));
    if (secs.some((s) => !s.exists || s.get('stageId') !== stageId)) fail('invalid-argument', 'section_mismatch');
  }
  if (doctorIds.length) {
    const docs = await db.getAll(...doctorIds.map((d) => db.collection(COL.doctors).doc(d)));
    if (docs.some((d) => !d.exists)) fail('invalid-argument', 'doctor_not_found');
  }
  const dup = await db.collection(COL.subjects).where('code', '==', code).where('stageId', '==', stageId).limit(2).get();
  if (dup.docs.some((d) => d.id !== id)) fail('already-exists', 'subject_code_taken', 'Subject code already exists for this stage.');

  const data = { code, nameAr, nameEn, departmentId, stageId, sectionIds, doctorIds, creditHours, updatedAt: FieldValue.serverTimestamp() };
  let subjectId = id;
  if (id) {
    const ref = db.collection(COL.subjects).doc(id);
    if (!(await ref.get()).exists) fail('not-found', 'subject_not_found');
    await ref.update(data);
  } else {
    subjectId = (await db.collection(COL.subjects).add({ ...data, createdAt: FieldValue.serverTimestamp() })).id;
  }
  await syncSubjectEnrollments(subjectId!);
  return { id: subjectId };
});

export const deleteSubject = onCall(callOpts, async (req) => {
  requireRole(req, 'admin');
  const id = str(asObject(req.data), 'id', { max: 64 });
  const active = await db.collection(COL.sessions).where('subjectId', '==', id).where('status', '==', 'active').limit(1).get();
  if (!active.empty) fail('failed-precondition', 'has_active_session');
  await db.collection(COL.subjects).doc(id).delete();
  await syncSubjectEnrollments(id); // removes all enrollments
  return { ok: true };
});
