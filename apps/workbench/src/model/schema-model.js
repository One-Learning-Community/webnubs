// The form-schema model behind the Form tab: the list of fields, and the edits the tab makes.
//
// Reading works on the parsed document; every edit is text in, text out, through json-edit, so
// what the developer wrote and the workbench does not understand stays exactly as written.
//
// A field is a property of an object in the schema: the root, a `group`'s object, or a
// `repeat`'s item object. A property that is a `$ref` into `$defs` is followed, and edits to
// it land where it is defined. A field's `pointer` is the JSON pointer of its subschema in the
// document; its `path` is the same location as an array.

import { FIELD_TYPES } from '@webnubs/form-schema/vocabulary';

import { removeAt, renameKey, setAt } from './json-edit.js';

/**
 * The keywords the field editor offers for each field type. Anything else on a field is kept as
 * written and listed read-only (see {@link keptAsWritten}).
 *
 * @type {Readonly<Record<string, readonly string[]>>}
 */
export const RULES_BY_FIELD = Object.freeze({
  string: ['minLength', 'maxLength', 'default'],
  text: ['minLength', 'maxLength', 'default'],
  markdown: ['minLength', 'maxLength', 'default'],
  'markdown-inline': ['minLength', 'maxLength', 'default'],
  number: ['minimum', 'maximum', 'multipleOf', 'default'],
  boolean: ['default'],
  enum: ['enum', 'default'],
  url: ['format', 'default'],
  'asset-ref': [],
  group: [],
  repeat: ['minItems', 'maxItems'],
  custom: [],
});

/** Keywords that are a field's structure, not a rule: the editor owns them through other controls. */
const STRUCTURE = {
  group: ['properties', 'required', 'additionalProperties'],
  // An asset is an object of named members (FORM-064); its form is fixed, not a rule to set.
  'asset-ref': ['properties', 'required', 'additionalProperties'],
  repeat: ['items'],
};

/** Field types whose value is text, and so can be empty. */
const TEXT_FIELDS = new Set(['string', 'text', 'markdown', 'markdown-inline', 'url']);

const escapeToken = (token) => String(token).replaceAll('~', '~0').replaceAll('/', '~1');
const unescapeToken = (token) => token.replaceAll('~1', '/').replaceAll('~0', '~');

/** @param {Array<string | number>} path */
export const pathToPointer = (path) => path.map((token) => `/${escapeToken(token)}`).join('');

/** @param {string} pointer */
export const pointerToPath = (pointer) =>
  pointer === '' ? [] : pointer.slice(1).split('/').map(unescapeToken);

const isObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);

/** The value at `path`, or undefined, reading own properties only. */
function get(doc, path) {
  let node = doc;
  for (const token of path) {
    if (node === null || typeof node !== 'object' || !Object.hasOwn(node, token)) return undefined;
    node = node[token];
  }
  return node;
}

/** Follow a local `$ref` (`#/…`) once. */
function resolve(doc, path) {
  const node = get(doc, path);
  const ref = isObject(node) ? node.$ref : undefined;
  if (typeof ref === 'string' && ref.startsWith('#/')) {
    const target = pointerToPath(ref.slice(1));
    return { node: get(doc, target), path: target };
  }
  return { node, path };
}

/**
 * @typedef {{
 *   pointer: string, path: Array<string | number>, key: string, field: string | undefined,
 *   depth: number, order: number | undefined, required: boolean, parentPointer: string,
 * }} FieldRow
 * @typedef {FieldRow & {containerPath: Array<string | number>, labelPath: string[]}} Row
 */

/**
 * Every field, depth first, each object's fields in `order` then declaration order.
 *
 * A field's POINTER is where it sits in the form, built from the properties that lead to it, so
 * two fields that share a `$defs` definition are still two rows. Its PATH is where its subschema
 * is written, after following the `$ref`, which is where edits to the subschema go. A definition
 * that refers back to one of its own ancestors is listed once and not followed again.
 */
function walk(doc) {
  /** @type {Row[]} */
  const rows = [];
  const visit = (containerPath, depth, parentPointer, labelPath, ancestors, prefix) => {
    const container = get(doc, containerPath);
    const properties = isObject(container?.properties) ? container.properties : {};
    const required = Array.isArray(container?.required) ? container.required : [];
    const entries = Object.keys(properties).map((key, index) => {
      const { node, path } = resolve(doc, [...containerPath, 'properties', key]);
      const order = node?.['x-grout']?.order;
      return { key, index, node, path, order: Number.isInteger(order) ? order : undefined };
    });
    entries.sort(
      (a, b) =>
        (a.order ?? Number.POSITIVE_INFINITY) - (b.order ?? Number.POSITIVE_INFINITY) ||
        a.index - b.index,
    );
    for (const { key, node, path, order } of entries) {
      const field = node?.['x-grout']?.field;
      const pointer = `${prefix}/properties/${escapeToken(key)}`;
      const row = {
        pointer,
        path,
        key,
        field,
        depth,
        order,
        required: required.includes(key),
        parentPointer,
        containerPath,
        labelPath: [...labelPath, key],
      };
      rows.push(row);
      const target = pathToPointer(path);
      if (ancestors.has(target)) continue;
      const inside = new Set([...ancestors, target]);
      if (field === 'group') visit(path, depth + 1, pointer, row.labelPath, inside, pointer);
      if (field === 'repeat') {
        const items = resolve(doc, [...path, 'items']).path;
        visit(items, depth + 1, pointer, row.labelPath, inside, `${pointer}/items`);
      }
    }
  };
  visit([], 0, '', [], new Set(), '');
  return rows;
}

/**
 * The fields the Form tab lists.
 *
 * @param {unknown} doc A parsed form schema.
 * @returns {FieldRow[]}
 */
export function listFields(doc) {
  return walk(doc).map((row) => ({
    pointer: row.pointer,
    path: row.path,
    key: row.key,
    field: row.field,
    depth: row.depth,
    order: row.order,
    required: row.required,
    parentPointer: row.parentPointer,
  }));
}

/** The row for `pointer`, or a thrown error naming it. */
function rowAt(doc, pointer) {
  const row = walk(doc).find((candidate) => candidate.pointer === pointer);
  if (row === undefined) throw new Error(`There is no field at ${pointer}.`);
  return row;
}

/** The object whose `properties` hold a new child of `parentPointer`, creating `items` if needed. */
function childContainer(text, doc, parentPointer) {
  if (parentPointer === '') return { text, path: [] };
  const parent = rowAt(doc, parentPointer);
  if (parent.field === 'group') return { text, path: parent.path };
  if (parent.field === 'repeat') {
    if (get(doc, [...parent.path, 'items']) === undefined) {
      const withItems = setAt(text, [...parent.path, 'items'], {
        type: 'object',
        additionalProperties: false,
        properties: {},
      });
      return { text: withItems, path: [...parent.path, 'items'] };
    }
    return { text, path: resolve(doc, [...parent.path, 'items']).path };
  }
  throw new Error(`Only a group or a repeat holds fields; ${parentPointer} is a ${parent.field}.`);
}

/**
 * The subschema a new field starts as: the type, the one rule its type cannot do without, and
 * its `x-grout` annotation with label keys made from its place in the form.
 *
 * @param {string} field One of the twelve field types.
 * @param {string} labelBase The catalog key the label and description keys start with.
 * @param {number} order
 */
export function fieldTemplate(field, labelBase, order) {
  const xGrout = {
    label: `${labelBase}.label`,
    description: `${labelBase}.description`,
    field,
    order,
  };
  switch (field) {
    case 'number':
      return { type: 'number', 'x-grout': xGrout };
    case 'boolean':
      return { type: 'boolean', 'x-grout': xGrout };
    case 'enum':
      return { type: 'string', enum: ['first', 'second'], 'x-grout': xGrout };
    case 'url':
      return { type: 'string', format: 'uri', 'x-grout': xGrout };
    case 'asset-ref':
      // The least an asset can be: its address (FORM-064). `alt`, `transcript`, `poster` and
      // `tracks` are added by hand in the file, in the form the specification gives each.
      return {
        type: 'object',
        additionalProperties: false,
        required: ['src'],
        properties: {
          src: {
            type: 'string',
            minLength: 1,
            'x-grout': { label: `${labelBase}.src.label`, field: 'url', order: 10 },
          },
        },
        'x-grout': xGrout,
      };
    case 'group':
      return { type: 'object', additionalProperties: false, properties: {}, 'x-grout': xGrout };
    case 'repeat':
      return {
        type: 'array',
        items: { type: 'object', additionalProperties: false, properties: {} },
        'x-grout': xGrout,
      };
    case 'custom':
      return { 'x-grout': xGrout };
    default:
      return { type: 'string', 'x-grout': xGrout };
  }
}

/**
 * Add a field at the end of `parentPointer`'s fields ('' for the top level).
 *
 * @param {string} text The form schema's text.
 * @param {string} parentPointer
 * @param {{key: string, field: string}} spec
 * @param {string} prefix The catalog prefix for its label keys (see {@link labelPrefix}).
 * @returns {string}
 */
export function addField(text, parentPointer, { key, field }, prefix) {
  if (typeof key !== 'string' || key.trim() === '') throw new Error('A new field needs a name.');
  if (!FIELD_TYPES.includes(field)) {
    throw new Error(`"${field}" is not a field type. Use one of: ${FIELD_TYPES.join(', ')}.`);
  }
  const doc = JSON.parse(text);
  const parentLabels = parentPointer === '' ? [] : rowAt(doc, parentPointer).labelPath;
  const container = childContainer(text, doc, parentPointer);
  const containerDoc = JSON.parse(container.text);
  const siblings = get(containerDoc, [...container.path, 'properties']) ?? {};
  if (Object.hasOwn(siblings, key)) {
    throw new Error(`This form already has a field called "${key}" here.`);
  }
  const orders = Object.values(siblings)
    .map((sibling) => sibling?.['x-grout']?.order)
    .filter(Number.isInteger);
  const order = (orders.length === 0 ? 0 : Math.max(...orders)) + 10;
  const labelBase = [prefix, ...parentLabels, key].join('.');
  return setAt(
    container.text,
    [...container.path, 'properties', key],
    fieldTemplate(field, labelBase, order),
  );
}

/**
 * Remove a field and its `required` entry.
 *
 * @param {string} text
 * @param {string} pointer
 * @returns {string}
 */
export function removeField(text, pointer) {
  const doc = JSON.parse(text);
  const row = rowAt(doc, pointer);
  const required = get(doc, [...row.containerPath, 'required']);
  let next = text;
  if (Array.isArray(required) && required.includes(row.key)) {
    next = removeAt(next, [...row.containerPath, 'required', required.indexOf(row.key)]);
  }
  return removeAt(next, [...row.containerPath, 'properties', row.key]);
}

/**
 * Rename a field, in place, and its `required` entry.
 *
 * @param {string} text
 * @param {string} pointer
 * @param {string} newKey
 * @returns {string}
 */
export function renameField(text, pointer, newKey) {
  if (typeof newKey !== 'string' || newKey.trim() === '') throw new Error('A field needs a name.');
  const doc = JSON.parse(text);
  const row = rowAt(doc, pointer);
  if (newKey === row.key) return text;
  const siblings = get(doc, [...row.containerPath, 'properties']) ?? {};
  if (Object.hasOwn(siblings, newKey)) {
    throw new Error(`This form already has a field called "${newKey}" here.`);
  }
  let next = renameKey(text, [...row.containerPath, 'properties'], row.key, newKey);
  const required = get(doc, [...row.containerPath, 'required']);
  if (Array.isArray(required) && required.includes(row.key)) {
    next = setAt(next, [...row.containerPath, 'required', required.indexOf(row.key)], newKey);
  }
  return next;
}

/**
 * After a rename, move the field's label and description keys along with it when they were
 * made from its old name (`….<old>.label` becomes `….<new>.label`). Keys named some other way
 * are the developer's choice and stay.
 *
 * @param {string} text The form schema, with the field already renamed.
 * @param {string} pointer The field's pointer after the rename.
 * @param {string} oldKey
 * @param {string} newKey
 * @returns {{text: string, renames: Array<[string, string]>}} The catalog keys to rename too.
 */
export function relabelField(text, pointer, oldKey, newKey) {
  const row = rowAt(JSON.parse(text), pointer);
  const annotation = get(JSON.parse(text), [...row.path, 'x-grout']) ?? {};
  /** @type {Array<[string, string]>} */
  const renames = [];
  let next = text;
  for (const member of ['label', 'description']) {
    const key = annotation[member];
    const suffix = `.${oldKey}.${member}`;
    if (typeof key !== 'string' || !key.endsWith(suffix)) continue;
    const renamed = `${key.slice(0, -suffix.length)}.${newKey}.${member}`;
    next = setAt(next, [...row.path, 'x-grout', member], renamed);
    renames.push([key, renamed]);
  }
  return { text: next, renames };
}

/**
 * Move a field one place up (-1) or down (1) among its siblings, by its `x-grout.order`.
 *
 * @param {string} text
 * @param {string} pointer
 * @param {-1 | 1} direction
 * @returns {string}
 */
export function moveField(text, pointer, direction) {
  const doc = JSON.parse(text);
  const row = rowAt(doc, pointer);
  const siblings = walk(doc).filter((candidate) => candidate.parentPointer === row.parentPointer);
  const index = siblings.findIndex((candidate) => candidate.pointer === pointer);
  const other = siblings[index + direction];
  if (other === undefined) return text;
  const orderPath = (target) => [...target.path, 'x-grout', 'order'];
  if (row.order !== undefined && other.order !== undefined && row.order !== other.order) {
    return setAt(setAt(text, orderPath(row), other.order), orderPath(other), row.order);
  }
  // Orders missing or equal: number every sibling afresh, in the new sequence.
  const sequence = [...siblings];
  [sequence[index], sequence[index + direction]] = [sequence[index + direction], sequence[index]];
  return sequence.reduce(
    (next, sibling, position) => setAt(next, orderPath(sibling), (position + 1) * 10),
    text,
  );
}

/**
 * Make a field required or optional. A required text field with no `minLength` gets
 * `minLength: 1`, or an empty one would still publish; an `enum` or `const` that cannot be ""
 * needs none.
 *
 * @param {string} text
 * @param {string} pointer
 * @param {boolean} required
 * @returns {string}
 */
export function setRequired(text, pointer, required) {
  const doc = JSON.parse(text);
  const row = rowAt(doc, pointer);
  const list = get(doc, [...row.containerPath, 'required']);
  const has = Array.isArray(list) && list.includes(row.key);
  if (!required) {
    return has ? removeAt(text, [...row.containerPath, 'required', list.indexOf(row.key)]) : text;
  }
  let next = text;
  if (!has) {
    next = Array.isArray(list)
      ? setAt(next, [...row.containerPath, 'required', list.length], row.key)
      : setAt(next, [...row.containerPath, 'required'], [row.key]);
  }
  const node = get(doc, row.path) ?? {};
  const cannotBeEmpty =
    (Array.isArray(node.enum) && !node.enum.includes('')) ||
    (Object.hasOwn(node, 'const') && node.const !== '');
  const bounded = Number.isInteger(node.minLength) && node.minLength >= 1;
  if (TEXT_FIELDS.has(row.field ?? '') && !cannotBeEmpty && !bounded) {
    next = setAt(next, [...row.path, 'minLength'], 1);
  }
  return next;
}

/**
 * Set one keyword of a field, or remove it with `undefined`.
 *
 * @param {string} text
 * @param {string} pointer
 * @param {string} keyword
 * @param {unknown} value
 * @returns {string}
 */
export function setRule(text, pointer, keyword, value) {
  const row = rowAt(JSON.parse(text), pointer);
  return value === undefined
    ? dropSentence(removeAt(text, [...row.path, keyword]), row.path, keyword)
    : setAt(text, [...row.path, keyword], value);
}

/**
 * Take away the widget's own sentence for a rule that has gone (`x-grout.messages`): an install
 * refuses a sentence for a rule the field does not have (FORM-066).
 *
 * @param {string} text
 * @param {Array<string | number>} path The field's path.
 * @param {string} keyword
 * @returns {string}
 */
function dropSentence(text, path, keyword) {
  const at = [...path, 'x-grout', 'messages'];
  const messages = get(JSON.parse(text), at);
  if (!isObject(messages) || !Object.hasOwn(messages, keyword)) return text;
  return removeAt(text, Object.keys(messages).length === 1 ? at : [...at, keyword]);
}

/**
 * Change a field's type. The subschema takes the new type's shape (its `type`, and the
 * `enum`, `format` or structure a new field of that type would start with), keeps the rules the
 * new type still offers, drops the ones it does not, and leaves everything the editor has no
 * control for, its labels and its order as they were.
 *
 * @param {string} text
 * @param {string} pointer
 * @param {string} field One of the twelve field types.
 * @returns {string}
 */
export function changeFieldType(text, pointer, field) {
  if (!FIELD_TYPES.includes(field)) {
    throw new Error(`"${field}" is not a field type. Use one of: ${FIELD_TYPES.join(', ')}.`);
  }
  const doc = JSON.parse(text);
  const row = rowAt(doc, pointer);
  const node = get(doc, row.path) ?? {};
  const shape = fieldTemplate(field, 'unused', 0);
  delete shape['x-grout'];
  const unknown = new Set(keptAsWritten(node, row.field ?? ''));
  const keep = new Set([
    ...(RULES_BY_FIELD[field] ?? []),
    ...(STRUCTURE[field] ?? []),
    ...Object.keys(shape),
  ]);
  let next = text;
  for (const key of Object.keys(node)) {
    if (key === 'x-grout' || unknown.has(key) || keep.has(key)) continue;
    next = dropSentence(removeAt(next, [...row.path, key]), row.path, key);
  }
  for (const [key, value] of Object.entries(shape)) {
    if (key === 'type' || !Object.hasOwn(node, key)) next = setAt(next, [...row.path, key], value);
  }
  return setAt(next, [...row.path, 'x-grout', 'field'], field);
}

/**
 * The keys of a field's subschema the editor has no control for, in the order written.
 *
 * @param {Record<string, unknown>} subschema
 * @param {string} field
 * @returns {string[]}
 */
export function keptAsWritten(subschema, field) {
  const known = new Set([
    'type',
    'x-grout',
    ...(RULES_BY_FIELD[field] ?? []),
    ...(STRUCTURE[field] ?? []),
  ]);
  return Object.keys(subschema ?? {}).filter((key) => !known.has(key));
}

/** Every `x-grout` label and description key in a document, and every rule's own sentence. */
function annotationKeys(doc) {
  const found = [];
  const visit = (node) => {
    if (Array.isArray(node)) return node.forEach(visit);
    if (!isObject(node)) return undefined;
    for (const [key, child] of Object.entries(node)) {
      if (key === 'x-grout' && isObject(child)) {
        for (const member of ['label', 'description']) {
          if (typeof child[member] === 'string') found.push(child[member]);
        }
        const sentences = isObject(child.messages) ? Object.values(child.messages) : [];
        found.push(...sentences.filter((key) => typeof key === 'string'));
      } else {
        visit(child);
      }
    }
    return undefined;
  };
  visit(doc);
  return found;
}

/**
 * The catalog prefix this schema's label keys already use (`mcq` in `mcq.stem.label`), so new
 * keys match; `fallback` when it has none.
 *
 * @param {unknown} doc
 * @param {string} fallback
 * @returns {string}
 */
export function labelPrefix(doc, fallback) {
  const counts = new Map();
  for (const key of annotationKeys(doc)) {
    const head = key.split('.')[0];
    counts.set(head, (counts.get(head) ?? 0) + 1);
  }
  let best = fallback;
  let most = 0;
  for (const [head, count] of counts) {
    if (count > most) [best, most] = [head, count];
  }
  return best;
}

export { annotationKeys };
