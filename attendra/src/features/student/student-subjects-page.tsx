'use client';

import { BookOpen } from 'lucide-react';
import { useI18n } from '@/providers/i18n-provider';
import { useLookups } from '@/providers/lookups-provider';
import { PageHeader } from '@/components/ui/panel';
import { EmptyState, FullPageLoader } from '@/components/ui/states';
import { Ring } from '@/components/charts/charts';
import { useStudentData } from './use-student-data';

export function StudentSubjectsPage() {
  const { t, pick } = useI18n();
  const { stageName, sectionName } = useLookups();
  const d = useStudentData();
  if (d.loading) return <FullPageLoader />;
  return (
    <>
      <PageHeader eyebrow={d.student ? `${stageName(d.student.stageId)} · ${t('common.section')} ${sectionName(d.student.sectionId)}` : undefined}
        title={t('nav.mySubjects')} description={t('student.subjectsBody')} />
      {d.perSubject.length === 0 ? <div className="panel"><EmptyState icon={<BookOpen className="h-5 w-5" />} title={t('student.noSubjects')} body={t('student.noSubjectsBody')} /></div> : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {d.perSubject.map((s) => (
            <article key={s.subjectId} className="panel flex items-center gap-5 p-5">
              <Ring value={s.rate ?? 0} size={78} stroke={7} tone={s.rate !== null && s.rate < d.threshold ? 'danger' : 'primary'} />
              <div className="min-w-0">
                <p className="num text-xs text-ink-subtle">{s.subject?.code}{s.subject?.creditHours ? ` · ${t('subjects.creditsN', { n: s.subject.creditHours })}` : ''}</p>
                <h3 className="mt-1 text-[14.5px] font-semibold leading-snug">{s.subject ? pick(s.subject.nameAr, s.subject.nameEn) : '—'}</h3>
                <p className="mt-1 text-xs text-ink-muted">{s.total ? t('student.attendedOf', { p: s.present, n: s.total }) : t('student.noLectures')}</p>
              </div>
            </article>
          ))}
        </div>
      )}
    </>
  );
}
