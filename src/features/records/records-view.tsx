'use client';

import { useMemo, useState } from 'react';
import { collection, orderBy, query, where, type QueryConstraint } from 'firebase/firestore';
import { ClipboardList } from 'lucide-react';
import { fb } from '@/lib/firebase';
import { errorReason } from '@/lib/api';
import type { AttendanceRecord } from '@/lib/types';
import { useCursorPage } from '@/hooks/use-firestore';
import { useErrorText } from '@/hooks/use-error-text';
import { useAuth } from '@/providers/auth-provider';
import { useI18n } from '@/providers/i18n-provider';
import { useLookups } from '@/providers/lookups-provider';
import { fmtLectureDate, fmtTime } from '@/lib/format';
import { PageHeader } from '@/components/ui/panel';
import { Input, Select, SearchInput } from '@/components/ui/field';
import { Button } from '@/components/ui/button';
import { Table, THead, Th, Td, Tr, Pager } from '@/components/ui/table';
import { EmptyState, ErrorState, TableSkeleton } from '@/components/ui/states';
import { AttendanceBadge, MethodLabel } from '@/components/shared/status';

export function RecordsView({ scope }: { scope: 'admin' | 'doctor' }) {
  const { t, locale, pick } = useI18n();
  const errText = useErrorText();
  const { user } = useAuth();
  const { subjects, depName, stageName, sectionName } = useLookups();
  const [subjectId, setSubjectId] = useState('');
  const [status, setStatus] = useState('');
  const [date, setDate] = useState('');
  const [search, setSearch] = useState('');

  const subjectOpts = scope === 'doctor' ? subjects.filter((s) => s.doctorIds.includes(user!.uid)) : subjects;

  const { q, key } = useMemo(() => {
    const parts: QueryConstraint[] = [];
    if (scope === 'doctor') parts.push(where('doctorUid', '==', user!.uid));
    if (subjectId) parts.push(where('subjectId', '==', subjectId));
    if (status) parts.push(where('status', '==', status));
    if (date) parts.push(where('lectureDate', '==', date));
    parts.push(orderBy('timestamp', 'desc'));
    return { q: query(collection(fb().db, 'attendance_records'), ...parts), key: `records:${scope}:${subjectId}:${status}:${date}` };
  }, [scope, user, subjectId, status, date]);
  const page = useCursorPage<AttendanceRecord>(q, key, 25);

  const rows = useMemo(() => {
    const s = search.trim().toLowerCase();
    return s ? page.rows.filter((r) => r.studentName.toLowerCase().includes(s) || r.universityId.toLowerCase().includes(s)) : page.rows;
  }, [page.rows, search]);

  return (
    <>
      <PageHeader eyebrow={t('nav.group.attendance')} title={t('records.title')} description={scope === 'admin' ? t('records.descriptionAdmin') : t('records.descriptionDoctor')} />
      <section className="panel overflow-hidden">
        <div className="grid gap-2 border-b border-line p-3 sm:grid-cols-2 lg:grid-cols-[1.3fr_1.2fr_0.8fr_0.8fr]">
          <SearchInput placeholder={t('records.searchPage')} value={search} onChange={(e) => setSearch(e.target.value)} />
          <Select value={subjectId} onChange={(e) => setSubjectId(e.target.value)} aria-label={t('common.subject')}>
            <option value="">{t('common.allSubjects')}</option>
            {subjectOpts.map((s) => <option key={s.id} value={s.id}>{s.code} — {pick(s.nameAr, s.nameEn)}</option>)}
          </Select>
          <Select value={status} onChange={(e) => setStatus(e.target.value)} aria-label={t('common.status')}>
            <option value="">{t('common.allStatuses')}</option>
            <option value="present">{t('status.present')}</option>
            <option value="absent">{t('status.absent')}</option>
            <option value="excused">{t('status.excused')}</option>
          </Select>
          <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} aria-label={t('report.lectureDate')} />
        </div>
        {page.loading ? <TableSkeleton rows={8} cols={6} /> : page.error ? (
          <ErrorState title={t('errors.loadFailed')} body={errText(errorReason(page.error))} action={<Button variant="outline" onClick={page.reload}>{t('common.retry')}</Button>} />
        ) : rows.length === 0 ? (
          <EmptyState icon={<ClipboardList className="h-5 w-5" />} title={t('records.empty')} body={t('records.emptyBody')} />
        ) : (
          <Table>
            <THead><tr>
              <Th>{t('common.student')}</Th>
              <Th>{t('common.subject')}</Th>
              <Th className="hidden xl:table-cell">{t('common.department')} · {t('common.stage')}</Th>
              <Th className="hidden md:table-cell">{t('report.lectureDate')}</Th>
              <Th className="hidden sm:table-cell">{t('report.attendanceTime')}</Th>
              <Th>{t('common.status')}</Th>
            </tr></THead>
            <tbody>
              {rows.map((r) => (
                <Tr key={r.id}>
                  <Td><p className="font-medium">{r.studentName}</p><p className="num text-xs text-ink-subtle">{r.universityId}</p></Td>
                  <Td><p className="text-[13px]">{pick(r.subjectNameAr, r.subjectNameEn)}</p><p className="num text-xs text-ink-subtle">{r.subjectCode} · {sectionName(r.sectionId)}</p></Td>
                  <Td className="hidden text-[13px] text-ink-muted xl:table-cell">{depName(r.departmentId)} · {stageName(r.stageId)}</Td>
                  <Td className="hidden text-[13px] md:table-cell">{fmtLectureDate(r.lectureDate, locale)}</Td>
                  <Td className="hidden sm:table-cell"><p className="num text-[13px]">{fmtTime(r.checkedInAt, locale)}</p><MethodLabel method={r.method} /></Td>
                  <Td><AttendanceBadge status={r.status} /></Td>
                </Tr>
              ))}
            </tbody>
          </Table>
        )}
        {(page.hasNext || page.hasPrev) && <Pager page={page.page} hasPrev={page.hasPrev} hasNext={page.hasNext} onPrev={page.prev} onNext={page.next} label={t('common.pageOf', { n: page.page + 1 })} />}
      </section>
    </>
  );
}
