'use client';

import Link from 'next/link';
import { collection, limit, orderBy, query, where } from 'firebase/firestore';
import { ArrowRight, Radio } from 'lucide-react';
import { useEffect } from 'react';
import { fb } from '@/lib/firebase';
import { api } from '@/lib/api';
import type { AttendanceRecord, AttendanceSession } from '@/lib/types';
import { useLiveQuery } from '@/hooks/use-firestore';
import { useCount } from '@/hooks/use-count';
import { useI18n } from '@/providers/i18n-provider';
import { useLookups } from '@/providers/lookups-provider';
import { useAuth } from '@/providers/auth-provider';
import { fmtLectureDate, fmtTime, pct, todayYmd } from '@/lib/format';
import { PageHeader, Panel, StatStrip } from '@/components/ui/panel';
import { TrendChart, BarList } from '@/components/charts/charts';
import { ActivityFeed } from '@/components/shared/activity-feed';
import { useAttendanceStats } from '@/features/analytics/use-attendance-stats';

export function AdminDashboard() {
  // Close any sessions whose time ran out while nobody was watching.
  useEffect(() => { api.sweepSessions({}).catch(() => undefined); }, []);
  const { t, locale, pick } = useI18n();
  const { profile } = useAuth();
  const { subjects, departments, stageName } = useLookups();
  const { db } = fb();
  const students = useCount(query(collection(db, 'students'), where('active', '==', true)), 'cnt:students');
  const doctors = useCount(query(collection(db, 'doctors'), where('active', '==', true)), 'cnt:doctors');
  const live = useLiveQuery<AttendanceSession>(query(collection(db, 'attendance_sessions'), where('status', '==', 'active'), orderBy('startedAt', 'desc'), limit(10)), 'admin:live');
  const recent = useLiveQuery<AttendanceRecord>(query(collection(db, 'attendance_records'), where('status', '==', 'present'), orderBy('timestamp', 'desc'), limit(8)), 'admin:recent');
  const stats = useAttendanceStats({}, 14);
  const today = todayYmd();
  const todayRow = stats.byDay.find((d) => d.date === today);

  return (
    <>
      <PageHeader eyebrow={fmtLectureDate(today, locale, 'long')} title={t('dash.welcome', { name: profile?.displayName?.split(' ')[0] || '' })} description={t('dash.adminIntro')} />
      <div className="space-y-6">
        <StatStrip items={[
          { label: t('dash.activeStudents'), value: students.count ?? '—' },
          { label: t('dash.activeDoctors'), value: doctors.count ?? '—' },
          { label: t('dash.subjects'), value: subjects.length, hint: t('dash.departmentsN', { n: departments.length }) },
          { label: t('dash.todayRate'), value: todayRow?.rate !== null && todayRow ? `${todayRow.rate}%` : '—', tone: 'primary', hint: todayRow?.total ? `${todayRow.present}/${todayRow.total}` : t('dash.noLecturesToday') },
        ]} />

        <div className="grid gap-6 lg:grid-cols-[1.6fr_1fr]">
          <Panel title={t('analytics.trend')} eyebrow={t('dash.last14')} actions={<Link href="/admin/analytics" className="text-[13px] font-medium text-primary hover:underline">{t('dash.viewAnalytics')}</Link>}>
            <TrendChart emptyLabel={t('analytics.noData')} points={stats.byDay.map((d) => ({ label: d.date.slice(5).replace('-', '/'), value: d.rate, sub: `${d.present}/${d.total}` }))} />
          </Panel>
          <Panel title={t('dash.liveSessions')} eyebrow={t('dash.rightNow')} flush>
            {live.data.length === 0 ? <p className="px-5 py-12 text-center text-[13px] text-ink-subtle">{t('dash.noLiveSessions')}</p> : (
              <ul className="divide-y divide-line">
                {live.data.map((s) => (
                  <li key={s.id}>
                    <Link href={`/admin/sessions/${s.id}`} className="flex items-center gap-3 px-5 py-3 transition-colors duration-200 hover:bg-surface-2/60">
                      <Radio className="h-4 w-4 shrink-0 animate-pulse-dot text-primary" />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[13.5px] font-medium">{pick(s.subjectNameAr, s.subjectNameEn)}</p>
                        <p className="truncate text-xs text-ink-subtle">{s.doctorName} · {stageName(s.stageId)} · {s.sectionName} · {fmtTime(s.startedAt, locale)}</p>
                      </div>
                      <span className="num text-[13px] font-semibold">{s.presentCount}/{s.enrolledCount}</span>
                      <ArrowRight className="flip-rtl h-4 w-4 text-ink-subtle" />
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        </div>

        <div className="grid gap-6 lg:grid-cols-2">
          <Panel title={t('dash.recentActivity')} eyebrow={t('session.liveUpdating')}>
            <ActivityFeed items={recent.data} empty={t('dash.noActivity')} />
          </Panel>
          <Panel title={t('analytics.bySubject')} eyebrow={t('dash.last14')}>
            <BarList threshold={75} emptyLabel={t('analytics.noData')} items={stats.bySubject.slice(0, 7).map((s) => ({ label: pick(s.nameAr, s.nameEn), sub: s.code, value: s.rate, meta: `${s.present}/${s.total}` }))} />
          </Panel>
        </div>
        <p className="text-xs text-ink-subtle">{t('dash.overallRate', { n: pct(stats.present, stats.total) })}</p>
      </div>
    </>
  );
}
