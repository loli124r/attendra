import { db, COL, FieldValue, enrollmentId } from './admin';

/**
 * Enrollment model: a student is enrolled in a subject when the subject is taught
 * to the student's stage AND the student's class section is one of the subject's sections.
 * Enrollment docs are derived data, kept in sync by these helpers, and denormalize the
 * fields doctors need (student name, university ID, doctorIds for security rules).
 */

interface SubjectDoc {
  stageId: string;
  departmentId: string;
  sectionIds: string[];
  doctorIds: string[];
}
interface StudentDoc {
  fullName: string;
  universityId: string;
  departmentId: string;
  stageId: string;
  sectionId: string;
  active: boolean;
}

function enrollmentData(subjectId: string, s: SubjectDoc, uid: string, st: StudentDoc) {
  return {
    subjectId,
    studentUid: uid,
    sectionId: st.sectionId,
    stageId: st.stageId,
    departmentId: st.departmentId,
    doctorIds: s.doctorIds,
    studentName: st.fullName,
    universityId: st.universityId,
    updatedAt: FieldValue.serverTimestamp(),
  };
}

export async function syncSubjectEnrollments(subjectId: string): Promise<void> {
  const subSnap = await db.collection(COL.subjects).doc(subjectId).get();
  const existing = await db.collection(COL.enrollments).where('subjectId', '==', subjectId).get();
  const writer = db.bulkWriter();

  if (!subSnap.exists) {
    existing.docs.forEach((d) => writer.delete(d.ref));
    await writer.close();
    return;
  }
  const subject = subSnap.data() as SubjectDoc;
  const desired = new Map<string, StudentDoc>();
  if (subject.sectionIds.length) {
    const students = await db.collection(COL.students).where('stageId', '==', subject.stageId).get();
    for (const d of students.docs) {
      const st = d.data() as StudentDoc;
      if (st.active !== false && subject.sectionIds.includes(st.sectionId)) desired.set(d.id, st);
    }
  }
  for (const d of existing.docs) {
    if (!desired.has(d.get('studentUid'))) writer.delete(d.ref);
  }
  for (const [uid, st] of desired) {
    writer.set(db.collection(COL.enrollments).doc(enrollmentId(subjectId, uid)), enrollmentData(subjectId, subject, uid, st), { merge: true });
  }
  await writer.close();
}

export async function syncStudentEnrollments(uid: string): Promise<void> {
  const stSnap = await db.collection(COL.students).doc(uid).get();
  const existing = await db.collection(COL.enrollments).where('studentUid', '==', uid).get();
  const writer = db.bulkWriter();

  const st = stSnap.exists ? (stSnap.data() as StudentDoc) : null;
  const desired = new Map<string, SubjectDoc>();
  if (st && st.active !== false) {
    const subjects = await db
      .collection(COL.subjects)
      .where('stageId', '==', st.stageId)
      .where('sectionIds', 'array-contains', st.sectionId)
      .get();
    subjects.docs.forEach((d) => desired.set(d.id, d.data() as SubjectDoc));
  }
  for (const d of existing.docs) {
    if (!desired.has(d.get('subjectId'))) writer.delete(d.ref);
  }
  if (st) {
    for (const [subjectId, s] of desired) {
      writer.set(db.collection(COL.enrollments).doc(enrollmentId(subjectId, uid)), enrollmentData(subjectId, s, uid, st), { merge: true });
    }
  }
  await writer.close();
}
