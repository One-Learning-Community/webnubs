// FORM-058: where a module keeps its slot ids, read once from its form schema at install, and
// the slot ids a config holds, found from those patterns alone. A host then checks
// ENVELOPE-048 on every save with no schema machinery at all.
//
// Order is form order: within an object, `x-grout.order` then key order (the order a
// studio shows fields in, studio-editor's `orderedFields`); within an array, index order.
// A config's slot ids are read in that same order, item by item, which is the order the
// container presents its children in.

/**
 * @typedef {{pattern: string, accept?: string[], containers: boolean}} SlotField
 */

const isObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
const own = (object, key) => (isObject(object) && Object.hasOwn(object, key) ? object[key] : undefined);
const escapeToken = (token) => token.replaceAll('~', '~0').replaceAll('/', '~1');
const unescapeToken = (token) => token.replaceAll('~1', '/').replaceAll('~0', '~');

/**
 * Property names of an object schema in form order.
 *
 * @param {unknown} objectSchema
 * @returns {string[]}
 */
function orderedKeys(objectSchema) {
  const properties = own(objectSchema, 'properties');
  if (!isObject(properties)) return [];
  return Object.keys(properties)
    .map((key, index) => {
      const order = own(own(properties[key], 'x-grout'), 'order');
      return { key, index, order: Number.isInteger(order) ? order : Number.POSITIVE_INFINITY };
    })
    .sort((a, b) => (a.order === b.order ? a.index - b.index : a.order - b.order))
    .map((entry) => entry.key);
}

/**
 * The slot fields of a form schema, in form order (FORM-058).
 *
 * @param {unknown} formSchema
 * @returns {SlotField[]}
 */
export function slotFieldsOf(formSchema) {
  /** @type {SlotField[]} */
  const found = [];
  const seen = new WeakSet();
  const walk = (schema, pattern) => {
    if (!isObject(schema) || seen.has(schema)) return;
    seen.add(schema);
    const annotation = own(schema, 'x-grout');
    if (own(annotation, 'field') === 'slot') {
      const accept = own(annotation, 'accept');
      const containers = own(annotation, 'containers');
      found.push({
        pattern,
        ...(Array.isArray(accept) ? { accept: [...accept] } : {}),
        containers: containers !== false,
      });
      return;
    }
    for (const key of orderedKeys(schema)) walk(schema.properties[key], `${pattern}/${escapeToken(key)}`);
    const items = own(schema, 'items');
    if (isObject(items)) walk(items, `${pattern}/*`);
  };
  walk(formSchema, '');
  return found;
}

/**
 * The slot ids a config holds at its slot fields, in form order, skipping empty, absent and
 * non-string values (ENVELOPE-048).
 *
 * @param {unknown} config
 * @param {ReadonlyArray<SlotField>} slotFields
 * @returns {Array<{slotId: string, pointer: string}>}
 */
export function slotIdsIn(config, slotFields) {
  // Each pattern is a path of literal keys and `*`. Walking all patterns together, level by
  // level, keeps form order: at an object, literal keys in the order the patterns first name
  // them (which is form order, since slotFieldsOf emits in form order); at an array, by index.
  const paths = slotFields.map((field) => field.pattern.split('/').slice(1).map(unescapeToken));
  /** @type {Array<{slotId: string, pointer: string}>} */
  const ids = [];
  const walk = (value, depth, pointer, live) => {
    const ended = live.filter((path) => path.length === depth);
    if (ended.length > 0) {
      if (typeof value === 'string' && value !== '') ids.push({ slotId: value, pointer });
      return;
    }
    if (Array.isArray(value)) {
      const next = live.filter((path) => path[depth] === '*');
      if (next.length > 0) value.forEach((item, index) => walk(item, depth + 1, `${pointer}/${index}`, next));
      return;
    }
    if (!isObject(value)) return;
    /** @type {string[]} */
    const keys = [];
    for (const path of live) {
      if (path[depth] !== '*' && !keys.includes(path[depth])) keys.push(path[depth]);
    }
    for (const key of keys) {
      if (!Object.hasOwn(value, key)) continue;
      walk(
        value[key],
        depth + 1,
        `${pointer}/${escapeToken(key)}`,
        live.filter((path) => path[depth] === key),
      );
    }
  };
  walk(config, 0, '', paths);
  return ids;
}
