/** Shared checks for the plain values in campaign and map saves. */
export const isInt = (n, min = 0, max = Number.MAX_SAFE_INTEGER) => Number.isSafeInteger(n) && n >= min && n <= max;
export const isPlain = (x) => !!x && typeof x === 'object' && !Array.isArray(x);
export const isHex = (h) => isPlain(h) && Number.isSafeInteger(h.q) && Number.isSafeInteger(h.r);
export const fail = (error) => ({ ok: false, error });
export const clone = typeof globalThis.structuredClone === 'function'
  ? (x) => globalThis.structuredClone(x)
  : (x) => JSON.parse(JSON.stringify(x));
