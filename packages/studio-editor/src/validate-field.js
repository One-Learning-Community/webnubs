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
// This module imports `@webnubs/content-validate` and, for the field-message policy
// below, three things from inside this package that themselves import nothing:
// the chrome catalog the required template lives in, the substitution that fills it,
// and the own-property schema reader. Nothing else, and in particular nothing that
// could reach a second validator.

import { validate } from '@webnubs/content-validate';
import { CHROME_EN } from './i18n/chrome-en.js';
import { fill } from './i18n/fill.js';
import { readOwn } from './schema/read.js';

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
/** The least an asset subschema can be: enough to run the asset check on a lone `src`. */
const ASSET_OF_SRC = Object.freeze({
  'x-grout': Object.freeze({ field: 'asset-ref', label: 'src' }),
});

export function validateField(subschema, value, metadata) {
  return validate(value, subschema, { metadata });
}

/**
 * The first thing to say about a value, or `null` when there is nothing to say.
 *
 * SEPARATE FROM THE VERDICT, DELIBERATELY. The verdict carries every error at once,
 * which is what a publish summary needs; a single field's chrome has room for one
 * sentence. Reducing the list here rather than inside {@link validateField} keeps the
 * full verdict available to the caller that wants it, and keeps the reduction in one
 * place for the caller that does not.
 *
 * The FIRST error rather than a joined list: the validator reports keyword failures
 * in schema order followed by the protocol constraints, so the first one is the most
 * structural thing wrong with the value — and three sentences under one control is a
 * field an author skips rather than reads.
 *
 * @param {{errors: ReadonlyArray<{message: string}>}} verdict
 * @returns {string | null}
 */
export function firstMessage(verdict) {
  const first = verdict?.errors?.[0]?.message;
  return typeof first === 'string' && first !== '' ? first : null;
}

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
 *   - an unfilled REQUIRED field gets the studio's own `{label} is required.`;
 *   - anything present goes to the validator unchanged.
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
 * @param {{required?: boolean, resolveLabel?: (key: string) => string,
 *   fallbackLabel?: string, metadata?: unknown}} [options] The three things the
 *   policy needs that only the caller can know.
 *
 *   `required` is the PARENT's statement about this property, resolved by the caller.
 *   `resolveLabel` is the widget FIELD catalog resolver, so the sentence names the
 *   field the way the form does — the widget's store and the studio's are never
 *   merged (FORM-039). `fallbackLabel` is what to name the field when the subschema
 *   declares no label key at all, which in practice is the field's pointer.
 *   `metadata` is the envelope's block, carried because the asset-reference
 *   constraint joins against `metadata.assets[].source` (ENVELOPE-030, FORM-025) and
 *   reports a false absence without it.
 * @returns {string | null} Total: every input returns a string or `null`, and this
 *   function does not throw.
 */
export function fieldMessage(subschema, value, options) {
  const {
    required = false,
    resolveLabel,
    fallbackLabel = '',
    metadata,
    assetSrc = false,
  } = options ?? {};

  // Read through the descriptor, not `subschema['x-grout'].label`. A form schema
  // is authored data that arrived with a widget, so a bare index resolves
  // `constructor` and `toString` to something callable and a getter by running it.
  // `schema/read.js` is where that argument is written down.
  const annotation = readOwn(subschema, 'x-grout');
  const label = () => {
    const declared = readOwn(annotation, 'label');
    const key = typeof declared === 'string' ? declared : fallbackLabel;
    // A resolver that was not supplied leaves the key verbatim, which is what
    // `createResolver`'s own third tier does with a key no catalog carries (I-2).
    // Blank is the one thing it must never be.
    return typeof resolveLabel === 'function' ? resolveLabel(key) : key;
  };

  if (value === undefined) {
    if (!required) return null;
    return fill(CHROME_EN['studio.error.required'], { label: label() });
  }

  const message =
    firstMessage(validateField(subschema, value, metadata)) ??
    // An asset's address is a `url` field, and the join against `metadata.assets` (FORM-025)
    // belongs to the asset around it. The author is looking at this box, so a file with no
    // attribution is said here. Only once the address itself is good: `checkAssetRef` says
    // nothing about one that is not.
    (assetSrc ? firstMessage(validateField(ASSET_OF_SRC, { src: value }, metadata)) : null);

  // A custom field holding an object or a list: the validator's sentence names a JSON
  // property ('Property "width" does not match schema.'), and the author never saw one.
  // Their control drew something else. The host says only what it can stand behind.
  if (message !== null && readOwn(annotation, 'field') === 'custom' && typeof value === 'object') {
    return fill(CHROME_EN['studio.error.customValue'], { label: label() });
  }

  return message;
}
