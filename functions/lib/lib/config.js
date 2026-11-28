"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.DEFAULTS = exports.LIMITS = exports.config = void 0;
exports.config = {
    region: process.env.FUNCTIONS_REGION || 'europe-west1',
    timezone: process.env.APP_TIMEZONE || 'Asia/Baghdad',
    studentEmailDomain: process.env.STUDENT_EMAIL_DOMAIN || 'students.attendra.app',
    enforceAppCheck: process.env.ENFORCE_APP_CHECK === 'true',
};
/** Hard limits enforced server-side regardless of what clients request. */
exports.LIMITS = {
    minDurationMinutes: 5,
    maxDurationMinutes: 240,
    minRotationSeconds: 10,
    maxRotationSeconds: 120,
    /** Number of previous QR windows still accepted (absorbs scan + network latency). */
    graceWindows: 1,
    importBatchMax: 300,
};
exports.DEFAULTS = {
    durationMinutes: 15,
    rotationSeconds: 20,
    minAttendancePercent: 75,
};
//# sourceMappingURL=config.js.map