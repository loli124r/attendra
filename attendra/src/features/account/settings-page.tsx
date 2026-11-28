'use client';

import { useEffect, useState } from 'react';
import { doc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import { Monitor, Moon, Sun } from 'lucide-react';
import { fb } from '@/lib/firebase';
import { env } from '@/lib/env';
import type { AppSettings, Locale, ThemePref } from '@/lib/types';
import { useLiveDoc } from '@/hooks/use-firestore';
import { useAuth } from '@/providers/auth-provider';
import { useI18n } from '@/providers/i18n-provider';
import { useTheme } from '@/providers/theme-provider';
import { useToast } from '@/providers/toast-provider';
import { PageHeader, Panel } from '@/components/ui/panel';
import { Segmented } from '@/components/ui/segmented';
import { Button } from '@/components/ui/button';
import { Field, Input } from '@/components/ui/field';

export function SettingsPage() {
  const { t, locale, setLocale } = useI18n();
  const { theme, setTheme } = useTheme();
  const { user, role } = useAuth();
  const toast = useToast();
  const { db } = fb();
  const settings = useLiveDoc<AppSettings>(doc(db, 'settings', 'app'), 'settings');
  const [form, setForm] = useState({ defaultDurationMinutes: '15', defaultRotationSeconds: '20', minAttendancePercent: '75' });
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const s = settings.data;
    if (s) setForm({
      defaultDurationMinutes: String(s.defaultDurationMinutes ?? 15),
      defaultRotationSeconds: String(s.defaultRotationSeconds ?? 20),
      minAttendancePercent: String(s.minAttendancePercent ?? 75),
    });
  }, [settings.data]);

  const persistPref = (patch: { locale?: Locale; theme?: ThemePref }) => {
    if (user) updateDoc(doc(db, 'users', user.uid), patch).catch(() => undefined);
  };

  async function saveApp(e: React.FormEvent) {
    e.preventDefault();
    const d = Number(form.defaultDurationMinutes), r = Number(form.defaultRotationSeconds), m = Number(form.minAttendancePercent);
    if (!(d >= 5 && d <= 240 && r >= 10 && r <= 120 && m >= 0 && m <= 100)) return toast('error', t('settings.invalidValues'));
    setBusy(true);
    try {
      await setDoc(doc(db, 'settings', 'app'), { defaultDurationMinutes: d, defaultRotationSeconds: r, minAttendancePercent: m, updatedAt: serverTimestamp() }, { merge: true });
      toast('success', t('common.saved'));
    } catch {
      toast('error', t('errors.unknown_error'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <PageHeader eyebrow={t('nav.group.account')} title={t('nav.settings')} description={t('settings.description')} />
      <div className="max-w-3xl space-y-6">
        <Panel title={t('settings.appearance')}>
          <div className="space-y-5">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div><p className="text-sm font-medium">{t('settings.language')}</p><p className="text-xs text-ink-subtle">{t('settings.languageHint')}</p></div>
              <Segmented value={locale} onChange={(l) => { setLocale(l); persistPref({ locale: l }); }} options={[{ value: 'ar', label: 'العربية' }, { value: 'en', label: 'English' }]} />
            </div>
            <div className="flex flex-col gap-3 border-t border-line pt-5 sm:flex-row sm:items-center sm:justify-between">
              <div><p className="text-sm font-medium">{t('settings.theme')}</p><p className="text-xs text-ink-subtle">{t('settings.themeHint')}</p></div>
              <Segmented value={theme} onChange={(v) => { setTheme(v); persistPref({ theme: v }); }} options={[
                { value: 'light', label: <span className="inline-flex items-center gap-1.5"><Sun className="h-3.5 w-3.5" />{t('settings.light')}</span> },
                { value: 'dark', label: <span className="inline-flex items-center gap-1.5"><Moon className="h-3.5 w-3.5" />{t('settings.dark')}</span> },
                { value: 'system', label: <span className="inline-flex items-center gap-1.5"><Monitor className="h-3.5 w-3.5" />{t('settings.system')}</span> },
              ]} />
            </div>
          </div>
        </Panel>

        {role === 'admin' && (
          <Panel title={t('settings.attendancePolicy')} eyebrow={t('settings.adminOnly')}>
            <form onSubmit={saveApp} className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-3">
                <Field label={t('settings.defaultDuration')} hint="5–240">{(id) => <Input id={id} type="number" min={5} max={240} value={form.defaultDurationMinutes} onChange={(e) => setForm({ ...form, defaultDurationMinutes: e.target.value })} />}</Field>
                <Field label={t('settings.defaultRotation')} hint="10–120">{(id) => <Input id={id} type="number" min={10} max={120} value={form.defaultRotationSeconds} onChange={(e) => setForm({ ...form, defaultRotationSeconds: e.target.value })} />}</Field>
                <Field label={t('settings.minAttendance')} hint="0–100">{(id) => <Input id={id} type="number" min={0} max={100} value={form.minAttendancePercent} onChange={(e) => setForm({ ...form, minAttendancePercent: e.target.value })} />}</Field>
              </div>
              <Button type="submit" loading={busy}>{t('common.save')}</Button>
            </form>
          </Panel>
        )}

        <Panel title={t('settings.system')}>
          <dl className="divide-y divide-line text-sm">
            {[
              [t('settings.university'), env.universityName[locale]],
              [t('settings.timezone'), env.timezone],
              [t('settings.version'), '1.0.0'],
            ].map(([k, v]) => (
              <div key={k} className="flex justify-between gap-4 py-2.5"><dt className="text-ink-muted">{k}</dt><dd className="num font-medium" dir="ltr">{v}</dd></div>
            ))}
          </dl>
        </Panel>
      </div>
    </>
  );
}
