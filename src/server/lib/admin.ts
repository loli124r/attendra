import { cert, getApps, initializeApp, type App } from 'firebase-admin/app';
import { getAuth, type Auth } from 'firebase-admin/auth';
import { getFirestore, FieldValue, Timestamp, type Firestore } from 'firebase-admin/firestore';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ApiError } from './errors';

type SA = { project_id?: string; client_email?: string; private_key?: string; type?: string };

/** Fallback: find a service-account key JSON in the project folder
 *  (handles Windows names like "service-account.json.json" or the original download name). */
function findKeyFile(): SA | null {
  const dir = process.cwd();
  let names: string[] = [];
  try { names = readdirSync(dir); } catch { return null; }
  const candidates = names
    .filter((n) => /\.json$/i.test(n) && !/^(package|package-lock|tsconfig|firebase|firestore\.indexes)\.json$/i.test(n))
    .sort((a, b) => Number(b.startsWith('service-account')) - Number(a.startsWith('service-account')));
  for (const n of candidates) {
    try {
      const j = JSON.parse(readFileSync(join(dir, n), 'utf8')) as SA;
      if (j.type === 'service_account' && j.client_email && j.private_key) return j;
    } catch { /* not a key file */ }
  }
  return null;
}

/**
 * Firebase Admin SDK, initialised lazily on the server only.
 * Credentials come from FIREBASE_SERVICE_ACCOUNT_BASE64 (preferred) or the
 * FIREBASE_PROJECT_ID / FIREBASE_CLIENT_EMAIL / FIREBASE_PRIVATE_KEY trio.
 * They are never sent to the browser (no NEXT_PUBLIC_ prefix).
 */
export function adminApp(): App {
  const existing = getApps()[0];
  if (existing) return existing;
  let creds: { projectId?: string; clientEmail?: string; privateKey?: string } | null = null;
  // Accepts either base64 of the key file OR the raw JSON pasted as-is.
  const rawEnv = (process.env.FIREBASE_SERVICE_ACCOUNT_BASE64 || process.env.FIREBASE_SERVICE_ACCOUNT || '').trim();
  if (rawEnv) {
    const v = rawEnv.replace(/^["']|["']$/g, '').trim();
    let j: SA | null = null;
    try {
      j = v.startsWith('{') ? JSON.parse(v) : JSON.parse(Buffer.from(v.replace(/\s+/g, ''), 'base64').toString('utf8'));
    } catch {
      j = null;
    }
    if (!j?.client_email || !j.private_key) {
      throw new ApiError(500, 'server_not_configured', 'FIREBASE_SERVICE_ACCOUNT_BASE64 is not valid. Paste the full content of service-account.json (the JSON) as its value, then redeploy.');
    }
    creds = { projectId: j.project_id, clientEmail: j.client_email, privateKey: j.private_key };
  } else if (process.env.FIREBASE_CLIENT_EMAIL && process.env.FIREBASE_PRIVATE_KEY) {
    creds = {
      projectId: process.env.FIREBASE_PROJECT_ID || process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
      clientEmail: process.env.FIREBASE_CLIENT_EMAIL,
      privateKey: process.env.FIREBASE_PRIVATE_KEY.replace(/\\n/g, '\n'),
    };
  } else {
    const j = findKeyFile();
    if (j) creds = { projectId: j.project_id, clientEmail: j.client_email, privateKey: j.private_key };
  }
  if (!creds?.clientEmail || !creds.privateKey) {
    throw new ApiError(500, 'server_not_configured', 'Server credentials missing: set FIREBASE_SERVICE_ACCOUNT_BASE64 in .env.local (npm run setup-env).');
  }
  return initializeApp({ credential: cert(creds), projectId: creds.projectId });
}

function lazy<T extends object>(get: () => T): T {
  return new Proxy({} as T, {
    get(_t, prop) {
      const real = get() as Record<string | symbol, unknown>;
      const v = real[prop];
      return typeof v === 'function' ? (v as (...a: unknown[]) => unknown).bind(real) : v;
    },
  });
}

export const db: Firestore = lazy(() => getFirestore(adminApp()));
export const auth: Auth = lazy(() => getAuth(adminApp()));
export { FieldValue, Timestamp };

export const COL = {
  users: 'users',
  students: 'students',
  doctors: 'doctors',
  departments: 'departments',
  stages: 'stages',
  sections: 'sections',
  subjects: 'subjects',
  enrollments: 'enrollments',
  sessions: 'attendance_sessions',
  records: 'attendance_records',
  registry: 'id_registry',
  settings: 'settings',
} as const;

export const enrollmentId = (subjectId: string, studentUid: string) => `${subjectId}_${studentUid}`;
export const recordId = (sessionId: string, studentUid: string) => `${sessionId}_${studentUid}`;
