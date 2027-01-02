// Write in the defaults of required fields (FORM-068).
//
// A required field that names a default is not something an author has to supply: the
// needs-attention list skips it (MIGRATE-040). But a validator reads `default` as a note and
// still refuses the field when it is absent, so whoever creates or opens settings for editing
// writes it in. Run when a widget is added, when content is opened, when a list gains an item
// and when a first value creates a group.
//
// IT NEVER OVERRULES AN AUTHOR. A value that is present stays, whatever it is; an optional field
// stays unset; and a missing group or list is not invented unless it names a default itself.

import { declaredDefault, orderedFields, readOwn, resolveRef } from './schema/read.js';

const isObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);

/** Define an own data property, so a field named `__proto__` is data and never a prototype. */
function define(target, key, value) {
  Object.defineProperty(target, key, { value, writable: true, enumerable: true, configurable: true });
}

/** A copy of a JSON value, own keys only. */
function copyOf(value) {
  if (Array.isArray(value)) return value.map(copyOf);
  if (!isObject(value)) return value;
  const copy = {};
  for (const key of Object.keys(value)) define(copy, key, copyOf(value[key]));
  return copy;
}

/** The subschema at the end of any `$ref`, or `undefined`. */
function settled(subschema, root) {
  const found = resolveRef(subschema, root);
  return found?.kind === 'schema' ? found.schema : undefined;
}

/** The subschema for position `index` of an array. */
function itemSchema(schema, index) {
  const prefix = readOwn(schema, 'prefixItems');
  return Array.isArray(prefix) && index < prefix.length ? prefix[index] : readOwn(schema, 'items');
}

/** The subschema a pointer into the settings names, or `undefined`. */
function schemaAt(root, pointer) {
  let current = settled(root, root);
  for (const raw of pointer.split('/').slice(1)) {
    const token = raw.replaceAll('~1', '/').replaceAll('~0', '~');
    const property = readOwn(readOwn(current, 'properties'), token);
    const next = property ?? (/^\d+$/.test(token) ? itemSchema(current, Number(token)) : undefined);
    current = settled(next, root);
    if (current === undefined) return undefined;
  }
  return current;
}

/**
 * @param {unknown} subschema
 * @param {unknown} value
 * @param {unknown} root The whole form schema, for `$ref`.
 * @param {ReadonlyArray<unknown>} within The subschemas whose defaults are being filled inside.
 *   A schema that holds itself, with a default, would otherwise never end.
 * @returns {unknown} `value` itself when nothing was missing.
 */
function fill(subschema, value, root, within) {
  const schema = settled(subschema, root);
  if (schema === undefined) return value;

  if (Array.isArray(value)) {
    const next = value.map((item, index) => fill(itemSchema(schema, index), item, root, within));
    return next.some((item, index) => item !== value[index]) ? next : value;
  }
  if (!isObject(value)) return value;

  let result = value;
  const put = (key, next) => {
    if (result === value) {
      result = {};
      for (const own of Object.keys(value)) define(result, own, value[own]);
    }
    define(result, key, next);
  };
  for (const { key, subschema: child, required } of orderedFields(schema)) {
    const stored = readOwn(value, key);
    if (stored !== undefined) {
      const next = fill(child, stored, root, within);
      if (next !== stored) put(key, next);
      continue;
    }
    if (!required || within.includes(child)) continue;
    const named = declaredDefault(child, root);
    if (named !== null) put(key, fill(child, copyOf(named.value), root, [...within, child]));
  }
  return result;
}

/**
 * The value with the default of every required, absent field written in.
 *
 * @param {unknown} value Settings, or the part of them at `pointer`. Never written to.
 * @param {unknown} formSchema The widget's whole form schema.
 * @param {string} [pointer] Where `value` sits in the settings. `''` is all of them.
 * @returns {any} `value` itself when there was nothing to fill.
 */
export function fillDefaults(value, formSchema, pointer = '') {
  const schema = schemaAt(formSchema, pointer);
  return schema === undefined ? value : fill(schema, value, formSchema, []);
}
