// webnubs-fill-blanks' stored record:
// `{stateVersion: 1, payload: {responses, attempts, checked, best, key}}` (STATE-001, STATE-020).
//
// THE DECODER IS STRICT, and it is strict against the CURRENT passage. A record is accepted
// whole or discarded whole (STATE-003..006). The envelope, the shape checks and the
// own-property reads are `@webnubs/widget-base/state`'s, the payload rules are
// `@webnubs/widget-base/attempts`', and what is here is what each member means for this nub:
//
// - `responses`: one per blank, in passage order. Typed: the learner's string, or `null` for
//   untouched. Word bank: the index of the bank entry placed there, or `null` for empty. A
//   record whose count differs from the passage's blanks is from an edited passage, and
//   applying it would put answers in the wrong blanks, so it is discarded.
// - `attempts`: the attempt in progress or last checked, an integer of at least 1.
// - `checked`: whether that attempt has been checked. A checked attempt implies a best.
// - `best`: the best score across checked attempts, in [0, 1], or `null` before any check.
// - `key`: what the responses were made against: the blanks' answers (typed) or the bank in
//   its order (word bank). A bank entry index means nothing against a reshuffled bank, and a
//   mark means nothing against changed answers, so a record whose key differs is discarded.
//   A prose edit that changes neither keeps the learner's work.

import { decodeAttemptPayload, encodeAttemptPayload } from '@webnubs/widget-base/attempts';
import { decodeStateRecord, encodeStateRecord } from '@webnubs/widget-base/state';

/** The one record version this nub reads and writes. */
export const STATE_VERSION = 1;

/**
 * @typedef {{responses: Array<string | number | null>, attempts: number, checked: boolean, best: number | null, key: string}} Model
 * @typedef {{blankCount: number, presentation: 'typed' | 'word-bank', bankSize: number, key: string}} Context
 */

/**
 * The record for a model.
 *
 * @param {Model} model
 */
export function encodeState(model) {
  return encodeStateRecord(STATE_VERSION, encodeAttemptPayload(model));
}

/**
 * Decode a stored record strictly, against the passage and presentation now configured. The
 * payload rules are `@webnubs/widget-base/attempts`'; what a response may be is this nub's.
 *
 * @param {unknown} value
 * @param {Context} context
 */
export function decodeState(value, { blankCount, presentation, bankSize, key }) {
  const isResponse = (response) =>
    presentation === 'typed'
      ? typeof response === 'string'
      : Number.isSafeInteger(response) && response >= 0 && response < bankSize;
  return decodeStateRecord(value, STATE_VERSION, (payload) =>
    decodeAttemptPayload(payload, { count: blankCount, key, isResponse }),
  );
}
