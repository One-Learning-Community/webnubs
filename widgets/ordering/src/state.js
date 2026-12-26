// webnubs-ordering's stored record: `{stateVersion: 1, payload: {o: [item ids]}}` (STATE-001,
// STATE-020). `o` is the item identifiers in the order the learner put them, as the author
// wrote them. It carries no labels, no target order, no timestamp and no score: the first two
// are the content's, the third is a fact about a person, the last is derivable.
//
// THE DECODER IS STRICT, and strict against the CURRENT items. A record is accepted whole or
// discarded whole (STATE-003..006). The envelope and the own-property reads are
// `@webnubs/widget-base/state`'s; what is here is the permutation check. An arrangement that
// repeats an identifier, names an item the content no longer has, or omits one it does have is
// discarded, never repaired: the stored order with an item dropped or appended is an order the
// learner did not choose. A wrong length is always one of those three, so it has no reason of
// its own.
//
// This module measures nothing; `test/state.test.js` measures the record from outside.

import {
  decodeStateRecord,
  encodeStateRecord,
  hasExactKeys,
  readOwn,
} from '@webnubs/widget-base/state';

/** The one record version this nub reads and writes. */
export const STATE_VERSION = 1;

const PAYLOAD_KEYS = Object.freeze(['o']);

/**
 * The record for an arrangement. The host does the encoding; this is the JSON value.
 *
 * Throws on an arrangement this widget could not have produced: the identifiers come from the
 * widget's own rendered items, so a bad one is a programming error, not a learner's record.
 *
 * @param {ReadonlyArray<string>} arrangedIds The item identifiers in the learner's order.
 * @returns {{stateVersion: number, payload: {o: string[]}}}
 * @throws {TypeError}
 */
export function encodeState(arrangedIds) {
  if (!Array.isArray(arrangedIds) || arrangedIds.length === 0) {
    throw new TypeError(
      'encodeState expects the learner’s arrangement as a non-empty array of item identifiers.',
    );
  }
  for (const id of arrangedIds) {
    if (typeof id !== 'string' || id === '') {
      throw new TypeError(
        'encodeState expects every item identifier in the arrangement to be a non-empty string.',
      );
    }
  }
  return encodeStateRecord(STATE_VERSION, { o: [...arrangedIds] });
}

/**
 * This nub's payload read against the current items: the arrangement, the reason it does not
 * fit them, or `undefined` for a structure it cannot interpret.
 *
 * @param {object} payload
 * @param {unknown} itemIds
 * @returns {{order: ReadonlyArray<string>} | {reason: string} | undefined}
 */
function decodePayload(payload, itemIds) {
  if (!hasExactKeys(payload, PAYLOAD_KEYS)) return undefined;

  const arrangement = readOwn(payload, 'o');
  if (!Array.isArray(arrangement) || arrangement.length === 0) return undefined;
  if (!arrangement.every((id) => typeof id === 'string' && id !== '')) return undefined;

  // A `Set`, because the keys are authored strings. An unusable item list is a question with
  // no items, so nothing restores against it.
  const known = new Set(
    Array.isArray(itemIds) ? itemIds.filter((id) => typeof id === 'string') : [],
  );

  // Duplicates first: a repeat is a fact about the record alone, not about the author's edits.
  const seen = new Set();
  for (const id of arrangement) {
    if (seen.has(id)) return { reason: 'duplicate-item' };
    seen.add(id);
  }
  for (const id of arrangement) {
    if (!known.has(id)) return { reason: 'unknown-item' };
  }
  // Every member is distinct and known, so a shorter arrangement is missing something.
  if (seen.size !== known.size) return { reason: 'missing-item' };

  return { order: Object.freeze([...arrangement]) };
}

/**
 * Decode a stored record strictly, against the items now configured. Never throws.
 *
 * The reasons are `unknown-version` and `uninterpretable` (the shared helper's) and this nub's
 * own `duplicate-item`, `unknown-item` and `missing-item`.
 *
 * @param {unknown} value The stored value, as the host returned it.
 * @param {unknown} itemIds The current content's item identifiers.
 * @returns {{discarded: false, model: ReadonlyArray<string>} | {discarded: true, reason: string}}
 */
export function decodeState(value, itemIds) {
  const result = decodeStateRecord(value, STATE_VERSION, (payload) =>
    decodePayload(payload, itemIds),
  );
  if (result.discarded) return result;
  const read = result.model;
  return 'reason' in read
    ? { discarded: true, reason: read.reason }
    : { discarded: false, model: read.order };
}
