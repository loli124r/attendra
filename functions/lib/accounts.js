"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.deleteUserAccount = exports.resetUserPassword = exports.setUserStatus = exports.updateDoctor = exports.createDoctor = exports.importStudents = exports.updateStudent = exports.createStudent = void 0;
const https_1 = require("firebase-functions/v2/https");
const v2_1 = require("firebase-functions/v2");
const admin_1 = require("./lib/admin");
const config_1 = require("./lib/config");
const guards_1 = require("./lib/guards");
const errors_1 = require("./lib/errors");
const validate_1 = require("./lib/validate");
const crypto_1 = require("./lib/crypto");
const academics_1 = require("./lib/academics");
const enrollments_1 = require("./lib/enrollments");
const callOpts = { enforceAppCheck: config_1.config.enforceAppCheck };
const registryRef = (kind, id) => admin_1.db.collection(admin_1.COL.registry).doc(`${kind}_${id.toLowerCase()}`);
function studentEmail(universityId) {
    return `${universityId.toLowerCase()}@${config_1.config.studentEmailDomain}`;
}
function mapAuthError(e) {
    const code = e?.code || '';
    if (code === 'auth/email-already-exists')
        (0, errors_1.fail)('already-exists', 'email_taken', 'Email is already in use.');
    if (code === 'auth/invalid-password')
        (0, errors_1.fail)('invalid-argument', 'weak_password', 'Password is too weak.');
    if (code === 'auth/invalid-email')
        (0, errors_1.fail)('invalid-argument', 'invalid_email', 'Invalid email.');
    throw e;
}
/** Creates the Auth user + profile docs. Does NOT sync enrollments (caller decides). */
async function createStudentAccount(input, createdBy) {
    await (0, academics_1.resolvePlacement)(input.departmentId, input.stageId, input.sectionId);
    const reg = registryRef('uni', input.universityId);
    try {
        await reg.create({ type: 'student', createdAt: admin_1.FieldValue.serverTimestamp() });
    }
    catch {
        (0, errors_1.fail)('already-exists', 'university_id_taken', `University ID ${input.universityId} already exists.`);
    }
    const password = input.password || (0, crypto_1.generatePassword)();
    const email = (input.email || studentEmail(input.universityId)).toLowerCase();
    let uid;
    try {
        const user = await admin_1.auth.createUser({ email, password, displayName: input.fullName });
        uid = user.uid;
    }
    catch (e) {
        await reg.delete().catch(() => undefined);
        mapAuthError(e);
    }
    try {
        await admin_1.auth.setCustomUserClaims(uid, { role: 'student' });
        const now = admin_1.FieldValue.serverTimestamp();
        const batch = admin_1.db.batch();
        batch.set(admin_1.db.collection(admin_1.COL.users).doc(uid), {
            uid, role: 'student', displayName: input.fullName, email,
            universityId: input.universityId, active: true, locale: 'ar', theme: 'system',
            createdAt: now, createdBy,
        });
        batch.set(admin_1.db.collection(admin_1.COL.students).doc(uid), {
            uid, universityId: input.universityId, fullName: input.fullName, email,
            hasRealEmail: !!input.email, phone: input.phone,
            departmentId: input.departmentId, stageId: input.stageId, sectionId: input.sectionId,
            active: true, createdAt: now, updatedAt: now,
        });
        batch.update(reg, { uid });
        await batch.commit();
    }
    catch (e) {
        v2_1.logger.error('createStudentAccount rollback', e);
        await Promise.allSettled([admin_1.auth.deleteUser(uid), reg.delete()]);
        throw e;
    }
    return { uid, email, password: input.password ? null : password };
}
function parseStudent(o) {
    const email = (0, validate_1.optStr)(o, 'email', { max: 120, pattern: validate_1.EMAIL_RE });
    const password = (0, validate_1.optStr)(o, 'password', { max: 64 });
    if (password && password.length < validate_1.PASSWORD_MIN)
        (0, errors_1.fail)('invalid-argument', 'weak_password', 'Password must be at least 8 characters.');
    return {
        universityId: (0, validate_1.str)(o, 'universityId', { min: 3, max: 32, pattern: validate_1.UNIVERSITY_ID_RE }),
        fullName: (0, validate_1.str)(o, 'fullName', { min: 3, max: 120 }),
        email, password,
        phone: (0, validate_1.optStr)(o, 'phone', { max: 24 }),
        departmentId: (0, validate_1.str)(o, 'departmentId', { max: 64 }),
        stageId: (0, validate_1.str)(o, 'stageId', { max: 64 }),
        sectionId: (0, validate_1.str)(o, 'sectionId', { max: 64 }),
    };
}
exports.createStudent = (0, https_1.onCall)(callOpts, async (req) => {
    const caller = (0, guards_1.requireRole)(req, 'admin');
    const input = parseStudent((0, validate_1.asObject)(req.data));
    const res = await createStudentAccount(input, caller.uid);
    await (0, enrollments_1.syncStudentEnrollments)(res.uid);
    return res;
});
exports.updateStudent = (0, https_1.onCall)(callOpts, async (req) => {
    (0, guards_1.requireRole)(req, 'admin');
    const o = (0, validate_1.asObject)(req.data);
    const uid = (0, validate_1.str)(o, 'uid', { max: 128 });
    const fullName = (0, validate_1.str)(o, 'fullName', { min: 3, max: 120 });
    const phone = (0, validate_1.optStr)(o, 'phone', { max: 24 });
    const email = (0, validate_1.optStr)(o, 'email', { max: 120, pattern: validate_1.EMAIL_RE });
    const departmentId = (0, validate_1.str)(o, 'departmentId', { max: 64 });
    const stageId = (0, validate_1.str)(o, 'stageId', { max: 64 });
    const sectionId = (0, validate_1.str)(o, 'sectionId', { max: 64 });
    const ref = admin_1.db.collection(admin_1.COL.students).doc(uid);
    const snap = await ref.get();
    if (!snap.exists)
        (0, errors_1.fail)('not-found', 'student_not_found', 'Student not found.');
    await (0, academics_1.resolvePlacement)(departmentId, stageId, sectionId);
    const newEmail = (email || studentEmail(snap.get('universityId'))).toLowerCase();
    try {
        await admin_1.auth.updateUser(uid, { displayName: fullName, email: newEmail });
    }
    catch (e) {
        mapAuthError(e);
    }
    const batch = admin_1.db.batch();
    batch.update(ref, { fullName, phone, email: newEmail, hasRealEmail: !!email, departmentId, stageId, sectionId, updatedAt: admin_1.FieldValue.serverTimestamp() });
    batch.update(admin_1.db.collection(admin_1.COL.users).doc(uid), { displayName: fullName, email: newEmail });
    await batch.commit();
    await (0, enrollments_1.syncStudentEnrollments)(uid);
    return { ok: true };
});
exports.importStudents = (0, https_1.onCall)({ ...callOpts, timeoutSeconds: 540, memory: '512MiB' }, async (req) => {
    const caller = (0, guards_1.requireRole)(req, 'admin');
    const o = (0, validate_1.asObject)(req.data);
    const rows = o.rows;
    if (!Array.isArray(rows) || rows.length === 0)
        (0, errors_1.fail)('invalid-argument', 'invalid_rows', 'No rows to import.');
    if (rows.length > config_1.LIMITS.importBatchMax)
        (0, errors_1.fail)('invalid-argument', 'too_many_rows', `At most ${config_1.LIMITS.importBatchMax} rows per request.`);
    // Resolve human-readable codes from the spreadsheet (department code, stage level, section name).
    const [deps, stages, sections] = await Promise.all([
        admin_1.db.collection(admin_1.COL.departments).get(),
        admin_1.db.collection(admin_1.COL.stages).get(),
        admin_1.db.collection(admin_1.COL.sections).get(),
    ]);
    const depByCode = new Map(deps.docs.map((d) => [String(d.get('code')).toLowerCase(), d.id]));
    const stageByKey = new Map(stages.docs.map((d) => [`${d.get('departmentId')}|${d.get('level')}`, d.id]));
    const sectionByKey = new Map(sections.docs.map((d) => [`${d.get('stageId')}|${String(d.get('name')).toLowerCase()}`, d.id]));
    const results = [];
    const touchedStages = new Set();
    const queue = rows.map((r, i) => ({ r, i }));
    const worker = async () => {
        for (let item = queue.shift(); item; item = queue.shift()) {
            const { r, i } = item;
            const raw = (r && typeof r === 'object' ? r : {});
            const rowNo = typeof raw.row === 'number' ? raw.row : i + 2;
            const uniId = String(raw.universityId ?? '').trim();
            const fullName = String(raw.fullName ?? '').trim();
            try {
                const departmentId = depByCode.get(String(raw.departmentCode ?? '').trim().toLowerCase());
                if (!departmentId)
                    (0, errors_1.fail)('invalid-argument', 'department_not_found');
                const stageId = stageByKey.get(`${departmentId}|${Number(raw.stageLevel)}`);
                if (!stageId)
                    (0, errors_1.fail)('invalid-argument', 'stage_not_found');
                const sectionId = sectionByKey.get(`${stageId}|${String(raw.sectionName ?? '').trim().toLowerCase()}`);
                if (!sectionId)
                    (0, errors_1.fail)('invalid-argument', 'section_not_found');
                const input = parseStudent({ universityId: uniId, fullName, email: raw.email, phone: raw.phone, departmentId, stageId, sectionId });
                const res = await createStudentAccount(input, caller.uid);
                touchedStages.add(stageId);
                results.push({ row: rowNo, universityId: uniId, fullName, ok: true, email: res.email, password: res.password });
            }
            catch (e) {
                const reason = e?.details?.reason || 'unknown_error';
                results.push({ row: rowNo, universityId: uniId, fullName, ok: false, error: reason });
            }
        }
    };
    await Promise.all(Array.from({ length: 6 }, worker));
    for (const stageId of touchedStages) {
        const subjects = await admin_1.db.collection(admin_1.COL.subjects).where('stageId', '==', stageId).get();
        for (const s of subjects.docs)
            await (0, enrollments_1.syncSubjectEnrollments)(s.id);
    }
    results.sort((a, b) => a.row - b.row);
    return { created: results.filter((r) => r.ok).length, failed: results.filter((r) => !r.ok).length, results };
});
exports.createDoctor = (0, https_1.onCall)(callOpts, async (req) => {
    const caller = (0, guards_1.requireRole)(req, 'admin');
    const o = (0, validate_1.asObject)(req.data);
    const employeeId = (0, validate_1.str)(o, 'employeeId', { min: 2, max: 32, pattern: validate_1.UNIVERSITY_ID_RE });
    const fullName = (0, validate_1.str)(o, 'fullName', { min: 3, max: 120 });
    const email = (0, validate_1.str)(o, 'email', { max: 120, pattern: validate_1.EMAIL_RE }).toLowerCase();
    const title = (0, validate_1.optStr)(o, 'title', { max: 60 });
    const phone = (0, validate_1.optStr)(o, 'phone', { max: 24 });
    const departmentId = (0, validate_1.str)(o, 'departmentId', { max: 64 });
    const pw = (0, validate_1.optStr)(o, 'password', { max: 64 });
    if (pw && pw.length < validate_1.PASSWORD_MIN)
        (0, errors_1.fail)('invalid-argument', 'weak_password');
    const dep = await admin_1.db.collection(admin_1.COL.departments).doc(departmentId).get();
    if (!dep.exists)
        (0, errors_1.fail)('not-found', 'department_not_found');
    const reg = registryRef('emp', employeeId);
    try {
        await reg.create({ type: 'doctor', createdAt: admin_1.FieldValue.serverTimestamp() });
    }
    catch {
        (0, errors_1.fail)('already-exists', 'employee_id_taken', `Employee ID ${employeeId} already exists.`);
    }
    const password = pw || (0, crypto_1.generatePassword)();
    let uid;
    try {
        uid = (await admin_1.auth.createUser({ email, password, displayName: fullName })).uid;
    }
    catch (e) {
        await reg.delete().catch(() => undefined);
        mapAuthError(e);
    }
    try {
        await admin_1.auth.setCustomUserClaims(uid, { role: 'doctor' });
        const now = admin_1.FieldValue.serverTimestamp();
        const batch = admin_1.db.batch();
        batch.set(admin_1.db.collection(admin_1.COL.users).doc(uid), {
            uid, role: 'doctor', displayName: fullName, email, employeeId, active: true,
            locale: 'ar', theme: 'system', createdAt: now, createdBy: caller.uid,
        });
        batch.set(admin_1.db.collection(admin_1.COL.doctors).doc(uid), {
            uid, employeeId, fullName, email, title, phone, departmentId, active: true, createdAt: now, updatedAt: now,
        });
        batch.update(reg, { uid });
        await batch.commit();
    }
    catch (e) {
        await Promise.allSettled([admin_1.auth.deleteUser(uid), reg.delete()]);
        throw e;
    }
    return { uid, email, password: pw ? null : password };
});
exports.updateDoctor = (0, https_1.onCall)(callOpts, async (req) => {
    (0, guards_1.requireRole)(req, 'admin');
    const o = (0, validate_1.asObject)(req.data);
    const uid = (0, validate_1.str)(o, 'uid', { max: 128 });
    const fullName = (0, validate_1.str)(o, 'fullName', { min: 3, max: 120 });
    const email = (0, validate_1.str)(o, 'email', { max: 120, pattern: validate_1.EMAIL_RE }).toLowerCase();
    const title = (0, validate_1.optStr)(o, 'title', { max: 60 });
    const phone = (0, validate_1.optStr)(o, 'phone', { max: 24 });
    const departmentId = (0, validate_1.str)(o, 'departmentId', { max: 64 });
    const ref = admin_1.db.collection(admin_1.COL.doctors).doc(uid);
    if (!(await ref.get()).exists)
        (0, errors_1.fail)('not-found', 'doctor_not_found');
    if (!(await admin_1.db.collection(admin_1.COL.departments).doc(departmentId).get()).exists)
        (0, errors_1.fail)('not-found', 'department_not_found');
    try {
        await admin_1.auth.updateUser(uid, { displayName: fullName, email });
    }
    catch (e) {
        mapAuthError(e);
    }
    const batch = admin_1.db.batch();
    batch.update(ref, { fullName, email, title, phone, departmentId, updatedAt: admin_1.FieldValue.serverTimestamp() });
    batch.update(admin_1.db.collection(admin_1.COL.users).doc(uid), { displayName: fullName, email });
    await batch.commit();
    return { ok: true };
});
exports.setUserStatus = (0, https_1.onCall)(callOpts, async (req) => {
    const caller = (0, guards_1.requireRole)(req, 'admin');
    const o = (0, validate_1.asObject)(req.data);
    const uid = (0, validate_1.str)(o, 'uid', { max: 128 });
    const active = o.active === true;
    if (uid === caller.uid)
        (0, errors_1.fail)('failed-precondition', 'cannot_modify_self');
    const user = await admin_1.db.collection(admin_1.COL.users).doc(uid).get();
    if (!user.exists)
        (0, errors_1.fail)('not-found', 'user_not_found');
    const role = user.get('role');
    await admin_1.auth.updateUser(uid, { disabled: !active });
    if (!active)
        await admin_1.auth.revokeRefreshTokens(uid);
    const batch = admin_1.db.batch();
    batch.update(user.ref, { active });
    if (role === 'student')
        batch.update(admin_1.db.collection(admin_1.COL.students).doc(uid), { active, updatedAt: admin_1.FieldValue.serverTimestamp() });
    if (role === 'doctor')
        batch.update(admin_1.db.collection(admin_1.COL.doctors).doc(uid), { active, updatedAt: admin_1.FieldValue.serverTimestamp() });
    await batch.commit();
    if (role === 'student')
        await (0, enrollments_1.syncStudentEnrollments)(uid);
    return { ok: true };
});
exports.resetUserPassword = (0, https_1.onCall)(callOpts, async (req) => {
    (0, guards_1.requireRole)(req, 'admin');
    const o = (0, validate_1.asObject)(req.data);
    const uid = (0, validate_1.str)(o, 'uid', { max: 128 });
    const pw = (0, validate_1.optStr)(o, 'password', { max: 64 });
    if (pw && pw.length < validate_1.PASSWORD_MIN)
        (0, errors_1.fail)('invalid-argument', 'weak_password');
    const password = pw || (0, crypto_1.generatePassword)();
    await admin_1.auth.updateUser(uid, { password });
    await admin_1.auth.revokeRefreshTokens(uid);
    return { password };
});
exports.deleteUserAccount = (0, https_1.onCall)(callOpts, async (req) => {
    const caller = (0, guards_1.requireRole)(req, 'admin');
    const uid = (0, validate_1.str)((0, validate_1.asObject)(req.data), 'uid', { max: 128 });
    if (uid === caller.uid)
        (0, errors_1.fail)('failed-precondition', 'cannot_modify_self');
    const user = await admin_1.db.collection(admin_1.COL.users).doc(uid).get();
    if (!user.exists)
        (0, errors_1.fail)('not-found', 'user_not_found');
    const role = user.get('role');
    const active = await admin_1.db.collection(admin_1.COL.sessions).where('doctorUid', '==', uid).where('status', '==', 'active').limit(1).get();
    if (!active.empty)
        (0, errors_1.fail)('failed-precondition', 'has_active_session');
    const batch = admin_1.db.batch();
    let doctorSubjectIds = [];
    if (role === 'student') {
        const s = await admin_1.db.collection(admin_1.COL.students).doc(uid).get();
        if (s.exists)
            batch.delete(admin_1.db.collection(admin_1.COL.registry).doc(`uni_${String(s.get('universityId')).toLowerCase()}`));
        batch.delete(s.ref);
    }
    else if (role === 'doctor') {
        const d = await admin_1.db.collection(admin_1.COL.doctors).doc(uid).get();
        if (d.exists)
            batch.delete(admin_1.db.collection(admin_1.COL.registry).doc(`emp_${String(d.get('employeeId')).toLowerCase()}`));
        batch.delete(d.ref);
        const subjects = await admin_1.db.collection(admin_1.COL.subjects).where('doctorIds', 'array-contains', uid).get();
        doctorSubjectIds = subjects.docs.map((sd) => sd.id);
        subjects.docs.forEach((sd) => batch.update(sd.ref, { doctorIds: admin_1.FieldValue.arrayRemove(uid) }));
    }
    batch.delete(user.ref);
    await batch.commit();
    await admin_1.auth.deleteUser(uid).catch((e) => v2_1.logger.warn('auth delete', e));
    if (role === 'student')
        await (0, enrollments_1.syncStudentEnrollments)(uid);
    for (const subjectId of doctorSubjectIds)
        await (0, enrollments_1.syncSubjectEnrollments)(subjectId);
    // Attendance records are kept for historical reporting.
    return { ok: true };
});
//# sourceMappingURL=accounts.js.map