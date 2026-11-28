'use client';

import Link from 'next/link';
import { collection, limit, orderBy, query, where } from 'firebase/firestore';
import { MonitorPlay, ArrowRight, Plus } from 'lucide-react';
import { useEffect } from 'react';
import { fb } from '@/lib/firebase';
import { api } from '@/lib/api';
import type { AttendanceRecord, AttendanceSession } from '@/lib/types';
import { useLiveQuery, useNow } from '@/hooks/use-firestore';
import { useCount } from '@/hooks/use-count';
import { useAuth } from '@/providers/auth-provider';
import { useI18n } from '@/providers/i18n-provider';
import { useLookups } from '@/providers/lookups-provider';
import { fmtLectureDate, mmss, pct, todayYmd } from '@/lib/format';
import { PageHeader, Panel, StatStrip } from '@/components/ui/panel';
import { TrendChart, Ring } from '@/components/charts/charts';
import { ActivityFeed } from '@/components/shared/activity-feed';
import { useAttendanceStats } from '@/features/analytics/use-attendance-stats';

export function DoctorDashboard() {
  // Close any sessions whose time ran out while nobody was watching.
  useEffect(() => { api.sweepSessions({}).catch(() => undefined); }, []);
  const { t, locale, pick } = useI18n();
  const { user, profile } = useAuth();
  const { subjects, stageName, sectionName } = useLookups();
  const { db } = fb();
  const uid = user!.uid;
  const now = useNow(1000);
  const mine = subjects.filter((s) => s.doctorIds.includes(uid));
  const enrolled = useCount(query(collection(db, 'enrollments'), where('doctorIds', 'array-contains', uid)), `cnt:enr:${uid}`);
  const active = useLiveQuery<AttendanceSession>(query(collection(db, 'attendance_sessions'), where('doctorUid', '==', uid), where('status', '==', 'active'), orderBy('startedAt', 'desc'), limit(1)), `doc:active:${uid}`);
  const recent = useLiveQuery<AttendanceRecord>(query(collection(db, 'attendance_records'), where('doctorUid', '==', uid), where('status', '==', 'present'), orderBy('timestamp', 'desc'), limit(8)), `doc:recent:${uid}`);
  const stats = useAttendanceStats({ doctorUid: uid }, 14);
  const today = todayYmd();
  const todayRecs = stats.records.filter((r) => r.lectureDate === today);
  const todayPresent = todayRecs.filter((r) => r.status === 'present').length;
  const s = active.data[0];

  return (
    <>
      <PageHeader eyebrow={fmtLectureDate(today, locale, 'long')} title={t('dash.welcome', { name: profile?.displayName?.split(' ')[0] || '' })} description={t('dash.doctorIntro')}
        actions={!s && <Link href="/doctor/sessions" className="inline-flex h-9 items-center gap-2 rounded-md bg-primary px-3.5 text-sm font-medium text-white transition-colors duration-200 hover:bg-primary/90"><Plus className="h-4 w-4" />{t('session.new')}</Link>} />

      {s && (
        <section className="relative mb-6 overflow-hidden rounded-lg bg-navy text-white">
          <div className="grid-paper absolute inset-0" />
          <div className="relative flex flex-col gap-6 p-5 sm:p-6 lg:flex-row lg:items-center">
            <div className="min-w-0 flex-1">
              <p className="mb-2 inline-flex items-center gap-2 text-[12px] font-semibold text-primary"><span className="h-2 w-2 animate-pulse-dot rounded-full bg-primary" />{t('dash.activeSession')}</p>
              <h2 className="truncate text-xl font-semibold">{pick(s.subjectNameAr, s.subjectNameEn)}</h2>
              <p className="mt-1 text-[13px] text-white/55">{stageName(s.stageId)} · {t('common.section')} {s.sectionName}</p>
            </div>
            <div className="flex items-center gap-8">
              <div><p className="text-[11.5px] text-white/45">{t('stats.present')}</p><p className="num mt-1 text-[28px] font-semibold leading-none">{s.presentCount}<span className="text-base text-white/40">/{s.enrolledCount}</span></p></div>
              <div><p className="text-[11.5px] text-white/45">{t('session.remaining')}</p><p className="num mt-1 text-[28px] font-semibold leading-none">{mmss(s.expiresAt.toMillis() - now)}</p></div>
            </div>
            <div className="flex gap-2">
              <Link href={`/present/${s.id}`} target="_blank" className="inline-flex h-9 items-center gap-2 rounded-md bg-primary px-3.5 text-sm font-medium transition-colors duration-200 hover:bg-primary/90"><MonitorPlay className="h-4 w-4" />{t('session.present')}</Link>
              <Link href={`/doctor/sessions/${s.id}`} className="inline-flex h-9 items-center gap-2 rounded-md border border-white/20 px-3.5 text-sm font-medium transition-colors duration-200 hover:bg-white/10">{t('session.monitor')}<ArrowRight className="flip-rtl h-4 w-4" /></Link>
            </div>
          </div>
        </section>
      )}

      <div className="space-y-6">
        <StatStrip items={[
          { label: t('stats.enrolledTotal'), value: enrolled.count ?? '—', hint: t('dash.acrossSubjects', { n: mine.length }) },
          { label: t('dash.presentToday'), value: todayPresent, tone: 'success' },
          { label: t('dash.absentToday'), value: todayRecs.length - todayPresent, tone: 'danger' },
          { label: t('dash.todayRate'), value: todayRecs.length ? `${pct(todayPresent, todayRecs.length)}%` : '—', tone: 'primary' },
        ]} />
        <div className="grid gap-6 lg:grid-cols-[1.6fr_1fr]">
          <Panel title={t('analytics.trend')} eyebrow={t('dash.last14')}>
            <TrendChart emptyLabel={t('analytics.noData')} points={stats.byDay.map((d) => ({ label: d.date.slice(5).replace('-', '/'), value: d.rate, sub: `${d.present}/${d.total}` }))} />
          </Panel>
          <Panel title={t('dash.overall')} eyebrow={t('dash.last14')}>
            <div className="flex flex-col items-center gap-4 py-2">
              <Ring value={stats.rate} size={140} stroke={11} label={t('stats.rate')} />
              <div className="grid w-full grid-cols-3 border-t border-line pt-4 text-center">
                <div><p className="num text-lg font-semibold text-success">{stats.present}</p><p className="text-[11.5px] text-ink-subtle">{t('status.present')}</p></div>
                <div><p className="num text-lg font-semibold text-danger">{stats.absent}</p><p className="text-[11.5px] text-ink-subtle">{t('status.absent')}</p></div>
                <div><p className="num text-lg font-semibold text-warning">{stats.excused}</p><p className="text-[11.5px] text-ink-subtle">{t('status.excused')}</p></div>
              </div>
            </div>
          </Panel>
        </div>
        <div className="grid gap-6 lg:grid-cols-2">
          <Panel title={t('dash.recentActivity')} eyebrow={t('session.liveUpdating')}>
            <ActivityFeed items={recent.data} empty={t('dash.noActivity')} />
          </Panel>
          <Panel title={t('nav.mySubjects')} actions={<Link href="/doctor/subjects" className="text-[13px] font-medium text-primary hover:underline">{t('common.viewAll')}</Link>} flush>
            {mine.length === 0 ? <p className="px-5 py-10 text-center text-[13px] text-ink-subtle">{t('doctor.noSubjects')}</p> : (
              <ul className="divide-y divide-line">
                {mine.slice(0, 6).map((sj) => {
                  const st = stats.bySubject.find((x) => x.subjectId === sj.id);
                  return (
                    <li key={sj.id} className="flex items-center gap-3 px-5 py-3">
                      <span className="num w-16 shrink-0 text-xs text-ink-subtle">{sj.code}</span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[13.5px] font-medium">{pick(sj.nameAr, sj.nameEn)}</p>
                        <p className="truncate text-xs text-ink-subtle">{stageName(sj.stageId)} · {sj.sectionIds.map(sectionName).join(' / ')}</p>
                      </div>
                      <span className="num text-[13px] font-semibold">{st ? `${st.rate}%` : '—'}</span>
                    </li>
                  );
                })}
              </ul>
            )}
          </Panel>
        </div>
      </div>
    </>
  );
}
