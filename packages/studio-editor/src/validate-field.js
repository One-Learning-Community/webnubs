// The studio's one call site into the shared validator.
//
// WHY THERE IS EXACTLY ONE, AND WHY THAT IS A PROPERTY RATHER THAN A CONVENTION.
//
// FORM-026 requires a host to produce the same verdict for a value at author time
// and at render time, and `@webnubs/content-validate` is how the reference
// implementation satisfies it: the studio and the viewer import the same module, so
// "the same verdict" is produced by the same bytes rather than by two configurations
// that happen to agree today. That module already refuses to re-export its
// underlying validator's constructor, because its two defaults — the previous
// dialect, and stop-at-the-first-error — are both wrong here and both silent.
//
// This file is the same argument one level up. A second call site in the studio
// would be a second opportunity to construct a verdict differently: to pass a
// different envelope, to forget the metadata the asset-reference constraint joins
// against, to filter the error list, or to decide that an absent value is fine. Each
// of those produces a studio that accepts what the viewer refuses, which is the
// author-time-versus-render-time divergence SCHEMA-03 exists to prevent — and it is
// the kind of divergence nobody finds until a learner sees a broken page.
//
// So the constraint is checkable: `test/live-region.test.js` walks this package's
// source for the validator's specifier and asserts it appears in exactly one file.
// A second import is a failing test rather than a review somebody has to remember to
// do.
//
// THE ACTIVE LOCALE IS NOT AN ARGUMENT HERE AND MUST NOT BECOME ONE. The verdict is
// about the value; the SENTENCE an author reads about it is resolved afterwards,
// through the chrome catalog, by whoever renders it. A verdict that depended on
// display language would mean a value that validates for an author working in one
// language and fails for an author working in another — FORM-026 broken along an
// axis nobody would think to test.
//
// This module imports `@webnubs/content-validate` and its `/explain` entry, which words what
// that validator refused, and nothing else: in particular nothing that could reach a second
// validator.

import { validate } from '@webnubs/content-validate';
import { explain, SENTENCES } from '@webnubs/content-validate/explain';

/**
 * The verdict for one field's value.
 *
 * @param {unknown} subschema The widget-supplied subschema for this field, exactly
 *   as it appears in the form schema. Not repaired, not defaulted: a subschema this
 *   package could not resolve is one the validator should be allowed to complain
 *   about, and the complaint names the field an administrator has to look at.
 * @param {unknown} value The authored value, including `undefined` for a field
 *   nobody has filled in. The validator has a documented answer for that case and it
 *   is not this file's to second-guess. What a FORM should say about an absence is a
 *   different question, and {@link fieldMessage} below is where it is answered.
 * @param {unknown} [metadata] The content envelope's `metadata` block. Carried
 *   because the asset-reference constraint joins against `metadata.assets[].source`
 *   (ENVELOPE-030, FORM-025) and reports a false absence without it.
 * @returns {{valid: boolean, errors: ReadonlyArray<{instancePath: string,
 *   keyword: string, value: unknown, message: string}>}} The verdict, verbatim. This
 *   function does not throw, does not filter, and does not reshape.
 */
export function validateField(subschema, value, metadata) {
  return validate(value, subschema, { metadata });
}

/**
 * Everything there is to say about a whole widget's settings: one plain sentence per place, in the
 * form's order, empty when the settings are valid. The list a Save shows.
 *
 * @param {unknown} formSchema
 * @param {unknown} config
 * @param {{metadata?: unknown, resolve?: (key: string) => string}} [context] `resolve` is the
 *   widget FIELD catalog resolver: a rule may carry the widget's own sentence (FORM-067).
 * @returns {Array<{pointer: string, message: string}>}
 */
export function explainConfig(formSchema, config, context) {
  return explain(config, formSchema, context);
}

/** The least an asset subschema can be: enough to run the asset check on a lone `src`. */
const ASSET_OF_SRC = Object.freeze({
  'x-grout': Object.freeze({ field: 'asset-ref', label: 'src' }),
});

/**
 * The sentence to put under one field's control, or `null` when there is nothing to
 * say about it.
 *
 * WHY THIS IS NOT SECOND-GUESSING THE VALIDATOR, which {@link validateField} above
 * forbids in as many words. The two answer different questions, and the distinction
 * is the whole reason both layers exist:
 *
 *  - the VALIDATOR answers a question about JSON — is this value, whatever it is,
 *    described by this subschema. Its answer for an absence is documented and, since
 *    `@webnubs/content-validate`'s constraint walk learned to skip one, correct: a
 *    constraint about the SHAPE of a value has nothing to say about a value that is
 *    not there, and `required` is a keyword the keyword layer reports.
 *  - this function answers a question about a FORM — what does an author standing in
 *    front of an empty box need to read. That is the host's to answer, because
 *    "required" is a statement a schema makes about its PARENT's properties and a
 *    subschema handed over on its own cannot see it.
 *
 * So the policy, which is three lines of decision and was until now written out at
 * every call site instead:
 *
 *   - an unfilled OPTIONAL field has nothing wrong with it and gets no message;
 *   - an unfilled REQUIRED field is told so;
 *   - anything present goes to the validator, and a refusal comes back as one plain sentence.
 *
 * No sentence names the field. It sits under the field's label, or after it in a list.
 *
 * WHAT IT DOES NOT DO, and the boundary is deliberate. It does not resolve pointers,
 * walk schemas, or decide required-ness. Those differ between callers — a
 * demonstration harness resolves a pointer against a whole form schema, a test
 * resolves it against a fixture — and pulling them in here would make this a schema
 * resolver rather than a policy, at which point it would need a schema, and the one
 * thing every caller already has is the subschema.
 *
 * THIS IS NOT THE PUBLISH GATE. This is ordinary per-field chrome, shown on blur and
 * on submit (UI-SPEC A-5). MIGRATE-044's gate is a separate question asked of the
 * whole document by `deriveNeedsAttention`, and the two are answered by different
 * code because they are different questions — "is there a value" against "is this
 * value acceptable". A required field WITH a default is required and needs no
 * attention, which is where they part company.
 *
 * @param {unknown} subschema The widget-supplied subschema for this field, exactly as
 *   it appears in the form schema.
 * @param {unknown} value The authored value, including `undefined` for a field nobody
 *   has filled in.
 * @param {{required?: boolean, resolveLabel?: (key: string) => string, metadata?: unknown,
 *   assetSrc?: boolean}} [options] The things the policy needs that only the caller can know.
 *
 *   `required` is the PARENT's statement about this property, resolved by the caller.
 *   `resolveLabel` is the widget FIELD catalog resolver, for a rule that carries the widget's own
 *   sentence; the widget's store and the studio's are never merged (FORM-039). `metadata` is the
 *   envelope's block, carried because the asset-reference constraint joins against
 *   `metadata.assets[].source` (ENVELOPE-030, FORM-025) and reports a false absence without it.
 *   `assetSrc` says this field is the address of an asset.
 * @returns {string | null} Total: every input returns a string or `null`, and this
 *   function does not throw.
 */
export function fieldMessage(subschema, value, options) {
  const { required = false, resolveLabel, metadata, assetSrc = false } = options ?? {};
  if (value === undefined) return required ? SENTENCES.required : null;

  const context = { metadata, resolve: resolveLabel };
  const [first] = explain(value, subschema, context);
  if (first !== undefined) return first.message;
  if (!assetSrc) return null;

  // An asset's address is a `url` field, and the join against `metadata.assets` (FORM-025)
  // belongs to the asset around it. The author is looking at this box, so a file with no
  // attribution is said here. Only once the address itself is good: `checkAssetRef` says
  // nothing about one that is not.
  return explain({ src: value }, ASSET_OF_SRC, context)[0]?.message ?? null;
}
