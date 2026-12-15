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
 * The one kind a list of accepted media types names, or null when they name none or several.
 *
 * `image`, `audio` and `video` when every entry shares that major type. `document` when every entry is
 * `application/*` or `text/*`. A mixed list is null: the picker has the types and can decide.
 *
 * @param {ReadonlyArray<string> | undefined} accept
 * @returns {'image' | 'audio' | 'video' | 'document' | null}
 */
export function kindOf(accept) {
  if (!Array.isArray(accept) || accept.length === 0) return null;
  const majors = new Set(accept.map((type) => String(type).split('/')[0]));
  if (majors.size === 1) {
    const [major] = majors;
    if (major === 'image' || major === 'audio' || major === 'video') return major;
  }
  return [...majors].every((major) => major === 'application' || major === 'text')
    ? 'document'
    : null;
}

/**
 * Ask the embedder's picker for an asset and write the chosen source.
 *
 * The picker is called with one object, `{accept, kind, pointer}`: the media types the field
 * accepts (`[]` when it declares none), the kind they name (or null), and the field's pointer. A
 * picker that ignores its argument behaves as before. The object and its list are the picker's to keep
 * or change: they are copies.
 *
 * @param {{pickAsset?: (request: {accept: string[], kind: string | null, pointer: string}) => Promise<unknown>}} editor
 * @param {(source: string) => void} onInput
 * @param {{accept?: ReadonlyArray<string>, pointer?: string}} [field]
 * @returns {Promise<void>}
 */
export async function pickInto(editor, onInput, field = {}) {
  if (!canPick(editor)) return;
  const accept = Array.isArray(field.accept) ? [...field.accept] : [];
  let answer;
  try {
    answer = await editor.pickAsset({ accept, kind: kindOf(accept), pointer: field.pointer ?? '' });
  } catch {
    return;
  }
  if (answer?.outcome === PICK_OUTCOME.chosen && typeof answer.source === 'string') {
    onInput(answer.source);
  }
}
