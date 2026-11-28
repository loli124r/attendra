import { env } from '@/lib/env';

/** Shown instead of the app when .env.local is missing or incomplete. */
export function SetupRequired() {
  const checks: Array<[string, boolean]> = [
    ['NEXT_PUBLIC_FIREBASE_API_KEY', !!env.firebase.apiKey && env.firebase.apiKey.startsWith('AIza')],
    ['NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN', !!env.firebase.authDomain],
    ['NEXT_PUBLIC_FIREBASE_PROJECT_ID', !!env.firebase.projectId],
    ['NEXT_PUBLIC_FIREBASE_APP_ID', !!env.firebase.appId],
  ];
  return (
    <div className="flex min-h-screen items-center justify-center bg-canvas px-5 py-10" dir="rtl">
      <div className="panel w-full max-w-xl p-6 sm:p-8">
        <p className="eyebrow mb-2">ATTENDRA · إعداد</p>
        <h1 className="text-xl font-semibold text-ink">إعدادات Firebase غير موجودة</h1>
        <p className="mt-2 text-sm leading-6 text-ink-muted">
          الموقع شغّال لكنه لم يقرأ ملف <code dir="ltr" className="num inline-block rounded bg-surface-2 px-1">.env.local</code>. أكمل الخطوات التالية ثم أعد تشغيل الخادم.
        </p>
        <ol className="mt-5 space-y-3 text-sm leading-6 text-ink">
          <li><b>1.</b> الصق إعدادات <code dir="ltr" className="num inline-block">firebaseConfig</code> من Firebase Console في ملف <code dir="ltr" className="num inline-block">firebase-config.txt</code> داخل مجلد المشروع.</li>
          <li><b>2.</b> نفّذ في الطرفية: <code dir="ltr" className="num inline-block rounded bg-surface-2 px-1.5 py-0.5">npm run setup-env</code></li>
          <li><b>3.</b> أوقف الخادم بـ <code dir="ltr" className="num inline-block">Ctrl + C</code> ثم شغّله من جديد: <code dir="ltr" className="num inline-block rounded bg-surface-2 px-1.5 py-0.5">npm run dev</code></li>
        </ol>
        <div className="mt-6 rounded-md border border-line">
          {checks.map(([k, ok]) => (
            <div key={k} className="flex items-center justify-between border-b border-line px-4 py-2 text-[13px] last:border-b-0" dir="ltr">
              <code dir="ltr" className="num inline-block text-ink-muted">{k}</code>
              <span className={ok ? 'font-semibold text-success' : 'font-semibold text-danger'}>{ok ? '✓' : '✗ missing'}</span>
            </div>
          ))}
        </div>
        <p className="mt-4 text-xs leading-5 text-ink-subtle">
          تأكد أن اسم الملف بالضبط <code dir="ltr" className="num inline-block">.env.local</code> (وليس <code dir="ltr" className="num inline-block">.env.local.txt</code>) وأنه داخل مجلد <code dir="ltr" className="num inline-block">attendra</code> بجانب <code dir="ltr" className="num inline-block">package.json</code>.
        </p>
      </div>
    </div>
  );
}
