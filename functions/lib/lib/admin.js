"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.recordId = exports.enrollmentId = exports.COL = exports.Timestamp = exports.FieldValue = exports.auth = exports.db = void 0;
const app_1 = require("firebase-admin/app");
const auth_1 = require("firebase-admin/auth");
const firestore_1 = require("firebase-admin/firestore");
Object.defineProperty(exports, "FieldValue", { enumerable: true, get: function () { return firestore_1.FieldValue; } });
Object.defineProperty(exports, "Timestamp", { enumerable: true, get: function () { return firestore_1.Timestamp; } });
if (!(0, app_1.getApps)().length)
    (0, app_1.initializeApp)();
exports.db = (0, firestore_1.getFirestore)();
exports.auth = (0, auth_1.getAuth)();
exports.COL = {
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
};
const enrollmentId = (subjectId, studentUid) => `${subjectId}_${studentUid}`;
exports.enrollmentId = enrollmentId;
const recordId = (sessionId, studentUid) => `${sessionId}_${studentUid}`;
exports.recordId = recordId;
//# sourceMappingURL=admin.js.map