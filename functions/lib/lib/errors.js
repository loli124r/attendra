"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.fail = fail;
const https_1 = require("firebase-functions/v2/https");
/**
 * All errors carry a stable machine-readable `reason` in `details` so the client
 * can show a localized message instead of the raw English text.
 */
function fail(code, reason, message) {
    throw new https_1.HttpsError(code, message || reason, { reason });
}
//# sourceMappingURL=errors.js.map