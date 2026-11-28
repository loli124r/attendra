'use client';

import Link from 'next/link';
import { collection, limit, query, where } from 'firebase/firestore';
import { ArrowRight } from 'lucide-react';
import { fb } from '@/lib/firebase';
import type { AttendanceSession } from '@/lib/types';
import { useLiveQuery } from '@/hooks/use-firestore';
import { useAuth } from '@/providers/auth-provider';
import { useI18n } from '@/providers/i18n-provider';
import { PageHeader, Panel } from '@/components/ui/panel';
import { StartSessionForm } from '@/features/sessions/start-session';
import { SessionsTable } from '@/features/sessions/sessions-table';

export function DoctorSessionsPage() {
  const { t, pick } = useI18n();
  const { user } = useAuth();
  const active = useLiveQuery<AttendanceSession>(query(collection(fb().db, 'attendance_sessions'), where('doctorUid', '==', user!.uid), where('status', '==', 'active'), limit(1)), `doc:active2:${user!.uid}`);
  const s = active.data[0];
  return (
    <>
      <PageHeader eyebrow={t('nav.group.attendance')} title={t('session.title')} description={t('session.description')} />
      <div className="space-y-6">
        {s && (
          <Link href={`/doctor/sessions/${s.id}`} className="flex items-center gap-4 rounded-lg border border-primary/30 bg-primary/[0.06] px-5 py-4 transition-colors duration-200 hover:bg-primary/10">
            <span className="h-2.5 w-2.5 animate-pulse-dot rounded-full bg-primary" />
            <div className="min-w-0 flex-1">
              <p className="text-[13px] font-semibold text-primary">{t('dash.activeSession')}</p>
              <p className="truncate text-sm">{pick(s.subjectNameAr, s.subjectNameEn)} · {s.sectionName} · <span className="num">{s.presentCount}/{s.enrolledCount}</span></p>
            </div>
            <ArrowRight className="flip-rtl h-4 w-4 text-primary" />
          </Link>
        )}
        <Panel title={t('session.new')} eyebrow={t('session.newHint')}>
          <StartSessionForm disabled={!!s} />
        </Panel>
        <SessionsTable scope="doctor" />
      </div>
    </>
  );
}
