import { db, COL } from './admin';
import { fail } from './errors';

/** Verifies department → stage → section consistency and returns the docs. */
export async function resolvePlacement(departmentId: string, stageId: string, sectionId: string) {
  const [dep, stage, section] = await Promise.all([
    db.collection(COL.departments).doc(departmentId).get(),
    db.collection(COL.stages).doc(stageId).get(),
    db.collection(COL.sections).doc(sectionId).get(),
  ]);
  if (!dep.exists) fail('not-found', 'department_not_found', 'Department not found.');
  if (!stage.exists || stage.get('departmentId') !== departmentId) fail('invalid-argument', 'stage_mismatch', 'Stage does not belong to the department.');
  if (!section.exists || section.get('stageId') !== stageId) fail('invalid-argument', 'section_mismatch', 'Section does not belong to the stage.');
  return { dep, stage, section };
}

export async function readSettings() {
  const s = await db.collection(COL.settings).doc('app').get();
  return (s.data() || {}) as { defaultDurationMinutes?: number; defaultRotationSeconds?: number; minAttendancePercent?: number };
}
