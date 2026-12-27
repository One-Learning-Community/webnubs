// Which fields a migration left without a value — the derivation the publish gate
// is built on.
//
// THE TEST, EXACTLY. MIGRATE-040: a field needs attention when, and only when, it
// is required by its parent subschema, has no `default` in its own subschema, and
// is absent from the config. All three, and the conjunction is what keeps the set
// small enough to be useful — an optional field left empty is an author's choice,
// and a required field with a `default` is not a hole because the schema says what
// it is. "When, and only when" is MIGRATE-040's own phrasing: a host that adds a
// condition of its own produces a publish gate whose behaviour a widget author
// cannot predict from their own schema, and the schema stops being the contract.
//
// WHAT THIS IS NOT. It is not "the value is invalid". A field holding a bad URL is
// an ordinary validation error and gates publishing through
// `@webnubs/content-validate` and the normal path, with no reference to migration
// at all. The two are answered by different questions — "is this value acceptable"
// against "is there a value" — and a host that folded them together would report a
// missing required field as a validation error, telling an author their input was
// rejected when no input was ever given. MIGRATE-044 gates publishing on this set;
// MIGRATE-045 forbids gating opening or rendering on it, because opening is how
// the hole gets filled.
//
// IT REPORTS ABSENCE AND NEVER SUPPLIES A VALUE. Nothing here guesses, auto-fills
// or substitutes. A record that introduces a required field cannot always invent a
// value for it, and inventing one is worse than leaving it empty — a plausible
// default is a wrong answer that nobody reviews, published under an author's name.
//
// TWO IMPLEMENTATION RULES, AND EACH ONE PRODUCES A GATE THAT IS QUIETLY WRONG
// RATHER THAN OBVIOUSLY BROKEN IF IT IS GOT WRONG.
//
//  1. ABSENCE IS THE KEY NOT BEING PRESENT ON THE OBJECT, TESTED AS AN OWN
//     PROPERTY. It is NOT the value being falsy. MIGRATE-042 names the three:
//     `false` is a legitimate value for a boolean, zero for a number, and the
//     empty string for a string an author deliberately cleared. A falsy test
//     refuses to publish a document whose author can see, on screen, that the
//     field is filled in — and leaves them nothing to do about it. The two tests
//     agree on almost every fixture anybody writes and disagree on exactly the
//     values authors are least likely to report as a bug, which is why this is the
//     requirement most likely to be implemented as a one-character shortcut and
//     least likely to be caught by the tests written alongside it.
//
//     The single exception, stated rather than left to be discovered: an own key
//     whose value is `undefined` counts as ABSENT. `undefined` is not a JSON value
//     and cannot survive the round trip that produced this config, so a key holding
//     one was assigned by a migration record rather than by an author — and
//     treating it as present would gate nothing while reporting nothing.
//
//  2. THE WALK DESCENDS INTO OBJECT GROUPS AND INTO EACH ITEM OF A REPEATABLE
//     GROUP, AND IT RESOLVES INTERNAL REFERENCES (MIGRATE-043). A top-level walk
//     passes every test written against a flat fixture, and there is no flat
//     fixture that makes the omission visible. It also reports nothing on the exact
//     case this derivation exists for: a required defaultless field inside a
//     repeated item is where a migration most often leaves a hole, because a record
//     adding a field to a group has to add it to every existing item and cannot
//     invent the values. A nested widget that always publishes clean is the
//     symptom.
//
// A REPEATABLE GROUP WITH ZERO ITEMS CONTRIBUTES NOTHING, and this is correct
// rather than a gap. There is no item, so there is no hole in one. The intuitive
// alternative — report the group's required item fields once, so the author knows
// what an item would need — would refuse to publish a group the author deliberately
// left empty, which is a legal document and a common one.
//
// This module imports `./schema/read.js` and `./adapt/builtins.js`.

import { BUILTIN_FIELDS } from './adapt/builtins.js';
import { hasOwnData, joinPointer, orderedFields, readOwn, resolveRef } from './schema/read.js';

/**
 * One field with no value.
 *
 * @typedef {Readonly<{
 *   pointer: string,
 *   labelKey: string | null,
 *   field: string | null,
 *   itemPointer: string | null,
 *   itemIndex: number | null,
 * }>} NeedsAttentionEntry
 *
 * `pointer` is an absolute JSON Pointer into the config, so a link in the refusal
 * summary can move focus to the control that holds it.
 *
 * `labelKey` is the catalog key, UNRESOLVED. This module has no locale, no
 * catalogs and no opinion about display: resolution belongs to the studio, which
 * has both, and a derivation that returned display text would have to be re-run
 * when a preference changed. `null` when the subschema carries no label — a
 * schema the install gate would have refused, reachable here because content
 * arrives by routes that never passed one.
 *
 * `itemPointer` and `itemIndex` describe the containing repeatable-group ITEM, and
 * are `null` for a field that is not inside one. Both are carried rather than only
 * the pointer, because "the third card" is what the refusal summary has to say and
 * re-parsing an index back out of a pointer is a second place to get JSON Pointer
 * escaping wrong. The index is zero-based; the ordinal is the studio's to phrase,
 * through a plural-aware catalog key.
 */

/**
 * Derive the set of fields needing attention.
 *
 * DERIVED, NEVER READ FROM THE CONTENT (MIGRATE-038, MIGRATE-039). A declaration
 * carried in content is a fact recorded at one moment and consulted at another,
 * and everything in between can make it wrong: an author fills the field in and
 * the declaration still names it; a later record adds a second required field and
 * the declaration does not name that one, because the record's author had no way
 * to write into content that already existed. Asking the question against the two
 * documents in hand is correct by construction at the moment it is asked.
 *
 * TOTAL. Every input returns a list and none throws. A config that is not an
 * object reports every required defaultless top-level field, which is the honest
 * answer — none of them has a value.
 *
 * @param {unknown} config The post-migration config, as stored.
 * @param {unknown} formSchema The form schema of the TARGET revision — the one the
 *   chain converged on, not the one the content was authored against.
 * @returns {ReadonlyArray<NeedsAttentionEntry>} In the order the form presents the
 *   fields, so the refusal summary reads top to bottom down the form rather than
 *   in whatever order a walk happened to visit.
 */
export function deriveNeedsAttention(config, formSchema) {
  const root = resolveRef(formSchema, formSchema);
  if (root === undefined || root.kind !== 'schema') return Object.freeze([]);

  /** @type {NeedsAttentionEntry[]} */
  const found = [];
  const onPath = new Set();
  if (isPlainObject(config)) onPath.add(config);
  walk(root.schema, config, '', formSchema, NO_ITEM, found, onPath);
  return Object.freeze(found);
}

/**
 * An object a walk can descend into: not null, not an array.
 *
 * @param {unknown} value
 * @returns {value is object}
 */
function isPlainObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

/** The frame for a field that is not inside a repeatable-group item. */
const NO_ITEM = Object.freeze({ pointer: null, index: null });

/**
 * @typedef {Readonly<{pointer: string | null, index: number | null}>} ItemFrame
 */

/**
 * Walk one object subschema against the config value that should satisfy it.
 *
 * @param {unknown} schema An already-resolved object subschema.
 * @param {unknown} value The config value at this position.
 * @param {string} pointer The absolute config pointer of `value`.
 * @param {unknown} root The whole form schema, for `$ref` resolution.
 * @param {ItemFrame} item The nearest enclosing repeatable-group item.
 * @param {NeedsAttentionEntry[]} found
 * @param {Set<object>} onPath The CONFIG values between the root and here — not the
 *   schema objects.
 *
 *   THE DISTINCTION IS THE DIFFERENCE BETWEEN THIS WALK AND THE LAYOUT ADAPTER'S,
 *   AND GETTING IT WRONG UNDER-REPORTS. A recursive schema — a group whose
 *   properties include itself, which is how a widget describes an outline or a
 *   nested menu — is perfectly legal, and its depth is bounded by the config rather
 *   than by the schema. Guarding on schema identity would stop this walk at the
 *   first repetition and report nothing below it, so a tree-shaped widget would
 *   always publish clean: Pitfall 6's symptom arriving through the cycle guard
 *   instead of through a top-level-only walk. The adapter has to guard on schema
 *   identity because it has no config to bound it; this walk has one, so it guards
 *   on the thing that actually terminates.
 *
 *   A config from JSON cannot be cyclic. One assembled in memory by a migration
 *   record can be, and an ancestor repeating in the value chain is exactly that.
 * @returns {void}
 */
function walk(schema, value, pointer, root, item, found, onPath) {
  for (const { key, subschema, required } of orderedFields(schema)) {
    const childPointer = joinPointer(pointer, key);
    const resolved = resolveRef(subschema, root);
    const child =
      resolved !== undefined && resolved.kind === 'schema' ? resolved.schema : undefined;

    // ABSENCE, TESTED AS AN OWN PROPERTY OF THE CONFIG. `key` arrived inside
    // widget-supplied JSON, so `key in value` would answer `true` for `toString`,
    // `constructor` and `valueOf` against any plain object — and a required field
    // named any of those would be reported as filled in when it is missing, which
    // is this derivation failing silently in the direction that lets broken content
    // publish. Reading through an own data-property descriptor is what makes the
    // question "did this document say anything under this name" rather than "does
    // anything answer to this name".
    const stored = hasOwnData(value, key) ? readOwn(value, key) : undefined;
    const present = hasOwnData(value, key) && stored !== undefined;

    // A SUBSCHEMA THIS PACKAGE CANNOT RESOLVE IS TREATED AS CARRYING NO DEFAULT,
    // which reports rather than stays quiet. The requirement's three conditions are
    // still answerable — the parent says it is required, the config says it is
    // absent — and only "has a default" is unknown. Reporting is the direction that
    // asks a human to look; staying quiet is the direction that publishes content
    // nobody checked.
    const hasDefault = child !== undefined && hasOwnData(child, 'default');

    if (required && !hasDefault && !present) {
      found.push(
        Object.freeze({
          pointer: childPointer,
          labelKey: labelKeyOf(child),
          field: fieldOf(child),
          itemPointer: item.pointer,
          itemIndex: item.index,
        }),
      );
    }

    if (!present || child === undefined) continue;

    const field = fieldOf(child);

    // A GROUP WHOSE STORED VALUE IS NOT AN OBJECT IS NOT DESCENDED INTO, and the
    // reason is that the author is owed one complaint rather than several. A group
    // holding a string is an ordinary type error, reported by
    // `@webnubs/content-validate` against that one field. Walking into it anyway
    // would find every required child "absent" and add a list of holes to a
    // document whose actual defect is a single wrong value.
    if ((field === 'group' || field === 'asset-ref') && isPlainObject(stored) && !onPath.has(stored)) {
      onPath.add(stored);
      walk(child, stored, childPointer, root, item, found, onPath);
      onPath.delete(stored);
      continue;
    }

    if (field === 'repeat' && Array.isArray(stored) && !onPath.has(stored)) {
      onPath.add(stored);
      walkItems(child, stored, childPointer, root, found, onPath);
      onPath.delete(stored);
    }
  }
}

/**
 * Walk each item of a repeatable group.
 *
 * A ZERO-LENGTH ARRAY VISITS NOTHING, which is the whole of "a repeatable group
 * with no items has no fields to report".
 *
 * `prefixItems` is honoured alongside `items` because a schema that describes its
 * first positions positionally and the rest uniformly is legal 2020-12, and a walk
 * that read only `items` would descend into none of the positioned ones — finding
 * no hole in exactly the items whose shape the widget was most specific about.
 *
 * @param {object} schema The resolved `repeat` subschema.
 * @param {unknown[]} items The config array.
 * @param {string} pointer The absolute config pointer of the array.
 * @param {unknown} root
 * @param {NeedsAttentionEntry[]} found
 * @param {Set<object>} onPath
 * @returns {void}
 */
function walkItems(schema, items, pointer, root, found, onPath) {
  const prefixItems = readOwn(schema, 'prefixItems');
  const rest = readOwn(schema, 'items');

  for (let index = 0; index < items.length; index += 1) {
    const positional =
      Array.isArray(prefixItems) && index < prefixItems.length ? prefixItems[index] : rest;
    const resolved = resolveRef(positional, root);
    if (resolved === undefined || resolved.kind !== 'schema') continue;

    const stored = items[index];
    if (onPath.has(stored)) continue;

    const itemPointer = joinPointer(pointer, index);
    if (isPlainObject(stored)) onPath.add(stored);
    walk(
      resolved.schema,
      stored,
      itemPointer,
      root,
      Object.freeze({ pointer: itemPointer, index }),
      found,
      onPath,
    );
    if (isPlainObject(stored)) onPath.delete(stored);
  }
}

/**
 * The field type a subschema declares, or `null`.
 *
 * The name is validated against the closed set BEFORE it is compared or used for
 * anything. The ordering is the security property rather than a stylistic
 * preference: `x-grout.field` is data that arrived inside the widget's own JSON,
 * and this walk's own decisions — whether to descend, and into what — are taken
 * from it. Checking membership first means a name outside the vocabulary decides
 * nothing at all rather than deciding something by accident. This reproduces
 * `packages/widget-base/src/grant.js`, the repository's canonical statement of the
 * pattern.
 *
 * @param {unknown} schema
 * @returns {string | null}
 */
function fieldOf(schema) {
  const field = readOwn(readOwn(schema, 'x-grout'), 'field');
  if (typeof field !== 'string') return null;
  return BUILTIN_FIELDS.has(field) ? field : null;
}

/**
 * The catalog key a subschema declares for its label, or `null`. Unresolved — see
 * the note on {@link NeedsAttentionEntry}.
 *
 * @param {unknown} schema
 * @returns {string | null}
 */
function labelKeyOf(schema) {
  const label = readOwn(readOwn(schema, 'x-grout'), 'label');
  return typeof label === 'string' ? label : null;
}
