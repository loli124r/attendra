'use client';

import { useState } from 'react';
import { doc } from 'firebase/firestore';
import { fb } from '@/lib/firebase';
import type { AppSettings } from '@/lib/types';
import { useLiveDoc } from '@/hooks/use-firestore';
import { useAuth } from '@/providers/auth-provider';
import { useI18n } from '@/providers/i18n-provider';
import { fmtLectureDate } from '@/lib/format';
import { PageHeader, Panel, StatStrip } from '@/components/ui/panel';
import { Segmented } from '@/components/ui/segmented';
import { Table, THead, Th, Td, Tr } from '@/components/ui/table';
import { TrendChart, BarList } from '@/components/charts/charts';
import { Skeleton } from '@/components/ui/states';
import { useAttendanceStats } from './use-attendance-stats';

export function AnalyticsView({ scope }: { scope: 'admin' | 'doctor' }) {
  const { t, locale, pick } = useI18n();
  const { user } = useAuth();
  const [days, setDays] = useState<'7' | '30' | '90'>('30');
  const settings = useLiveDoc<AppSettings>(doc(fb().db, 'settings', 'app'), 'settings');
  const threshold = settings.data?.minAttendancePercent ?? 75;
  const stats = useAttendanceStats(scope === 'doctor' ? { doctorUid: user!.uid } : {}, Number(days));
  const weekdays = locale === 'ar' ? ['أحد', 'إثنين', 'ثلاثاء', 'أربعاء', 'خميس', 'جمعة', 'سبت'] : ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const atRisk = stats.students.filter((s) => s.total >= 3 && s.rate < threshold).slice(0, 12);

  return (
    <>
      <PageHeader eyebrow={t('nav.group.attendance')} title={t('analytics.title')} description={t('analytics.description')}
        actions={<Segmented value={days} onChange={setDays} options={[{ value: '7', label: t('analytics.days7') }, { value: '30', label: t('analytics.days30') }, { value: '90', label: t('analytics.days90') }]} />} />
      {stats.loading ? (
        <div className="space-y-4"><Skeleton className="h-28 w-full" /><Skeleton className="h-72 w-full" /></div>
      ) : (
        <div className="space-y-6">
          <StatStrip items={[
            { label: t('analytics.records'), value: stats.total },
            { label: t('stats.present'), value: stats.present, tone: 'success' },
            { label: t('stats.absent'), value: stats.absent, tone: 'danger', hint: stats.excused ? `${t('status.excused')}: ${stats.excused}` : undefined },
            { label: t('stats.rate'), value: `${stats.rate}%`, tone: 'primary' },
          ]} />
          <Panel title={t('analytics.trend')} eyebrow={t('analytics.daily')}>
            <TrendChart emptyLabel={t('analytics.noData')}
              points={stats.byDay.map((d) => ({ label: d.date.slice(5).replace('-', '/'), value: d.rate, sub: `${fmtLectureDate(d.date, locale)} · ${d.present}/${d.total}` }))} />
          </Panel>
          <div className="grid gap-6 lg:grid-cols-[1.3fr_1fr]">
            <Panel title={t('analytics.bySubject')} eyebrow={t('analytics.thresholdN', { n: threshold })}>
              <BarList threshold={threshold} emptyLabel={t('analytics.noData')}
                items={stats.bySubject.slice(0, 10).map((s) => ({ label: pick(s.nameAr, s.nameEn), sub: s.code, value: s.rate, meta: `${s.present}/${s.total}` }))} />
            </Panel>
            <Panel title={t('analytics.byWeekday')}>
              <div className="flex h-48 items-end gap-2" dir="ltr">
                {stats.byWeekday.map((v, i) => (
                  <div key={i} className="flex flex-1 flex-col items-center gap-2">
                    <span className="num text-[11px] text-ink-subtle">{v ? `${Math.round(v)}` : ''}</span>
                    <div className="w-full rounded-t-[3px] bg-primary/80 transition-[height] duration-300" style={{ height: `${Math.max(2, v * 1.3)}px` }} />
                    <span className="text-[11px] text-ink-muted">{weekdays[i]}</span>
                  </div>
                ))}
              </div>
            </Panel>
          </div>
          <Panel title={t('analytics.atRisk')} eyebrow={t('analytics.atRiskHint', { n: threshold })} flush>
            {atRisk.length === 0 ? <p className="px-5 py-10 text-center text-[13px] text-ink-subtle">{t('analytics.noAtRisk')}</p> : (
              <Table>
                <THead><tr><Th>{t('common.student')}</Th><Th className="text-end">{t('stats.present')}</Th><Th className="text-end">{t('analytics.lectures')}</Th><Th className="text-end">{t('stats.rate')}</Th></tr></THead>
                <tbody>
                  {atRisk.map((s) => (
                    <Tr key={s.uid}>
                      <Td><p className="font-medium">{s.name}</p><p className="num text-xs text-ink-subtle">{s.universityId}</p></Td>
                      <Td className="num text-end">{s.present}</Td>
                      <Td className="num text-end">{s.total}</Td>
                      <Td className="num text-end font-semibold text-danger">{s.rate}%</Td>
                    </Tr>
                  ))}
                </tbody>
              </Table>
            )}
          </Panel>
        </div>
      )}
    </>
  );
}
