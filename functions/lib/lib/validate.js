"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.PASSWORD_MIN = exports.UNIVERSITY_ID_RE = exports.EMAIL_RE = void 0;
exports.asObject = asObject;
exports.str = str;
exports.optStr = optStr;
exports.int = int;
exports.strArray = strArray;
const errors_1 = require("./errors");
function asObject(v) {
    if (!v || typeof v !== 'object' || Array.isArray(v))
        (0, errors_1.fail)('invalid-argument', 'invalid_payload', 'Invalid payload.');
    return v;
}
function str(o, key, opts = {}) {
    const v = o[key];
    if (typeof v !== 'string')
        (0, errors_1.fail)('invalid-argument', `invalid_${key}`, `${key} is required.`);
    const s = v.trim();
    const { min = 1, max = 200, pattern } = opts;
    if (s.length < min || s.length > max)
        (0, errors_1.fail)('invalid-argument', `invalid_${key}`, `${key} must be ${min}-${max} characters.`);
    if (pattern && !pattern.test(s))
        (0, errors_1.fail)('invalid-argument', `invalid_${key}`, `${key} has an invalid format.`);
    return s;
}
function optStr(o, key, opts = {}) {
    const v = o[key];
    if (v === undefined || v === null || (typeof v === 'string' && v.trim() === ''))
        return null;
    return str(o, key, { min: 1, ...opts });
}
function int(o, key, min, max, fallback) {
    const v = o[key];
    if ((v === undefined || v === null) && fallback !== undefined)
        return fallback;
    if (typeof v !== 'number' || !Number.isInteger(v))
        (0, errors_1.fail)('invalid-argument', `invalid_${key}`, `${key} must be an integer.`);
    return Math.min(max, Math.max(min, v));
}
function strArray(o, key, maxItems = 50) {
    const v = o[key];
    if (!Array.isArray(v))
        (0, errors_1.fail)('invalid-argument', `invalid_${key}`, `${key} must be a list.`);
    const out = Array.from(new Set(v.filter((x) => typeof x === 'string' && x.length > 0 && x.length <= 128)));
    if (out.length > maxItems)
        (0, errors_1.fail)('invalid-argument', `invalid_${key}`, `${key} has too many items.`);
    return out;
}
exports.EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
exports.UNIVERSITY_ID_RE = /^[A-Za-z0-9_-]{3,32}$/;
exports.PASSWORD_MIN = 8;
//# sourceMappingURL=validate.js.map