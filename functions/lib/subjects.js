"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.deleteSubject = exports.upsertSubject = void 0;
const https_1 = require("firebase-functions/v2/https");
const admin_1 = require("./lib/admin");
const config_1 = require("./lib/config");
const guards_1 = require("./lib/guards");
const errors_1 = require("./lib/errors");
const validate_1 = require("./lib/validate");
const enrollments_1 = require("./lib/enrollments");
const callOpts = { enforceAppCheck: config_1.config.enforceAppCheck, timeoutSeconds: 300 };
exports.upsertSubject = (0, https_1.onCall)(callOpts, async (req) => {
    (0, guards_1.requireRole)(req, 'admin');
    const o = (0, validate_1.asObject)(req.data);
    const id = (0, validate_1.optStr)(o, 'id', { max: 64 });
    const code = (0, validate_1.str)(o, 'code', { min: 2, max: 20 }).toUpperCase();
    const nameAr = (0, validate_1.str)(o, 'nameAr', { min: 2, max: 120 });
    const nameEn = (0, validate_1.str)(o, 'nameEn', { min: 2, max: 120 });
    const departmentId = (0, validate_1.str)(o, 'departmentId', { max: 64 });
    const stageId = (0, validate_1.str)(o, 'stageId', { max: 64 });
    const sectionIds = (0, validate_1.strArray)(o, 'sectionIds', 30);
    const doctorIds = (0, validate_1.strArray)(o, 'doctorIds', 10);
    const creditHours = (0, validate_1.int)(o, 'creditHours', 0, 12, 0);
    const stage = await admin_1.db.collection(admin_1.COL.stages).doc(stageId).get();
    if (!stage.exists || stage.get('departmentId') !== departmentId)
        (0, errors_1.fail)('invalid-argument', 'stage_mismatch');
    if (sectionIds.length) {
        const secs = await admin_1.db.getAll(...sectionIds.map((s) => admin_1.db.collection(admin_1.COL.sections).doc(s)));
        if (secs.some((s) => !s.exists || s.get('stageId') !== stageId))
            (0, errors_1.fail)('invalid-argument', 'section_mismatch');
    }
    if (doctorIds.length) {
        const docs = await admin_1.db.getAll(...doctorIds.map((d) => admin_1.db.collection(admin_1.COL.doctors).doc(d)));
        if (docs.some((d) => !d.exists))
            (0, errors_1.fail)('invalid-argument', 'doctor_not_found');
    }
    const dup = await admin_1.db.collection(admin_1.COL.subjects).where('code', '==', code).where('stageId', '==', stageId).limit(2).get();
    if (dup.docs.some((d) => d.id !== id))
        (0, errors_1.fail)('already-exists', 'subject_code_taken', 'Subject code already exists for this stage.');
    const data = { code, nameAr, nameEn, departmentId, stageId, sectionIds, doctorIds, creditHours, updatedAt: admin_1.FieldValue.serverTimestamp() };
    let subjectId = id;
    if (id) {
        const ref = admin_1.db.collection(admin_1.COL.subjects).doc(id);
        if (!(await ref.get()).exists)
            (0, errors_1.fail)('not-found', 'subject_not_found');
        await ref.update(data);
    }
    else {
        subjectId = (await admin_1.db.collection(admin_1.COL.subjects).add({ ...data, createdAt: admin_1.FieldValue.serverTimestamp() })).id;
    }
    await (0, enrollments_1.syncSubjectEnrollments)(subjectId);
    return { id: subjectId };
});
exports.deleteSubject = (0, https_1.onCall)(callOpts, async (req) => {
    (0, guards_1.requireRole)(req, 'admin');
    const id = (0, validate_1.str)((0, validate_1.asObject)(req.data), 'id', { max: 64 });
    const active = await admin_1.db.collection(admin_1.COL.sessions).where('subjectId', '==', id).where('status', '==', 'active').limit(1).get();
    if (!active.empty)
        (0, errors_1.fail)('failed-precondition', 'has_active_session');
    await admin_1.db.collection(admin_1.COL.subjects).doc(id).delete();
    await (0, enrollments_1.syncSubjectEnrollments)(id); // removes all enrollments
    return { ok: true };
});
//# sourceMappingURL=subjects.js.map