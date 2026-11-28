import Link from 'next/link';

export default function NotFound() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-3 px-6 text-center">
      <p className="num text-5xl font-semibold text-ink">404</p>
      <p className="text-sm text-ink-muted">Page not found · الصفحة غير موجودة</p>
      <Link href="/" className="mt-2 text-sm font-medium text-primary hover:underline">ATTENDRA</Link>
    </div>
  );
}
