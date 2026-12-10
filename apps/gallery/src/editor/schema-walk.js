// Keys a config carries that its form schema has no place for.
//
// A saved draft with one of these was written against another schema (or by hand), and
// loading it would put content in front of the author that the form cannot show and the
// widget would refuse. The validator would report it too, but it reports a cascade of
// wrapper errors alongside, and an incomplete item cascades the same way, so the walk
// asks the one question directly.

/**
 * @param {unknown} source
 * @param {string} key
 */
function own(source, key) {
  if (source === null || typeof source !== 'object') return undefined;
  const descriptor = Object.getOwnPropertyDescriptor(source, key);
  return descriptor !== undefined && 'value' in descriptor ? descriptor.value : undefined;
}

/**
 * @param {any} root
 * @param {any} schema
 */
function deref(root, schema) {
  const ref = own(schema, '$ref');
  if (typeof ref !== 'string' || !ref.startsWith('#/$defs/')) return schema;
  return own(own(root, '$defs'), ref.slice('#/$defs/'.length));
}

/**
 * @param {unknown} config
 * @param {any} formSchema
 * @returns {string[]} JSON Pointers of the unknown keys.
 */
export function unknownKeys(config, formSchema) {
  /** @type {string[]} */
  const found = [];

  /**
   * @param {unknown} value
   * @param {any} schema
   * @param {string} pointer
   */
  const walk = (value, schema, pointer) => {
    const resolved = deref(formSchema, schema);
    if (resolved === null || typeof resolved !== 'object') return;
    if (Array.isArray(value)) {
      const items = own(resolved, 'items');
      if (items !== undefined)
        value.forEach((item, index) => walk(item, items, `${pointer}/${index}`));
      return;
    }
    if (value === null || typeof value !== 'object') return;
    const properties = own(resolved, 'properties');
    if (properties === undefined) return;
    for (const key of Object.keys(value)) {
      const escaped = key.replaceAll('~', '~0').replaceAll('/', '~1');
      const child = own(properties, key);
      if (child === undefined) found.push(`${pointer}/${escaped}`);
      else walk(own(value, key), child, `${pointer}/${escaped}`);
    }
  };

  walk(config, formSchema, '');
  return found;
}

/**
 * The catalog key of the label the form shows for the field at a pointer.
 *
 * @param {any} formSchema
 * @param {string} pointer
 * @returns {string | null}
 */
export function labelKeyAt(formSchema, pointer) {
  let current = deref(formSchema, formSchema);
  for (const token of pointer.slice(1).split('/')) {
    const key = token.replaceAll('~1', '/').replaceAll('~0', '~');
    current = deref(
      formSchema,
      /^\d+$/.test(key) ? own(current, 'items') : own(own(current, 'properties'), key),
    );
    if (current === undefined) return null;
  }
  const label = own(own(current, 'x-grout'), 'label');
  return typeof label === 'string' ? label : null;
}
