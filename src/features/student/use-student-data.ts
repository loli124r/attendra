'use client';

import { useMemo } from 'react';
import { collection, doc, query, where } from 'firebase/firestore';
import { fb } from '@/lib/firebase';
import type { AppSettings, AttendanceRecord, Enrollment, Student } from '@/lib/types';
import { useLiveDoc, useLiveQuery } from '@/hooks/use-firestore';
import { useAuth } from '@/providers/auth-provider';
import { useLookups } from '@/providers/lookups-provider';
import { pct } from '@/lib/format';

export function useStudentData() {
  const { user } = useAuth();
  const { byId } = useLookups();
  const uid = user!.uid;
  const { db } = fb();
  const student = useLiveDoc<Student>(doc(db, 'students', uid), `stu:${uid}`);
  const enrollments = useLiveQuery<Enrollment>(query(collection(db, 'enrollments'), where('studentUid', '==', uid)), `stu:enr:${uid}`);
  const records = useLiveQuery<AttendanceRecord>(query(collection(db, 'attendance_records'), where('studentUid', '==', uid)), `stu:rec:${uid}`);
  const settings = useLiveDoc<AppSettings>(doc(db, 'settings', 'app'), 'settings');

  return useMemo(() => {
    const sorted = [...records.data].sort((a, b) => (b.timestamp?.toMillis() ?? 0) - (a.timestamp?.toMillis() ?? 0));
    const present = sorted.filter((r) => r.status === 'present').length;
    const excused = sorted.filter((r) => r.status === 'excused').length;
    const perSubject = enrollments.data.map((e) => {
      const recs = sorted.filter((r) => r.subjectId === e.subjectId);
      const p = recs.filter((r) => r.status === 'present').length;
      return { subjectId: e.subjectId, subject: byId.subjects.get(e.subjectId), present: p, total: recs.length, rate: recs.length ? pct(p, recs.length) : null };
    });
    return {
      loading: student.loading || enrollments.loading || records.loading,
      student: student.data,
      enrollments: enrollments.data,
      records: sorted,
      present, excused, absent: sorted.length - present - excused,
      rate: pct(present, sorted.length),
      perSubject,
      threshold: settings.data?.minAttendancePercent ?? 75,
    };
  }, [student, enrollments, records, settings.data, byId.subjects]);
}
