'use client';

import { useMemo, useState } from 'react';
import { collection, orderBy, query, where, endAt, startAt, type QueryConstraint } from 'firebase/firestore';
import { Plus, Upload, Pencil, KeyRound, Ban, CheckCircle2, Trash2, GraduationCap } from 'lucide-react';
import { fb } from '@/lib/firebase';
import { api, errorReason, type StudentInput } from '@/lib/api';
import type { Student } from '@/lib/types';
import { useCursorPage, useDebounced } from '@/hooks/use-firestore';
import { useErrorText } from '@/hooks/use-error-text';
import { useI18n } from '@/providers/i18n-provider';
import { useLookups } from '@/providers/lookups-provider';
import { useToast } from '@/providers/toast-provider';
import { PageHeader } from '@/components/ui/panel';
import { Button } from '@/components/ui/button';
import { Input, Field, SearchInput } from '@/components/ui/field';
import { Dialog, useConfirm } from '@/components/ui/dialog';
import { Table, THead, Th, Td, Tr, Pager } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { EmptyState, ErrorState, TableSkeleton } from '@/components/ui/states';
import { PlacementSelect, type Placement } from '@/components/shared/placement-select';
import { RowMenu } from '@/components/shared/row-menu';
import { CredentialsDialog } from '@/components/shared/credentials-dialog';
import { ImportStudentsDialog } from './import-students-dialog';

const emptyForm = { universityId: '', fullName: '', email: '', phone: '', password: '', departmentId: '', stageId: '', sectionId: '' };

export function StudentsPage() {
  const { t } = useI18n();
  const errText = useErrorText();
  const toast = useToast();
  const confirm = useConfirm();
  const { depName, stageName, sectionName } = useLookups();
  const [filter, setFilter] = useState<Placement>({ departmentId: '', stageId: '', sectionId: '' });
  const [search, setSearch] = useState('');
  const term = useDebounced(search.trim(), 350);
  const [editing, setEditing] = useState<Student | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [form, setForm] = useState(emptyForm);
  const [busy, setBusy] = useState(false);
  const [creds, setCreds] = useState<{ name: string; login: string; password: string } | null>(null);
  const [importOpen, setImportOpen] = useState(false);

  const { q, key } = useMemo(() => {
    const parts: QueryConstraint[] = [];
    if (filter.departmentId) parts.push(where('departmentId', '==', filter.departmentId));
    if (filter.stageId) parts.push(where('stageId', '==', filter.stageId));
    if (filter.sectionId) parts.push(where('sectionId', '==', filter.sectionId));
    // Prefix search: digits → university ID, otherwise name.
    const field = term && /^[0-9A-Za-z_-]+$/.test(term) && /\d/.test(term) ? 'universityId' : 'fullName';
    parts.push(orderBy(field));
    if (term) parts.push(startAt(term), endAt(term + ''));
    return { q: query(collection(fb().db, 'students'), ...parts), key: `students:${JSON.stringify(filter)}:${term}` };
  }, [filter, term]);
  const page = useCursorPage<Student & { id: string }>(q, key, 20);

  function openCreate() {
    setEditing(null);
    setForm({ ...emptyForm, departmentId: filter.departmentId, stageId: filter.stageId, sectionId: filter.sectionId });
    setFormOpen(true);
  }
  function openEdit(s: Student) {
    setEditing(s);
    setForm({ universityId: s.universityId, fullName: s.fullName, email: s.hasRealEmail ? s.email : '', phone: s.phone || '', password: '', departmentId: s.departmentId, stageId: s.stageId, sectionId: s.sectionId });
    setFormOpen(true);
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!form.fullName.trim() || !form.departmentId || !form.stageId || !form.sectionId || (!editing && !form.universityId.trim())) {
      return toast('error', t('form.missingFields'));
    }
    setBusy(true);
    try {
      const common = { fullName: form.fullName.trim(), email: form.email.trim() || null, phone: form.phone.trim() || null, departmentId: form.departmentId, stageId: form.stageId, sectionId: form.sectionId };
      if (editing) {
        await api.updateStudent({ uid: editing.uid, ...common });
        toast('success', t('students.updated'));
      } else {
        const input: StudentInput = { ...common, universityId: form.universityId.trim(), password: form.password || null };
        const res = await api.createStudent(input);
        toast('success', t('students.created'));
        if (res.password) setCreds({ name: common.fullName, login: input.universityId, password: res.password });
      }
      setFormOpen(false);
      page.reload();
    } catch (err) {
      toast('error', errText(errorReason(err)));
    } finally {
      setBusy(false);
    }
  }

  async function resetPassword(s: Student) {
    if (!(await confirm({ title: t('users.resetPassword'), body: t('users.resetPasswordConfirm', { name: s.fullName }) }))) return;
    try {
      const { password } = await api.resetUserPassword({ uid: s.uid });
      setCreds({ name: s.fullName, login: s.universityId, password });
    } catch (err) {
      toast('error', errText(errorReason(err)));
    }
  }

  async function toggleActive(s: Student) {
    const next = !s.active;
    if (!(await confirm({ title: next ? t('users.activate') : t('users.deactivate'), body: next ? t('users.activateConfirm') : t('users.deactivateConfirm'), danger: !next }))) return;
    try {
      await api.setUserStatus({ uid: s.uid, active: next });
      toast('success', t('common.saved'));
      page.reload();
    } catch (err) {
      toast('error', errText(errorReason(err)));
    }
  }

  async function remove(s: Student) {
    if (!(await confirm({ title: t('users.delete'), body: t('users.deleteConfirm', { name: s.fullName }), danger: true, confirmLabel: t('common.delete') }))) return;
    try {
      await api.deleteUserAccount({ uid: s.uid });
      toast('success', t('common.deleted'));
      page.reload();
    } catch (err) {
      toast('error', errText(errorReason(err)));
    }
  }

  return (
    <>
      <PageHeader
        eyebrow={t('nav.group.people')}
        title={t('students.title')}
        description={t('students.description')}
        actions={
          <>
            <Button variant="outline" icon={<Upload className="h-4 w-4" />} onClick={() => setImportOpen(true)}>{t('students.import')}</Button>
            <Button icon={<Plus className="h-4 w-4" />} onClick={openCreate}>{t('students.add')}</Button>
          </>
        }
      />

      <section className="panel overflow-hidden">
        <div className="grid gap-2 border-b border-line p-3 sm:grid-cols-2 lg:grid-cols-[1.4fr_1fr_1fr_1fr]">
          <SearchInput placeholder={t('students.searchPlaceholder')} value={search} onChange={(e) => setSearch(e.target.value)} />
          <PlacementSelect value={filter} onChange={setFilter} allowAll labels={false} />
        </div>
        {page.loading ? (
          <TableSkeleton />
        ) : page.error ? (
          <ErrorState title={t('errors.loadFailed')} body={errText(errorReason(page.error))} action={<Button variant="outline" onClick={page.reload}>{t('common.retry')}</Button>} />
        ) : page.rows.length === 0 ? (
          <EmptyState icon={<GraduationCap className="h-5 w-5" />} title={t('students.empty')} body={term ? t('common.noMatches') : t('students.emptyBody')}
            action={!term && <Button icon={<Plus className="h-4 w-4" />} onClick={openCreate}>{t('students.add')}</Button>} />
        ) : (
          <Table>
            <THead>
              <tr>
                <Th>{t('common.student')}</Th>
                <Th>{t('common.universityId')}</Th>
                <Th className="hidden md:table-cell">{t('common.department')}</Th>
                <Th className="hidden lg:table-cell">{t('common.stage')}</Th>
                <Th className="hidden sm:table-cell">{t('common.section')}</Th>
                <Th>{t('common.status')}</Th>
                <Th className="w-12"><span className="sr-only">{t('common.actions')}</span></Th>
              </tr>
            </THead>
            <tbody>
              {page.rows.map((s) => (
                <Tr key={s.uid}>
                  <Td>
                    <p className="font-medium">{s.fullName}</p>
                    <p className="text-xs text-ink-subtle" dir="ltr">{s.hasRealEmail ? s.email : '—'}</p>
                  </Td>
                  <Td><span className="num text-[13px]">{s.universityId}</span></Td>
                  <Td className="hidden text-ink-muted md:table-cell">{depName(s.departmentId)}</Td>
                  <Td className="hidden text-ink-muted lg:table-cell">{stageName(s.stageId)}</Td>
                  <Td className="hidden sm:table-cell">{sectionName(s.sectionId)}</Td>
                  <Td>{s.active ? <Badge tone="success">{t('users.active')}</Badge> : <Badge>{t('users.inactive')}</Badge>}</Td>
                  <Td>
                    <RowMenu label={t('common.actions')} actions={[
                      { label: t('common.edit'), icon: <Pencil className="h-4 w-4" />, onClick: () => openEdit(s) },
                      { label: t('users.resetPassword'), icon: <KeyRound className="h-4 w-4" />, onClick: () => resetPassword(s) },
                      { label: s.active ? t('users.deactivate') : t('users.activate'), icon: s.active ? <Ban className="h-4 w-4" /> : <CheckCircle2 className="h-4 w-4" />, onClick: () => toggleActive(s) },
                      { label: t('common.delete'), icon: <Trash2 className="h-4 w-4" />, danger: true, onClick: () => remove(s) },
                    ]} />
                  </Td>
                </Tr>
              ))}
            </tbody>
          </Table>
        )}
        {(page.hasNext || page.hasPrev) && (
          <Pager page={page.page} hasPrev={page.hasPrev} hasNext={page.hasNext} onPrev={page.prev} onNext={page.next} label={t('common.pageOf', { n: page.page + 1 })} />
        )}
      </section>

      <Dialog open={formOpen} onClose={() => setFormOpen(false)} size="lg"
        title={editing ? t('students.edit') : t('students.add')}
        description={editing ? undefined : t('students.addHint')}
        footer={<><Button variant="ghost" onClick={() => setFormOpen(false)}>{t('common.cancel')}</Button><Button loading={busy} onClick={save}>{t('common.save')}</Button></>}>
        <form onSubmit={save} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={t('common.universityId')} required hint={editing ? t('students.idLocked') : undefined}>
              {(id) => <Input id={id} dir="ltr" value={form.universityId} disabled={!!editing} onChange={(e) => setForm({ ...form, universityId: e.target.value })} />}
            </Field>
            <Field label={t('common.fullName')} required>
              {(id) => <Input id={id} value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} />}
            </Field>
            <Field label={t('common.email')} hint={t('students.emailHint')}>
              {(id) => <Input id={id} type="email" dir="ltr" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />}
            </Field>
            <Field label={t('common.phone')}>
              {(id) => <Input id={id} dir="ltr" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />}
            </Field>
          </div>
          <PlacementSelect required value={form} onChange={(p) => setForm({ ...form, ...p })} />
          {!editing && (
            <Field label={t('users.initialPassword')} hint={t('users.initialPasswordHint')}>
              {(id) => <Input id={id} dir="ltr" type="text" autoComplete="new-password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} />}
            </Field>
          )}
        </form>
      </Dialog>

      <CredentialsDialog data={creds} onClose={() => setCreds(null)} />
      <ImportStudentsDialog open={importOpen} onClose={() => setImportOpen(false)} onDone={page.reload} />
    </>
  );
}
