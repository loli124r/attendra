"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.requireRole = requireRole;
const errors_1 = require("./errors");
function requireRole(req, ...roles) {
    if (!req.auth)
        (0, errors_1.fail)('unauthenticated', 'unauthenticated', 'Sign in required.');
    const role = req.auth.token.role;
    if (!role || !roles.includes(role))
        (0, errors_1.fail)('permission-denied', 'forbidden', 'You do not have access to this action.');
    return { uid: req.auth.uid, role, name: req.auth.token.name || '' };
}
//# sourceMappingURL=guards.js.map