import { logger } from 'firebase-functions/v2';
import { db, COL, FieldValue, recordId } from './admin';

/**
 * Closes a session (idempotent) and writes an "absent" record for every enrolled
 * student who has no record yet, so reports always include both present and absent.
 */
export async function closeAndFinalize(sessionId: string, closedBy: string): Promise<{ present: number; absent: number }> {
  const ref = db.collection(COL.sessions).doc(sessionId);

  const session = await db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists) return null;
    if (snap.get('status') === 'active') {
      tx.update(ref, { status: 'closed', closedAt: FieldValue.serverTimestamp(), closedBy });
    }
    return snap.data()!;
  });
  if (!session) return { present: 0, absent: 0 };
  if (session.finalized) return { present: session.presentCount || 0, absent: session.absentCount || 0 };

  const [enrollments, records] = await Promise.all([
    db.collection(COL.enrollments).where('subjectId', '==', session.subjectId).where('sectionId', '==', session.sectionId).get(),
    db.collection(COL.records).where('sessionId', '==', sessionId).get(),
  ]);
  const have = new Set(records.docs.map((d) => d.get('studentUid') as string));
  const writer = db.bulkWriter();
  let absent = records.docs.filter((d) => d.get('status') !== 'present').length;
  for (const e of enrollments.docs) {
    const uid = e.get('studentUid') as string;
    if (have.has(uid)) continue;
    absent++;
    writer.create(db.collection(COL.records).doc(recordId(sessionId, uid)), {
      sessionId,
      studentUid: uid,
      subjectId: session.subjectId,
      subjectCode: session.subjectCode,
      subjectNameAr: session.subjectNameAr,
      subjectNameEn: session.subjectNameEn,
      sectionId: session.sectionId,
      stageId: session.stageId,
      departmentId: session.departmentId,
      doctorUid: session.doctorUid,
      studentName: e.get('studentName'),
      universityId: e.get('universityId'),
      lectureDate: session.lectureDate,
      status: 'absent',
      method: 'auto',
      checkedInAt: null,
      timestamp: FieldValue.serverTimestamp(),
    });
  }
  writer.onWriteError((err) => {
    // ALREADY_EXISTS means the student checked in concurrently; skip it.
    if (err.code === 6) return false;
    return err.failedAttempts < 3;
  });
  await writer.close();
  const present = records.docs.filter((d) => d.get('status') === 'present').length;
  await ref.update({ finalized: true, presentCount: present, absentCount: absent, enrolledCount: enrollments.size });
  logger.info('session finalized', { sessionId, present, absent });
  return { present, absent };
}
