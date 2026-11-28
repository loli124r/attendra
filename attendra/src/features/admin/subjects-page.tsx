'use client';

import { useMemo, useState } from 'react';
import { collection, orderBy, query } from 'firebase/firestore';
import { Plus, Pencil, Trash2, BookOpen } from 'lucide-react';
import { fb } from '@/lib/firebase';
import { api, errorReason } from '@/lib/api';
import type { Doctor, Subject } from '@/lib/types';
import { useLiveQuery, usePaged } from '@/hooks/use-firestore';
import { useErrorText } from '@/hooks/use-error-text';
import { useI18n } from '@/providers/i18n-provider';
import { useLookups } from '@/providers/lookups-provider';
import { useToast } from '@/providers/toast-provider';
import { PageHeader } from '@/components/ui/panel';
import { Button } from '@/components/ui/button';
import { Input, Field, SearchInput, Checkbox } from '@/components/ui/field';
import { Dialog, useConfirm } from '@/components/ui/dialog';
import { Table, THead, Th, Td, Tr, Pager } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { EmptyState, TableSkeleton } from '@/components/ui/states';
import { PlacementSelect, type Placement } from '@/components/shared/placement-select';
import { RowMenu } from '@/components/shared/row-menu';

interface Form { id?: string; code: string; nameAr: string; nameEn: string; departmentId: string; stageId: string; sectionIds: string[]; doctorIds: string[]; creditHours: string }
const empty: Form = { code: '', nameAr: '', nameEn: '', departmentId: '', stageId: '', sectionIds: [], doctorIds: [], creditHours: '' };

export function SubjectsPage() {
  const { t, pick } = useI18n();
  const errText = useErrorText();
  const toast = useToast();
  const confirm = useConfirm();
  const { subjects, sections, depName, stageName, sectionName, ready } = useLookups();
  const doctors = useLiveQuery<Doctor & { id: string }>(query(collection(fb().db, 'doctors'), orderBy('fullName')), 'doctors');
  const [filter, setFilter] = useState<Placement>({ departmentId: '', stageId: '', sectionId: '' });
  const [search, setSearch] = useState('');
  const [form, setForm] = useState<Form | null>(null);
  const [busy, setBusy] = useState(false);

  const doctorName = (uid: string) => doctors.data.find((d) => d.uid === uid)?.fullName || '—';
  const list = useMemo(() => {
    const s = search.trim().toLowerCase();
    return subjects.filter((x) =>
      (!filter.departmentId || x.departmentId === filter.departmentId) &&
      (!filter.stageId || x.stageId === filter.stageId) &&
      (!s || x.code.toLowerCase().includes(s) || x.nameAr.includes(s) || x.nameEn.toLowerCase().includes(s)));
  }, [subjects, filter, search]);
  const paged = usePaged(list, 15, search + JSON.stringify(filter));

  const toggle = (arr: string[], v: string) => (arr.includes(v) ? arr.filter((x) => x !== v) : [...arr, v]);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!form || !form.code.trim() || !form.nameAr.trim() || !form.nameEn.trim() || !form.departmentId || !form.stageId) return toast('error', t('form.missingFields'));
    setBusy(true);
    try {
      await api.upsertSubject({
        id: form.id, code: form.code.trim(), nameAr: form.nameAr.trim(), nameEn: form.nameEn.trim(),
        departmentId: form.departmentId, stageId: form.stageId, sectionIds: form.sectionIds, doctorIds: form.doctorIds,
        creditHours: form.creditHours ? Number(form.creditHours) : 0,
      });
      toast('success', form.id ? t('subjects.updated') : t('subjects.created'), t('subjects.enrollmentSynced'));
      setForm(null);
    } catch (err) {
      toast('error', errText(errorReason(err)));
    } finally {
      setBusy(false);
    }
  }

  async function remove(s: Subject) {
    if (!(await confirm({ title: t('common.delete'), body: t('subjects.deleteConfirm', { name: pick(s.nameAr, s.nameEn) }), danger: true, confirmLabel: t('common.delete') }))) return;
    try {
      await api.deleteSubject({ id: s.id });
      toast('success', t('common.deleted'));
    } catch (err) {
      toast('error', errText(errorReason(err)));
    }
  }

  const stageSections = form ? sections.filter((s) => s.stageId === form.stageId) : [];
  const formDoctors = form ? doctors.data.filter((d) => d.active !== false) : [];

  return (
    <>
      <PageHeader eyebrow={t('nav.group.academics')} title={t('subjects.title')} description={t('subjects.description')}
        actions={<Button icon={<Plus className="h-4 w-4" />} onClick={() => setForm({ ...empty, departmentId: filter.departmentId, stageId: filter.stageId })}>{t('subjects.add')}</Button>} />
      <section className="panel overflow-hidden">
        <div className="grid gap-2 border-b border-line p-3 sm:grid-cols-[1.4fr_1fr_1fr]">
          <SearchInput placeholder={t('subjects.searchPlaceholder')} value={search} onChange={(e) => setSearch(e.target.value)} />
          <PlacementSelect value={filter} onChange={setFilter} withSection={false} allowAll labels={false} />
        </div>
        {!ready ? <TableSkeleton /> : paged.rows.length === 0 ? (
          <EmptyState icon={<BookOpen className="h-5 w-5" />} title={t('subjects.empty')} body={t('subjects.emptyBody')} />
        ) : (
          <Table>
            <THead><tr>
              <Th>{t('common.subject')}</Th><Th className="hidden md:table-cell">{t('common.department')} / {t('common.stage')}</Th>
              <Th>{t('academics.sections')}</Th><Th className="hidden lg:table-cell">{t('nav.doctors')}</Th><Th className="w-12" />
            </tr></THead>
            <tbody>
              {paged.rows.map((s) => (
                <Tr key={s.id}>
                  <Td>
                    <p className="font-medium">{pick(s.nameAr, s.nameEn)}</p>
                    <p className="num text-xs text-ink-subtle">{s.code}{s.creditHours ? ` · ${t('subjects.creditsN', { n: s.creditHours })}` : ''}</p>
                  </Td>
                  <Td className="hidden text-ink-muted md:table-cell">{depName(s.departmentId)} · {stageName(s.stageId)}</Td>
                  <Td>
                    <div className="flex flex-wrap gap-1">
                      {s.sectionIds.length ? s.sectionIds.map((id) => <Badge key={id}>{sectionName(id)}</Badge>) : <span className="text-xs text-warning">{t('subjects.noSections')}</span>}
                    </div>
                  </Td>
                  <Td className="hidden text-ink-muted lg:table-cell">{s.doctorIds.length ? s.doctorIds.map(doctorName).join('، ') : <span className="text-xs text-warning">{t('subjects.noDoctors')}</span>}</Td>
                  <Td>
                    <RowMenu label={t('common.actions')} actions={[
                      { label: t('common.edit'), icon: <Pencil className="h-4 w-4" />, onClick: () => setForm({ id: s.id, code: s.code, nameAr: s.nameAr, nameEn: s.nameEn, departmentId: s.departmentId, stageId: s.stageId, sectionIds: s.sectionIds, doctorIds: s.doctorIds, creditHours: s.creditHours ? String(s.creditHours) : '' }) },
                      { label: t('common.delete'), icon: <Trash2 className="h-4 w-4" />, danger: true, onClick: () => remove(s) },
                    ]} />
                  </Td>
                </Tr>
              ))}
            </tbody>
          </Table>
        )}
        {paged.pages > 1 && <Pager page={paged.page} pages={paged.pages} hasPrev={paged.hasPrev} hasNext={paged.hasNext} onPrev={paged.prev} onNext={paged.next} label={t('common.totalN', { n: paged.total })} />}
      </section>

      <Dialog open={!!form} onClose={() => setForm(null)} size="lg" title={form?.id ? t('subjects.edit') : t('subjects.add')}
        footer={<><Button variant="ghost" onClick={() => setForm(null)}>{t('common.cancel')}</Button><Button loading={busy} onClick={save}>{t('common.save')}</Button></>}>
        {form && (
          <form onSubmit={save} className="space-y-5">
            <div className="grid gap-4 sm:grid-cols-[1fr_1fr_120px]">
              <Field label={t('common.code')} required>{(id) => <Input id={id} dir="ltr" value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value })} />}</Field>
              <div className="hidden sm:block" />
              <Field label={t('subjects.credits')}>{(id) => <Input id={id} type="number" min={0} max={12} value={form.creditHours} onChange={(e) => setForm({ ...form, creditHours: e.target.value })} />}</Field>
              <Field className="sm:col-span-3" label={t('common.nameAr')} required>{(id) => <Input id={id} dir="rtl" value={form.nameAr} onChange={(e) => setForm({ ...form, nameAr: e.target.value })} />}</Field>
              <Field className="sm:col-span-3" label={t('common.nameEn')} required>{(id) => <Input id={id} dir="ltr" value={form.nameEn} onChange={(e) => setForm({ ...form, nameEn: e.target.value })} />}</Field>
            </div>
            <PlacementSelect required withSection={false} value={{ ...form, sectionId: '' }} onChange={(p) => setForm({ ...form, departmentId: p.departmentId, stageId: p.stageId, sectionIds: p.stageId === form.stageId ? form.sectionIds : [] })} />
            <fieldset>
              <legend className="mb-2 text-[13px] font-medium">{t('academics.sections')}</legend>
              {!form.stageId ? <p className="text-xs text-ink-subtle">{t('academics.pickStage')}</p> : stageSections.length === 0 ? <p className="text-xs text-warning">{t('subjects.stageHasNoSections')}</p> : (
                <div className="flex flex-wrap gap-2">
                  {stageSections.map((s) => (
                    <label key={s.id} className={`cursor-pointer rounded-md border px-3 py-1.5 text-[13px] transition-colors duration-200 ${form.sectionIds.includes(s.id) ? 'border-primary bg-primary/10 text-primary' : 'border-line text-ink-muted hover:border-line-strong'}`}>
                      <input type="checkbox" className="sr-only" checked={form.sectionIds.includes(s.id)} onChange={() => setForm({ ...form, sectionIds: toggle(form.sectionIds, s.id) })} />
                      {t('common.section')} {s.name}
                    </label>
                  ))}
                </div>
              )}
            </fieldset>
            <fieldset>
              <legend className="mb-2 text-[13px] font-medium">{t('subjects.assignedDoctors')}</legend>
              <div className="max-h-48 space-y-2 overflow-y-auto rounded-md border border-line p-3">
                {formDoctors.length === 0 ? <p className="text-xs text-ink-subtle">{t('doctors.empty')}</p> : formDoctors.map((d) => (
                  <Checkbox key={d.uid} checked={form.doctorIds.includes(d.uid)} onChange={() => setForm({ ...form, doctorIds: toggle(form.doctorIds, d.uid) })}
                    label={<>{d.title ? `${d.title} ` : ''}{d.fullName} <span className="text-xs text-ink-subtle">· {depName(d.departmentId)}</span></>} />
                ))}
              </div>
            </fieldset>
          </form>
        )}
      </Dialog>
    </>
  );
}
