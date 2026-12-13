// The constraint dispatch, and the walk that finds the fields to dispatch on.
//
// Four of the twelve field types carry a constraint the JSON Schema keywords
// cannot express. The other eight carry none, so a name outside the set below is
// not an error — it is "nothing to check".
//
// THE FIELD NAME IS VALIDATED AGAINST THE CLOSED SET BEFORE IT IS USED TO INDEX
// ANYTHING. The ordering is the security property rather than a stylistic
// preference: the name arrives inside widget-supplied JSON, and a string like
// `constructor`, `__proto__`, `toString`, or `valueOf` used as an index resolves
// to something callable on almost any object. Checking membership first means
// such a string never reaches an index operation at all. The map is additionally
// given a null prototype, so even an indexing bug could not reach an inherited
// member — but that is defence in depth and the ordering is the guarantee. This
// reproduces `packages/widget-base/src/grant.js`, which is the repository's
// canonical statement of the pattern.
//
// The `format` check here is the render-time half of a rule the install gate
// also enforces, and the six names are IMPORTED rather than restated. A
// set the two tiers must agree on cannot be written down twice, because two
// copies is precisely the arrangement in which they come to disagree.

import { FIELD_TYPES, IMPLEMENTED_FORMATS } from '@webnubs/form-schema/vocabulary';
import { checkAssetRef } from './asset-ref.js';
import { checkMarkdown } from './markdown.js';
import { checkUrl } from './url.js';

/**
 * The four constraint-bearing field types (FORM-022, FORM-023, FORM-025).
 *
 * THIS SET IS CLOSED. ADDING A MEMBER IS A SPECIFICATION MINOR AND NOT AN EDIT
 * TO THIS FILE. Four rather than twelve, and the eight absences are the
 * interesting part: `string`, `text`, `number`, `boolean`, `enum`, `group`,
 * `repeat`, and `custom` are each fully described by the JSON Schema keywords
 * beside them, so a constraint here would be a second, divergent expression of
 * something already checked.
 *
 * @type {ReadonlyArray<string>}
 */
export const CONSTRAINT_NAMES = Object.freeze(['url', 'asset-ref', 'markdown', 'markdown-inline']);

/**
 * Name to checker. Null-prototype, frozen, and never indexed before the name has
 * been tested for membership of {@link CONSTRAINT_NAMES}.
 */
const CHECKERS = Object.freeze(
  Object.assign(Object.create(null), {
    url: (value, path) => checkUrl(value, path),
    'asset-ref': (value, path, context) => checkAssetRef(value, path, context),
    markdown: (value, path) => checkMarkdown(value, path, 'markdown'),
    'markdown-inline': (value, path) => checkMarkdown(value, path, 'markdown-inline'),
  }),
);

/**
 * The formats the render tier can actually enforce, as a set for membership
 * testing. Derived from the imported constant rather than written out.
 */
const FORMATS = Object.freeze(new Set(IMPLEMENTED_FORMATS));

/** The twelve legal field names, as a set. Imported, not restated. */
const KNOWN_FIELDS = Object.freeze(new Set(FIELD_TYPES));

/**
 * Walk a schema alongside a value and collect every constraint error.
 *
 * @param {unknown} value The original, un-normalised value.
 * @param {unknown} schema The widget-supplied form schema or subschema.
 * @param {{metadata?: unknown}} [context] The content envelope's `metadata`.
 *
 *   THE ACTIVE LOCALE IS NOT A MEMBER OF THIS OBJECT AND MUST NOT BECOME ONE. A
 *   verdict that depended on display language would mean a value that validates
 *   for an author working in one language and fails for an author working in
 *   another — FORM-026 broken along an axis nobody would think to test. Catalog
 *   keys are resolved for display, after a verdict, by the studio.
 * @returns {Array<{instancePath: string, keyword: string, value: unknown,
 *   message: string}>}
 */
export function checkConstraints(value, schema, context) {
  const errors = [];
  walk(schema, value, '', context, errors, new Map(), schema);
  return errors;
}

/**
 * @param {unknown} schema
 * @param {unknown} value
 * @param {string} path
 * @param {{metadata?: unknown} | undefined} context
 * @param {Array<{instancePath: string, keyword: string, value: unknown, message: string}>} errors
 * @param {Map<object, Set<unknown>>} onPath Each schema between the root and here,
 *   with the values it met there. A schema is authored data and may be circular;
 *   without this a hostile one would hang the walk rather than being reported.
 * @param {unknown} root The whole form subschema, for resolving `$ref`.
 */
function walk(schema, value, path, context, errors, onPath, root) {
  if (schema === null || typeof schema !== 'object' || Array.isArray(schema)) return;

  // AN ABSENT VALUE IS NOT THIS LAYER'S BUSINESS. `required` is a keyword and the
  // keyword layer reports it; a constraint about the SHAPE of a value has nothing
  // to say about a value that is not there. `descend` below already skips a
  // property whose value is absent, so inside a document walk the question never
  // arises — but the PER-FIELD entry point has no walk in front of it, and without
  // this the two disagree. The concrete cost of the disagreement: an author leaves
  // an optional `url` field empty, the keyword layer accepts it because the widget
  // declared `type: ["string", "null"]`, and this layer says "This must be an
  // absolute URL using the https scheme" — a red field an author cannot clear by
  // leaving it empty, which is what optional means.
  //
  // THE TEST IS `undefined` AND IT IS THE SAME TEST `descend` MAKES, written here
  // once rather than in each of the two checks below. It is deliberately not
  // `normalise(value) === ABSENT`: that would also skip a function, a symbol, or
  // `NaN`, none of which `descend` skips, so it would replace one disagreement
  // between the entry points with another. And it is deliberately not `null`:
  // `descend` descends into a property explicitly set to `null`, the two entry
  // points already agree about that value, and a widget that meant it to be legal
  // says so in `type`.
  //
  // This sits above `checkFormat` as well as `checkField` because an unimplemented
  // `format` is likewise never reported against an absent property by the walk.
  // `descend` is a no-op for an absent value in any case — there is nothing to
  // index and nothing to iterate — so returning here loses no traversal.
  if (value === undefined) return;

  // A CYCLE IS THE SAME SCHEMA MEETING THE SAME VALUE AGAIN ON ONE PATH. Keyed on the pair,
  // not the schema alone, because a recursive group (`node.child` -> `$ref: node`) meets the
  // same schema once per level of a finite value and must keep checking each level; a `$ref`
  // loop with no descent, or a cyclic value, repeats the pair and stops.
  const seen = onPath.get(schema);
  if (seen !== undefined && seen.has(value)) return;
  if (seen === undefined) onPath.set(schema, new Set([value]));
  else seen.add(value);

  try {
    checkFormat(schema, value, path, errors);
    checkField(schema, value, path, context, errors);
    descend(schema, value, path, context, errors, onPath, root);

    // FORM-050: a field behind a same-document `$ref` is a field the form presents (the
    // studio's form resolves the reference), so the field checks follow it, with the same
    // value and location.
    const target = resolveLocalRef(root, readOwn(schema, '$ref'));
    if (target !== undefined) walk(target, value, path, context, errors, onPath, root);
  } finally {
    const set = onPath.get(schema);
    set.delete(value);
    if (set.size === 0) onPath.delete(schema);
  }
}

/**
 * Report a `format` the render tier cannot enforce.
 *
 * FORM-020 permits only the six names in `IMPLEMENTED_FORMATS`, and the
 * install gate refuses a schema declaring any other. This is the same rule at
 * render time, and it is not redundant: content reaches a renderer by routes
 * that never passed an install gate — imported, migrated, or written by hand.
 *
 * It is reported rather than ignored because the render-time validator SKIPS a
 * `format` it does not recognise. It does not reject it; the value validates
 * clean. So silently passing here would mean a constraint the author wrote, that
 * looks enforced, and that nothing enforces — the failure mode FORM-026 exists
 * to forbid, arriving through the keyword that looks most like a standard one.
 *
 * @param {object} schema
 * @param {unknown} value
 * @param {string} path
 * @param {Array<{instancePath: string, keyword: string, value: unknown, message: string}>} errors
 */
function checkFormat(schema, value, path, errors) {
  const format = readOwn(schema, 'format');
  if (typeof format !== 'string' || FORMATS.has(format)) return;

  errors.push(
    Object.freeze({
      instancePath: path,
      keyword: 'format',
      value,
      message:
        `The schema declares the format "${format}", which this validator does not ` +
        'implement, so the constraint would not be enforced.',
    }),
  );
}

/**
 * Dispatch the field-type constraint, membership tested before any indexing.
 *
 * @param {object} schema
 * @param {unknown} value
 * @param {string} path
 * @param {{metadata?: unknown} | undefined} context
 * @param {Array<{instancePath: string, keyword: string, value: unknown, message: string}>} errors
 */
function checkField(schema, value, path, context, errors) {
  const annotation = readOwn(schema, 'x-grout');
  const field = readOwn(annotation, 'field');

  if (typeof field !== 'string') return;

  // Membership FIRST. Both tests run before `CHECKERS` is indexed.
  if (!KNOWN_FIELDS.has(field)) return;
  if (!CONSTRAINT_NAMES.includes(field)) return;

  // Only now, with `field` proven to be one of four literal strings, is it used
  // as an index.
  const checker = CHECKERS[field];
  const result = checker(value, path, context);
  if (!result.valid) errors.push(...result.errors);
}

/**
 * Descend into the positions that hold a subschema and a corresponding value.
 *
 * `properties`, `items`, and `prefixItems` — which is what `group` and `repeat`
 * are built from — and, through `walk`, a same-document `$ref` (FORM-050). Not
 * `allOf`, `anyOf`, `oneOf`, `if`/`then`/`else`, `not`, `dependentSchemas`,
 * `contains` or `additionalProperties`: a subschema reached only through those is
 * not a field the form presents, and FORM-050 keeps the field checks out of it.
 *
 * @param {object} schema
 * @param {unknown} value
 * @param {string} path
 * @param {{metadata?: unknown} | undefined} context
 * @param {Array<{instancePath: string, keyword: string, value: unknown, message: string}>} errors
 * @param {Map<object, Set<unknown>>} onPath
 * @param {unknown} root
 */
function descend(schema, value, path, context, errors, onPath, root) {
  const properties = readOwn(schema, 'properties');
  if (properties !== null && typeof properties === 'object' && value !== null) {
    for (const key of Object.keys(properties)) {
      const child = readOwn(value, key);
      if (child === undefined) continue;
      walk(
        readOwn(properties, key),
        child,
        `${path}/${escapeToken(key)}`,
        context,
        errors,
        onPath,
        root,
      );
    }
  }

  if (!Array.isArray(value)) return;

  const prefixItems = readOwn(schema, 'prefixItems');
  if (Array.isArray(prefixItems)) {
    for (let index = 0; index < prefixItems.length && index < value.length; index += 1) {
      walk(prefixItems[index], value[index], `${path}/${index}`, context, errors, onPath, root);
    }
  }

  const items = readOwn(schema, 'items');
  if (items !== null && typeof items === 'object' && !Array.isArray(items)) {
    const start = Array.isArray(prefixItems) ? prefixItems.length : 0;
    for (let index = start; index < value.length; index += 1) {
      walk(items, value[index], `${path}/${index}`, context, errors, onPath, root);
    }
  }
}

/**
 * Resolve a same-document `$ref` (`#` or `#/...`) against the root schema. Anything else —
 * not a string, another document, an anchor, a pointer that lands on nothing or on a
 * non-object — resolves to nothing: the install gate refuses such a reference (FORM-048),
 * and content reaching a renderer by another route gets no field checks through it rather
 * than a guess.
 *
 * @param {unknown} root
 * @param {unknown} ref
 * @returns {object | undefined}
 */
function resolveLocalRef(root, ref) {
  if (typeof ref !== 'string' || !ref.startsWith('#')) return undefined;
  let pointer;
  try {
    pointer = decodeURIComponent(ref.slice(1));
  } catch {
    return undefined;
  }
  if (pointer !== '' && !pointer.startsWith('/')) return undefined;
  let current = root;
  if (pointer !== '') {
    for (const encoded of pointer.slice(1).split('/')) {
      current = readOwn(current, encoded.replaceAll('~1', '/').replaceAll('~0', '~'));
      if (current === undefined) return undefined;
    }
  }
  return current !== null && typeof current === 'object' && !Array.isArray(current)
    ? current
    : undefined;
}

/**
 * RFC 6901 token escaping. `~` first, or the `/` replacement's output would be
 * escaped again by the `~` pass.
 *
 * @param {string} token
 */
function escapeToken(token) {
  return token.replaceAll('~', '~0').replaceAll('/', '~1');
}

/**
 * Read an own data property without invoking anything. See the identical
 * reasoning in `../normalise.js` — schema and value are both authored data, and
 * indexing either reaches through the prototype chain.
 *
 * @param {unknown} source
 * @param {string} key
 * @returns {unknown}
 */
function readOwn(source, key) {
  if (source === null || typeof source !== 'object') return undefined;
  const descriptor = Object.getOwnPropertyDescriptor(source, key);
  if (descriptor === undefined || !('value' in descriptor)) return undefined;
  return descriptor.value;
}
