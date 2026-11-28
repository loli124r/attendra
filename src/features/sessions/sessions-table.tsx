'use client';

import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { collection, orderBy, query, where, type QueryConstraint } from 'firebase/firestore';
import { CalendarClock } from 'lucide-react';
import { fb } from '@/lib/firebase';
import { errorReason } from '@/lib/api';
import type { AttendanceSession } from '@/lib/types';
import { useCursorPage } from '@/hooks/use-firestore';
import { useErrorText } from '@/hooks/use-error-text';
import { useAuth } from '@/providers/auth-provider';
import { useI18n } from '@/providers/i18n-provider';
import { useLookups } from '@/providers/lookups-provider';
import { fmtLectureDate, fmtTime, pct } from '@/lib/format';
import { Table, THead, Th, Td, Tr, Pager } from '@/components/ui/table';
import { Segmented } from '@/components/ui/segmented';
import { EmptyState, ErrorState, TableSkeleton } from '@/components/ui/states';
import { SessionBadge } from '@/components/shared/status';
import { Button } from '@/components/ui/button';

export function SessionsTable({ scope, title }: { scope: 'doctor' | 'admin'; title?: string }) {
  const { t, locale, pick } = useI18n();
  const errText = useErrorText();
  const { user } = useAuth();
  const { stageName } = useLookups();
  const router = useRouter();
  const [status, setStatus] = useState<'all' | 'active' | 'closed'>('all');

  const { q, key } = useMemo(() => {
    const parts: QueryConstraint[] = [];
    if (scope === 'doctor') parts.push(where('doctorUid', '==', user!.uid));
    if (status !== 'all') parts.push(where('status', '==', status));
    parts.push(orderBy('startedAt', 'desc'));
    return { q: query(collection(fb().db, 'attendance_sessions'), ...parts), key: `sessions:${scope}:${status}` };
  }, [scope, status, user]);
  const page = useCursorPage<AttendanceSession>(q, key, 15);
  const base = scope === 'doctor' ? '/doctor/sessions' : '/admin/sessions';

  return (
    <section className="panel overflow-hidden">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-4 py-3 sm:px-5">
        <h2 className="text-[14px] font-semibold">{title || t('session.history')}</h2>
        <Segmented size="sm" value={status} onChange={setStatus} options={[
          { value: 'all', label: t('common.all') }, { value: 'active', label: t('session.live') }, { value: 'closed', label: t('session.closed') },
        ]} />
      </header>
      {page.loading ? <TableSkeleton rows={5} /> : page.error ? (
        <ErrorState title={t('errors.loadFailed')} body={errText(errorReason(page.error))} action={<Button variant="outline" onClick={page.reload}>{t('common.retry')}</Button>} />
      ) : page.rows.length === 0 ? (
        <EmptyState icon={<CalendarClock className="h-5 w-5" />} title={t('session.empty')} body={scope === 'doctor' ? t('session.emptyBody') : undefined} />
      ) : (
        <Table>
          <THead><tr>
            <Th>{t('common.subject')}</Th>
            <Th className="hidden sm:table-cell">{t('common.section')}</Th>
            {scope === 'admin' && <Th className="hidden md:table-cell">{t('common.doctor')}</Th>}
            <Th>{t('report.lectureDate')}</Th>
            <Th className="text-end">{t('stats.rate')}</Th>
            <Th>{t('common.status')}</Th>
          </tr></THead>
          <tbody>
            {page.rows.map((s) => {
              const total = s.enrolledCount || 0;
              return (
                <Tr key={s.id} onClick={() => router.push(`${base}/${s.id}`)}>
                  <Td>
                    <p className="font-medium">{pick(s.subjectNameAr, s.subjectNameEn)}</p>
                    <p className="num text-xs text-ink-subtle">{s.subjectCode} · {stageName(s.stageId)}</p>
                  </Td>
                  <Td className="hidden sm:table-cell">{s.sectionName}</Td>
                  {scope === 'admin' && <Td className="hidden text-ink-muted md:table-cell">{s.doctorName}</Td>}
                  <Td>
                    <p className="text-[13px]">{fmtLectureDate(s.lectureDate, locale)}</p>
                    <p className="num text-xs text-ink-subtle">{fmtTime(s.startedAt, locale)}</p>
                  </Td>
                  <Td className="text-end">
                    <p className="num font-semibold">{pct(s.presentCount, total)}%</p>
                    <p className="num text-xs text-ink-subtle">{s.presentCount}/{total}</p>
                  </Td>
                  <Td><SessionBadge status={s.status} /></Td>
                </Tr>
              );
            })}
          </tbody>
        </Table>
      )}
      {(page.hasNext || page.hasPrev) && <Pager page={page.page} hasPrev={page.hasPrev} hasNext={page.hasNext} onPrev={page.prev} onNext={page.next} label={t('common.pageOf', { n: page.page + 1 })} />}
    </section>
  );
}
