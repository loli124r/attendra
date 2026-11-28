import { setGlobalOptions } from 'firebase-functions/v2';
import { config } from './lib/config';

setGlobalOptions({ region: config.region, maxInstances: 20 });

export { createStudent, updateStudent, importStudents, createDoctor, updateDoctor, setUserStatus, resetUserPassword, deleteUserAccount } from './accounts';
export { upsertSubject, deleteSubject } from './subjects';
export { startSession, getQrContext, closeSession, extendSession, setAttendanceStatus } from './sessions';
export { markAttendance } from './attendance';
export { closeExpiredSessions } from './scheduled';
