import { fail } from './errors';

type Obj = Record<string, unknown>;

export function asObject(v: unknown): Obj {
  if (!v || typeof v !== 'object' || Array.isArray(v)) fail('invalid-argument', 'invalid_payload', 'Invalid payload.');
  return v as Obj;
}

export function str(o: Obj, key: string, opts: { min?: number; max?: number; pattern?: RegExp } = {}): string {
  const v = o[key];
  if (typeof v !== 'string') fail('invalid-argument', `invalid_${key}`, `${key} is required.`);
  const s = v.trim();
  const { min = 1, max = 200, pattern } = opts;
  if (s.length < min || s.length > max) fail('invalid-argument', `invalid_${key}`, `${key} must be ${min}-${max} characters.`);
  if (pattern && !pattern.test(s)) fail('invalid-argument', `invalid_${key}`, `${key} has an invalid format.`);
  return s;
}

export function optStr(o: Obj, key: string, opts: { max?: number; pattern?: RegExp } = {}): string | null {
  const v = o[key];
  if (v === undefined || v === null || (typeof v === 'string' && v.trim() === '')) return null;
  return str(o, key, { min: 1, ...opts });
}

export function int(o: Obj, key: string, min: number, max: number, fallback?: number): number {
  const v = o[key];
  if ((v === undefined || v === null) && fallback !== undefined) return fallback;
  if (typeof v !== 'number' || !Number.isInteger(v)) fail('invalid-argument', `invalid_${key}`, `${key} must be an integer.`);
  return Math.min(max, Math.max(min, v));
}

export function strArray(o: Obj, key: string, maxItems = 50): string[] {
  const v = o[key];
  if (!Array.isArray(v)) fail('invalid-argument', `invalid_${key}`, `${key} must be a list.`);
  const out = Array.from(new Set(v.filter((x): x is string => typeof x === 'string' && x.length > 0 && x.length <= 128)));
  if (out.length > maxItems) fail('invalid-argument', `invalid_${key}`, `${key} has too many items.`);
  return out;
}

export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const UNIVERSITY_ID_RE = /^[A-Za-z0-9_-]{3,32}$/;
export const PASSWORD_MIN = 8;
