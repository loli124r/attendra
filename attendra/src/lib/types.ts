import type { Timestamp } from 'firebase/firestore';

export type Role = 'admin' | 'doctor' | 'student';
export type Locale = 'ar' | 'en';
export type ThemePref = 'light' | 'dark' | 'system';
export type AttendanceStatus = 'present' | 'absent' | 'excused';
export type SessionStatus = 'active' | 'closed';

export interface WithId { id: string }

export interface UserProfile {
  uid: string;
  role: Role;
  displayName: string;
  email: string;
  universityId?: string;
  employeeId?: string;
  active: boolean;
  locale?: Locale;
  theme?: ThemePref;
  createdAt?: Timestamp;
}

export interface Student {
  uid: string;
  universityId: string;
  fullName: string;
  email: string;
  hasRealEmail?: boolean;
  phone?: string | null;
  departmentId: string;
  stageId: string;
  sectionId: string;
  active: boolean;
  createdAt?: Timestamp;
}

export interface Doctor {
  uid: string;
  employeeId: string;
  fullName: string;
  email: string;
  title?: string | null;
  phone?: string | null;
  departmentId: string;
  active: boolean;
  createdAt?: Timestamp;
}

export interface Department extends WithId { code: string; nameAr: string; nameEn: string }
export interface Stage extends WithId { departmentId: string; level: number; nameAr: string; nameEn: string }
export interface Section extends WithId { departmentId: string; stageId: string; name: string }

export interface Subject extends WithId {
  code: string;
  nameAr: string;
  nameEn: string;
  departmentId: string;
  stageId: string;
  sectionIds: string[];
  doctorIds: string[];
  creditHours?: number;
}

export interface Enrollment extends WithId {
  subjectId: string;
  studentUid: string;
  sectionId: string;
  stageId: string;
  departmentId: string;
  doctorIds: string[];
  studentName: string;
  universityId: string;
}

export interface AttendanceSession extends WithId {
  subjectId: string;
  subjectCode: string;
  subjectNameAr: string;
  subjectNameEn: string;
  departmentId: string;
  stageId: string;
  sectionId: string;
  sectionName: string;
  doctorUid: string;
  doctorName: string;
  doctorTitle?: string | null;
  topic?: string;
  status: SessionStatus;
  startedAt: Timestamp | null;
  expiresAt: Timestamp;
  closedAt: Timestamp | null;
  durationMinutes: number;
  rotationSeconds: number;
  lectureDate: string;
  enrolledCount: number;
  presentCount: number;
  absentCount: number;
  finalized: boolean;
}

export interface AttendanceRecord extends WithId {
  sessionId: string;
  studentUid: string;
  subjectId: string;
  subjectCode: string;
  subjectNameAr: string;
  subjectNameEn: string;
  sectionId: string;
  stageId: string;
  departmentId: string;
  doctorUid: string;
  studentName: string;
  universityId: string;
  lectureDate: string;
  status: AttendanceStatus;
  method: 'qr' | 'manual' | 'auto';
  checkedInAt: Timestamp | null;
  timestamp: Timestamp | null;
}

export interface AppSettings {
  defaultDurationMinutes?: number;
  defaultRotationSeconds?: number;
  minAttendancePercent?: number;
}
