'use client';

import Link from 'next/link';
import { ScanLine, ArrowRight } from 'lucide-react';
import { useI18n } from '@/providers/i18n-provider';
import { useLookups } from '@/providers/lookups-provider';
import { fmtLectureDate, fmtTime } from '@/lib/format';
import { PageHeader, Panel } from '@/components/ui/panel';
import { Ring, BarList } from '@/components/charts/charts';
import { AttendanceBadge } from '@/components/shared/status';
import { FullPageLoader } from '@/components/ui/states';
import { useStudentData } from './use-student-data';

export function StudentDashboard() {
  const { t, locale, pick } = useI18n();
  const { depName, stageName, sectionName } = useLookups();
  const d = useStudentData();
  if (d.loading) return <FullPageLoader />;
  const low = d.records.length > 0 && d.rate < d.threshold;

  return (
    <>
      <PageHeader eyebrow={d.student ? `${depName(d.student.departmentId)} · ${stageName(d.student.stageId)} · ${t('common.section')} ${sectionName(d.student.sectionId)}` : undefined}
        title={t('dash.welcome', { name: d.student?.fullName.split(' ')[0] || '' })} description={t('dash.studentIntro')} />

      <Link href="/student/scan" className="group relative mb-6 flex items-center gap-5 overflow-hidden rounded-lg bg-navy p-5 text-white sm:p-6">
        <div className="grid-paper absolute inset-0" />
        <div className="relative flex h-14 w-14 shrink-0 items-center justify-center rounded-lg bg-primary"><ScanLine className="h-7 w-7" /></div>
        <div className="relative min-w-0 flex-1">
          <p className="text-lg font-semibold">{t('student.scanCta')}</p>
          <p className="mt-0.5 text-[13px] text-white/55">{t('student.scanCtaBody')}</p>
        </div>
        <ArrowRight className="flip-rtl relative h-5 w-5 text-white/60 transition-transform duration-200 group-hover:translate-x-1 rtl:group-hover:-translate-x-1" />
      </Link>

      <div className="grid gap-6 lg:grid-cols-[320px_1fr]">
        <Panel title={t('student.overall')}>
          <div className="flex flex-col items-center gap-5 py-2">
            <Ring value={d.rate} size={150} stroke={12} label={t('stats.rate')} tone={low ? 'danger' : 'primary'} />
            {low && <p className="rounded-md bg-danger/10 px-3 py-2 text-center text-[12.5px] text-danger">{t('student.belowThreshold', { n: d.threshold })}</p>}
            <div className="grid w-full grid-cols-3 border-t border-line pt-4 text-center">
              <div><p className="num text-lg font-semibold text-success">{d.present}</p><p className="text-[11.5px] text-ink-subtle">{t('status.present')}</p></div>
              <div><p className="num text-lg font-semibold text-danger">{d.absent}</p><p className="text-[11.5px] text-ink-subtle">{t('status.absent')}</p></div>
              <div><p className="num text-lg font-semibold text-warning">{d.excused}</p><p className="text-[11.5px] text-ink-subtle">{t('status.excused')}</p></div>
            </div>
          </div>
        </Panel>
        <Panel title={t('student.bySubject')} eyebrow={t('analytics.thresholdN', { n: d.threshold })}>
          <BarList threshold={d.threshold} emptyLabel={t('student.noSubjects')}
            items={d.perSubject.map((s) => ({ label: s.subject ? pick(s.subject.nameAr, s.subject.nameEn) : '—', sub: s.subject?.code, value: s.rate ?? 0, meta: s.total ? `${s.present}/${s.total}` : t('student.noLectures') }))} />
        </Panel>
      </div>

      <Panel className="mt-6" title={t('student.recent')} actions={<Link href="/student/history" className="text-[13px] font-medium text-primary hover:underline">{t('common.viewAll')}</Link>} flush>
        {d.records.length === 0 ? <p className="px-5 py-10 text-center text-[13px] text-ink-subtle">{t('student.noRecords')}</p> : (
          <ul className="divide-y divide-line">
            {d.records.slice(0, 6).map((r) => (
              <li key={r.id} className="flex items-center gap-4 px-5 py-3">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[13.5px] font-medium">{pick(r.subjectNameAr, r.subjectNameEn)}</p>
                  <p className="text-xs text-ink-subtle">{fmtLectureDate(r.lectureDate, locale)} · <span className="num">{fmtTime(r.checkedInAt, locale)}</span></p>
                </div>
                <AttendanceBadge status={r.status} />
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </>
  );
}
