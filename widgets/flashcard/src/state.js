// The learner's position in the deck: `{stateVersion: 1, payload: {i: <card index>}}`
// (STATE-001, STATE-020).
//
// WHAT THE RECORD DOES NOT CARRY, each being the thing somebody will eventually want to add:
//
//   1. NOT THE DECK. The host already has it, and a record that carried it would scale with
//      the author's prose. `test/state.test.js` holds the record to the same bytes at every
//      deck size.
//   2. NOT WHICH FACE IS UP. Navigating always presents the front (UI-SPEC N-2).
//   3. NOT A SEEN SET OR A SCROLL POSITION. The authored order is fixed (D-12), so the index
//      implies the seen set, and one card is on screen at a time (UI-SPEC N-1).
//
// DISCARD IS WHOLE AND IT IS NEVER A CLAMP (STATE-003..006). An author shortens a twenty-card
// deck to eight and a learner returns holding index 14: putting them on card 8 would place
// them on a card they never reached and tell nobody. The record is discarded as
// `index-out-of-range` and the learner starts at the first card, which they can see. No
// minimum or maximum is taken anywhere in this file.
//
// The envelope, the version check and the own-property reads are `@webnubs/widget-base/state`'s.

import {
  decodeStateRecord,
  encodeStateRecord,
  hasExactKeys,
  readOwn,
} from '@webnubs/widget-base/state';

/**
 * The one record version this widget reads and writes. A monotonic integer, independent of the
 * content schema version and of every package's semver.
 */
export const STATE_VERSION = 1;

/**
 * The record for a position. `i` is the card index, counting from zero, in the deck's authored
 * order.
 *
 * A malformed index throws where a malformed record is discarded: the index comes from this
 * widget's own code, so a bad one is a programming error. Range is decided on the way in,
 * against the deck as it is then.
 *
 * @param {number} index The current card index, counting from zero.
 * @returns {{stateVersion: number, payload: {i: number}}}
 * @throws {TypeError} When the index is not one this widget could have produced.
 */
export function encodeState(index) {
  if (!Number.isInteger(index) || index < 0) {
    throw new TypeError('encodeState expects a card index that is an integer of at least 0.');
  }
  return encodeStateRecord(STATE_VERSION, { i: index });
}

/**
 * The index a payload carries, or `undefined` when it is not exactly `{i: <index>}`. An unknown
 * key is refused, not ignored: reading the keys this version knows out of a record that carries
 * more is the partial adoption STATE-005 forbids.
 *
 * @param {object} payload
 * @returns {number | undefined}
 */
function decodePayload(payload) {
  if (!hasExactKeys(payload, ['i'])) return undefined;
  const index = readOwn(payload, 'i');
  return Number.isInteger(index) && index >= 0 ? index : undefined;
}

/**
 * Read a stored record back against the current deck, or say why it was discarded.
 *
 * The deck length is a parameter so the range question is decided here and not in rendering
 * code, where "just show the last card" is one line. A `cardCount` that is not a usable length
 * is no addressable cards.
 *
 * @param {unknown} value The stored value, as the host handed it back.
 * @param {number} cardCount The current deck's length.
 * @returns {{discarded: false, model: number} | {discarded: true, reason: string}} The reason
 *   is `unknown-version`, `uninterpretable` or `index-out-of-range`.
 */
export function decodeState(value, cardCount) {
  const result = decodeStateRecord(value, STATE_VERSION, decodePayload);
  if (result.discarded) return result;
  const length = Number.isInteger(cardCount) && cardCount > 0 ? cardCount : 0;
  return result.model < length ? result : { discarded: true, reason: 'index-out-of-range' };
}
