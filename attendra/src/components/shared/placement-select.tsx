'use client';

import { useLookups } from '@/providers/lookups-provider';
import { useI18n } from '@/providers/i18n-provider';
import { Field, Select } from '@/components/ui/field';
import { cn } from '@/lib/format';

export interface Placement { departmentId: string; stageId: string; sectionId: string }

/** Cascading department → stage → section selects. */
export function PlacementSelect({ value, onChange, withSection = true, required, allowAll, labels = true, className }: {
  value: Placement;
  onChange: (p: Placement) => void;
  withSection?: boolean;
  required?: boolean;
  allowAll?: boolean;
  labels?: boolean;
  className?: string;
}) {
  const { t, pick } = useI18n();
  const { departments, stages, sections } = useLookups();
  const stageOpts = stages.filter((s) => s.departmentId === value.departmentId);
  const sectionOpts = sections.filter((s) => s.stageId === value.stageId);
  const empty = allowAll ? t('common.all') : t('common.select');

  const dep = (
    <Select aria-label={t('common.department')} value={value.departmentId} required={required}
      onChange={(e) => onChange({ departmentId: e.target.value, stageId: '', sectionId: '' })}>
      <option value="">{empty}</option>
      {departments.map((d) => <option key={d.id} value={d.id}>{d.code} — {pick(d.nameAr, d.nameEn)}</option>)}
    </Select>
  );
  const stage = (
    <Select aria-label={t('common.stage')} value={value.stageId} disabled={!value.departmentId} required={required}
      onChange={(e) => onChange({ ...value, stageId: e.target.value, sectionId: '' })}>
      <option value="">{empty}</option>
      {stageOpts.map((s) => <option key={s.id} value={s.id}>{pick(s.nameAr, s.nameEn)}</option>)}
    </Select>
  );
  const section = (
    <Select aria-label={t('common.section')} value={value.sectionId} disabled={!value.stageId} required={required}
      onChange={(e) => onChange({ ...value, sectionId: e.target.value })}>
      <option value="">{empty}</option>
      {sectionOpts.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
    </Select>
  );

  if (!labels) {
    return <div className={cn('contents', className)}>{dep}{stage}{withSection && section}</div>;
  }
  return (
    <div className={cn('grid gap-4', withSection ? 'sm:grid-cols-3' : 'sm:grid-cols-2', className)}>
      <Field label={t('common.department')} required={required}>{() => dep}</Field>
      <Field label={t('common.stage')} required={required}>{() => stage}</Field>
      {withSection && <Field label={t('common.section')} required={required}>{() => section}</Field>}
    </div>
  );
}
