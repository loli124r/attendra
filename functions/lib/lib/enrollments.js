"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.syncSubjectEnrollments = syncSubjectEnrollments;
exports.syncStudentEnrollments = syncStudentEnrollments;
const admin_1 = require("./admin");
function enrollmentData(subjectId, s, uid, st) {
    return {
        subjectId,
        studentUid: uid,
        sectionId: st.sectionId,
        stageId: st.stageId,
        departmentId: st.departmentId,
        doctorIds: s.doctorIds,
        studentName: st.fullName,
        universityId: st.universityId,
        updatedAt: admin_1.FieldValue.serverTimestamp(),
    };
}
async function syncSubjectEnrollments(subjectId) {
    const subSnap = await admin_1.db.collection(admin_1.COL.subjects).doc(subjectId).get();
    const existing = await admin_1.db.collection(admin_1.COL.enrollments).where('subjectId', '==', subjectId).get();
    const writer = admin_1.db.bulkWriter();
    if (!subSnap.exists) {
        existing.docs.forEach((d) => writer.delete(d.ref));
        await writer.close();
        return;
    }
    const subject = subSnap.data();
    const desired = new Map();
    if (subject.sectionIds.length) {
        const students = await admin_1.db.collection(admin_1.COL.students).where('stageId', '==', subject.stageId).get();
        for (const d of students.docs) {
            const st = d.data();
            if (st.active !== false && subject.sectionIds.includes(st.sectionId))
                desired.set(d.id, st);
        }
    }
    for (const d of existing.docs) {
        if (!desired.has(d.get('studentUid')))
            writer.delete(d.ref);
    }
    for (const [uid, st] of desired) {
        writer.set(admin_1.db.collection(admin_1.COL.enrollments).doc((0, admin_1.enrollmentId)(subjectId, uid)), enrollmentData(subjectId, subject, uid, st), { merge: true });
    }
    await writer.close();
}
async function syncStudentEnrollments(uid) {
    const stSnap = await admin_1.db.collection(admin_1.COL.students).doc(uid).get();
    const existing = await admin_1.db.collection(admin_1.COL.enrollments).where('studentUid', '==', uid).get();
    const writer = admin_1.db.bulkWriter();
    const st = stSnap.exists ? stSnap.data() : null;
    const desired = new Map();
    if (st && st.active !== false) {
        const subjects = await admin_1.db
            .collection(admin_1.COL.subjects)
            .where('stageId', '==', st.stageId)
            .where('sectionIds', 'array-contains', st.sectionId)
            .get();
        subjects.docs.forEach((d) => desired.set(d.id, d.data()));
    }
    for (const d of existing.docs) {
        if (!desired.has(d.get('subjectId')))
            writer.delete(d.ref);
    }
    if (st) {
        for (const [subjectId, s] of desired) {
            writer.set(admin_1.db.collection(admin_1.COL.enrollments).doc((0, admin_1.enrollmentId)(subjectId, uid)), enrollmentData(subjectId, s, uid, st), { merge: true });
        }
    }
    await writer.close();
}
//# sourceMappingURL=enrollments.js.map