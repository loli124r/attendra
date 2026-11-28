// Bootstraps the first administrator account.
// Usage (service-account.json must be in the project folder):
//   npm run create-admin -- admin@university.edu "Full Name" "StrongPassword123"
// The service-account key never ships to the browser; keep it out of git.
import { readFileSync, existsSync } from 'node:fs';
import { initializeApp, applicationDefault, cert } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore, FieldValue } from 'firebase-admin/firestore';

const [email, name, password] = process.argv.slice(2);
if (!email || !name || !password || password.length < 8) {
  console.error('Usage: node scripts/create-admin.mjs <email> "<full name>" <password (8+ chars)>');
  process.exit(1);
}

import { readdirSync as __rd, readFileSync as __rf } from 'node:fs';
function findServiceAccount() {
  const names = __rd('.').filter((n) => /\.json$/i.test(n) && !/^(package|package-lock|tsconfig|firebase|firestore\.indexes)\.json$/i.test(n))
    .sort((a, b) => Number(b.startsWith('service-account')) - Number(a.startsWith('service-account')));
  for (const n of names) {
    try { const j = JSON.parse(__rf(n, 'utf8')); if (j.type === 'service_account' && j.private_key) return n; } catch {}
  }
  return null;
}
const saPath = process.env.GOOGLE_APPLICATION_CREDENTIALS || './' + (findServiceAccount() || 'service-account.json');
if (!existsSync(saPath)) {
  console.error(`✗ ${saPath} not found. Download it from Firebase Console → Project settings → Service accounts → Generate new private key.`);
  process.exit(1);
}
initializeApp({ credential: process.env.GOOGLE_APPLICATION_CREDENTIALS ? applicationDefault() : cert(JSON.parse(readFileSync(saPath, 'utf8'))) });
const auth = getAuth();
const db = getFirestore();

let user;
try {
  user = await auth.getUserByEmail(email);
  await auth.updateUser(user.uid, { password, displayName: name, disabled: false });
  console.log('Existing user found, promoting to admin:', user.uid);
} catch {
  user = await auth.createUser({ email, password, displayName: name });
  console.log('Created user:', user.uid);
}
await auth.setCustomUserClaims(user.uid, { role: 'admin' });
await db.collection('users').doc(user.uid).set({
  uid: user.uid, role: 'admin', displayName: name, email: email.toLowerCase(), active: true,
  locale: 'ar', theme: 'system', createdAt: FieldValue.serverTimestamp(),
}, { merge: true });
await db.collection('settings').doc('app').set({ defaultDurationMinutes: 15, defaultRotationSeconds: 20, minAttendancePercent: 75 }, { merge: true });
console.log(`✓ ${email} is now an ATTENDRA administrator.`);
process.exit(0);
