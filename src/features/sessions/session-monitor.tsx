'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { collection, doc, query, where } from 'firebase/firestore';
import { MonitorPlay, Square, TimerReset, Check, X, CircleSlash, ArrowLeft, Download } from 'lucide-react';
import { fb } from '@/lib/firebase';
import { api, errorReason } from '@/lib/api';
import type { AttendanceRecord, AttendanceSession, AttendanceStatus, Enrollment } from '@/lib/types';
import { useLiveDoc, useLiveQuery, useNow } from '@/hooks/use-firestore';
import { useErrorText } from '@/hooks/use-error-text';
import { useAuth } from '@/providers/auth-provider';
import { useI18n } from '@/providers/i18n-provider';
import { useLookups } from '@/providers/lookups-provider';
import { useToast } from '@/providers/toast-provider';
import { fmtLectureDate, fmtTime, mmss, pct, cn } from '@/lib/format';
import { downloadWorkbook } from '@/lib/excel';
import { Button } from '@/components/ui/button';
import { SearchInput } from '@/components/ui/field';
import { Segmented } from '@/components/ui/segmented';
import { useConfirm } from '@/components/ui/dialog';
import { StatStrip } from '@/components/ui/panel';
import { EmptyState, ErrorState, FullPageLoader } from '@/components/ui/states';
import { AttendanceBadge, MethodLabel, SessionBadge } from '@/components/shared/status';

type Row = { uid: string; name: string; universityId: string; status: AttendanceStatus | 'pending'; record?: AttendanceRecord };

export function SessionMonitor({ sessionId, scope }: { sessionId: string; scope: 'doctor' | 'admin' }) {
  const { t, locale, pick } = useI18n();
  const errText = useErrorText();
  const toast = useToast();
  const confirm = useConfirm();
  const { user } = useAuth();
  const { depName, stageName } = useLookups();
  const { db } = fb();
  const now = useNow(1000);
  const [tab, setTab] = useState<'all' | 'present' | 'absent'>('all');
  const [search, setSearch] = useState('');
  const [busy, setBusy] = useState<string | null>(null);

  const session = useLiveDoc<AttendanceSession>(doc(db, 'attendance_sessions', sessionId), `session:${sessionId}`);
  const s = session.data;
  const enrollQ = s ? query(collection(db, 'enrollments'),
    ...(scope === 'doctor' ? [where('doctorIds', 'array-contains', user!.uid)] : []),
    where('subjectId', '==', s.subjectId), where('sectionId', '==', s.sectionId)) : null;
  const enrollments = useLiveQuery<Enrollment>(enrollQ, `enr:${s?.subjectId}:${s?.sectionId}`);
  const recordsQ = query(collection(db, 'attendance_records'), where('sessionId', '==', sessionId), ...(scope === 'doctor' ? [where('doctorUid', '==', user!.uid)] : []));
  const records = useLiveQuery<AttendanceRecord>(recordsQ, `rec:${sessionId}`);

  const rows = useMemo<Row[]>(() => {
    const byUid = new Map(records.data.map((r) => [r.studentUid, r]));
    const list: Row[] = enrollments.data.map((e) => {
      const r = byUid.get(e.studentUid);
      return { uid: e.studentUid, name: e.studentName, universityId: e.universityId, status: r ? r.status : s?.status === 'closed' ? 'absent' : 'pending', record: r };
    });
    // Students with a record but no longer enrolled (moved section) still appear.
    records.data.forEach((r) => { if (!list.some((x) => x.uid === r.studentUid)) list.push({ uid: r.studentUid, name: r.studentName, universityId: r.universityId, status: r.status, record: r }); });
    return list.sort((a, b) => {
      const at = a.record?.checkedInAt?.toMillis() ?? 0;
      const bt = b.record?.checkedInAt?.toMillis() ?? 0;
      if (a.status === 'present' && b.status === 'present') return bt - at;
      if (a.status === 'present') return -1;
      if (b.status === 'present') return 1;
      return a.name.localeCompare(b.name, locale);
    });
  }, [enrollments.data, records.data, s?.status, locale]);

  const present = rows.filter((r) => r.status === 'present').length;
  const total = Math.max(rows.length, s?.enrolledCount || 0);
  const absent = total - present;
  const visible = rows.filter((r) => {
    if (tab === 'present' && r.status !== 'present') return false;
    if (tab === 'absent' && r.status === 'present') return false;
    const q = search.trim().toLowerCase();
    return !q || r.name.toLowerCase().includes(q) || r.universityId.toLowerCase().includes(q);
  });

  // Free plan has no scheduler: close the session as soon as its countdown ends.
  const autoClosed = useRef(false);
  const expiredNow = !!s && s.status === 'active' && s.expiresAt.toMillis() <= now;
  useEffect(() => {
    if (!expiredNow || autoClosed.current) return;
    autoClosed.current = true;
    api.closeSession({ sessionId }).catch(() => { autoClosed.current = false; });
  }, [expiredNow, sessionId]);

  if (session.loading) return <FullPageLoader />;
  if (!s) return <ErrorState title={t('session.notFound')} />;

  const active = s.status === 'active';
  const remaining = s.expiresAt.toMillis() - now;
  const back = scope === 'doctor' ? '/doctor/sessions' : '/admin/sessions';

  async function close() {
    if (!(await confirm({ title: t('session.close'), body: t('session.closeConfirm'), danger: true, confirmLabel: t('session.close') }))) return;
    setBusy('close');
    try {
      const r = await api.closeSession({ sessionId });
      toast('success', t('session.closedToast'), t('session.closedSummary', { present: r.present, absent: r.absent }));
    } catch (err) {
      toast('error', errText(errorReason(err)));
    } finally {
      setBusy(null);
    }
  }
  async function extend() {
    setBusy('extend');
    try {
      await api.extendSession({ sessionId, minutes: 5 });
      toast('success', t('session.extended'));
    } catch (err) {
      toast('error', errText(errorReason(err)));
    } finally {
      setBusy(null);
    }
  }
  async function setStatus(uid: string, status: AttendanceStatus) {
    setBusy(uid);
    try {
      await api.setAttendanceStatus({ sessionId, studentUid: uid, status });
    } catch (err) {
      toast('error', errText(errorReason(err)));
    } finally {
      setBusy(null);
    }
  }
  async function exportXlsx() {
    await downloadWorkbook(`attendance-${s!.subjectCode}-${s!.sectionName}-${s!.lectureDate}`, [{
      name: s!.subjectCode,
      title: `${pick(s!.subjectNameAr, s!.subjectNameEn)} — ${t('common.section')} ${s!.sectionName}`,
      rtl: locale === 'ar',
      meta: [
        [t('common.doctor'), s!.doctorName],
        [t('report.lectureDate'), fmtLectureDate(s!.lectureDate, locale, 'long')],
        [t('report.summary'), `${t('status.present')}: ${present} · ${t('status.absent')}: ${absent} · ${pct(present, total)}%`],
      ],
      columns: [
        { header: t('common.fullName'), key: 'name', width: 30 },
        { header: t('common.universityId'), key: 'id', width: 16 },
        { header: t('common.department'), key: 'dep', width: 22 },
        { header: t('common.stage'), key: 'stage', width: 16 },
        { header: t('common.subject'), key: 'subject', width: 26 },
        { header: t('report.lectureDate'), key: 'date', width: 14 },
        { header: t('report.attendanceTime'), key: 'time', width: 14 },
        { header: t('common.status'), key: 'status', width: 12 },
      ],
      statusKey: 'status',
      statusColors: { present: 'FF128C56', absent: 'FFD6384B', excused: 'FFC48408', pending: 'FF7A8496' },
      rows: rows.map((r) => ({
        name: r.name, id: r.universityId, dep: depName(s!.departmentId), stage: stageName(s!.stageId),
        subject: pick(s!.subjectNameAr, s!.subjectNameEn), date: s!.lectureDate,
        time: r.record?.checkedInAt ? fmtTime(r.record.checkedInAt, locale) : '—',
        status: t(r.status === 'pending' ? 'status.pending' : `status.${r.status}`), __status: r.status,
      })),
    }]);
  }

  return (
    <div className="space-y-6">
      <div>
        <Link href={back} className="mb-4 inline-flex items-center gap-1.5 text-[13px] text-ink-muted transition-colors duration-200 hover:text-ink">
          <ArrowLeft className="flip-rtl h-4 w-4" /> {t('nav.sessions')}
        </Link>
        <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <div className="mb-2 flex flex-wrap items-center gap-2">
              <SessionBadge status={s.status} />
              <span className="num text-xs text-ink-subtle">{s.subjectCode}</span>
            </div>
            <h1 className="text-[24px] font-semibold tracking-[-0.01em] sm:text-[28px]">{pick(s.subjectNameAr, s.subjectNameEn)}</h1>
            <p className="mt-1.5 text-sm text-ink-muted">
              {depName(s.departmentId)} · {stageName(s.stageId)} · {t('common.section')} {s.sectionName} · {fmtLectureDate(s.lectureDate, locale)}
              {scope === 'admin' && <> · {s.doctorName}</>}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {active && (
              <div className="me-2 flex items-center gap-2 rounded-md border border-line bg-surface px-3 py-1.5">
                <span className="text-xs text-ink-muted">{t('session.remaining')}</span>
                <span className={cn('num text-[15px] font-semibold', remaining < 60_000 ? 'text-danger' : 'text-ink')}>{mmss(remaining)}</span>
              </div>
            )}
            <Button variant="outline" icon={<Download className="h-4 w-4" />} onClick={exportXlsx}>{t('report.export')}</Button>
            {active && scope === 'doctor' && (
              <>
                <Button variant="outline" icon={<TimerReset className="h-4 w-4" />} loading={busy === 'extend'} onClick={extend}>{t('session.extend5')}</Button>
                <Link href={`/present/${sessionId}`} target="_blank" className="inline-flex h-9 items-center gap-2 rounded-md bg-navy px-3.5 text-sm font-medium text-white transition-colors duration-200 hover:bg-navy-3 dark:bg-primary dark:hover:bg-primary/90">
                  <MonitorPlay className="h-4 w-4" /> {t('session.present')}
                </Link>
              </>
            )}
            {active && <Button variant="danger" icon={<Square className="h-3.5 w-3.5" />} loading={busy === 'close'} onClick={close}>{t('session.close')}</Button>}
          </div>
        </div>
      </div>

      <StatStrip items={[
        { label: t('stats.enrolled'), value: total },
        { label: t('stats.present'), value: present, tone: 'success' },
        { label: active ? t('stats.notYet') : t('stats.absent'), value: absent, tone: active ? 'default' : 'danger' },
        { label: t('stats.rate'), value: `${pct(present, total)}%`, tone: 'primary', hint: active ? <span className="inline-flex items-center gap-1.5"><span className="h-1.5 w-1.5 animate-pulse-dot rounded-full bg-primary" />{t('session.liveUpdating')}</span> : undefined },
      ]} />

      <section className="panel overflow-hidden">
        <div className="flex flex-col gap-2 border-b border-line p-3 sm:flex-row sm:items-center sm:justify-between">
          <Segmented value={tab} onChange={setTab} options={[
            { value: 'all', label: <>{t('common.all')} <span className="num ms-1 text-ink-subtle">{rows.length}</span></> },
            { value: 'present', label: <>{t('status.present')} <span className="num ms-1 text-ink-subtle">{present}</span></> },
            { value: 'absent', label: <>{active ? t('stats.notYet') : t('status.absent')} <span className="num ms-1 text-ink-subtle">{rows.length - present}</span></> },
          ]} />
          <SearchInput className="sm:w-72" placeholder={t('students.searchPlaceholder')} value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
        {enrollments.loading ? <FullPageLoader /> : visible.length === 0 ? (
          <EmptyState title={rows.length ? t('common.noMatches') : t('session.noEnrolled')} body={rows.length ? undefined : t('session.noEnrolledBody')} />
        ) : (
          <ul className="divide-y divide-line">
            {visible.map((r, i) => (
              <li key={r.uid} className={cn('flex items-center gap-4 px-4 py-3 transition-colors duration-300 sm:px-5', r.status === 'present' && i === 0 && tab !== 'absent' && active && 'animate-slide-in')}>
                <span className="num hidden w-8 text-xs text-ink-subtle sm:block">{String(i + 1).padStart(2, '0')}</span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{r.name}</p>
                  <p className="num text-xs text-ink-subtle">{r.universityId}</p>
                </div>
                <div className="hidden text-end sm:block">
                  {r.record?.checkedInAt ? <p className="num text-[13px] text-ink">{fmtTime(r.record.checkedInAt, locale)}</p> : <p className="text-[13px] text-ink-subtle">—</p>}
                  {r.record && <MethodLabel method={r.record.method} />}
                </div>
                <div className="w-24 text-end">
                  {r.status === 'pending' ? <span className="text-xs text-ink-subtle">{t('status.pending')}</span> : <AttendanceBadge status={r.status} />}
                </div>
                {scope === 'doctor' && (
                  <div className="flex gap-0.5">
                    {([['present', Check, 'text-success'], ['absent', X, 'text-danger'], ['excused', CircleSlash, 'text-warning']] as const).map(([st, Icon, color]) => (
                      <button key={st} disabled={busy === r.uid || r.status === st} onClick={() => setStatus(r.uid, st)}
                        title={t(`session.mark.${st}`)} aria-label={t(`session.mark.${st}`)}
                        className={cn('rounded-md p-1.5 transition-colors duration-200 disabled:opacity-30', r.status === st ? color : 'text-ink-subtle hover:bg-surface-2 hover:text-ink')}>
                        <Icon className="h-4 w-4" />
                      </button>
                    ))}
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
