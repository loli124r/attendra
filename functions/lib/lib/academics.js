"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolvePlacement = resolvePlacement;
exports.readSettings = readSettings;
const admin_1 = require("./admin");
const errors_1 = require("./errors");
/** Verifies department → stage → section consistency and returns the docs. */
async function resolvePlacement(departmentId, stageId, sectionId) {
    const [dep, stage, section] = await Promise.all([
        admin_1.db.collection(admin_1.COL.departments).doc(departmentId).get(),
        admin_1.db.collection(admin_1.COL.stages).doc(stageId).get(),
        admin_1.db.collection(admin_1.COL.sections).doc(sectionId).get(),
    ]);
    if (!dep.exists)
        (0, errors_1.fail)('not-found', 'department_not_found', 'Department not found.');
    if (!stage.exists || stage.get('departmentId') !== departmentId)
        (0, errors_1.fail)('invalid-argument', 'stage_mismatch', 'Stage does not belong to the department.');
    if (!section.exists || section.get('stageId') !== stageId)
        (0, errors_1.fail)('invalid-argument', 'section_mismatch', 'Section does not belong to the stage.');
    return { dep, stage, section };
}
async function readSettings() {
    const s = await admin_1.db.collection(admin_1.COL.settings).doc('app').get();
    return (s.data() || {});
}
//# sourceMappingURL=academics.js.map