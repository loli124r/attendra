import { NextResponse } from 'next/server';
import { getAuth } from 'firebase-admin/auth';
import { adminApp } from '@/server/lib/admin';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Configuration self-check. Reveals no secrets — only whether the server key works and matches the web config. */
export async function GET() {
  const publicProjectId = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || null;
  const out: Record<string, unknown> = {
    publicConfig: !!process.env.NEXT_PUBLIC_FIREBASE_API_KEY && !!publicProjectId,
    publicProjectId,
    serviceAccountEnv: !!(process.env.FIREBASE_SERVICE_ACCOUNT_BASE64 || process.env.FIREBASE_SERVICE_ACCOUNT),
    // Shape hints only (no secret content): length and what it starts with.
    serviceAccountEnvLength: (process.env.FIREBASE_SERVICE_ACCOUNT_BASE64 || process.env.FIREBASE_SERVICE_ACCOUNT || '').trim().length,
    serviceAccountEnvStartsWith: (process.env.FIREBASE_SERVICE_ACCOUNT_BASE64 || process.env.FIREBASE_SERVICE_ACCOUNT || '').trim().slice(0, 2),
  };
  try {
    const app = adminApp();
    out.serverProjectId = app.options.projectId || null;
    out.projectsMatch = out.serverProjectId === publicProjectId;
    await getAuth(app).listUsers(1);
    out.serverKeyWorks = true;
  } catch (e) {
    out.serverKeyWorks = false;
    out.error = `${(e as { code?: string }).code || ''} ${(e as Error).message || e}`.trim();
  }
  out.ok = out.publicConfig === true && out.serverKeyWorks === true && out.projectsMatch === true;
  return NextResponse.json(out, { headers: { 'Cache-Control': 'no-store' } });
}
