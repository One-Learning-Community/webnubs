// The prototype-safe readers: internal to this package, re-exported by `./state`.
//
// A STORED RECORD AND A CATALOG ARE NEVER INDEXED DIRECTLY. Both arrive from somewhere the
// widget does not control: a record is whatever the host's store handed back, and a catalog
// key is built from a host-pushed language tag. `record.payload` on such a value can run a
// getter, and `catalog[tag]` can reach `constructor` or `__proto__` through the prototype
// chain. Reading through a property descriptor does neither: an own data property yields
// its value, and an inherited property or an accessor yields `undefined` without running
// anything. So every read of untrusted data in a nub goes through `readOwn`, and every
// record shape is checked with `isPlainObject` and `hasExactKeys` before a value is read.
//
// No `exports` entry: a nub takes these from `./state`, where a stored record is the first
// thing they guard.

/**
 * Read an own data property without invoking anything, so untrusted keys never reach
 * through the prototype chain and a getter never runs.
 *
 * @param {unknown} source
 * @param {string} key
 * @returns {unknown} The value, or `undefined` for a non-object source, an inherited
 *   property or an accessor.
 */
export function readOwn(source, key) {
  if (source === null || typeof source !== 'object') return undefined;
  const descriptor = Object.getOwnPropertyDescriptor(source, key);
  return descriptor !== undefined && 'value' in descriptor ? descriptor.value : undefined;
}

/**
 * Whether a value is a plain record: an object whose prototype is `Object.prototype` or
 * `null`. Arrays and class instances are not.
 *
 * @param {unknown} value
 * @returns {boolean}
 */
export function isPlainObject(value) {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return false;
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

/**
 * Whether an object's own keys are exactly `keys`. Every own key counts, symbols and
 * non-enumerable ones included (`Reflect.ownKeys`), so nothing extra hides in the record.
 * A JSON value cannot carry a symbol key, so this is stricter than `Object.keys` only for a
 * value that did not come from JSON.
 *
 * @param {object} value
 * @param {readonly string[]} keys
 * @returns {boolean}
 */
export function hasExactKeys(value, keys) {
  const own = Reflect.ownKeys(value);
  return own.length === keys.length && keys.every((key) => Object.hasOwn(value, key));
}
