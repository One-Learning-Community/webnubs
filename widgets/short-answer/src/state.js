// webnubs-short-answer's stored record: `{stateVersion: 1, payload: {a}}` (STATE-001, STATE-020).
//
// THIS RECORD CARRIES CONTENT, where every sibling stores an identifier. `a` is the learner's
// draft, exactly as typed: not trimmed, not collapsed, not case-folded, not normalised. There is
// no identifier to store instead, because the learner invented the value, and a record that did
// not carry it would carry nothing.
//
// SO ITS SIZE IS THE LEARNER'S, AND THIS MODULE DOES NOT MEASURE IT. The host measures the write
// in encoded bytes and refuses what does not fit (STATE-008, STATE-014); shortening a draft to
// fit is forbidden (STATE-016), because a trimmed answer is a changed answer. No clamp is in
// this file: `Math.min`, `Math.max`, `slice(0,` and `substring(0,` are named in this sentence and
// nowhere in the code, which `test/export-contract.test.js` checks on the comment-stripped
// source. `test/state.test.js` measures the record from outside.
//
// THE DECODER IS STRICT. A record is accepted whole or discarded whole (STATE-003..006): a
// half-restored sentence reads like a sentence the learner stopped writing, so nothing is
// repaired and no prefix is recovered. The envelope, the version check and the own-property
// reads are `@webnubs/widget-base/state`'s; the payload is this nub's.
//
// - `a`: the draft, a string. The empty string is a draft the learner emptied, and is restored.
// - `z`: reserved for a compressed, base64 draft, and never written. Absence means plain text. A
//   record carrying `z` with any value is discarded as `compressed`, not read as a draft, so a
//   learner is never handed base64 as their own words. Whoever implements it keeps the flag
//   outside the compressed bytes and uses `deflate-raw` (Chromium has no `brotli`); base64 costs
//   a third, so it only pays above roughly 150 to 200 characters.

import { decodeStateRecord, encodeStateRecord, readOwn } from '@webnubs/widget-base/state';

/** The one record version this nub reads and writes. */
export const STATE_VERSION = 1;

const PAYLOAD_KEYS = Object.freeze(['a', 'z']);
const COMPRESSION_KEY = 'z';

/** What the payload decoder answers for a record that claims compression. */
const COMPRESSED = Symbol('compressed');

/**
 * The record for a draft. The host does the encoding; this is the JSON value. The draft is
 * copied, never inspected or shortened.
 *
 * @param {string} answer The learner's draft, exactly as typed. May be empty.
 * @returns {{stateVersion: number, payload: {a: string}}}
 * @throws {TypeError} When the draft is not a string: that is this widget's own bug.
 */
export function encodeState(answer) {
  if (typeof answer !== 'string') {
    throw new TypeError('encodeState expects the learner draft as a string.');
  }
  return encodeStateRecord(STATE_VERSION, { a: answer });
}

/**
 * The draft in a payload, `COMPRESSED` for one that carries the flag, or `undefined` for
 * anything else this nub cannot interpret. An unknown key is refused before anything is read.
 *
 * @param {object} payload
 * @returns {string | typeof COMPRESSED | undefined}
 */
function decodePayload(payload) {
  if (!Reflect.ownKeys(payload).every((key) => PAYLOAD_KEYS.includes(key))) return undefined;
  if (Object.hasOwn(payload, COMPRESSION_KEY)) return COMPRESSED;
  const answer = readOwn(payload, 'a');
  return typeof answer === 'string' ? answer : undefined;
}

/**
 * Decode a stored record strictly. It needs no configuration: a learner's sentence is not
 * looked up in the author's content, so no edit can invalidate it.
 *
 * @param {unknown} value The stored value, as the host returned it.
 * @returns {{discarded: false, model: string} | {discarded: true, reason: 'unknown-version' | 'uninterpretable' | 'compressed'}}
 */
export function decodeState(value) {
  const result = decodeStateRecord(value, STATE_VERSION, decodePayload);
  if (result.discarded === false && result.model === COMPRESSED) {
    return { discarded: true, reason: 'compressed' };
  }
  return result;
}
