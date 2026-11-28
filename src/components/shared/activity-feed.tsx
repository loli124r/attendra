'use client';

import { useI18n } from '@/providers/i18n-provider';
import type { AttendanceRecord } from '@/lib/types';
import { fmtTime, initials } from '@/lib/format';
import { MethodLabel } from './status';

export function ActivityFeed({ items, empty }: { items: AttendanceRecord[]; empty: string }) {
  const { locale, pick } = useI18n();
  if (!items.length) return <p className="py-10 text-center text-[13px] text-ink-subtle">{empty}</p>;
  return (
    <ul className="divide-y divide-line">
      {items.map((r) => (
        <li key={r.id} className="flex animate-fade-in items-center gap-3 py-3">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-success/10 text-[11px] font-semibold text-success">{initials(r.studentName)}</span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-[13.5px] font-medium">{r.studentName}</p>
            <p className="truncate text-xs text-ink-subtle">{r.subjectCode} · {pick(r.subjectNameAr, r.subjectNameEn)}</p>
          </div>
          <div className="text-end">
            <p className="num text-[13px]">{fmtTime(r.checkedInAt, locale)}</p>
            <MethodLabel method={r.method} />
          </div>
        </li>
      ))}
    </ul>
  );
}
