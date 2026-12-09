// Making the validator total, because the underlying one is not.
//
// `@cfworker/json-schema` THROWS rather than reporting on a value whose type has
// no JSON counterpart. Measured against 4.1.1, every one of these throws
// `Error: Instances of "<type>" type are not supported.`:
//
//     validate(undefined)          validate(function(){})
//     validate(Symbol())           validate(10n)
//     validate({a: undefined})     validate({a: function(){}})
//
// The last two are the ones that matter, and they are why this file exists
// rather than a one-line guard at the entry point. AN UNSET OPTIONAL FIELD IS
// THE STUDIO'S HOTTEST PATH: a form binds a config object, the author has not
// filled in an optional field yet, so the key is present with the value
// `undefined` — and validating that object, which happens on every keystroke,
// throws. Not returns invalid. Throws, out of a render, on the commonest input a
// form has. A guard that only handled a top-level `undefined` would not have
// caught it, because the offending value is one level down.
//
// The rule this file implements is JSON's own, so that a config validated in
// memory gets the same verdict as the same config after a round trip through
// storage. `JSON.stringify` drops an object key whose value is not
// representable and writes `null` for such an array element; this walk does the
// same thing, and the difference in treatment is not an inconsistency — an
// array's length is part of its meaning, so dropping an element would renumber
// every element after it and silently change which value each subsequent error
// pointer refers to.
//
// Two departures from `JSON.stringify`, both deliberate:
//
//  1. `toJSON` IS NOT CALLED, and accessor properties are not read. Both execute
//     code supplied with the config. Content is inert JSON and never a code
//     carrier, so a normaliser that invoked a getter to find out what a config
//     "really" contains would be the one place in the pipeline that ran it. An
//     accessor is treated as absent.
//  2. A cycle is broken rather than thrown on. `JSON.stringify` throws on
//     circular structure, which would reintroduce the exact failure this file
//     removes.

/**
 * The result of normalising a value that JSON cannot represent at all.
 *
 * A sentinel rather than `undefined`, because `undefined` is one of the values
 * being reported on and a normaliser that returned it could not distinguish "the
 * input was absent" from "the input normalised to absent".
 */
export const ABSENT = Symbol('@webnubs/content-validate:absent');

/**
 * Replace everything JSON cannot represent with an explicit absence.
 *
 * @param {unknown} value Any value at all, including hostile and degenerate ones.
 * @returns {unknown} A value built only from `null`, booleans, finite numbers,
 *   strings, arrays, and plain objects — or {@link ABSENT} if the value itself
 *   has no JSON counterpart.
 */
export function normalise(value) {
  return walk(value, new Set());
}

/**
 * @param {unknown} value
 * @param {Set<object>} onPath The objects between the root and here. Membership
 *   is tested against the current path rather than against everything already
 *   seen, so a value referenced twice side by side — legal, and common in a
 *   config assembled from shared defaults — is normalised twice rather than
 *   being mistaken for a cycle and dropped the second time.
 * @returns {unknown}
 */
function walk(value, onPath) {
  if (value === null) return null;

  const type = typeof value;

  if (type === 'boolean' || type === 'string') return value;

  // `NaN` and the infinities are numbers with no JSON form; `JSON.stringify`
  // writes `null` for them. They reach here from a config assembled by
  // arithmetic rather than parsed, which is rare but not hostile.
  if (type === 'number') return Number.isFinite(value) ? value : ABSENT;

  if (type === 'undefined' || type === 'function' || type === 'symbol' || type === 'bigint') {
    return ABSENT;
  }

  // Everything remaining is an object.
  const object = /** @type {object} */ (value);

  if (onPath.has(object)) return ABSENT;
  onPath.add(object);

  try {
    if (Array.isArray(object)) {
      const out = [];
      for (let index = 0; index < object.length; index += 1) {
        const member = readOwnValue(object, String(index));
        const normalised = member === ABSENT ? ABSENT : walk(member, onPath);
        out.push(normalised === ABSENT ? null : normalised);
      }
      return out;
    }

    /** @type {Record<string, unknown>} */
    const out = {};
    for (const key of Object.keys(object)) {
      const member = readOwnValue(object, key);
      if (member === ABSENT) continue;
      const normalised = walk(member, onPath);
      if (normalised !== ABSENT) out[key] = normalised;
    }
    return out;
  } finally {
    onPath.delete(object);
  }
}

/**
 * Read an own data property without invoking anything.
 *
 * The descriptor is consulted rather than the property being indexed, for two
 * reasons that both matter. An accessor property would run config-supplied code
 * on a plain read — see departure 1 in the header. And indexing reaches through
 * the prototype chain, so a key such as `constructor` or `__proto__` arriving in
 * a config would resolve to something that is not the config's own data and
 * would then be walked as though it were.
 *
 * @param {object} object
 * @param {string} key
 * @returns {unknown} The own data value, or {@link ABSENT} if there is no own
 *   data property under that key.
 */
function readOwnValue(object, key) {
  const descriptor = Object.getOwnPropertyDescriptor(object, key);
  if (descriptor === undefined) return ABSENT;
  if (!('value' in descriptor)) return ABSENT;
  return descriptor.value;
}
