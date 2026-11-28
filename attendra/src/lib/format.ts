import type { Timestamp } from 'firebase/firestore';
import { env } from './env';
import type { Locale } from './types';

const tz = env.timezone;
const loc = (l: Locale) => (l === 'ar' ? 'ar-IQ-u-nu-latn' : 'en-GB');

export function toDate(v: Timestamp | Date | number | null | undefined): Date | null {
  if (!v) return null;
  if (v instanceof Date) return v;
  if (typeof v === 'number') return new Date(v);
  return v.toDate();
}

export function fmtTime(v: Timestamp | Date | number | null | undefined, l: Locale): string {
  const d = toDate(v);
  return d ? new Intl.DateTimeFormat(loc(l), { timeZone: tz, hour: '2-digit', minute: '2-digit' }).format(d) : '—';
}

export function fmtDateTime(v: Timestamp | Date | number | null | undefined, l: Locale): string {
  const d = toDate(v);
  return d ? new Intl.DateTimeFormat(loc(l), { timeZone: tz, dateStyle: 'medium', timeStyle: 'short' }).format(d) : '—';
}

/** "2026-11-27" → localized long date */
export function fmtLectureDate(ymd: string, l: Locale, style: 'medium' | 'long' | 'short' = 'medium'): string {
  if (!ymd) return '—';
  const [y, m, d] = ymd.split('-').map(Number);
  return new Intl.DateTimeFormat(loc(l), { timeZone: 'UTC', dateStyle: style }).format(new Date(Date.UTC(y, m - 1, d)));
}

export function todayYmd(d = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
}

export function addDaysYmd(ymd: string, days: number): string {
  const [y, m, d] = ymd.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return dt.toISOString().slice(0, 10);
}

export function monthRange(ym: string): [string, string] {
  const [y, m] = ym.split('-').map(Number);
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return [`${ym}-01`, `${ym}-${String(last).padStart(2, '0')}`];
}

export function pct(part: number, total: number): number {
  return total > 0 ? Math.round((part / total) * 1000) / 10 : 0;
}

export function fmtNumber(n: number, l: Locale): string {
  return new Intl.NumberFormat(loc(l)).format(n);
}

export function mmss(ms: number): string {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

export function initials(name: string): string {
  return name.trim().split(/\s+/).slice(0, 2).map((p) => p[0]).join('').toUpperCase();
}

export function cn(...parts: Array<string | false | null | undefined>): string {
  return parts.filter(Boolean).join(' ');
}
