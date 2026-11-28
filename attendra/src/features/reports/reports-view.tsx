'use client';

import { useMemo, useState } from 'react';
import { collection, getDocs, limit, query, where, type QueryConstraint } from 'firebase/firestore';
import { CalendarDays, CalendarRange, BookOpen, UserRound, Users, FileSpreadsheet, Download, Eye } from 'lucide-react';
import { fb } from '@/lib/firebase';
import { getAllDocs } from '@/lib/fetch-all';
import { errorReason } from '@/lib/api';
import type { AttendanceRecord } from '@/lib/types';
import { downloadWorkbook, type SheetSpec } from '@/lib/excel';
import { addDaysYmd, fmtLectureDate, fmtTime, monthRange, pct, todayYmd, cn } from '@/lib/format';
import { useAuth } from '@/providers/auth-provider';
import { useI18n } from '@/providers/i18n-provider';
import { useLookups } from '@/providers/lookups-provider';
import { useToast } from '@/providers/toast-provider';
import { useErrorText } from '@/hooks/use-error-text';
import { PageHeader, Panel, StatStrip } from '@/components/ui/panel';
import { Button } from '@/components/ui/button';
import { Field, Input, Select } from '@/components/ui/field';
import { Table, THead, Th, Td, Tr } from '@/components/ui/table';
import { EmptyState } from '@/components/ui/states';
import { AttendanceBadge } from '@/components/shared/status';

type Kind = 'daily' | 'monthly' | 'subject' | 'student' | 'class';
const STATUS_COLORS = { present: 'FF128C56', absent: 'FFD6384B', excused: 'FFC48408' };

export function ReportsView({ scope }: { scope: 'admin' | 'doctor' }) {
  const { t, locale, pick } = useI18n();
  const { user } = useAuth();
  const toast = useToast();
  const errText = useErrorText();
  const { subjects, sections, depName, stageName, sectionName, subjectName } = useLookups();
  const today = todayYmd();
  const [kind, setKind] = useState<Kind>('daily');
  const [date, setDate] = useState(today);
  const [month, setMonth] = useState(today.slice(0, 7));
  const [from, setFrom] = useState(addDaysYmd(today, -30));
  const [to, setTo] = useState(today);
  const [subjectId, setSubjectId] = useState('');
  const [sectionId, setSectionId] = useState('');
  const [universityId, setUniversityId] = useState('');
  const [busy, setBusy] = useState(false);
  const [rows, setRows] = useState<AttendanceRecord[] | null>(null);
  const [label, setLabel] = useState('');

  const subjectOpts = scope === 'doctor' ? subjects.filter((s) => s.doctorIds.includes(user!.uid)) : subjects;
  const subject = subjects.find((s) => s.id === subjectId);
  const sectionOpts = sections.filter((s) => subject?.sectionIds.includes(s.id));

  const kinds: Array<{ k: Kind; icon: typeof CalendarDays }> = [
    { k: 'daily', icon: CalendarDays }, { k: 'monthly', icon: CalendarRange }, { k: 'subject', icon: BookOpen },
    { k: 'student', icon: UserRound }, { k: 'class', icon: Users },
  ];

  async function resolveStudentUid(): Promise<string | null> {
    const { db } = fb();
    const id = universityId.trim();
    if (!id) return null;
    if (scope === 'admin') {
      const s = await getDocs(query(collection(db, 'students'), where('universityId', '==', id), limit(1)));
      return s.empty ? null : s.docs[0].id;
    }
    const e = await getDocs(query(collection(db, 'enrollments'), where('doctorIds', 'array-contains', user!.uid), where('universityId', '==', id), limit(1)));
    return e.empty ? null : (e.docs[0].get('studentUid') as string);
  }

  async function generate() {
    const { db } = fb();
    const parts: QueryConstraint[] = [];
    if (scope === 'doctor') parts.push(where('doctorUid', '==', user!.uid));
    let lbl = '';
    if (kind === 'daily') {
      parts.push(where('lectureDate', '==', date));
      if (subjectId) parts.push(where('subjectId', '==', subjectId));
      lbl = fmtLectureDate(date, locale, 'long');
    } else {
      const [a, b] = kind === 'monthly' ? monthRange(month) : [from, to];
      if (a > b) return toast('error', t('report.badRange'));
      if (kind === 'subject' || kind === 'class') {
        if (!subjectId) return toast('error', t('report.pickSubject'));
        parts.push(where('subjectId', '==', subjectId));
      }
      if (kind === 'class') {
        if (!sectionId) return toast('error', t('report.pickSection'));
        parts.push(where('sectionId', '==', sectionId));
      }
      if (kind === 'monthly' && subjectId) parts.push(where('subjectId', '==', subjectId));
      if (kind === 'student') {
        setBusy(true);
        const uid = await resolveStudentUid().catch(() => null);
        setBusy(false);
        if (!uid) return toast('error', t('report.studentNotFound'));
        parts.push(where('studentUid', '==', uid));
      }
      parts.push(where('lectureDate', '>=', a), where('lectureDate', '<=', b));
      lbl = `${fmtLectureDate(a, locale)} — ${fmtLectureDate(b, locale)}`;
    }
    setBusy(true);
    try {
      const list = (await getAllDocs<AttendanceRecord>(query(collection(db, 'attendance_records'), ...parts)))
        .sort((x, y) => x.lectureDate.localeCompare(y.lectureDate) || x.subjectCode.localeCompare(y.subjectCode) || x.studentName.localeCompare(y.studentName, locale));
      setRows(list);
      setLabel(lbl);
    } catch (err) {
      toast('error', errText(errorReason(err)));
    } finally {
      setBusy(false);
    }
  }

  const summary = useMemo(() => {
    if (!rows) return null;
    const present = rows.filter((r) => r.status === 'present').length;
    const excused = rows.filter((r) => r.status === 'excused').length;
    return { total: rows.length, present, excused, absent: rows.length - present - excused, rate: pct(present, rows.length), students: new Set(rows.map((r) => r.studentUid)).size };
  }, [rows]);

  async function download() {
    if (!rows || !summary) return;
    const title = `${t(`report.kind.${kind}`)} — ${label}`;
    const meta: Array<[string, string]> = [
      [t('report.period'), label],
      ...(subject ? [[t('common.subject'), `${subject.code} — ${pick(subject.nameAr, subject.nameEn)}`] as [string, string]] : []),
      ...(kind === 'class' && sectionId ? [[t('common.section'), sectionName(sectionId)] as [string, string]] : []),
      ...(kind === 'student' ? [[t('common.universityId'), universityId.trim()] as [string, string]] : []),
      [t('report.summary'), `${t('status.present')}: ${summary.present} · ${t('status.absent')}: ${summary.absent} · ${t('status.excused')}: ${summary.excused} · ${summary.rate}%`],
      [t('report.generated'), new Date().toLocaleString(locale === 'ar' ? 'ar-IQ-u-nu-latn' : 'en-GB')],
    ];
    const detail: SheetSpec = {
      name: t('report.sheetDetail'),
      title, meta, rtl: locale === 'ar',
      statusKey: 'status', statusColors: STATUS_COLORS,
      columns: [
        { header: t('common.fullName'), key: 'name', width: 30 },
        { header: t('common.universityId'), key: 'uid', width: 16 },
        { header: t('common.department'), key: 'dep', width: 24 },
        { header: t('common.stage'), key: 'stage', width: 16 },
        { header: t('common.section'), key: 'section', width: 10 },
        { header: t('common.subject'), key: 'subject', width: 28 },
        { header: t('report.lectureDate'), key: 'date', width: 14 },
        { header: t('report.attendanceTime'), key: 'time', width: 14 },
        { header: t('common.status'), key: 'status', width: 12 },
      ],
      rows: rows.map((r) => ({
        name: r.studentName, uid: r.universityId, dep: depName(r.departmentId), stage: stageName(r.stageId), section: sectionName(r.sectionId),
        subject: `${r.subjectCode} — ${pick(r.subjectNameAr, r.subjectNameEn)}`, date: r.lectureDate,
        time: r.checkedInAt ? fmtTime(r.checkedInAt, locale) : '—', status: t(`status.${r.status}`), __status: r.status,
      })),
    };
    const sheets: SheetSpec[] = [detail];

    // Per-student summary (all multi-day reports) and an attendance matrix for class reports.
    if (kind !== 'daily') {
      const byStudent = new Map<string, { name: string; id: string; p: number; a: number; e: number; cells: Map<string, string> }>();
      const sessionsOrder = Array.from(new Map(rows.map((r) => [r.sessionId, r.lectureDate])).entries()).sort((a, b) => a[1].localeCompare(b[1]));
      rows.forEach((r) => {
        const s = byStudent.get(r.studentUid) ?? { name: r.studentName, id: r.universityId, p: 0, a: 0, e: 0, cells: new Map() };
        if (r.status === 'present') s.p++; else if (r.status === 'excused') s.e++; else s.a++;
        s.cells.set(r.sessionId, r.status === 'present' ? '✓' : r.status === 'excused' ? 'E' : '✗');
        byStudent.set(r.studentUid, s);
      });
      const studs = Array.from(byStudent.values()).sort((a, b) => a.name.localeCompare(b.name, locale));
      const matrix = kind === 'class' || kind === 'subject';
      sheets.push({
        name: t('report.sheetSummary'),
        title: `${t('report.sheetSummary')} — ${label}`, meta: meta.slice(0, -1), rtl: locale === 'ar',
        columns: [
          { header: t('common.fullName'), key: 'name', width: 30 },
          { header: t('common.universityId'), key: 'id', width: 16 },
          ...(matrix ? sessionsOrder.map(([sid, d], i) => ({ header: `${d.slice(5)} (${i + 1})`, key: sid, width: 9 })) : []),
          { header: t('status.present'), key: 'p', width: 10 },
          { header: t('status.absent'), key: 'a', width: 10 },
          { header: t('status.excused'), key: 'e', width: 10 },
          { header: t('stats.rate'), key: 'rate', width: 10 },
        ],
        rows: studs.map((s) => ({
          name: s.name, id: s.id, p: s.p, a: s.a, e: s.e, rate: `${pct(s.p, s.p + s.a + s.e)}%`,
          ...(matrix ? Object.fromEntries(sessionsOrder.map(([sid]) => [sid, s.cells.get(sid) ?? '—'])) : {}),
        })),
      });
    }
    const fname = `attendra-${kind}-${(kind === 'daily' ? date : kind === 'monthly' ? month : `${from}_${to}`)}${subject ? '-' + subject.code : ''}`;
    await downloadWorkbook(fname, sheets);
    toast('success', t('report.downloaded'));
  }

  return (
    <>
      <PageHeader eyebrow={t('nav.group.attendance')} title={t('report.title')} description={t('report.description')} />
      <div className="grid gap-6 xl:grid-cols-[380px_1fr]">
        <Panel title={t('report.configure')}>
          <div className="space-y-5">
            <div role="radiogroup" aria-label={t('report.type')} className="grid grid-cols-1 gap-1.5">
              {kinds.map(({ k, icon: Icon }) => (
                <button key={k} role="radio" aria-checked={kind === k} onClick={() => { setKind(k); setRows(null); }}
                  className={cn('flex items-center gap-3 rounded-md border px-3 py-2.5 text-start transition-colors duration-200',
                    kind === k ? 'border-primary bg-primary/[0.06]' : 'border-line hover:border-line-strong')}>
                  <Icon className={cn('h-[18px] w-[18px]', kind === k ? 'text-primary' : 'text-ink-subtle')} strokeWidth={1.8} />
                  <span className="min-w-0">
                    <span className="block text-[13.5px] font-medium">{t(`report.kind.${k}`)}</span>
                    <span className="block text-xs text-ink-subtle">{t(`report.kindHint.${k}`)}</span>
                  </span>
                </button>
              ))}
            </div>
            <div className="space-y-4 border-t border-line pt-5">
              {kind === 'daily' && <Field label={t('report.lectureDate')}>{(id) => <Input id={id} type="date" value={date} onChange={(e) => setDate(e.target.value)} />}</Field>}
              {kind === 'monthly' && <Field label={t('report.month')}>{(id) => <Input id={id} type="month" value={month} onChange={(e) => setMonth(e.target.value)} />}</Field>}
              {kind === 'student' && <Field label={t('common.universityId')}>{(id) => <Input id={id} dir="ltr" value={universityId} onChange={(e) => setUniversityId(e.target.value)} />}</Field>}
              {kind !== 'student' && (
                <Field label={t('common.subject')} hint={kind === 'daily' || kind === 'monthly' ? t('common.optional') : undefined}>
                  {(id) => (
                    <Select id={id} value={subjectId} onChange={(e) => { setSubjectId(e.target.value); setSectionId(''); }}>
                      <option value="">{kind === 'daily' || kind === 'monthly' ? t('common.allSubjects') : t('common.select')}</option>
                      {subjectOpts.map((s) => <option key={s.id} value={s.id}>{s.code} — {pick(s.nameAr, s.nameEn)}</option>)}
                    </Select>
                  )}
                </Field>
              )}
              {kind === 'class' && (
                <Field label={t('common.section')}>
                  {(id) => (
                    <Select id={id} value={sectionId} disabled={!subjectId} onChange={(e) => setSectionId(e.target.value)}>
                      <option value="">{t('common.select')}</option>
                      {sectionOpts.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                    </Select>
                  )}
                </Field>
              )}
              {(kind === 'subject' || kind === 'student' || kind === 'class') && (
                <div className="grid grid-cols-2 gap-3">
                  <Field label={t('report.from')}>{(id) => <Input id={id} type="date" value={from} onChange={(e) => setFrom(e.target.value)} />}</Field>
                  <Field label={t('report.to')}>{(id) => <Input id={id} type="date" value={to} onChange={(e) => setTo(e.target.value)} />}</Field>
                </div>
              )}
              <Button className="w-full" loading={busy} icon={<Eye className="h-4 w-4" />} onClick={generate}>{t('report.preview')}</Button>
            </div>
          </div>
        </Panel>

        <div className="space-y-6">
          {!rows ? (
            <div className="panel"><EmptyState icon={<FileSpreadsheet className="h-5 w-5" />} title={t('report.emptyTitle')} body={t('report.emptyBody')} /></div>
          ) : (
            <>
              <StatStrip items={[
                { label: t('analytics.records'), value: summary!.total, hint: t('report.studentsN', { n: summary!.students }) },
                { label: t('stats.present'), value: summary!.present, tone: 'success' },
                { label: t('stats.absent'), value: summary!.absent, tone: 'danger', hint: summary!.excused ? `${t('status.excused')}: ${summary!.excused}` : undefined },
                { label: t('stats.rate'), value: `${summary!.rate}%`, tone: 'primary' },
              ]} />
              <Panel flush title={`${t(`report.kind.${kind}`)} · ${label}`} eyebrow={kind !== 'student' && subjectId ? subjectName(subjectId) : undefined}
                actions={<Button disabled={!rows.length} icon={<Download className="h-4 w-4" />} onClick={download}>{t('report.downloadXlsx')}</Button>}>
                {rows.length === 0 ? <EmptyState title={t('report.noRows')} body={t('report.noRowsBody')} /> : (
                  <>
                    <Table>
                      <THead><tr>
                        <Th>{t('common.student')}</Th><Th className="hidden md:table-cell">{t('common.subject')}</Th>
                        <Th>{t('report.lectureDate')}</Th><Th className="hidden sm:table-cell">{t('report.attendanceTime')}</Th><Th>{t('common.status')}</Th>
                      </tr></THead>
                      <tbody>
                        {rows.slice(0, 15).map((r) => (
                          <Tr key={r.id}>
                            <Td><p className="font-medium">{r.studentName}</p><p className="num text-xs text-ink-subtle">{r.universityId}</p></Td>
                            <Td className="hidden text-[13px] md:table-cell">{r.subjectCode} · {sectionName(r.sectionId)}</Td>
                            <Td className="num text-[13px]">{r.lectureDate}</Td>
                            <Td className="num hidden text-[13px] sm:table-cell">{fmtTime(r.checkedInAt, locale)}</Td>
                            <Td><AttendanceBadge status={r.status} /></Td>
                          </Tr>
                        ))}
                      </tbody>
                    </Table>
                    {rows.length > 15 && <p className="border-t border-line px-5 py-3 text-[13px] text-ink-subtle">{t('report.moreRows', { n: rows.length - 15 })}</p>}
                  </>
                )}
              </Panel>
              <p className="text-xs text-ink-subtle">{t('report.activeNote')}</p>
            </>
          )}
        </div>
      </div>
    </>
  );
}
