export const config = {
  timezone: process.env.APP_TIMEZONE || process.env.NEXT_PUBLIC_APP_TIMEZONE || 'Asia/Baghdad',
  studentEmailDomain: process.env.NEXT_PUBLIC_STUDENT_EMAIL_DOMAIN || 'students.attendra.app',
};

/** Hard limits enforced server-side regardless of what clients request. */
export const LIMITS = {
  minDurationMinutes: 5,
  maxDurationMinutes: 240,
  minRotationSeconds: 10,
  maxRotationSeconds: 120,
  /** Number of previous QR windows still accepted (absorbs scan + network latency). */
  graceWindows: 1,
  importBatchMax: 50,
};

export const DEFAULTS = {
  durationMinutes: 15,
  rotationSeconds: 20,
  minAttendancePercent: 75,
};
