// A widget's settings as table rows, read from the form schema its editor form is drawn from, so
// the docs can't fall behind the widget. Anything this doesn't recognise throws and stops the
// build: a blank or wrong row is worse than no build.

/** What each kind of field is called in the table. A choice and a number say more than a name. */
const TYPES = {
  string: () => 'text',
  'markdown-inline': () => 'inline Markdown',
  markdown: () => 'Markdown',
  url: () => 'address',
  boolean: () => 'true or false',
  number: (schema) => (schema.type === 'integer' ? 'whole number' : 'number'),
  enum: (schema) => `one of: ${schema.enum.join(', ')}`,
  repeat: () => 'list',
  'asset-ref': () => 'file',
  slot: () => 'slot name',
  custom: (schema) =>
    schema.properties === undefined
      ? 'object'
      : `object: ${Object.keys(schema.properties).join(', ')}`,
};

/**
 * @param {any} schema A widget's form schema.
 * @param {Record<string, string>} messages Its labels and descriptions in one language.
 * @returns {Array<{path: string, label: string, type: string, required: boolean, default: unknown,
 *   description: string}>} One row for each setting, a list or a file followed by what is in it.
 */
export function settingsRows(schema, messages) {
  const say = (key, path) => {
    const message = messages[key];
    if (typeof message !== 'string' || message === '') {
      throw new Error(`the setting "${path}" has no message for "${key}"`);
    }
    return message;
  };

  if (schema.properties === undefined) throw new Error('the form schema has no settings');

  const rowsIn = (group, prefix) =>
    Object.entries(group.properties ?? {})
      .map(([name, property]) => ({ path: `${prefix}${name}`, name, property }))
      .sort((a, b) => orderOf(a.property) - orderOf(b.property))
      .flatMap(({ path, name, property }) => {
        const grout = property['x-grout'];
        const type = TYPES[grout?.field];
        if (type === undefined) {
          throw new Error(
            `the docs do not know the field "${grout?.field}" of the setting ${path}`,
          );
        }
        if (grout.field === 'enum' && !Array.isArray(property.enum)) {
          throw new Error(`the choice ${path} lists nothing to choose from`);
        }
        if (grout.field === 'asset-ref' && property.properties === undefined) {
          throw new Error(`the docs do not know the parts of the file ${path}`);
        }
        const row = {
          path,
          label: say(grout.label, path),
          type: type(property),
          required: (group.required ?? []).includes(name),
          default: property.default,
          description: grout.description === undefined ? '' : say(grout.description, path),
        };
        if (grout.field === 'repeat') {
          if (property.items?.properties === undefined) {
            throw new Error(`the docs do not know the items of the list ${path}`);
          }
          return [row, ...rowsIn(property.items, `${path}[].`)];
        }
        if (grout.field === 'asset-ref') return [row, ...rowsIn(property, `${path}.`)];
        return [row];
      });

  return rowsIn(schema, '');
}

/** A field that names no order keeps its place in the schema: the sort is stable. */
function orderOf(property) {
  return property['x-grout']?.order ?? 0;
}
