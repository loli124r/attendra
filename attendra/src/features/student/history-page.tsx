'use client';

import { useMemo, useState } from 'react';
import { History } from 'lucide-react';
import { useI18n } from '@/providers/i18n-provider';
import { usePaged } from '@/hooks/use-firestore';
import { fmtLectureDate, fmtTime } from '@/lib/format';
import { PageHeader } from '@/components/ui/panel';
import { Select } from '@/components/ui/field';
import { Table, THead, Th, Td, Tr, Pager } from '@/components/ui/table';
import { EmptyState, FullPageLoader } from '@/components/ui/states';
import { AttendanceBadge } from '@/components/shared/status';
import { useStudentData } from './use-student-data';

export function StudentHistoryPage() {
  const { t, locale, pick } = useI18n();
  const d = useStudentData();
  const [subjectId, setSubjectId] = useState('');
  const [status, setStatus] = useState('');
  const list = useMemo(() => d.records.filter((r) => (!subjectId || r.subjectId === subjectId) && (!status || r.status === status)), [d.records, subjectId, status]);
  const paged = usePaged(list, 15, subjectId + status);
  const subjectOpts = useMemo(() => Array.from(new Map(d.records.map((r) => [r.subjectId, r])).values()), [d.records]);
  if (d.loading) return <FullPageLoader />;
  return (
    <>
      <PageHeader eyebrow={t('nav.history')} title={t('student.historyTitle')} description={t('student.historyBody')} />
      <section className="panel overflow-hidden">
        <div className="grid gap-2 border-b border-line p-3 sm:grid-cols-2">
          <Select value={subjectId} onChange={(e) => setSubjectId(e.target.value)} aria-label={t('common.subject')}>
            <option value="">{t('common.allSubjects')}</option>
            {subjectOpts.map((r) => <option key={r.subjectId} value={r.subjectId}>{r.subjectCode} — {pick(r.subjectNameAr, r.subjectNameEn)}</option>)}
          </Select>
          <Select value={status} onChange={(e) => setStatus(e.target.value)} aria-label={t('common.status')}>
            <option value="">{t('common.allStatuses')}</option>
            <option value="present">{t('status.present')}</option>
            <option value="absent">{t('status.absent')}</option>
            <option value="excused">{t('status.excused')}</option>
          </Select>
        </div>
        {paged.rows.length === 0 ? <EmptyState icon={<History className="h-5 w-5" />} title={t('student.noRecords')} body={t('student.noRecordsBody')} /> : (
          <Table>
            <THead><tr><Th>{t('common.subject')}</Th><Th>{t('report.lectureDate')}</Th><Th className="hidden sm:table-cell">{t('report.attendanceTime')}</Th><Th>{t('common.status')}</Th></tr></THead>
            <tbody>
              {paged.rows.map((r) => (
                <Tr key={r.id}>
                  <Td><p className="font-medium">{pick(r.subjectNameAr, r.subjectNameEn)}</p><p className="num text-xs text-ink-subtle">{r.subjectCode}</p></Td>
                  <Td className="text-[13px]">{fmtLectureDate(r.lectureDate, locale)}</Td>
                  <Td className="num hidden text-[13px] sm:table-cell">{fmtTime(r.checkedInAt, locale)}</Td>
                  <Td><AttendanceBadge status={r.status} /></Td>
                </Tr>
              ))}
            </tbody>
          </Table>
        )}
        {paged.pages > 1 && <Pager page={paged.page} pages={paged.pages} hasPrev={paged.hasPrev} hasNext={paged.hasNext} onPrev={paged.prev} onNext={paged.next} label={t('common.totalN', { n: paged.total })} />}
      </section>
    </>
  );
}
