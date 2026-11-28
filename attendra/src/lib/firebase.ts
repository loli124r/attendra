import { initializeApp, getApps, type FirebaseApp } from 'firebase/app';
import { getAuth, connectAuthEmulator, type Auth } from 'firebase/auth';
import { getFirestore, connectFirestoreEmulator, type Firestore } from 'firebase/firestore';
import { env } from './env';

/** True when the web config from .env.local is present (values are inlined at server start). */
export const firebaseConfigured =
  typeof env.firebase.apiKey === 'string' && env.firebase.apiKey.startsWith('AIza') &&
  !!env.firebase.projectId && !!env.firebase.appId && !!env.firebase.authDomain;

let app: FirebaseApp;
let auth: Auth;
let db: Firestore;

function init() {
  if (auth) return;
  if (!firebaseConfigured) throw new Error('ATTENDRA: Firebase is not configured. Create .env.local (npm run setup-env) and restart the dev server.');
  const existing = getApps()[0];
  app = existing ?? initializeApp(env.firebase);
  auth = getAuth(app);
  db = getFirestore(app);
  if (env.useEmulators && !existing && typeof window !== 'undefined') {
    connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
    connectFirestoreEmulator(db, '127.0.0.1', 8080);
  }
}

export function fb() {
  init();
  return { app, auth, db };
}
