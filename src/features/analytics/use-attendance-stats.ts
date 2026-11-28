'use client';

import { useEffect, useMemo, useState } from 'react';
import { collection, query, where, type QueryConstraint } from 'firebase/firestore';
import { getAllDocs } from '@/lib/fetch-all';
import { fb } from '@/lib/firebase';
import type { AttendanceRecord } from '@/lib/types';
import { addDaysYmd, pct, todayYmd } from '@/lib/format';

export interface StatsResult {
  loading: boolean;
  error: Error | null;
  records: AttendanceRecord[];
  total: number;
  present: number;
  absent: number;
  excused: number;
  rate: number;
  byDay: Array<{ date: string; present: number; total: number; rate: number | null }>;
  bySubject: Array<{ subjectId: string; code: string; nameAr: string; nameEn: string; present: number; total: number; rate: number }>;
  byWeekday: number[];
  students: Array<{ uid: string; name: string; universityId: string; present: number; total: number; rate: number }>;
}

/** Loads attendance records for the last `days` days (scoped) and aggregates them client-side. */
export function useAttendanceStats(scope: { doctorUid?: string; studentUid?: string }, days: number): StatsResult {
  const [records, setRecords] = useState<AttendanceRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);
  const end = todayYmd();
  const start = addDaysYmd(end, -(days - 1));
  const key = `${scope.doctorUid}:${scope.studentUid}:${days}`;

  useEffect(() => {
    let alive = true;
    setLoading(true);
    const parts: QueryConstraint[] = [];
    if (scope.doctorUid) parts.push(where('doctorUid', '==', scope.doctorUid));
    if (scope.studentUid) parts.push(where('studentUid', '==', scope.studentUid));
    parts.push(where('lectureDate', '>=', start), where('lectureDate', '<=', end));
    getAllDocs<AttendanceRecord>(query(collection(fb().db, 'attendance_records'), ...parts))
      .then((rows) => alive && setRecords(rows))
      .catch((e) => { console.error('[stats]', e); if (alive) setError(e); })
      .finally(() => alive && setLoading(false));
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, start, end]);

  return useMemo(() => {
    const present = records.filter((r) => r.status === 'present').length;
    const excused = records.filter((r) => r.status === 'excused').length;
    const absent = records.length - present - excused;

    const dayMap = new Map<string, { present: number; total: number }>();
    for (let i = 0; i < days; i++) dayMap.set(addDaysYmd(start, i), { present: 0, total: 0 });
    const subjMap = new Map<string, StatsResult['bySubject'][number]>();
    const stuMap = new Map<string, StatsResult['students'][number]>();
    const weekday = Array.from({ length: 7 }, () => ({ p: 0, t: 0 }));

    for (const r of records) {
      const isP = r.status === 'present' ? 1 : 0;
      const d = dayMap.get(r.lectureDate);
      if (d) { d.total++; d.present += isP; }
      const sj = subjMap.get(r.subjectId) ?? { subjectId: r.subjectId, code: r.subjectCode, nameAr: r.subjectNameAr, nameEn: r.subjectNameEn, present: 0, total: 0, rate: 0 };
      sj.total++; sj.present += isP; subjMap.set(r.subjectId, sj);
      const st = stuMap.get(r.studentUid) ?? { uid: r.studentUid, name: r.studentName, universityId: r.universityId, present: 0, total: 0, rate: 0 };
      st.total++; st.present += isP; stuMap.set(r.studentUid, st);
      const [y, m, dd] = r.lectureDate.split('-').map(Number);
      const wd = new Date(Date.UTC(y, m - 1, dd)).getUTCDay();
      weekday[wd].t++; weekday[wd].p += isP;
    }
    return {
      loading, error, records,
      total: records.length, present, absent, excused, rate: pct(present, records.length),
      byDay: Array.from(dayMap, ([date, v]) => ({ date, ...v, rate: v.total ? pct(v.present, v.total) : null })),
      bySubject: Array.from(subjMap.values()).map((s) => ({ ...s, rate: pct(s.present, s.total) })).sort((a, b) => b.total - a.total),
      byWeekday: weekday.map((w) => (w.t ? pct(w.p, w.t) : 0)),
      students: Array.from(stuMap.values()).map((s) => ({ ...s, rate: pct(s.present, s.total) })).sort((a, b) => a.rate - b.rate),
    };
  }, [records, loading, error, days, start]);
}
