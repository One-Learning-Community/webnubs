// What is wrong with the content, for the status line above the document.
//
// THE EDITOR COMPUTES THIS ITSELF because `FormRoot` runs its publish gate only when it
// is given a publish function, and there is no publish yet. Two lists: required fields
// with no value (the gate's own "needs attention"), then values the widget's schema
// refuses.
//
// WHAT TO SAY COMES FROM THE STUDIO (`explainConfig`): one plain sentence for each place. A
// pointer is listed once, under one heading.

import { validateEnvelopeStructure } from '@webnubs/content-validate/envelope-structure';
import { deriveNeedsAttention, explainConfig } from '@webnubs/studio-editor';

/**
 * @param {unknown} config
 * @param {object} formSchema
 * @param {unknown} metadata
 * @param {unknown} [envelope] The whole document, for the envelope's own structure check.
 *   Its faults are listed under invalid with `envelope: true`, since their pointers are
 *   into the document rather than the form.
 * @param {(key: string) => string} [resolve] The widget's catalog, for its own sentences.
 * @returns {{missing: Array<{pointer: string, labelKey: string | null}>,
 *   invalid: Array<{pointer: string, message: string, envelope?: true}>, valid: boolean}}
 */
export function editorStatus(config, formSchema, metadata, envelope, resolve) {
  const missing = deriveNeedsAttention(config, formSchema).map(({ pointer, labelKey }) => ({
    pointer,
    labelKey,
  }));

  const listed = new Set(missing.map((entry) => entry.pointer));
  /** @type {Array<{pointer: string, message: string, envelope?: true}>} */
  const invalid = explainConfig(formSchema, config, { metadata, resolve }).filter(
    (problem) => !listed.has(problem.pointer),
  );

  if (envelope !== undefined) {
    for (const fault of validateEnvelopeStructure(envelope).faults) {
      invalid.push({ pointer: fault.pointer, message: fault.message, envelope: true });
    }
  }

  return { missing, invalid, valid: missing.length === 0 && invalid.length === 0 };
}
