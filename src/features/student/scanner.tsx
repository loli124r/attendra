'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { CheckCircle2, XCircle, Camera, RefreshCw, Loader2, SwitchCamera } from 'lucide-react';
import { api, errorReason, type CheckInResult } from '@/lib/api';
import { looksLikeToken } from '@/lib/qr-token';
import { fmtTime } from '@/lib/format';
import { useI18n } from '@/providers/i18n-provider';
import { useErrorText } from '@/hooks/use-error-text';
import { Button } from '@/components/ui/button';

type Phase = 'idle' | 'scanning' | 'submitting' | 'success' | 'error';

/** Accepts either the raw token or the URL encoded in the QR (…/student/scan?t=TOKEN). */
function extractToken(text: string): string | null {
  const v = text.trim();
  if (looksLikeToken(v)) return v;
  try {
    const t = new URL(v).searchParams.get('t');
    if (t && looksLikeToken(t)) return t;
  } catch {}
  return null;
}

export function Scanner() {
  const { t, locale, pick } = useI18n();
  const errText = useErrorText();
  const params = useSearchParams();
  const router = useRouter();
  const [phase, setPhase] = useState<Phase>('idle');
  const [result, setResult] = useState<CheckInResult | null>(null);
  const [error, setError] = useState<{ reason: string; text: string } | null>(null);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [cameras, setCameras] = useState<Array<{ id: string; label: string }>>([]);
  const [camIdx, setCamIdx] = useState(0);
  const scannerRef = useRef<import('html5-qrcode').Html5Qrcode | null>(null);
  const lockRef = useRef(false);
  const regionId = 'attendra-qr-region';

  const stop = useCallback(async () => {
    const s = scannerRef.current;
    if (s?.isScanning) await s.stop().catch(() => undefined);
  }, []);

  const submit = useCallback(async (token: string) => {
    if (lockRef.current) return;
    lockRef.current = true;
    setPhase('submitting');
    await stop();
    if (navigator.vibrate) navigator.vibrate(40);
    try {
      const res = await api.markAttendance({ token });
      setResult(res);
      setPhase('success');
      if (navigator.vibrate) navigator.vibrate([30, 60, 30]);
    } catch (e) {
      const reason = errorReason(e);
      setError({ reason, text: errText(reason) });
      setPhase('error');
    } finally {
      lockRef.current = false;
    }
  }, [stop, errText]);

  const start = useCallback(async (index = camIdx) => {
    setCameraError(null);
    setError(null);
    setResult(null);
    if (typeof window !== 'undefined' && !window.isSecureContext) {
      setCameraError(t('scan.insecure'));
      return;
    }
    try {
      const { Html5Qrcode, Html5QrcodeSupportedFormats } = await import('html5-qrcode');
      if (!scannerRef.current) scannerRef.current = new Html5Qrcode(regionId, { formatsToSupport: [Html5QrcodeSupportedFormats.QR_CODE], verbose: false });
      await stop();
      let list = cameras;
      if (!list.length) {
        list = (await Html5Qrcode.getCameras()).map((c) => ({ id: c.id, label: c.label }));
        setCameras(list);
      }
      const back = list.findIndex((c) => /back|rear|environment|خلف/i.test(c.label));
      const chosen = list[index] ?? list[back >= 0 ? back : list.length - 1];
      setPhase('scanning');
      await scannerRef.current.start(
        chosen ? chosen.id : { facingMode: 'environment' },
        { fps: 12, qrbox: (w, h) => { const s = Math.floor(Math.min(w, h) * 0.72); return { width: s, height: s }; }, aspectRatio: 1 },
        (text) => {
          const token = extractToken(text);
          if (token) submit(token);
        },
        () => undefined,
      );
    } catch (e) {
      const msg = String((e as Error)?.message || e);
      setCameraError(/permission|NotAllowed/i.test(msg) ? t('scan.permissionDenied') : /NotFound|no camera/i.test(msg) ? t('scan.noCamera') : t('scan.cameraFailed'));
      setPhase('idle');
    }
  }, [cameras, camIdx, stop, submit, t]);

  // Deep link from a phone's native camera: /student/scan?t=TOKEN
  useEffect(() => {
    const tk = params.get('t');
    if (tk && looksLikeToken(tk)) {
      router.replace('/student/scan');
      submit(tk);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => () => { stop(); }, [stop]);

  const switchCamera = () => {
    const next = (camIdx + 1) % Math.max(cameras.length, 1);
    setCamIdx(next);
    start(next);
  };

  return (
    <div className="mx-auto max-w-md">
      <div className="mb-6 text-center">
        <p className="eyebrow mb-2">{t('nav.scan')}</p>
        <h1 className="text-[24px] font-semibold">{t('scan.title')}</h1>
        <p className="mt-1.5 text-sm text-ink-muted">{t('scan.subtitle')}</p>
      </div>

      <div className="relative overflow-hidden rounded-xl border border-line bg-navy shadow-card">
        <div className="relative aspect-square">
          <div id={regionId} className="absolute inset-0 [&_video]:h-full [&_video]:w-full [&_video]:object-cover" />
          {phase === 'scanning' && (
            <div className="pointer-events-none absolute inset-[14%]">
              {['start-0 top-0 border-s-4 border-t-4 rounded-ss-xl', 'end-0 top-0 border-e-4 border-t-4 rounded-se-xl', 'start-0 bottom-0 border-s-4 border-b-4 rounded-es-xl', 'end-0 bottom-0 border-e-4 border-b-4 rounded-ee-xl'].map((c) => (
                <span key={c} className={`absolute h-10 w-10 border-primary ${c}`} />
              ))}
              <span className="absolute inset-x-4 top-1/2 h-0.5 animate-pulse-dot bg-primary/70 shadow-[0_0_12px_rgb(var(--primary))]" />
            </div>
          )}

          {phase === 'idle' && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 p-8 text-center text-white">
              <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-white/10"><Camera className="h-8 w-8" /></div>
              {cameraError ? <p className="text-sm text-white/75">{cameraError}</p> : <p className="text-sm text-white/60">{t('scan.ready')}</p>}
              <Button size="lg" onClick={() => start()}>{cameraError ? t('common.retry') : t('scan.openCamera')}</Button>
            </div>
          )}
          {phase === 'submitting' && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-navy/90 text-white">
              <Loader2 className="h-10 w-10 animate-spin text-primary" />
              <p className="text-sm">{t('scan.verifying')}</p>
            </div>
          )}
          {phase === 'success' && result && (
            <div className="absolute inset-0 flex animate-fade-in flex-col items-center justify-center gap-3 bg-success p-8 text-center text-white">
              <CheckCircle2 className="h-20 w-20 animate-pop" strokeWidth={1.6} />
              <p className="text-2xl font-semibold">{t('scan.success')}</p>
              <p className="text-[15px] font-medium">{pick(result.subjectNameAr, result.subjectNameEn)}</p>
              <p className="text-sm text-white/80">{result.doctorName} · {t('common.section')} {result.sectionName}</p>
              <p className="num mt-2 rounded-md bg-white/15 px-3 py-1 text-sm">{fmtTime(result.checkedInAt, locale)}</p>
            </div>
          )}
          {phase === 'error' && error && (
            <div className="absolute inset-0 flex animate-fade-in flex-col items-center justify-center gap-3 bg-navy p-8 text-center text-white">
              <XCircle className={`h-16 w-16 ${error.reason === 'already_marked' ? 'text-warning' : 'text-danger'}`} strokeWidth={1.6} />
              <p className="text-lg font-semibold">{error.reason === 'already_marked' ? t('scan.alreadyTitle') : t('scan.failed')}</p>
              <p className="max-w-xs text-sm text-white/70">{error.text}</p>
            </div>
          )}
        </div>
      </div>

      <div className="mt-4 flex justify-center gap-2">
        {phase === 'scanning' && cameras.length > 1 && <Button variant="outline" icon={<SwitchCamera className="h-4 w-4" />} onClick={switchCamera}>{t('scan.switchCamera')}</Button>}
        {phase === 'scanning' && <Button variant="ghost" onClick={async () => { await stop(); setPhase('idle'); }}>{t('common.cancel')}</Button>}
        {(phase === 'error') && <Button icon={<RefreshCw className="h-4 w-4" />} onClick={() => start()}>{t('scan.tryAgain')}</Button>}
        {phase === 'success' && <Link href="/student/history" className="inline-flex h-9 items-center rounded-md border border-line-strong bg-surface px-3.5 text-sm font-medium transition-colors duration-200 hover:bg-surface-2">{t('nav.history')}</Link>}
      </div>
      <p className="mt-6 text-center text-xs leading-5 text-ink-subtle">{t('scan.privacy')}</p>
    </div>
  );
}
