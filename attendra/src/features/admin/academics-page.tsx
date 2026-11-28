'use client';

import { useState } from 'react';
import { addDoc, collection, deleteDoc, doc, getDocs, limit, query, serverTimestamp, updateDoc, where } from 'firebase/firestore';
import { Plus, Pencil, Trash2, ChevronRight, Building2 } from 'lucide-react';
import { fb } from '@/lib/firebase';
import { useI18n } from '@/providers/i18n-provider';
import { useLookups } from '@/providers/lookups-provider';
import { useToast } from '@/providers/toast-provider';
import { PageHeader } from '@/components/ui/panel';
import { Button } from '@/components/ui/button';
import { Input, Field } from '@/components/ui/field';
import { Dialog, useConfirm } from '@/components/ui/dialog';
import { EmptyState } from '@/components/ui/states';
import { cn } from '@/lib/format';

type Kind = 'departments' | 'stages' | 'sections';
interface FormState { kind: Kind; id?: string; code: string; nameAr: string; nameEn: string; level: string; name: string }

function Column({ title, count, onAdd, disabled, children, emptyText }: { title: string; count: number; onAdd: () => void; disabled?: boolean; children: React.ReactNode; emptyText: string }) {
const { t } = useI18n();
return (
  <section className="panel flex min-h-[420px] flex-col overflow-hidden">
    <header className="flex items-center justify-between border-b border-line px-4 py-3">
      <div className="flex items-baseline gap-2">
        <h2 className="text-[14px] font-semibold">{title}</h2>
        <span className="num text-xs text-ink-subtle">{count}</span>
      </div>
      <Button size="sm" variant="ghost" icon={<Plus className="h-4 w-4" />} onClick={onAdd} disabled={disabled}>{t('common.add')}</Button>
    </header>
    <div className="flex-1 overflow-y-auto p-1.5">
      {disabled ? <p className="px-4 py-10 text-center text-[13px] text-ink-subtle">{emptyText}</p> : count === 0 ? <p className="px-4 py-10 text-center text-[13px] text-ink-subtle">{t('common.nothingYet')}</p> : children}
    </div>
  </section>
);
}

function Item({ active, onClick, primary, secondary, onEdit, onDelete, chevron }: { active?: boolean; onClick?: () => void; primary: string; secondary?: string; onEdit: () => void; onDelete: () => void; chevron?: boolean }) {
const { t } = useI18n();
return (
  <div onClick={onClick} className={cn('group flex cursor-pointer items-center gap-2 rounded-md px-3 py-2.5 transition-colors duration-200', active ? 'bg-primary/10' : 'hover:bg-surface-2')}>
    <div className="min-w-0 flex-1">
      <p className={cn('truncate text-[13.5px] font-medium', active ? 'text-primary' : 'text-ink')}>{primary}</p>
      {secondary && <p className="truncate text-xs text-ink-subtle">{secondary}</p>}
    </div>
    <div className="flex opacity-100 transition-opacity duration-200 sm:opacity-0 sm:group-hover:opacity-100">
      <button onClick={(e) => { e.stopPropagation(); onEdit(); }} className="rounded p-1.5 text-ink-subtle hover:bg-surface hover:text-ink" aria-label={t('common.edit')}><Pencil className="h-3.5 w-3.5" /></button>
      <button onClick={(e) => { e.stopPropagation(); onDelete(); }} className="rounded p-1.5 text-ink-subtle hover:bg-surface hover:text-danger" aria-label={t('common.delete')}><Trash2 className="h-3.5 w-3.5" /></button>
    </div>
    {chevron && <ChevronRight className={cn('flip-rtl h-4 w-4 shrink-0', active ? 'text-primary' : 'text-ink-subtle')} />}
  </div>
);
}

export function AcademicsPage() {
  const { t, pick } = useI18n();
  const toast = useToast();
  const confirm = useConfirm();
  const { departments, stages, sections, subjects } = useLookups();
  const [depId, setDepId] = useState('');
  const [stageId, setStageId] = useState('');
  const [form, setForm] = useState<FormState | null>(null);
  const [busy, setBusy] = useState(false);

  const depStages = stages.filter((s) => s.departmentId === depId);
  const stageSections = sections.filter((s) => s.stageId === stageId);

  function open(kind: Kind, item?: { id: string } & Record<string, unknown>) {
    setForm({
      kind, id: item?.id,
      code: String(item?.code ?? ''), nameAr: String(item?.nameAr ?? ''), nameEn: String(item?.nameEn ?? ''),
      level: String(item?.level ?? (kind === 'stages' ? depStages.length + 1 : '')), name: String(item?.name ?? ''),
    });
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!form) return;
    const { db } = fb();
    let data: Record<string, unknown>;
    if (form.kind === 'departments') {
      if (!form.code.trim() || !form.nameAr.trim() || !form.nameEn.trim()) return toast('error', t('form.missingFields'));
      const code = form.code.trim().toUpperCase();
      if (departments.some((d) => d.code === code && d.id !== form.id)) return toast('error', t('errors.code_taken'));
      data = { code, nameAr: form.nameAr.trim(), nameEn: form.nameEn.trim() };
    } else if (form.kind === 'stages') {
      const level = Number(form.level);
      if (!Number.isInteger(level) || level < 1 || level > 8 || !form.nameAr.trim() || !form.nameEn.trim()) return toast('error', t('form.missingFields'));
      if (depStages.some((s) => s.level === level && s.id !== form.id)) return toast('error', t('errors.level_taken'));
      data = { departmentId: depId, level, nameAr: form.nameAr.trim(), nameEn: form.nameEn.trim() };
    } else {
      const name = form.name.trim();
      if (!name) return toast('error', t('form.missingFields'));
      if (stageSections.some((s) => s.name.toLowerCase() === name.toLowerCase() && s.id !== form.id)) return toast('error', t('errors.section_taken'));
      data = { departmentId: depId, stageId, name };
    }
    setBusy(true);
    try {
      if (form.id) await updateDoc(doc(db, form.kind, form.id), { ...data, updatedAt: serverTimestamp() });
      else await addDoc(collection(db, form.kind), { ...data, createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
      toast('success', t('common.saved'));
      setForm(null);
    } catch {
      toast('error', t('errors.unknown_error'));
    } finally {
      setBusy(false);
    }
  }

  async function remove(kind: Kind, id: string, label: string) {
    const { db } = fb();
    // Refuse to orphan children or students.
    const childChecks: Record<Kind, Array<[string, string]>> = {
      departments: [['stages', 'departmentId'], ['students', 'departmentId'], ['doctors', 'departmentId']],
      stages: [['sections', 'stageId'], ['subjects', 'stageId'], ['students', 'stageId']],
      sections: [['students', 'sectionId']],
    };
    for (const [col, field] of childChecks[kind]) {
      const snap = await getDocs(query(collection(db, col), where(field, '==', id), limit(1)));
      if (!snap.empty) return toast('error', t('academics.hasChildren'));
    }
    if (kind === 'sections' && subjects.some((s) => s.sectionIds.includes(id))) return toast('error', t('academics.hasChildren'));
    if (!(await confirm({ title: t('common.delete'), body: t('academics.deleteConfirm', { name: label }), danger: true, confirmLabel: t('common.delete') }))) return;
    await deleteDoc(doc(db, kind, id));
    if (kind === 'departments' && depId === id) setDepId('');
    if (kind === 'stages' && stageId === id) setStageId('');
    toast('success', t('common.deleted'));
  }

  return (
    <>
      <PageHeader eyebrow={t('nav.group.academics')} title={t('academics.title')} description={t('academics.description')} />
      {departments.length === 0 && !form ? (
        <div className="panel">
          <EmptyState icon={<Building2 className="h-5 w-5" />} title={t('academics.emptyTitle')} body={t('academics.emptyBody')}
            action={<Button icon={<Plus className="h-4 w-4" />} onClick={() => open('departments')}>{t('academics.addDepartment')}</Button>} />
        </div>
      ) : (
        <div className="grid gap-4 lg:grid-cols-3">
          <Column title={t('academics.departments')} count={departments.length} onAdd={() => open('departments')} emptyText="">
            {departments.map((d) => (
              <Item key={d.id} chevron active={d.id === depId} onClick={() => { setDepId(d.id); setStageId(''); }}
                primary={pick(d.nameAr, d.nameEn)} secondary={d.code}
                onEdit={() => open('departments', d as never)} onDelete={() => remove('departments', d.id, pick(d.nameAr, d.nameEn))} />
            ))}
          </Column>
          <Column title={t('academics.stages')} count={depStages.length} onAdd={() => open('stages')} disabled={!depId} emptyText={t('academics.pickDepartment')}>
            {depStages.map((s) => (
              <Item key={s.id} chevron active={s.id === stageId} onClick={() => setStageId(s.id)}
                primary={pick(s.nameAr, s.nameEn)} secondary={t('academics.levelN', { n: s.level })}
                onEdit={() => open('stages', s as never)} onDelete={() => remove('stages', s.id, pick(s.nameAr, s.nameEn))} />
            ))}
          </Column>
          <Column title={t('academics.sections')} count={stageSections.length} onAdd={() => open('sections')} disabled={!stageId} emptyText={t('academics.pickStage')}>
            {stageSections.map((s) => (
              <Item key={s.id} primary={`${t('common.section')} ${s.name}`}
                secondary={t('academics.subjectsN', { n: subjects.filter((x) => x.sectionIds.includes(s.id)).length })}
                onEdit={() => open('sections', s as never)} onDelete={() => remove('sections', s.id, s.name)} />
            ))}
          </Column>
        </div>
      )}

      <Dialog open={!!form} onClose={() => setForm(null)} size="sm"
        title={form ? t(form.id ? 'common.edit' : 'common.add') + ' — ' + t(`academics.${form.kind}`) : ''}
        footer={<><Button variant="ghost" onClick={() => setForm(null)}>{t('common.cancel')}</Button><Button loading={busy} onClick={save}>{t('common.save')}</Button></>}>
        {form && (
          <form onSubmit={save} className="space-y-4">
            {form.kind === 'departments' && (
              <Field label={t('common.code')} required hint={t('academics.codeHint')}>{(id) => <Input id={id} dir="ltr" value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value })} />}</Field>
            )}
            {form.kind === 'stages' && (
              <Field label={t('academics.level')} required>{(id) => <Input id={id} type="number" min={1} max={8} value={form.level} onChange={(e) => setForm({ ...form, level: e.target.value })} />}</Field>
            )}
            {form.kind !== 'sections' ? (
              <>
                <Field label={t('common.nameAr')} required>{(id) => <Input id={id} dir="rtl" value={form.nameAr} onChange={(e) => setForm({ ...form, nameAr: e.target.value })} />}</Field>
                <Field label={t('common.nameEn')} required>{(id) => <Input id={id} dir="ltr" value={form.nameEn} onChange={(e) => setForm({ ...form, nameEn: e.target.value })} />}</Field>
              </>
            ) : (
              <Field label={t('academics.sectionName')} required hint={t('academics.sectionHint')}>{(id) => <Input id={id} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />}</Field>
            )}
          </form>
        )}
      </Dialog>
    </>
  );
}
