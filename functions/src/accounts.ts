import { onCall } from 'firebase-functions/v2/https';
import { logger } from 'firebase-functions/v2';
import { db, auth, COL, FieldValue } from './lib/admin';
import { config, LIMITS } from './lib/config';
import { requireRole, type Role } from './lib/guards';
import { fail } from './lib/errors';
import { asObject, str, optStr, EMAIL_RE, UNIVERSITY_ID_RE, PASSWORD_MIN } from './lib/validate';
import { generatePassword } from './lib/crypto';
import { resolvePlacement } from './lib/academics';
import { syncStudentEnrollments, syncSubjectEnrollments } from './lib/enrollments';

const callOpts = { enforceAppCheck: config.enforceAppCheck };
const registryRef = (kind: 'uni' | 'emp', id: string) => db.collection(COL.registry).doc(`${kind}_${id.toLowerCase()}`);

function studentEmail(universityId: string) {
  return `${universityId.toLowerCase()}@${config.studentEmailDomain}`;
}

function mapAuthError(e: unknown): never {
  const code = (e as { code?: string })?.code || '';
  if (code === 'auth/email-already-exists') fail('already-exists', 'email_taken', 'Email is already in use.');
  if (code === 'auth/invalid-password') fail('invalid-argument', 'weak_password', 'Password is too weak.');
  if (code === 'auth/invalid-email') fail('invalid-argument', 'invalid_email', 'Invalid email.');
  throw e;
}

interface NewStudent {
  universityId: string;
  fullName: string;
  email: string | null;
  phone: string | null;
  password: string | null;
  departmentId: string;
  stageId: string;
  sectionId: string;
}

/** Creates the Auth user + profile docs. Does NOT sync enrollments (caller decides). */
async function createStudentAccount(input: NewStudent, createdBy: string) {
  await resolvePlacement(input.departmentId, input.stageId, input.sectionId);
  const reg = registryRef('uni', input.universityId);
  try {
    await reg.create({ type: 'student', createdAt: FieldValue.serverTimestamp() });
  } catch {
    fail('already-exists', 'university_id_taken', `University ID ${input.universityId} already exists.`);
  }
  const password = input.password || generatePassword();
  const email = (input.email || studentEmail(input.universityId)).toLowerCase();
  let uid: string;
  try {
    const user = await auth.createUser({ email, password, displayName: input.fullName });
    uid = user.uid;
  } catch (e) {
    await reg.delete().catch(() => undefined);
    mapAuthError(e);
  }
  try {
    await auth.setCustomUserClaims(uid, { role: 'student' });
    const now = FieldValue.serverTimestamp();
    const batch = db.batch();
    batch.set(db.collection(COL.users).doc(uid), {
      uid, role: 'student', displayName: input.fullName, email,
      universityId: input.universityId, active: true, locale: 'ar', theme: 'system',
      createdAt: now, createdBy,
    });
    batch.set(db.collection(COL.students).doc(uid), {
      uid, universityId: input.universityId, fullName: input.fullName, email,
      hasRealEmail: !!input.email, phone: input.phone,
      departmentId: input.departmentId, stageId: input.stageId, sectionId: input.sectionId,
      active: true, createdAt: now, updatedAt: now,
    });
    batch.update(reg, { uid });
    await batch.commit();
  } catch (e) {
    logger.error('createStudentAccount rollback', e);
    await Promise.allSettled([auth.deleteUser(uid), reg.delete()]);
    throw e;
  }
  return { uid, email, password: input.password ? null : password };
}

function parseStudent(o: Record<string, unknown>): NewStudent {
  const email = optStr(o, 'email', { max: 120, pattern: EMAIL_RE });
  const password = optStr(o, 'password', { max: 64 });
  if (password && password.length < PASSWORD_MIN) fail('invalid-argument', 'weak_password', 'Password must be at least 8 characters.');
  return {
    universityId: str(o, 'universityId', { min: 3, max: 32, pattern: UNIVERSITY_ID_RE }),
    fullName: str(o, 'fullName', { min: 3, max: 120 }),
    email, password,
    phone: optStr(o, 'phone', { max: 24 }),
    departmentId: str(o, 'departmentId', { max: 64 }),
    stageId: str(o, 'stageId', { max: 64 }),
    sectionId: str(o, 'sectionId', { max: 64 }),
  };
}

export const createStudent = onCall(callOpts, async (req) => {
  const caller = requireRole(req, 'admin');
  const input = parseStudent(asObject(req.data));
  const res = await createStudentAccount(input, caller.uid);
  await syncStudentEnrollments(res.uid);
  return res;
});

export const updateStudent = onCall(callOpts, async (req) => {
  requireRole(req, 'admin');
  const o = asObject(req.data);
  const uid = str(o, 'uid', { max: 128 });
  const fullName = str(o, 'fullName', { min: 3, max: 120 });
  const phone = optStr(o, 'phone', { max: 24 });
  const email = optStr(o, 'email', { max: 120, pattern: EMAIL_RE });
  const departmentId = str(o, 'departmentId', { max: 64 });
  const stageId = str(o, 'stageId', { max: 64 });
  const sectionId = str(o, 'sectionId', { max: 64 });

  const ref = db.collection(COL.students).doc(uid);
  const snap = await ref.get();
  if (!snap.exists) fail('not-found', 'student_not_found', 'Student not found.');
  await resolvePlacement(departmentId, stageId, sectionId);

  const newEmail = (email || studentEmail(snap.get('universityId'))).toLowerCase();
  try {
    await auth.updateUser(uid, { displayName: fullName, email: newEmail });
  } catch (e) {
    mapAuthError(e);
  }
  const batch = db.batch();
  batch.update(ref, { fullName, phone, email: newEmail, hasRealEmail: !!email, departmentId, stageId, sectionId, updatedAt: FieldValue.serverTimestamp() });
  batch.update(db.collection(COL.users).doc(uid), { displayName: fullName, email: newEmail });
  await batch.commit();
  await syncStudentEnrollments(uid);
  return { ok: true };
});

export const importStudents = onCall({ ...callOpts, timeoutSeconds: 540, memory: '512MiB' }, async (req) => {
  const caller = requireRole(req, 'admin');
  const o = asObject(req.data);
  const rows = o.rows;
  if (!Array.isArray(rows) || rows.length === 0) fail('invalid-argument', 'invalid_rows', 'No rows to import.');
  if (rows.length > LIMITS.importBatchMax) fail('invalid-argument', 'too_many_rows', `At most ${LIMITS.importBatchMax} rows per request.`);

  // Resolve human-readable codes from the spreadsheet (department code, stage level, section name).
  const [deps, stages, sections] = await Promise.all([
    db.collection(COL.departments).get(),
    db.collection(COL.stages).get(),
    db.collection(COL.sections).get(),
  ]);
  const depByCode = new Map(deps.docs.map((d) => [String(d.get('code')).toLowerCase(), d.id]));
  const stageByKey = new Map(stages.docs.map((d) => [`${d.get('departmentId')}|${d.get('level')}`, d.id]));
  const sectionByKey = new Map(sections.docs.map((d) => [`${d.get('stageId')}|${String(d.get('name')).toLowerCase()}`, d.id]));

  const results: Array<{ row: number; universityId: string; fullName: string; ok: boolean; email?: string; password?: string | null; error?: string }> = [];
  const touchedStages = new Set<string>();

  const queue = rows.map((r, i) => ({ r, i }));
  const worker = async () => {
    for (let item = queue.shift(); item; item = queue.shift()) {
      const { r, i } = item;
      const raw = (r && typeof r === 'object' ? r : {}) as Record<string, unknown>;
      const rowNo = typeof raw.row === 'number' ? raw.row : i + 2;
      const uniId = String(raw.universityId ?? '').trim();
      const fullName = String(raw.fullName ?? '').trim();
      try {
        const departmentId = depByCode.get(String(raw.departmentCode ?? '').trim().toLowerCase());
        if (!departmentId) fail('invalid-argument', 'department_not_found');
        const stageId = stageByKey.get(`${departmentId}|${Number(raw.stageLevel)}`);
        if (!stageId) fail('invalid-argument', 'stage_not_found');
        const sectionId = sectionByKey.get(`${stageId}|${String(raw.sectionName ?? '').trim().toLowerCase()}`);
        if (!sectionId) fail('invalid-argument', 'section_not_found');
        const input = parseStudent({ universityId: uniId, fullName, email: raw.email, phone: raw.phone, departmentId, stageId, sectionId });
        const res = await createStudentAccount(input, caller.uid);
        touchedStages.add(stageId);
        results.push({ row: rowNo, universityId: uniId, fullName, ok: true, email: res.email, password: res.password });
      } catch (e) {
        const reason = (e as { details?: { reason?: string } })?.details?.reason || 'unknown_error';
        results.push({ row: rowNo, universityId: uniId, fullName, ok: false, error: reason });
      }
    }
  };
  await Promise.all(Array.from({ length: 6 }, worker));

  for (const stageId of touchedStages) {
    const subjects = await db.collection(COL.subjects).where('stageId', '==', stageId).get();
    for (const s of subjects.docs) await syncSubjectEnrollments(s.id);
  }
  results.sort((a, b) => a.row - b.row);
  return { created: results.filter((r) => r.ok).length, failed: results.filter((r) => !r.ok).length, results };
});

export const createDoctor = onCall(callOpts, async (req) => {
  const caller = requireRole(req, 'admin');
  const o = asObject(req.data);
  const employeeId = str(o, 'employeeId', { min: 2, max: 32, pattern: UNIVERSITY_ID_RE });
  const fullName = str(o, 'fullName', { min: 3, max: 120 });
  const email = str(o, 'email', { max: 120, pattern: EMAIL_RE }).toLowerCase();
  const title = optStr(o, 'title', { max: 60 });
  const phone = optStr(o, 'phone', { max: 24 });
  const departmentId = str(o, 'departmentId', { max: 64 });
  const pw = optStr(o, 'password', { max: 64 });
  if (pw && pw.length < PASSWORD_MIN) fail('invalid-argument', 'weak_password');
  const dep = await db.collection(COL.departments).doc(departmentId).get();
  if (!dep.exists) fail('not-found', 'department_not_found');

  const reg = registryRef('emp', employeeId);
  try {
    await reg.create({ type: 'doctor', createdAt: FieldValue.serverTimestamp() });
  } catch {
    fail('already-exists', 'employee_id_taken', `Employee ID ${employeeId} already exists.`);
  }
  const password = pw || generatePassword();
  let uid: string;
  try {
    uid = (await auth.createUser({ email, password, displayName: fullName })).uid;
  } catch (e) {
    await reg.delete().catch(() => undefined);
    mapAuthError(e);
  }
  try {
    await auth.setCustomUserClaims(uid, { role: 'doctor' });
    const now = FieldValue.serverTimestamp();
    const batch = db.batch();
    batch.set(db.collection(COL.users).doc(uid), {
      uid, role: 'doctor', displayName: fullName, email, employeeId, active: true,
      locale: 'ar', theme: 'system', createdAt: now, createdBy: caller.uid,
    });
    batch.set(db.collection(COL.doctors).doc(uid), {
      uid, employeeId, fullName, email, title, phone, departmentId, active: true, createdAt: now, updatedAt: now,
    });
    batch.update(reg, { uid });
    await batch.commit();
  } catch (e) {
    await Promise.allSettled([auth.deleteUser(uid), reg.delete()]);
    throw e;
  }
  return { uid, email, password: pw ? null : password };
});

export const updateDoctor = onCall(callOpts, async (req) => {
  requireRole(req, 'admin');
  const o = asObject(req.data);
  const uid = str(o, 'uid', { max: 128 });
  const fullName = str(o, 'fullName', { min: 3, max: 120 });
  const email = str(o, 'email', { max: 120, pattern: EMAIL_RE }).toLowerCase();
  const title = optStr(o, 'title', { max: 60 });
  const phone = optStr(o, 'phone', { max: 24 });
  const departmentId = str(o, 'departmentId', { max: 64 });
  const ref = db.collection(COL.doctors).doc(uid);
  if (!(await ref.get()).exists) fail('not-found', 'doctor_not_found');
  if (!(await db.collection(COL.departments).doc(departmentId).get()).exists) fail('not-found', 'department_not_found');
  try {
    await auth.updateUser(uid, { displayName: fullName, email });
  } catch (e) {
    mapAuthError(e);
  }
  const batch = db.batch();
  batch.update(ref, { fullName, email, title, phone, departmentId, updatedAt: FieldValue.serverTimestamp() });
  batch.update(db.collection(COL.users).doc(uid), { displayName: fullName, email });
  await batch.commit();
  return { ok: true };
});

export const setUserStatus = onCall(callOpts, async (req) => {
  const caller = requireRole(req, 'admin');
  const o = asObject(req.data);
  const uid = str(o, 'uid', { max: 128 });
  const active = o.active === true;
  if (uid === caller.uid) fail('failed-precondition', 'cannot_modify_self');
  const user = await db.collection(COL.users).doc(uid).get();
  if (!user.exists) fail('not-found', 'user_not_found');
  const role = user.get('role') as Role;
  await auth.updateUser(uid, { disabled: !active });
  if (!active) await auth.revokeRefreshTokens(uid);
  const batch = db.batch();
  batch.update(user.ref, { active });
  if (role === 'student') batch.update(db.collection(COL.students).doc(uid), { active, updatedAt: FieldValue.serverTimestamp() });
  if (role === 'doctor') batch.update(db.collection(COL.doctors).doc(uid), { active, updatedAt: FieldValue.serverTimestamp() });
  await batch.commit();
  if (role === 'student') await syncStudentEnrollments(uid);
  return { ok: true };
});

export const resetUserPassword = onCall(callOpts, async (req) => {
  requireRole(req, 'admin');
  const o = asObject(req.data);
  const uid = str(o, 'uid', { max: 128 });
  const pw = optStr(o, 'password', { max: 64 });
  if (pw && pw.length < PASSWORD_MIN) fail('invalid-argument', 'weak_password');
  const password = pw || generatePassword();
  await auth.updateUser(uid, { password });
  await auth.revokeRefreshTokens(uid);
  return { password };
});

export const deleteUserAccount = onCall(callOpts, async (req) => {
  const caller = requireRole(req, 'admin');
  const uid = str(asObject(req.data), 'uid', { max: 128 });
  if (uid === caller.uid) fail('failed-precondition', 'cannot_modify_self');
  const user = await db.collection(COL.users).doc(uid).get();
  if (!user.exists) fail('not-found', 'user_not_found');
  const role = user.get('role') as Role;
  const active = await db.collection(COL.sessions).where('doctorUid', '==', uid).where('status', '==', 'active').limit(1).get();
  if (!active.empty) fail('failed-precondition', 'has_active_session');

  const batch = db.batch();
  let doctorSubjectIds: string[] = [];
  if (role === 'student') {
    const s = await db.collection(COL.students).doc(uid).get();
    if (s.exists) batch.delete(db.collection(COL.registry).doc(`uni_${String(s.get('universityId')).toLowerCase()}`));
    batch.delete(s.ref);
  } else if (role === 'doctor') {
    const d = await db.collection(COL.doctors).doc(uid).get();
    if (d.exists) batch.delete(db.collection(COL.registry).doc(`emp_${String(d.get('employeeId')).toLowerCase()}`));
    batch.delete(d.ref);
    const subjects = await db.collection(COL.subjects).where('doctorIds', 'array-contains', uid).get();
    doctorSubjectIds = subjects.docs.map((sd) => sd.id);
    subjects.docs.forEach((sd) => batch.update(sd.ref, { doctorIds: FieldValue.arrayRemove(uid) }));
  }
  batch.delete(user.ref);
  await batch.commit();
  await auth.deleteUser(uid).catch((e) => logger.warn('auth delete', e));
  if (role === 'student') await syncStudentEnrollments(uid);
  for (const subjectId of doctorSubjectIds) await syncSubjectEnrollments(subjectId);
  // Attendance records are kept for historical reporting.
  return { ok: true };
});
