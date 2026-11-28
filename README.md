# ATTENDRA — Smart University Attendance Platform

Dynamic-QR university attendance built on **Next.js 15 (App Router) + TypeScript + Tailwind** and **Firebase (Auth, Firestore)** — runs entirely on the free **Spark** plan. Server logic lives in Next.js API routes (`src/app/api/[fn]`) using the Admin SDK; no Cloud Functions, no Blaze. Arabic (RTL) and English (LTR), light and dark themes.

## How the QR attendance is secured

1. The doctor starts a session → `POST /api/startSession` (server route, Admin SDK) creates the session and a random 256-bit HMAC secret stored in `attendance_sessions/{id}/private/secret` (unreadable by any client).
2. The presentation screen calls `getQrContext` (owning doctor only) to receive the secret + server clock, then derives a token every _N_ seconds:
   `ATD1.<sessionId>.<window>.<HMAC-SHA256(secret, "sessionId.window")[0..22]>` where `window = floor(serverTime / rotation)`.
   The QR encodes `https://<app>/student/scan?t=<token>` so a phone's native camera also works.
3. The student scans → `markAttendance` validates **inside a Firestore transaction**:
   caller has the `student` custom claim · signature is valid (constant-time compare) · window is current or one previous (grace) · session is `active` and not expired · account is active · an enrollment exists for this subject **and** the session's section · no record exists yet.
4. The record ID is deterministic (`<sessionId>_<studentUid>`) and created with `tx.create`, so duplicates are impossible even under concurrent scans. Timestamps are `serverTimestamp()`.
5. The student is identified **only** by `request.auth.uid`. The QR carries no student data; names and statuses come from server-side documents.
6. On close (manual, automatic when the countdown ends on the doctor's screen, a throttled sweep on any staff request, or optionally `GET /api/cron?key=CRON_SECRET` from a free cron service) every enrolled student without a record gets an `absent` record, so reports always contain present **and** absent students.

Roles are Firebase Auth **custom claims** set only by the server routes. Firestore rules deny all client writes to accounts, subjects, enrollments, sessions and attendance — those go through the API routes (Admin SDK, ID token verified on every request). Admins may edit departments/stages/sections and the attendance policy directly, with schema-validated rules.

## Project structure

```
src/app/api/[fn]/       Single server endpoint dispatching to the handlers below
src/server/             accounts, subjects, sessions, attendance, sweep (+ lib/: admin SDK, guards, validation, HMAC, enrollment sync)
src/app/                Routes: /login, /(app)/admin|doctor|student/*, /profile, /settings, /present/[id]
src/features/           Page-level features (admin, doctor, student, sessions, records, analytics, reports, account)
src/components/         ui/ (design system) · layout/ (shell, nav, guard) · charts/ · shared/
src/providers/          auth, i18n, theme, toast, lookups (realtime reference data)
src/lib/                firebase client, typed callable API, models, Excel, QR token, formatting
src/i18n/               en.ts / ar.ts (type-checked for parity)
firestore.rules         Security rules
firestore.indexes.json  Composite indexes for every query in the app
scripts/create-admin.mjs  Bootstrap the first administrator
```

### Firestore collections
`users`, `students`, `doctors`, `departments`, `stages`, `sections`, `subjects`, `enrollments`, `attendance_sessions` (+ `private/secret`), `attendance_records`, `settings/app`, `id_registry` (server-only uniqueness of university/employee IDs).

Enrollment model: a subject is taught to a **stage** and a set of **sections**; every active student of those sections is enrolled automatically (`enrollments/{subjectId}_{studentUid}`), kept in sync whenever a subject or student changes.

## Setup (free — Spark plan)

**Requirements:** Node 22 and the Firebase CLI (`npm i -g firebase-tools`). No billing account needed.

1. **Firebase console:** create a project (keep the free Spark plan), enable *Authentication → Email/Password*, create a *Firestore* database, and register a *Web app*.
2. **Put two files in the project folder:**
   * `firebase-config.txt` — paste the `firebaseConfig = {...}` snippet from *Project settings → Your apps*.
   * `service-account.json` — *Project settings → Service accounts → Generate new private key*. **Never share or commit it.**
3. **Generate `.env.local`:**
   ```bash
   npm install
   npm run setup-env -- "اسم الجامعة" "University Name"
   ```
4. **Deploy rules and indexes** (free on Spark):
   ```bash
   firebase login
   firebase deploy --only firestore
   ```
   Index builds take a few minutes the first time.
5. **Create the first admin:**
   ```bash
   npm run create-admin -- admin@uni.edu "Admin Name" "StrongPass123"
   ```
6. **Run:** `npm run dev` → http://localhost:3000. Restart after any `.env.local` change.

### Deploy for phones (HTTPS, free)
Camera access needs HTTPS. Push the project to GitHub (the `.gitignore` already excludes the secrets), import it in **Vercel** (free Hobby plan), and copy **every** line of `.env.local` into *Settings → Environment Variables* (including `FIREBASE_SERVICE_ACCOUNT_BASE64`). Then add the Vercel domain under *Firebase → Authentication → Settings → Authorized domains*.
Optional: point a free cron service (e.g. cron-job.org) at `https://<domain>/api/cron?key=<CRON_SECRET>` every few minutes so forgotten sessions close even when nobody has the app open.

### Free-tier limits
Spark gives about 50k document reads and 20k writes per day. If exceeded, Firestore pauses until the next day — nothing is ever charged.

## First-run order
1. **Departments & Stages** → add departments (with codes, e.g. `CS`), stages (levels 1–n) and sections (`A`, `B`…).
2. **Doctors** → create accounts (credentials are shown once).
3. **Subjects** → set stage, sections and assigned doctors (enrollments sync automatically).
4. **Students** → add individually or **Import Excel** (download the template; columns `universityId, fullName, departmentCode, stageLevel, sectionName, email, phone`). Download the generated credentials file right after the import.
5. Doctors start sessions from **Attendance Sessions**; the presentation screen opens in a new tab (press **F** for full screen).

## Sign-in
* Students: **university ID** + password (internally `<id>@<STUDENT_EMAIL_DOMAIN>`). Students with a real email can use *Forgot password*; others get a new password from the admin.
* Doctors/admins: email + password, with self-service reset.

## Production checklist
* Configure *Authentication → Settings → Authorized domains* with your production domain.
* Customize the password-reset email template and sender in the Auth console.
* Keep `service-account.json` and `.env.local` private; rotate the key if it ever leaks.

## Verified in this build
* `tsc --noEmit` passes; `next build` succeeds.
* Browser (WebCrypto) and server (Node crypto) token implementations produce identical signatures (200 randomized cases).
* Not yet exercised: an end-to-end run against live Firebase or the emulator suite — do this on your project before rollout.
