// What is wrong with the content, for the status line above the document.
//
// THE EDITOR COMPUTES THIS ITSELF because `FormRoot` runs its publish gate only when it
// is given a publish function, and there is no publish yet. Two lists: required fields
// with no value (the gate's own "needs attention"), then values the widget's schema
// refuses.
//
// ONLY THE LEAVES. The validator reports every schema a failing value sits inside — the
// object's `properties`, the array's `items`, a dependent schema — and listing those
// would send an author to a whole deck to fix one card. An error is kept only when no
// other error points deeper inside it. A `required` error names its parent, so it is
// moved to the missing child first. A pointer is listed once, under one heading.

import { validate } from '@webnubs/content-validate';
import { validateEnvelopeStructure } from '@webnubs/content-validate/envelope-structure';
import { deriveNeedsAttention } from '@webnubs/studio-editor';

/**
 * @param {string} property
 */
const escape = (property) => property.replaceAll('~', '~0').replaceAll('/', '~1');

/** Keywords that judge a list by trying a subschema against each item. */
const CONTAINS = new Set(['contains', 'minContains', 'maxContains']);

/** The name in `Instance does not have required property "x".` */
const REQUIRED_NAME = /required property "([^"]*)"/;

/**
 * @param {unknown} config
 * @param {object} formSchema
 * @param {unknown} metadata
 * @param {unknown} [envelope] The whole document, for the envelope's own structure check.
 *   Its faults are listed under invalid with `envelope: true`, since their pointers are
 *   into the document rather than the form.
 * @returns {{missing: Array<{pointer: string, labelKey: string | null}>,
 *   invalid: Array<{pointer: string, message: string, envelope?: true, required?: true}>,
 *   valid: boolean}} `required` marks a value the schema requires only in some cases (an
 *   image's description, once there is an image), which the gate's "missing" list cannot
 *   know about, so the page can word it as missing rather than show the validator's text.
 */
export function editorStatus(config, formSchema, metadata, envelope) {
  const missing = deriveNeedsAttention(config, formSchema).map(({ pointer, labelKey }) => ({
    pointer,
    labelKey,
  }));

  const reported = validate(config, formSchema, { metadata }).errors;

  // A `contains` rule ("at least one option is correct") is checked by trying its subschema
  // against every item, and each failed try is reported as an error inside that item. Those
  // are probes, not problems: the rule about the list is the one to show.
  const listRules = new Set(
    reported.filter((error) => CONTAINS.has(error.keyword)).map((error) => error.instancePath),
  );
  const insideListRule = (/** @type {string} */ pointer) =>
    [...listRules].some((rule) => pointer.startsWith(`${rule}/`));

  const errors = reported
    .filter((error) => !insideListRule(error.instancePath))
    .map((error) => {
      // A text emptied below its minimum is, to an author, a value they have not given.
      if (error.keyword === 'minLength' && error.value === '') {
        return {
          pointer: error.instancePath,
          message: error.message,
          required: /** @type {const} */ (true),
        };
      }
      if (error.keyword !== 'required')
        return { pointer: error.instancePath, message: error.message };
      const name = REQUIRED_NAME.exec(error.message)?.[1];
      return name === undefined
        ? { pointer: error.instancePath, message: error.message }
        : {
            pointer: `${error.instancePath}/${escape(name)}`,
            message: error.message,
            required: /** @type {const} */ (true),
          };
    });

  const isInside = (/** @type {string} */ inner, /** @type {string} */ outer) =>
    inner.startsWith(`${outer}/`);
  const listed = new Set(missing.map((entry) => entry.pointer));

  /** @type {Array<{pointer: string, message: string, envelope?: true, required?: true}>} */
  const invalid = [];
  for (const error of errors) {
    if (listed.has(error.pointer)) continue;
    if (errors.some((other) => isInside(other.pointer, error.pointer))) continue;
    if ([...listed].some((pointer) => isInside(pointer, error.pointer))) continue;
    listed.add(error.pointer);
    invalid.push(error);
  }

  if (envelope !== undefined) {
    for (const fault of validateEnvelopeStructure(envelope).faults) {
      invalid.push({ pointer: fault.pointer, message: fault.message, envelope: true });
    }
  }

  return { missing, invalid, valid: missing.length === 0 && invalid.length === 0 };
}
