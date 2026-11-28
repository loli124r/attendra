"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.lectureDateOf = lectureDateOf;
const config_1 = require("./config");
/** YYYY-MM-DD in the university's timezone (used to group lectures by day). */
function lectureDateOf(d) {
    return new Intl.DateTimeFormat('en-CA', {
        timeZone: config_1.config.timezone,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
    }).format(d);
}
//# sourceMappingURL=time.js.map