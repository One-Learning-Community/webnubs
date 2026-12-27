// What the built-in asset field's pick button does, kept out of the component.
//
// PLAIN MODULE, NOT THE SINGLE-FILE COMPONENT'S SCRIPT BLOCK, because
// `test/no-remote-fields.test.js` reads source text and cannot see inside a `.vue`
// file. The picker is the embedder's; this module only takes its answer and writes the
// chosen asset into the field. It fetches nothing and builds no URL.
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

/** The values a caption track's `kind` may have (FORM-064). */
const TRACK_KINDS = Object.freeze(['captions', 'subtitles']);

/** @param {unknown} value */
function isHttps(value) {
  if (typeof value !== 'string') return false;
  try {
    return new URL(value).protocol === 'https:';
  } catch {
    return false;
  }
}

/**
 * @param {unknown} source
 * @param {string} key
 * @returns {unknown}
 */
function own(source, key) {
  if (source === null || typeof source !== 'object' || Array.isArray(source)) return undefined;
  const descriptor = Object.getOwnPropertyDescriptor(source, key);
  return descriptor !== undefined && 'value' in descriptor ? descriptor.value : undefined;
}

/**
 * What a picker's asset comes to once only FORM-064's members are kept, or null when it has no
 * usable address.
 *
 * A picker is the embedder's code answering with the embedder's data, and what it answers is
 * written into content. So nothing is copied across as it came: each member is read by name,
 * kept only in the form the specification gives it, and dropped otherwise. A poster or a
 * caption file that is not an `https` address is dropped and the rest is kept, because a
 * library with one bad caption entry has still chosen a usable video.
 *
 * @param {unknown} raw
 * @returns {{src: string, alt?: string, transcript?: string, poster?: string,
 *   tracks?: Array<{src: string, lang: string, label?: string, kind?: string}>} | null}
 */
export function pickedAsset(raw) {
  const src = own(raw, 'src');
  if (!isHttps(src)) return null;

  /** @type {Record<string, unknown>} */
  const asset = { src };
  for (const name of ['alt', 'transcript']) {
    const text = own(raw, name);
    if (typeof text === 'string' && text !== '') asset[name] = text;
  }
  const poster = own(raw, 'poster');
  if (isHttps(poster)) asset.poster = poster;

  const listed = own(raw, 'tracks');
  if (Array.isArray(listed)) {
    const tracks = [];
    for (const entry of listed) {
      const address = own(entry, 'src');
      const lang = own(entry, 'lang');
      if (!isHttps(address) || typeof lang !== 'string' || lang === '') continue;
      /** @type {Record<string, string>} */
      const track = { src: /** @type {string} */ (address), lang };
      const label = own(entry, 'label');
      if (typeof label === 'string' && label !== '') track.label = label;
      const kind = own(entry, 'kind');
      if (TRACK_KINDS.includes(/** @type {string} */ (kind)))
        track.kind = /** @type {string} */ (kind);
      tracks.push(track);
    }
    if (tracks.length > 0) asset.tracks = tracks;
  }
  return /** @type {any} */ (asset);
}

/**
 * Ask the embedder's picker for an asset and write what was chosen.
 *
 * The picker is called with one object, `{accept, kind, pointer}`: the media types the field
 * accepts (`[]` when it declares none), the kind they name (or null), and the field's pointer. A
 * picker that ignores its argument behaves as before. The object and its list are the picker's to keep
 * or change: they are copies.
 *
 * It answers `{outcome: 'chosen', asset}` with the asset's `src` and whichever details its
 * library holds. What is written is the whole asset as this field declares it: `src`, and each
 * member in `members` the picker supplied. A member the field does not declare is left out; a
 * declared member the picker did not supply is left out too, so what an author typed about the
 * previous file does not stay behind to describe the new one.
 *
 * @param {{pickAsset?: (request: {accept: string[], kind: string | null, pointer: string}) => Promise<unknown>}} editor
 * @param {(asset: Record<string, unknown>) => void} onInput
 * @param {{accept?: ReadonlyArray<string>, pointer?: string, members?: ReadonlyArray<string>,
 *   trackMembers?: ReadonlyArray<string>}} [field]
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
  if (answer?.outcome !== PICK_OUTCOME.chosen) return;
  const asset = pickedAsset(answer.asset);
  if (asset === null) return;

  const declared = new Set(Array.isArray(field.members) ? field.members : ['src']);
  /** @type {Record<string, unknown>} */
  const kept = {};
  for (const name of Object.keys(asset)) {
    if (name !== 'src' && !declared.has(name)) continue;
    kept[name] = asset[/** @type {keyof typeof asset} */ (name)];
  }
  // A track keeps the members one track declares, as the asset does.
  if (Array.isArray(kept.tracks) && Array.isArray(field.trackMembers)) {
    const inTrack = new Set(['src', 'lang', ...field.trackMembers]);
    kept.tracks = kept.tracks.map((track) =>
      Object.fromEntries(Object.entries(track).filter(([name]) => inTrack.has(name))),
    );
  }
  onInput(kept);
}
