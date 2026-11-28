'use client';

import { Suspense, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { signInWithEmailAndPassword, sendPasswordResetEmail } from 'firebase/auth';
import { Eye, EyeOff, ArrowRight, ShieldCheck, QrCode, FileSpreadsheet } from 'lucide-react';
import { fb } from '@/lib/firebase';
import { env } from '@/lib/env';
import { errorReason } from '@/lib/api';
import { useAuth, homeFor } from '@/providers/auth-provider';
import { useI18n } from '@/providers/i18n-provider';
import { useToast } from '@/providers/toast-provider';
import { Button } from '@/components/ui/button';
import { Input, Field } from '@/components/ui/field';
import { Dialog } from '@/components/ui/dialog';
import { Wordmark } from '@/components/shared/logo';
import { TopbarControls } from '@/components/layout/app-shell';
import { useErrorText } from '@/hooks/use-error-text';

function toEmail(identifier: string) {
  const v = identifier.trim();
  return v.includes('@') ? v.toLowerCase() : `${v.toLowerCase()}@${env.studentEmailDomain}`;
}

function LoginInner() {
  const { t, locale } = useI18n();
  const errText = useErrorText();
  const toast = useToast();
  const router = useRouter();
  const params = useSearchParams();
  const { user, role, loading } = useAuth();
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [resetOpen, setResetOpen] = useState(false);
  const [resetEmail, setResetEmail] = useState('');
  const [resetBusy, setResetBusy] = useState(false);

  useEffect(() => {
    if (!loading && user && role) {
      const next = params.get('next');
      router.replace(next && next.startsWith('/') && !next.startsWith('//') ? next : homeFor(role));
    }
  }, [loading, user, role, router, params]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!identifier.trim() || !password) return setError(t('auth.fillAll'));
    setBusy(true);
    setError(null);
    try {
      await signInWithEmailAndPassword(fb().auth, toEmail(identifier), password);
    } catch (err) {
      setError(errText(errorReason(err)));
    } finally {
      setBusy(false);
    }
  }

  async function sendReset(e: React.FormEvent) {
    e.preventDefault();
    if (!resetEmail.includes('@')) return toast('error', t('auth.resetNeedsEmail'));
    setResetBusy(true);
    try {
      fb().auth.languageCode = locale;
      await sendPasswordResetEmail(fb().auth, resetEmail.trim());
    } catch {
      // Same response whether or not the account exists (prevents account enumeration).
    } finally {
      setResetBusy(false);
      setResetOpen(false);
      toast('success', t('auth.resetSent'), t('auth.resetSentBody'));
    }
  }

  return (
    <div className="grid min-h-screen lg:grid-cols-[1.05fr_1fr]">
      <aside className="grid-paper relative hidden flex-col justify-between overflow-hidden bg-navy p-12 text-white lg:flex">
        <div className="absolute -end-40 -top-40 h-[480px] w-[480px] rounded-full bg-primary/20 blur-[120px]" />
        <div className="absolute -bottom-32 start-10 h-[300px] w-[300px] rounded-full bg-violet/15 blur-[100px]" />
        <Wordmark light className="relative" />
        <div className="relative max-w-lg">
          <p className="mb-5 text-[12px] font-semibold uppercase tracking-[0.2em] text-primary">{env.universityName[locale]}</p>
          <h1 className="text-[40px] font-semibold leading-[1.15] tracking-[-0.02em]">{t('login.heroTitle')}</h1>
          <p className="mt-5 text-[15px] leading-7 text-white/60">{t('login.heroBody')}</p>
          <ul className="mt-10 space-y-0 border-t border-white/10">
            {[
              { icon: QrCode, k: 'login.point1' as const },
              { icon: ShieldCheck, k: 'login.point2' as const },
              { icon: FileSpreadsheet, k: 'login.point3' as const },
            ].map(({ icon: Icon, k }, i) => (
              <li key={k} className="flex items-center gap-4 border-b border-white/10 py-4 text-[14px] text-white/75">
                <span className="num w-6 text-[12px] text-white/35">0{i + 1}</span>
                <Icon className="h-[18px] w-[18px] text-primary" strokeWidth={1.8} />
                {t(k)}
              </li>
            ))}
          </ul>
        </div>
        <p className="relative text-[12px] text-white/35">© {new Date().getFullYear()} ATTENDRA · {t('brand.tagline')}</p>
      </aside>

      <main className="flex flex-col">
        <div className="flex items-center justify-between px-5 py-4 sm:px-8">
          <Wordmark className="lg:invisible" />
          <TopbarControls />
        </div>
        <div className="flex flex-1 items-center justify-center px-5 pb-16 sm:px-8">
          <div className="w-full max-w-[380px] animate-pop">
            <p className="eyebrow mb-3">{t('login.eyebrow')}</p>
            <h2 className="text-[26px] font-semibold tracking-[-0.01em] text-ink">{t('login.title')}</h2>
            <p className="mt-2 text-sm leading-6 text-ink-muted">{t('login.subtitle')}</p>

            <form onSubmit={submit} className="mt-8 space-y-4" noValidate>
              <Field label={t('login.identifier')} hint={t('login.identifierHint')}>
                {(id) => (
                  <Input id={id} autoComplete="username" inputMode="email" dir="ltr" className="h-11 text-start" value={identifier}
                    onChange={(e) => setIdentifier(e.target.value)} placeholder="202312345 / name@uni.edu" />
                )}
              </Field>
              <Field label={t('login.password')}>
                {(id) => (
                  <div className="relative" dir="ltr">
                    <Input id={id} type={show ? 'text' : 'password'} autoComplete="current-password" dir="ltr" className="h-11 pe-10"
                      value={password} onChange={(e) => setPassword(e.target.value)} />
                    <button type="button" onClick={() => setShow((s) => !s)} className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1.5 text-ink-subtle hover:text-ink"
                      aria-label={show ? t('login.hidePassword') : t('login.showPassword')}>
                      {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                )}
              </Field>
              {error && <p role="alert" className="rounded-md border border-danger/25 bg-danger/5 px-3 py-2 text-[13px] text-danger">{error}</p>}
              <Button type="submit" size="lg" className="w-full" loading={busy}>
                {t('login.submit')}
                {!busy && <ArrowRight className="flip-rtl h-4 w-4" />}
              </Button>
            </form>
            <button onClick={() => setResetOpen(true)} className="mt-5 text-[13px] font-medium text-primary transition-colors duration-200 hover:text-primary/80">
              {t('login.forgot')}
            </button>
          </div>
        </div>
      </main>

      <Dialog open={resetOpen} onClose={() => setResetOpen(false)} title={t('auth.resetTitle')} description={t('auth.resetBody')} size="sm"
        footer={<><Button variant="ghost" onClick={() => setResetOpen(false)}>{t('common.cancel')}</Button><Button loading={resetBusy} onClick={sendReset}>{t('auth.sendReset')}</Button></>}>
        <form onSubmit={sendReset}>
          <Field label={t('common.email')}>{(id) => <Input id={id} type="email" dir="ltr" value={resetEmail} onChange={(e) => setResetEmail(e.target.value)} />}</Field>
          <p className="mt-3 text-xs leading-5 text-ink-subtle">{t('auth.resetStudentNote')}</p>
        </form>
      </Dialog>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense>
      <LoginInner />
    </Suspense>
  );
}
