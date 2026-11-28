import { initializeApp, getApps } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore, FieldValue, Timestamp } from 'firebase-admin/firestore';

if (!getApps().length) initializeApp();

export const db = getFirestore();
export const auth = getAuth();
export { FieldValue, Timestamp };

export const COL = {
  users: 'users',
  students: 'students',
  doctors: 'doctors',
  departments: 'departments',
  stages: 'stages',
  sections: 'sections',
  subjects: 'subjects',
  enrollments: 'enrollments',
  sessions: 'attendance_sessions',
  records: 'attendance_records',
  registry: 'id_registry',
  settings: 'settings',
} as const;

export const enrollmentId = (subjectId: string, studentUid: string) => `${subjectId}_${studentUid}`;
export const recordId = (sessionId: string, studentUid: string) => `${sessionId}_${studentUid}`;
