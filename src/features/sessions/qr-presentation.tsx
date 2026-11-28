'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { doc } from 'firebase/firestore';
import { QRCodeSVG } from 'qrcode.react';
import { Maximize2, Minimize2, Square, Languages, ShieldCheck, Users } from 'lucide-react';
import { fb } from '@/lib/firebase';
import { env } from '@/lib/env';
import { api, errorReason } from '@/lib/api';
import { buildToken, importSecret, type QrKey } from '@/lib/qr-token';
import type { AttendanceSession } from '@/lib/types';
import { useLiveDoc } from '@/hooks/use-firestore';
import { useErrorText } from '@/hooks/use-error-text';
import { useI18n } from '@/providers/i18n-provider';
import { useLookups } from '@/providers/lookups-provider';
import { useToast } from '@/providers/toast-provider';
import { useConfirm } from '@/components/ui/dialog';
import { fmtLectureDate, mmss, pct, cn } from '@/lib/format';
import { LogoMark } from '@/components/shared/logo';
import { Spinner } from '@/components/ui/states';

export function QrPresentation({ sessionId }: { sessionId: string }) {
  const { t, locale, setLocale, pick } = useI18n();
  const errText = useErrorText();
  const toast = useToast();
  const confirm = useConfirm();
  const { depName, stageName } = useLookups();
  const session = useLiveDoc<AttendanceSession>(doc(fb().db, 'attendance_sessions', sessionId), `present:${sessionId}`);
  const s = session.data;

  const keyRef = useRef<QrKey | null>(null);
  const offsetRef = useRef(0);
  const rotationRef = useRef(20);
  const windowRef = useRef(-1);
  const [token, setToken] = useState('');
  const [now, setNow] = useState(Date.now());
  const [ctxError, setCtxError] = useState<string | null>(null);
  const [fullscreen, setFullscreen] = useState(false);
  const [pulse, setPulse] = useState(false);
  const lastCount = useRef<number | null>(null);

  const active = s?.status === 'active';

  // Fetch HMAC secret + server clock (once per active session).
  useEffect(() => {
    if (!active) return;
    let cancelled = false;
    (async () => {
      try {
        const sent = Date.now();
        const ctx = await api.getQrContext({ sessionId });
        const received = Date.now();
        if (cancelled) return;
        offsetRef.current = ctx.serverNow + (received - sent) / 2 - received;
        rotationRef.current = ctx.rotationSeconds;
        keyRef.current = await importSecret(ctx.secret);
        windowRef.current = -1;
        setCtxError(null);
      } catch (e) {
        if (!cancelled) setCtxError(errText(errorReason(e)));
      }
    })();
    return () => { cancelled = true; };
  }, [active, sessionId, errText]);

  // Rotate the token at each server-time window boundary.
  useEffect(() => {
    if (!active) return;
    const tick = async () => {
      const serverNow = Date.now() + offsetRef.current;
      setNow(serverNow);
      const key = keyRef.current;
      if (!key) return;
      const w = Math.floor(serverNow / (rotationRef.current * 1000));
      if (w !== windowRef.current) {
        windowRef.current = w;
        const tk = await buildToken(key, sessionId, w);
        setToken(tk);
      }
    };
    tick();
    const id = setInterval(tick, 250);
    return () => clearInterval(id);
  }, [active, sessionId]);

  // Pulse the counter when a new student checks in.
  const presentCount = s?.presentCount;
  useEffect(() => {
    if (presentCount === undefined) return;
    const prev = lastCount.current;
    lastCount.current = presentCount;
    if (prev !== null && presentCount > prev) {
      setPulse(true);
      const id = setTimeout(() => setPulse(false), 600);
      return () => clearTimeout(id);
    }
  }, [presentCount]);

  const toggleFs = useCallback(async () => {
    try {
      if (!document.fullscreenElement) await document.documentElement.requestFullscreen();
      else await document.exitFullscreen();
    } catch {}
  }, []);
  useEffect(() => {
    const onFs = () => setFullscreen(!!document.fullscreenElement);
    const onKey = (e: KeyboardEvent) => { if (e.key.toLowerCase() === 'f' && !(e.target instanceof HTMLInputElement)) toggleFs(); };
    document.addEventListener('fullscreenchange', onFs);
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('fullscreenchange', onFs); document.removeEventListener('keydown', onKey); };
  }, [toggleFs]);

  async function close() {
    if (!(await confirm({ title: t('session.close'), body: t('session.closeConfirm'), danger: true, confirmLabel: t('session.close') }))) return;
    try {
      await api.closeSession({ sessionId });
    } catch (e) {
      toast('error', errText(errorReason(e)));
    }
  }

  // Close automatically when the countdown ends (no server scheduler on the free plan).
  const autoClosed = useRef(false);
  const expiredNow = !!s && s.status === 'active' && s.expiresAt.toMillis() <= now;
  useEffect(() => {
    if (!expiredNow || autoClosed.current) return;
    autoClosed.current = true;
    api.closeSession({ sessionId }).catch(() => { autoClosed.current = false; });
  }, [expiredNow, sessionId]);

  if (session.loading) return <div className="flex min-h-screen items-center justify-center bg-navy"><Spinner className="text-white/60" /></div>;
  if (!s) return <div className="flex min-h-screen items-center justify-center bg-navy text-white/70">{t('session.notFound')}</div>;

  const rotMs = s.rotationSeconds * 1000;
  const remaining = s.expiresAt.toMillis() - now;
  const rotLeft = rotMs - (now % rotMs);
  const total = s.enrolledCount || 0;
  const qrValue = token ? `${typeof window !== 'undefined' ? window.location.origin : ''}/student/scan?t=${encodeURIComponent(token)}` : '';
  const expired = active && remaining <= 0;

  return (
    <div className="grid-paper relative flex min-h-screen flex-col bg-navy text-white" dir={locale === 'ar' ? 'rtl' : 'ltr'}>
      <header className="flex items-center justify-between gap-4 border-b border-white/[0.07] px-6 py-4 lg:px-10">
        <div className="flex items-center gap-3">
          <LogoMark />
          <div>
            <p className="text-[13px] font-bold tracking-[0.2em]">ATTENDRA</p>
            <p className="text-[11.5px] text-white/45">{env.universityName[locale]}</p>
          </div>
        </div>
        <div className="flex items-center gap-1">
          <button onClick={() => setLocale(locale === 'ar' ? 'en' : 'ar')} className="rounded-md p-2 text-white/50 transition-colors duration-200 hover:bg-white/10 hover:text-white" aria-label={t('settings.language')}><Languages className="h-5 w-5" /></button>
          <button onClick={toggleFs} className="rounded-md p-2 text-white/50 transition-colors duration-200 hover:bg-white/10 hover:text-white" aria-label={t('present.fullscreen')} title={`${t('present.fullscreen')} (F)`}>
            {fullscreen ? <Minimize2 className="h-5 w-5" /> : <Maximize2 className="h-5 w-5" />}
          </button>
          {active && <button onClick={close} className="ms-2 inline-flex items-center gap-2 rounded-md border border-white/15 px-3 py-1.5 text-[13px] text-white/80 transition-colors duration-200 hover:border-danger hover:bg-danger hover:text-white"><Square className="h-3.5 w-3.5" />{t('session.close')}</button>}
        </div>
      </header>

      <main className="grid flex-1 items-center gap-10 px-6 py-8 lg:grid-cols-[minmax(0,1fr)_minmax(320px,0.8fr)] lg:gap-16 lg:px-16">
        {/* QR */}
        <div className="flex justify-center">
          <div className="relative w-full max-w-[min(72vh,620px)]">
            <div className={cn('relative aspect-square rounded-2xl bg-white p-[6%] shadow-[0_30px_80px_-20px_rgb(0_0_0/.6)] transition-opacity duration-300', (!active || expired) && 'opacity-20')}>
              {qrValue && active ? (
                <QRCodeSVG value={qrValue} level="M" marginSize={0} bgColor="#ffffff" fgColor="#091026" style={{ width: '100%', height: '100%' }} aria-label={t('present.qrLabel')} />
              ) : (
                <div className="flex h-full items-center justify-center">{active && !ctxError && <Spinner className="h-8 w-8 text-navy/40" />}</div>
              )}
              {/* Scan-frame corners */}
              {['start-3 top-3 border-s-[3px] border-t-[3px] rounded-ss-lg', 'end-3 top-3 border-e-[3px] border-t-[3px] rounded-se-lg', 'start-3 bottom-3 border-s-[3px] border-b-[3px] rounded-es-lg', 'end-3 bottom-3 border-e-[3px] border-b-[3px] rounded-ee-lg'].map((c) => (
                <span key={c} className={cn('absolute h-7 w-7 border-primary', c)} />
              ))}
            </div>
            {active && !expired && (
              <div className="mt-5">
                <div className="h-1 overflow-hidden rounded-full bg-white/10">
                  <div className="h-full rounded-full bg-primary" style={{ width: `${(rotLeft / rotMs) * 100}%`, transition: 'width 250ms linear' }} />
                </div>
                <div className="mt-2 flex items-center justify-between text-[12px] text-white/45">
                  <span className="inline-flex items-center gap-1.5"><ShieldCheck className="h-3.5 w-3.5" />{t('present.rotating')}</span>
                  <span className="num">{Math.ceil(rotLeft / 1000)}s</span>
                </div>
              </div>
            )}
            {(!active || expired) && (
              <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                <p className="text-[28px] font-semibold">{t('present.closedTitle')}</p>
                <p className="mt-2 text-white/60">{t('present.closedBody', { present: s.presentCount, total })}</p>
              </div>
            )}
            {ctxError && active && <p className="mt-4 text-center text-sm text-danger">{ctxError}</p>}
          </div>
        </div>

        {/* Info */}
        <div className="space-y-8">
          <div>
            <div className="mb-4 flex items-center gap-2">
              {active && !expired ? (
                <span className="inline-flex items-center gap-2 rounded-full bg-primary/15 px-3 py-1 text-[12px] font-semibold text-primary"><span className="h-2 w-2 animate-pulse-dot rounded-full bg-primary" />{t('present.accepting')}</span>
              ) : (
                <span className="rounded-full bg-white/10 px-3 py-1 text-[12px] font-semibold text-white/60">{t('session.closed')}</span>
              )}
              <span className="num text-[13px] text-white/40">{s.subjectCode}</span>
            </div>
            <h1 className="text-[clamp(28px,3.4vw,52px)] font-semibold leading-[1.1] tracking-[-0.02em]">{pick(s.subjectNameAr, s.subjectNameEn)}</h1>
            {s.topic && <p className="mt-3 text-lg text-white/60">{s.topic}</p>}
            <dl className="mt-6 grid grid-cols-2 gap-x-6 gap-y-4 border-t border-white/10 pt-5 text-[14px]">
              <div><dt className="text-[12px] text-white/40">{t('common.doctor')}</dt><dd className="mt-0.5 font-medium">{s.doctorTitle ? `${s.doctorTitle} ` : ''}{s.doctorName}</dd></div>
              <div><dt className="text-[12px] text-white/40">{t('report.lectureDate')}</dt><dd className="mt-0.5 font-medium">{fmtLectureDate(s.lectureDate, locale, 'long')}</dd></div>
              <div><dt className="text-[12px] text-white/40">{t('common.department')}</dt><dd className="mt-0.5 font-medium">{depName(s.departmentId)}</dd></div>
              <div><dt className="text-[12px] text-white/40">{t('common.stage')} · {t('common.section')}</dt><dd className="mt-0.5 font-medium">{stageName(s.stageId)} · {s.sectionName}</dd></div>
            </dl>
          </div>

          <div className="grid grid-cols-2 overflow-hidden rounded-xl border border-white/10">
            <div className="border-e border-white/10 p-5">
              <p className="flex items-center gap-1.5 text-[12px] text-white/45"><Users className="h-3.5 w-3.5" />{t('stats.present')}</p>
              <p className={cn('num mt-2 text-[clamp(40px,5vw,72px)] font-semibold leading-none transition-transform duration-300', pulse && 'scale-110 text-success')}>
                {s.presentCount}<span className="text-[0.45em] text-white/35">/{total}</span>
              </p>
              <p className="num mt-2 text-[13px] text-white/45">{pct(s.presentCount, total)}%</p>
            </div>
            <div className="p-5">
              <p className="text-[12px] text-white/45">{t('session.remaining')}</p>
              <p className={cn('num mt-2 text-[clamp(40px,5vw,72px)] font-semibold leading-none', active && remaining < 60_000 && 'text-danger')}>{active ? mmss(remaining) : '00:00'}</p>
              <div className="mt-3 h-1 overflow-hidden rounded-full bg-white/10">
                <div className={cn('h-full rounded-full', remaining < 60_000 ? 'bg-danger' : 'bg-violet')} style={{ width: `${active ? Math.max(0, Math.min(100, (remaining / (s.durationMinutes * 60_000)) * 100)) : 0}%`, transition: 'width 1s linear' }} />
              </div>
            </div>
          </div>

          <ol className="space-y-2 text-[14px] text-white/55">
            {(['present.step1', 'present.step2', 'present.step3'] as const).map((k, i) => (
              <li key={k} className="flex gap-3"><span className="num text-white/30">0{i + 1}</span>{t(k)}</li>
            ))}
          </ol>
        </div>
      </main>
    </div>
  );
}
