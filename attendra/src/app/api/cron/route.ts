import { NextResponse, type NextRequest } from 'next/server';
import { sweepExpiredSessions } from '@/server/scheduled';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Optional: point a free cron service (or Vercel Cron) here with ?key=CRON_SECRET or Bearer header. */
export async function GET(request: NextRequest) {
  const secret = process.env.CRON_SECRET;
  const given = request.nextUrl.searchParams.get('key') || request.headers.get('authorization')?.replace('Bearer ', '');
  if (!secret || given !== secret) return NextResponse.json({ error: 'forbidden' }, { status: 403 });
  const closed = await sweepExpiredSessions();
  return NextResponse.json({ closed });
}
