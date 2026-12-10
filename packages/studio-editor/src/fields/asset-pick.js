// What the built-in asset field's pick button does, kept out of the component.
//
// PLAIN MODULE, NOT THE SINGLE-FILE COMPONENT'S SCRIPT BLOCK, because
// `test/no-remote-fields.test.js` reads source text and cannot see inside a `.vue`
// file. The picker is the embedder's; this module only takes its answer and writes a
// chosen source into the field. It fetches nothing and builds no URL.
//
// A PICKER THAT REJECTS WRITES NOTHING AND THROWS NOTHING. The field's text control is
// still there, so an author whose picker broke can still type the reference; an
// exception escaping a click handler would only reach the console.

import { PICK_OUTCOME } from '../authoring/services.js';

/**
 * Whether this editor's embedder supplied a picker.
 *
 * @param {{pickAsset?: unknown}} editor
 * @returns {boolean}
 */
export function canPick(editor) {
  return typeof editor?.pickAsset === 'function';
}

/**
 * Ask the embedder's picker for an asset and write the chosen source.
 *
 * @param {{pickAsset?: () => Promise<unknown>}} editor
 * @param {(source: string) => void} onInput
 * @returns {Promise<void>}
 */
export async function pickInto(editor, onInput) {
  if (!canPick(editor)) return;
  let answer;
  try {
    answer = await editor.pickAsset();
  } catch {
    return;
  }
  if (answer?.outcome === PICK_OUTCOME.chosen && typeof answer.source === 'string') {
    onInput(answer.source);
  }
}
