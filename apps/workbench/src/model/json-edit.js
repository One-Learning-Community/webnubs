// Edits to a JSON file's text that change one value and leave every other byte alone.
//
// The files the workbench writes are the developer's: they may be formatted by Prettier, by
// hand or by nothing, and carry keywords the workbench has no control for. Parsing and
// re-serialising would reflow all of it. So each edit finds the one node it changes (with
// `jsonc-parser`'s tree, which carries offsets) and splices new text in at that node, written
// in the style already around it: on one line where the old value or the enclosing object was
// on one line, indented like its siblings where they were on lines of their own.
//
// jsonc-parser's own `modify` is not used for insertion: it re-formats the edited range, and
// that range can take in the previous sibling's value, reflowing a one-line object the edit
// never meant to touch.
//
// A path is an array of object keys and array indexes, the same as jsonc-parser's.

import { applyEdits, findNodeAtLocation, modify, parseTree } from 'jsonc-parser';

/**
 * The file's own formatting: its indent unit and its line ending.
 *
 * @param {string} text
 * @returns {{unit: string, eol: string}}
 */
export function formattingOf(text) {
  const eol = text.includes('\r\n') ? '\r\n' : '\n';
  const indented = /^([ \t]+)\S/m.exec(text);
  return { unit: indented?.[1] ?? '  ', eol };
}

/** The text of `value` on one line, spaced the way Prettier writes short JSON. */
function compact(value) {
  if (Array.isArray(value)) return `[${value.map(compact).join(', ')}]`;
  if (value !== null && typeof value === 'object') {
    const entries = Object.entries(value);
    if (entries.length === 0) return '{}';
    return `{ ${entries.map(([key, item]) => `${JSON.stringify(key)}: ${compact(item)}`).join(', ')} }`;
  }
  return JSON.stringify(value);
}

/** The text of `value` over several lines, its continuation lines starting at `indent`. */
function spread(value, indent, { unit, eol }) {
  if (value === null || typeof value !== 'object') return JSON.stringify(value);
  const empty = Array.isArray(value) ? value.length === 0 : Object.keys(value).length === 0;
  if (empty) return Array.isArray(value) ? '[]' : '{}';
  return JSON.stringify(value, null, unit).split('\n').join(`${eol}${indent}`);
}

/** The whitespace that starts the line `offset` is on. */
function lineIndent(text, offset) {
  const start = text.lastIndexOf('\n', offset - 1) + 1;
  return /^[ \t]*/.exec(text.slice(start))?.[0] ?? '';
}

/** Whether a node's text runs over more than one line. */
const multiline = (text, node) => text.slice(node.offset, node.offset + node.length).includes('\n');

/** A value worth spreading over lines when it is written fresh into a multi-line object. */
const isNonEmptyContainer = (value) =>
  value !== null &&
  typeof value === 'object' &&
  (Array.isArray(value) ? value.length > 0 : Object.keys(value).length > 0);

const splice = (text, offset, length, insert) =>
  text.slice(0, offset) + insert + text.slice(offset + length);

/**
 * Set the value at `path`, adding the key (or appending the array element) when it is not
 * there. Missing parent objects are created.
 *
 * @param {string} text
 * @param {Array<string | number>} path
 * @param {unknown} value Anything JSON can hold. `undefined` removes, as {@link removeAt}.
 * @returns {string}
 */
export function setAt(text, path, value) {
  if (value === undefined) return removeAt(text, path);
  const format = formattingOf(text);
  const root = parseTree(text);
  if (root === undefined) throw new Error('The file is not JSON.');

  const existing = findNodeAtLocation(root, path);
  if (existing !== undefined) {
    const written = multiline(text, existing)
      ? spread(value, lineIndent(text, existing.offset), format)
      : compact(value);
    return splice(text, existing.offset, existing.length, written);
  }

  const parentPath = path.slice(0, -1);
  const last = path.at(-1);
  const parent = parentPath.length === 0 ? root : findNodeAtLocation(root, parentPath);
  if (parent === undefined) {
    return setAt(text, parentPath, typeof last === 'number' ? [value] : { [last]: value });
  }

  const isArray = parent.type === 'array';
  if (isArray !== (typeof last === 'number')) {
    throw new Error(`Cannot set ${path.join('/')}: the parent is ${parent.type}.`);
  }
  const member = (indent) => {
    const written = isNonEmptyContainer(value) ? spread(value, indent, format) : compact(value);
    return isArray ? written : `${JSON.stringify(last)}: ${written}`;
  };

  const children = parent.children ?? [];
  if (children.length === 0) {
    // `{}` or `[]`: write the member inside, on its own line when the container's line is
    // itself indented in a multi-line file, otherwise on the container's line.
    const open = parent.offset + 1;
    const close = parent.offset + parent.length - 1;
    if (!text.slice(0, parent.offset).includes('\n') && parentPath.length > 0) {
      return splice(text, open, close - open, isArray ? compact(value) : ` ${member('')} `);
    }
    const outer = lineIndent(text, parent.offset);
    const inner = outer + format.unit;
    return splice(
      text,
      open,
      close - open,
      `${format.eol}${inner}${member(inner)}${format.eol}${outer}`,
    );
  }

  const lastChild = /** @type {import('jsonc-parser').Node} */ (children.at(-1));
  const end = lastChild.offset + lastChild.length;
  if (!multiline(text, parent)) {
    return splice(
      text,
      end,
      0,
      `, ${isArray ? compact(value) : `${JSON.stringify(last)}: ${compact(value)}`}`,
    );
  }
  const indent = lineIndent(text, lastChild.offset);
  return splice(text, end, 0, `,${format.eol}${indent}${member(indent)}`);
}

/**
 * Remove the key (or array element) at `path`. A path that is not there changes nothing.
 *
 * @param {string} text
 * @param {Array<string | number>} path
 * @returns {string}
 */
export function removeAt(text, path) {
  const root = parseTree(text);
  if (root === undefined || findNodeAtLocation(root, path) === undefined) return text;
  const { unit, eol } = formattingOf(text);
  const edits = modify(text, path, undefined, {
    formattingOptions: unit.startsWith('\t')
      ? { insertSpaces: false, tabSize: 1, eol }
      : { insertSpaces: true, tabSize: unit.length, eol },
  });
  return applyEdits(text, edits);
}

/**
 * Rename one key of the object at `parentPath`, in place: the property keeps its position and
 * its value's text.
 *
 * @param {string} text
 * @param {Array<string | number>} parentPath The object holding the key.
 * @param {string} from
 * @param {string} to
 * @returns {string}
 */
export function renameKey(text, parentPath, from, to) {
  const root = parseTree(text);
  const parent = root === undefined ? undefined : findNodeAtLocation(root, parentPath);
  if (parent?.type !== 'object') throw new Error(`There is no object at ${parentPath.join('/')}.`);
  const properties = parent.children ?? [];
  const named = (key) => properties.find((property) => property.children?.[0]?.value === key);
  const property = named(from);
  if (property === undefined) throw new Error(`The object has no "${from}" to rename.`);
  if (from !== to && named(to) !== undefined) {
    throw new Error(`The object already has "${to}".`);
  }
  const keyNode = /** @type {import('jsonc-parser').Node} */ (property.children?.[0]);
  return splice(text, keyNode.offset, keyNode.length, JSON.stringify(to));
}
