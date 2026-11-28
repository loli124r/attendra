'use client';

import { useState } from 'react';
import { doc } from 'firebase/firestore';
import { EmailAuthProvider, reauthenticateWithCredential, updatePassword } from 'firebase/auth';
import { fb } from '@/lib/firebase';
import { errorReason } from '@/lib/api';
import type { Doctor, Student } from '@/lib/types';
import { useLiveDoc } from '@/hooks/use-firestore';
import { useErrorText } from '@/hooks/use-error-text';
import { useAuth } from '@/providers/auth-provider';
import { useI18n } from '@/providers/i18n-provider';
import { useLookups } from '@/providers/lookups-provider';
import { useToast } from '@/providers/toast-provider';
import { fmtDateTime, initials } from '@/lib/format';
import { PageHeader, Panel } from '@/components/ui/panel';
import { Button } from '@/components/ui/button';
import { Field, Input } from '@/components/ui/field';
import { Badge } from '@/components/ui/badge';

export function ProfilePage() {
  const { t, locale } = useI18n();
  const errText = useErrorText();
  const toast = useToast();
  const { user, role, profile } = useAuth();
  const { depName, stageName, sectionName, subjects } = useLookups();
  const { db } = fb();
  const student = useLiveDoc<Student>(role === 'student' ? doc(db, 'students', user!.uid) : null, `prof:stu:${role}`);
  const doctor = useLiveDoc<Doctor>(role === 'doctor' ? doc(db, 'doctors', user!.uid) : null, `prof:doc:${role}`);
  const [pw, setPw] = useState({ current: '', next: '', confirm: '' });
  const [busy, setBusy] = useState(false);

  const name = profile?.displayName || user?.displayName || '';
  const rows: Array<[string, React.ReactNode]> = [[t('common.fullName'), name]];
  if (student.data) {
    rows.push([t('common.universityId'), <span key="u" className="num">{student.data.universityId}</span>],
      [t('common.department'), depName(student.data.departmentId)], [t('common.stage'), stageName(student.data.stageId)],
      [t('common.section'), sectionName(student.data.sectionId)]);
    if (student.data.hasRealEmail) rows.push([t('common.email'), <span key="e" dir="ltr">{student.data.email}</span>]);
    if (student.data.phone) rows.push([t('common.phone'), <span key="p" className="num" dir="ltr">{student.data.phone}</span>]);
  } else if (doctor.data) {
    rows.push([t('doctors.employeeId'), <span key="u" className="num">{doctor.data.employeeId}</span>],
      [t('common.department'), depName(doctor.data.departmentId)], [t('common.email'), <span key="e" dir="ltr">{doctor.data.email}</span>],
      [t('nav.mySubjects'), String(subjects.filter((s) => s.doctorIds.includes(user!.uid)).length)]);
    if (doctor.data.title) rows.splice(1, 0, [t('doctors.academicTitle'), doctor.data.title]);
  } else {
    rows.push([t('common.email'), <span key="e" dir="ltr">{user?.email}</span>]);
  }
  rows.push([t('profile.memberSince'), fmtDateTime(profile?.createdAt ?? null, locale)]);

  async function changePassword(e: React.FormEvent) {
    e.preventDefault();
    if (pw.next.length < 8) return toast('error', t('errors.weak_password'));
    if (pw.next !== pw.confirm) return toast('error', t('profile.mismatch'));
    setBusy(true);
    try {
      const u = fb().auth.currentUser!;
      await reauthenticateWithCredential(u, EmailAuthProvider.credential(u.email!, pw.current));
      await updatePassword(u, pw.next);
      setPw({ current: '', next: '', confirm: '' });
      toast('success', t('profile.passwordChanged'));
    } catch (err) {
      toast('error', errText(errorReason(err)));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <PageHeader eyebrow={t('nav.group.account')} title={t('nav.profile')} />
      <div className="grid gap-6 lg:grid-cols-[1.2fr_1fr]">
        <Panel>
          <div className="mb-6 flex items-center gap-4">
            <div className="flex h-14 w-14 items-center justify-center rounded-lg bg-primary/10 text-lg font-semibold text-primary">{initials(name || '?')}</div>
            <div>
              <p className="text-lg font-semibold">{name}</p>
              {role && <Badge tone="violet">{t(`role.${role}`)}</Badge>}
            </div>
          </div>
          <dl className="divide-y divide-line border-t border-line">
            {rows.map(([k, v]) => (
              <div key={k} className="grid grid-cols-[140px_1fr] gap-4 py-3 text-sm">
                <dt className="text-ink-muted">{k}</dt>
                <dd className="font-medium">{v}</dd>
              </div>
            ))}
          </dl>
          {role !== 'admin' && <p className="mt-4 text-xs text-ink-subtle">{t('profile.contactAdmin')}</p>}
        </Panel>
        <Panel title={t('profile.changePassword')}>
          <form onSubmit={changePassword} className="space-y-4">
            <Field label={t('profile.currentPassword')}>{(id) => <Input id={id} type="password" autoComplete="current-password" dir="ltr" value={pw.current} onChange={(e) => setPw({ ...pw, current: e.target.value })} />}</Field>
            <Field label={t('profile.newPassword')} hint={t('profile.passwordHint')}>{(id) => <Input id={id} type="password" autoComplete="new-password" dir="ltr" value={pw.next} onChange={(e) => setPw({ ...pw, next: e.target.value })} />}</Field>
            <Field label={t('profile.confirmPassword')}>{(id) => <Input id={id} type="password" autoComplete="new-password" dir="ltr" value={pw.confirm} onChange={(e) => setPw({ ...pw, confirm: e.target.value })} />}</Field>
            <Button type="submit" loading={busy} disabled={!pw.current || !pw.next}>{t('profile.updatePassword')}</Button>
          </form>
        </Panel>
      </div>
    </>
  );
}
