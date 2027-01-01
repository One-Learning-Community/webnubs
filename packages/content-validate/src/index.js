// One validator, two tiers, and the two arguments nobody remembers.
//
// FORM-026 requires a host to produce the same verdict for a value at author
// time and at render time. The reference implementation satisfies it the only
// way that is checkable rather than merely true today: the studio and the viewer
// import this module, so "the same verdict" is produced by the same bytes rather
// than by two configurations that happen to agree. `test/parity.test.js` asserts
// that shape — one importable entry, and no second door.
//
// THE UNDERLYING VALIDATOR CONSTRUCTOR IS DELIBERATELY NOT RE-EXPORTED. That is
// the whole mechanism. Its constructor is
// `new Validator(schema, draft = '2019-09', shortCircuit = true)`, and both
// defaults are wrong for this job:
//
//  1. THE DIALECT DEFAULTS TO THE PREVIOUS DRAFT. Omitting it does not error —
//     it silently validates under a dialect nobody chose. The form-schema
//     meta-schema, the install gate, and the specification are all 2020-12, so a
//     call site that took the default would be the one place in the pipeline
//     validating against something else.
//  2. SHORT-CIRCUITING DEFAULTS TO ON, so only the first error is reported. That
//     is enough for a gate and useless for a person filling in a document: a
//     form with four bad fields would report one, the author would fix it, and
//     the form would report the next. Every error at once is the requirement.
//
// Exporting the constructor and documenting the arguments would leave the
// mistake available and merely discouraged. Not exporting it makes it
// unavailable — there is no call site that can construct one with different
// arguments, because there is no way to reach the constructor from outside this
// file.
//
// A MEASURED CAVEAT ON THE DIALECT ARGUMENT, recorded here so nobody re-derives
// it or, worse, writes a test that pretends otherwise: in
// `@cfworker/json-schema@4.1.1` the strings `'2019-09'` and `'2020-12'` select
// IDENTICAL behaviour. Its `validate` branches on the draft in exactly two
// places and both test for the much older `'4'`/`'7'`; a sweep of ten schema
// shapes over which the two drafts are specified to differ — `prefixItems`,
// array-form `items`, `additionalItems`, `unevaluatedItems`, `contains` —
// produced zero divergences. So passing `'2020-12'` buys nothing observable
// from THIS version, and `test/draft-2020.test.js` therefore asserts it
// structurally rather than behaviourally. It is still passed, for two reasons
// that outlive the caveat: the version that implements the distinction must not
// silently change this module's semantics on a patch bump, and the install-time
// gate compiles the same document as 2020-12 under Ajv, where the dialect is
// emphatically not inert.

import { Validator } from '@cfworker/json-schema';
import { checkConstraints } from './constraints/index.js';
import { stateMinContains, withoutTries } from './contains.js';
import { installFormats } from './formats.js';
import { ABSENT, normalise } from './normalise.js';

/**
 * The dialect, fixed here because the library's default is the previous draft.
 * See the header for why this is asserted structurally rather than behaviourally.
 */
const DIALECT = '2020-12';

/**
 * Report every error rather than the first. The library's default is `true`.
 * `test/draft-2020.test.js` proves this one behaviourally — it is observable,
 * so an assertion on it is not vacuous.
 */
const SHORT_CIRCUIT = false;

/**
 * Validate a config value against a widget-supplied subschema.
 *
 * @param {unknown} value The authored value, exactly as the studio holds it —
 *   including `undefined` for a field the author has not filled in.
 * @param {unknown} schema The widget-supplied form subschema. A schema that
 *   passed `@webnubs/form-schema`'s install gate is well-formed; this function
 *   does not assume it did, because content reaches a renderer by routes that
 *   never passed an install gate.
 * @param {{metadata?: unknown}} [context] The content envelope's `metadata`
 *   block, carried because the asset-reference constraint joins against
 *   `metadata.assets[].source` (ENVELOPE-030, FORM-025).
 *
 *   THE ACTIVE LOCALE IS NOT A MEMBER OF THIS OBJECT AND MUST NOT BECOME ONE. A
 *   verdict that depended on display language would mean a value that validates
 *   for an author working in one language and fails for an author working in
 *   another, which is FORM-026 broken along an axis nobody would think to test.
 *   Catalog keys are resolved for display, after a verdict, by the studio.
 * @returns {{valid: boolean, errors: ReadonlyArray<{instancePath: string,
 *   keyword: string, value: unknown, message: string}>}} A verdict. This
 *   function does not throw.
 */
export function validate(value, schema, context) {
  installFormats();
  const normalised = normalise(value);

  // JSON has no representation for an absent value at the top level of a
  // document, so the closest true thing is `null` and the schema is left to
  // judge it. A required string field then reports "expected string, got null",
  // which is what an author with an empty box needs to read; a field whose
  // author declared `type: ["string", "null"]` accepts it, which is what that
  // declaration means. The alternative — returning valid for an absent value —
  // would fail open on every required field in the form.
  const instance = normalised === ABSENT ? null : normalised;

  /** @type {Array<{instancePath: string, keyword: string, value: unknown, message: string}>} */
  const errors = [];

  // THE SCHEMA IS COPIED BEFORE THE VALIDATOR SEES IT, and this is not caution —
  // it is required. `@cfworker/json-schema` DEREFERENCES BY MUTATING: it defines
  // an `__absolute_uri__` property on each schema object it walks. Against a
  // frozen schema that throws outright:
  //
  //     Cannot define property __absolute_uri__, object is not extensible
  //
  // This repository freezes its closed sets and its fixtures as a matter of
  // course, and a widget's form schema may reasonably arrive frozen, imported
  // from a module, or shared across renders — so this is the ordinary case
  // rather than the hostile one. Reusing the value normaliser gives a fresh,
  // unfrozen, plain-JSON copy in one pass, and incidentally means the caller's
  // schema is never mutated by having validator bookkeeping stapled to it.
  const schemaForValidator = stateMinContains(normalise(schema));
  if (schemaForValidator === ABSENT) {
    return verdict([
      {
        instancePath: '',
        keyword: 'schema',
        value,
        message: 'No usable schema was supplied, so this value could not be checked.',
      },
    ]);
  }

  let result;
  try {
    result = new Validator(schemaForValidator, DIALECT, SHORT_CIRCUIT).validate(instance);
  } catch {
    // The normaliser removes every input this library is known to throw on, so
    // reaching here means an input shape nobody anticipated. It becomes a
    // verdict rather than an exception because a validator that throws on the
    // studio's render path takes the form down, and because a caller cannot act
    // on an exception from inside a validator anyway.
    //
    // NOTHING FROM THE CAUGHT VALUE IS CARRIED OUT. Not the object, not the
    // stack, not its message: everything in a verdict is rendered to a person,
    // and an exception message from a dependency is the one string in this file
    // whose content this project does not control.
    return verdict([
      {
        instancePath: '',
        keyword: 'validator',
        value,
        message: 'This value could not be checked against the schema.',
      },
    ]);
  }

  for (const unit of withoutTries(result.errors)) {
    errors.push(toError(unit, value));
  }

  // The protocol constraints the JSON Schema keywords cannot express: the link
  // scheme allowlist, the asset attribution join, and the Markdown tiers. They
  // run against the ORIGINAL value rather than the normalised copy, so a
  // diagnostic names what the author wrote.
  //
  // They run whatever the keyword result was, rather than only on an otherwise
  // valid value. A form needs every error at once, and short-circuiting between
  // the two kinds of check would reintroduce, one level up, exactly the
  // one-error-at-a-time behaviour this module turns off inside the validator.
  errors.push(...checkConstraints(value, schema, context));

  return verdict(errors);
}

/**
 * @param {ReadonlyArray<{instancePath: string, keyword: string, value: unknown,
 *   message: string}>} errors
 */
function verdict(errors) {
  return Object.freeze({ valid: errors.length === 0, errors: Object.freeze([...errors]) });
}

/**
 * Convert one output unit into the shape the studio's error chrome consumes.
 *
 * Four keys, and the absences are the point. There is no stack, no exception
 * object, and no `keywordLocation` — the last is the validator's own path
 * through the schema, which is an internal detail of how the check ran rather
 * than a protocol fact about the content, and it is the field most likely to
 * leak the shape of a widget's schema into a screenshot.
 *
 * `value` is the raw authored value, read from the ORIGINAL input rather than
 * from the normalised copy, and unrepaired. The studio's chrome has to be able
 * to name what the author actually typed; a tidied version of it is precisely
 * what they cannot see on their own screen and cannot correct.
 *
 * @param {{instanceLocation: string, keyword: string, error: string}} unit
 * @param {unknown} root The original, un-normalised value.
 */
function toError(unit, root) {
  const instancePath = pointerOf(unit.instanceLocation);
  return Object.freeze({
    instancePath,
    keyword: unit.keyword,
    value: rawAt(root, instancePath),
    message: unit.error,
  });
}

/**
 * `'#'` to `''`, `'#/a/b'` to `'/a/b'`, `'#/a%20b'` to `'/a b'`.
 *
 * The library reports a URI fragment; the rest of this project reports an RFC
 * 6901 pointer, which is also what Ajv reports at the install gate. Converting
 * here means a diagnostic from the render tier and a diagnostic from the install
 * tier name a location the same way, so the two can be compared by a reader
 * without a translation step.
 *
 * @param {string} instanceLocation
 */
function pointerOf(instanceLocation) {
  const fragment = instanceLocation.startsWith('#') ? instanceLocation.slice(1) : instanceLocation;
  // The library URI-encodes the fragment (`encodeURI`), so a property named `a b` arrives
  // as `/a%20b` and `é` as `/%C3%A9`. The pointer is the decoded form. `encodeURI` leaves
  // no raw `%` behind, so decoding is exact; a fragment that will not decode is returned
  // as it came rather than thrown on.
  try {
    return decodeURIComponent(fragment);
  } catch {
    return fragment;
  }
}

/**
 * Resolve a JSON pointer against the original value.
 *
 * Own data properties only, via the descriptor. A pointer token is a string that
 * arrived inside authored content, and indexing with one reaches through the
 * prototype chain — so `/constructor` would resolve to something callable and be
 * handed to the studio as "the offending value". Reading the descriptor and
 * requiring an own data property means such a token resolves to nothing, which
 * is the truth about the content.
 *
 * @param {unknown} root
 * @param {string} pointer
 * @returns {unknown} The value at the pointer, or `undefined` if the path does
 *   not resolve — which is itself accurate: an error about a value that is not
 *   there is an error about an absence.
 */
function rawAt(root, pointer) {
  if (pointer === '') return root;

  let current = root;
  for (const encoded of pointer.slice(1).split('/')) {
    // RFC 6901 escaping, decoded in the specified order: `~1` before `~0`, or a
    // literal `~1` in a key would be produced by decoding `~01` the wrong way.
    const token = encoded.replaceAll('~1', '/').replaceAll('~0', '~');

    if (current === null || typeof current !== 'object') return undefined;

    const descriptor = Object.getOwnPropertyDescriptor(current, token);
    if (descriptor === undefined || !('value' in descriptor)) return undefined;
    current = descriptor.value;
  }
  return current;
}
