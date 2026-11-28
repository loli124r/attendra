'use client';

import { collection, query, where } from 'firebase/firestore';
import { BookOpen } from 'lucide-react';
import { fb } from '@/lib/firebase';
import { useCount } from '@/hooks/use-count';
import { useAuth } from '@/providers/auth-provider';
import { useI18n } from '@/providers/i18n-provider';
import { useLookups } from '@/providers/lookups-provider';
import { PageHeader } from '@/components/ui/panel';
import { EmptyState } from '@/components/ui/states';
import type { Subject } from '@/lib/types';

function SectionCount({ subjectId, sectionId }: { subjectId: string; sectionId: string }) {
  const { user } = useAuth();
  const { count } = useCount(
    query(collection(fb().db, 'enrollments'), where('doctorIds', 'array-contains', user!.uid), where('subjectId', '==', subjectId), where('sectionId', '==', sectionId)),
    `cnt:${subjectId}:${sectionId}`,
  );
  return <span className="num font-semibold">{count ?? '—'}</span>;
}

function SubjectCard({ s }: { s: Subject }) {
  const { t, pick } = useI18n();
  const { depName, stageName, sectionName } = useLookups();
  return (
    <article className="panel flex flex-col">
      <div className="border-b border-line p-5">
        <p className="num mb-2 text-xs text-ink-subtle">{s.code}{s.creditHours ? ` · ${t('subjects.creditsN', { n: s.creditHours })}` : ''}</p>
        <h3 className="text-[15px] font-semibold leading-snug">{pick(s.nameAr, s.nameEn)}</h3>
        <p className="mt-1 text-[13px] text-ink-muted">{depName(s.departmentId)} · {stageName(s.stageId)}</p>
      </div>
      <ul className="divide-y divide-line">
        {s.sectionIds.length === 0 ? <li className="px-5 py-3 text-xs text-ink-subtle">{t('subjects.noSections')}</li> : s.sectionIds.map((sec) => (
          <li key={sec} className="flex items-center justify-between px-5 py-2.5 text-[13px]">
            <span className="text-ink-muted">{t('common.section')} {sectionName(sec)}</span>
            <span className="text-ink-subtle"><SectionCount subjectId={s.id} sectionId={sec} /> {t('doctor.studentsLabel')}</span>
          </li>
        ))}
      </ul>
    </article>
  );
}

export function DoctorSubjectsPage() {
  const { t } = useI18n();
  const { user } = useAuth();
  const { subjects } = useLookups();
  const mine = subjects.filter((s) => s.doctorIds.includes(user!.uid));
  return (
    <>
      <PageHeader eyebrow={t('nav.group.teaching')} title={t('nav.mySubjects')} description={t('doctor.subjectsIntro')} />
      {mine.length === 0 ? <div className="panel"><EmptyState icon={<BookOpen className="h-5 w-5" />} title={t('doctor.noSubjects')} body={t('doctor.noSubjectsBody')} /></div> : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{mine.map((s) => <SubjectCard key={s.id} s={s} />)}</div>
      )}
    </>
  );
}
