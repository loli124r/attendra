'use client';

import { useMemo, useState } from 'react';
import { collection, orderBy, query } from 'firebase/firestore';
import { Plus, Pencil, KeyRound, Ban, CheckCircle2, Trash2, Users } from 'lucide-react';
import { fb } from '@/lib/firebase';
import { api, errorReason } from '@/lib/api';
import type { Doctor } from '@/lib/types';
import { useLiveQuery, usePaged } from '@/hooks/use-firestore';
import { useErrorText } from '@/hooks/use-error-text';
import { useI18n } from '@/providers/i18n-provider';
import { useLookups } from '@/providers/lookups-provider';
import { useToast } from '@/providers/toast-provider';
import { PageHeader } from '@/components/ui/panel';
import { Button } from '@/components/ui/button';
import { Input, Field, Select, SearchInput } from '@/components/ui/field';
import { Dialog, useConfirm } from '@/components/ui/dialog';
import { Table, THead, Th, Td, Tr, Pager } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { EmptyState, TableSkeleton } from '@/components/ui/states';
import { RowMenu } from '@/components/shared/row-menu';
import { CredentialsDialog } from '@/components/shared/credentials-dialog';

const emptyForm = { employeeId: '', fullName: '', email: '', title: '', phone: '', password: '', departmentId: '' };

export function DoctorsPage() {
  const { t, pick } = useI18n();
  const errText = useErrorText();
  const toast = useToast();
  const confirm = useConfirm();
  const { departments, depName, subjects } = useLookups();
  const doctors = useLiveQuery<Doctor & { id: string }>(query(collection(fb().db, 'doctors'), orderBy('fullName')), 'doctors');
  const [search, setSearch] = useState('');
  const [dep, setDep] = useState('');
  const [editing, setEditing] = useState<Doctor | null>(null);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState(emptyForm);
  const [busy, setBusy] = useState(false);
  const [creds, setCreds] = useState<{ name: string; login: string; password: string } | null>(null);

  const filtered = useMemo(() => {
    const s = search.trim().toLowerCase();
    return doctors.data.filter((d) => (!dep || d.departmentId === dep) && (!s || d.fullName.toLowerCase().includes(s) || d.employeeId.toLowerCase().includes(s) || d.email.includes(s)));
  }, [doctors.data, search, dep]);
  const paged = usePaged(filtered, 15, search + dep);
  const subjectCount = (uid: string) => subjects.filter((s) => s.doctorIds.includes(uid)).length;

  function openCreate() {
    setEditing(null);
    setForm({ ...emptyForm, departmentId: dep });
    setOpen(true);
  }
  function openEdit(d: Doctor) {
    setEditing(d);
    setForm({ employeeId: d.employeeId, fullName: d.fullName, email: d.email, title: d.title || '', phone: d.phone || '', password: '', departmentId: d.departmentId });
    setOpen(true);
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!form.fullName.trim() || !form.email.trim() || !form.departmentId || (!editing && !form.employeeId.trim())) return toast('error', t('form.missingFields'));
    setBusy(true);
    try {
      const common = { fullName: form.fullName.trim(), email: form.email.trim(), title: form.title.trim() || null, phone: form.phone.trim() || null, departmentId: form.departmentId };
      if (editing) {
        await api.updateDoctor({ uid: editing.uid, ...common });
        toast('success', t('doctors.updated'));
      } else {
        const res = await api.createDoctor({ ...common, employeeId: form.employeeId.trim(), password: form.password || null });
        toast('success', t('doctors.created'));
        if (res.password) setCreds({ name: common.fullName, login: res.email, password: res.password });
      }
      setOpen(false);
    } catch (err) {
      toast('error', errText(errorReason(err)));
    } finally {
      setBusy(false);
    }
  }

  async function act(kind: 'reset' | 'toggle' | 'delete', d: Doctor) {
    try {
      if (kind === 'reset') {
        if (!(await confirm({ title: t('users.resetPassword'), body: t('users.resetPasswordConfirm', { name: d.fullName }) }))) return;
        const { password } = await api.resetUserPassword({ uid: d.uid });
        setCreds({ name: d.fullName, login: d.email, password });
      } else if (kind === 'toggle') {
        const next = !d.active;
        if (!(await confirm({ title: next ? t('users.activate') : t('users.deactivate'), body: next ? t('users.activateConfirm') : t('users.deactivateConfirm'), danger: !next }))) return;
        await api.setUserStatus({ uid: d.uid, active: next });
        toast('success', t('common.saved'));
      } else {
        if (!(await confirm({ title: t('users.delete'), body: t('doctors.deleteConfirm', { name: d.fullName }), danger: true, confirmLabel: t('common.delete') }))) return;
        await api.deleteUserAccount({ uid: d.uid });
        toast('success', t('common.deleted'));
      }
    } catch (err) {
      toast('error', errText(errorReason(err)));
    }
  }

  return (
    <>
      <PageHeader eyebrow={t('nav.group.people')} title={t('doctors.title')} description={t('doctors.description')}
        actions={<Button icon={<Plus className="h-4 w-4" />} onClick={openCreate}>{t('doctors.add')}</Button>} />
      <section className="panel overflow-hidden">
        <div className="grid gap-2 border-b border-line p-3 sm:grid-cols-[1.5fr_1fr]">
          <SearchInput placeholder={t('doctors.searchPlaceholder')} value={search} onChange={(e) => setSearch(e.target.value)} />
          <Select value={dep} onChange={(e) => setDep(e.target.value)} aria-label={t('common.department')}>
            <option value="">{t('common.allDepartments')}</option>
            {departments.map((d) => <option key={d.id} value={d.id}>{d.code} — {pick(d.nameAr, d.nameEn)}</option>)}
          </Select>
        </div>
        {doctors.loading ? <TableSkeleton /> : paged.rows.length === 0 ? (
          <EmptyState icon={<Users className="h-5 w-5" />} title={t('doctors.empty')} body={search ? t('common.noMatches') : t('doctors.emptyBody')}
            action={!search && <Button icon={<Plus className="h-4 w-4" />} onClick={openCreate}>{t('doctors.add')}</Button>} />
        ) : (
          <Table>
            <THead><tr>
              <Th>{t('common.doctor')}</Th><Th>{t('doctors.employeeId')}</Th><Th className="hidden md:table-cell">{t('common.department')}</Th>
              <Th className="hidden sm:table-cell">{t('nav.subjects')}</Th><Th>{t('common.status')}</Th><Th className="w-12" />
            </tr></THead>
            <tbody>
              {paged.rows.map((d) => (
                <Tr key={d.uid}>
                  <Td>
                    <p className="font-medium">{d.title ? `${d.title} ` : ''}{d.fullName}</p>
                    <p className="text-xs text-ink-subtle" dir="ltr">{d.email}</p>
                  </Td>
                  <Td><span className="num text-[13px]">{d.employeeId}</span></Td>
                  <Td className="hidden text-ink-muted md:table-cell">{depName(d.departmentId)}</Td>
                  <Td className="num hidden sm:table-cell">{subjectCount(d.uid)}</Td>
                  <Td>{d.active ? <Badge tone="success">{t('users.active')}</Badge> : <Badge>{t('users.inactive')}</Badge>}</Td>
                  <Td>
                    <RowMenu label={t('common.actions')} actions={[
                      { label: t('common.edit'), icon: <Pencil className="h-4 w-4" />, onClick: () => openEdit(d) },
                      { label: t('users.resetPassword'), icon: <KeyRound className="h-4 w-4" />, onClick: () => act('reset', d) },
                      { label: d.active ? t('users.deactivate') : t('users.activate'), icon: d.active ? <Ban className="h-4 w-4" /> : <CheckCircle2 className="h-4 w-4" />, onClick: () => act('toggle', d) },
                      { label: t('common.delete'), icon: <Trash2 className="h-4 w-4" />, danger: true, onClick: () => act('delete', d) },
                    ]} />
                  </Td>
                </Tr>
              ))}
            </tbody>
          </Table>
        )}
        {paged.pages > 1 && <Pager page={paged.page} pages={paged.pages} hasPrev={paged.hasPrev} hasNext={paged.hasNext} onPrev={paged.prev} onNext={paged.next} label={t('common.totalN', { n: paged.total })} />}
      </section>

      <Dialog open={open} onClose={() => setOpen(false)} size="lg" title={editing ? t('doctors.edit') : t('doctors.add')}
        footer={<><Button variant="ghost" onClick={() => setOpen(false)}>{t('common.cancel')}</Button><Button loading={busy} onClick={save}>{t('common.save')}</Button></>}>
        <form onSubmit={save} className="grid gap-4 sm:grid-cols-2">
          <Field label={t('doctors.employeeId')} required>{(id) => <Input id={id} dir="ltr" disabled={!!editing} value={form.employeeId} onChange={(e) => setForm({ ...form, employeeId: e.target.value })} />}</Field>
          <Field label={t('doctors.academicTitle')} hint={t('doctors.titleHint')}>{(id) => <Input id={id} value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />}</Field>
          <Field label={t('common.fullName')} required>{(id) => <Input id={id} value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} />}</Field>
          <Field label={t('common.email')} required hint={t('doctors.emailHint')}>{(id) => <Input id={id} type="email" dir="ltr" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />}</Field>
          <Field label={t('common.department')} required>
            {(id) => (
              <Select id={id} value={form.departmentId} onChange={(e) => setForm({ ...form, departmentId: e.target.value })}>
                <option value="">{t('common.select')}</option>
                {departments.map((d) => <option key={d.id} value={d.id}>{d.code} — {pick(d.nameAr, d.nameEn)}</option>)}
              </Select>
            )}
          </Field>
          <Field label={t('common.phone')}>{(id) => <Input id={id} dir="ltr" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />}</Field>
          {!editing && (
            <Field className="sm:col-span-2" label={t('users.initialPassword')} hint={t('users.initialPasswordHint')}>
              {(id) => <Input id={id} dir="ltr" autoComplete="new-password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} />}
            </Field>
          )}
        </form>
      </Dialog>
      <CredentialsDialog data={creds} onClose={() => setCreds(null)} />
    </>
  );
}
