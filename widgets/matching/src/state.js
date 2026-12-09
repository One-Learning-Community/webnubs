// webnubs-matching's stored record:
// `{stateVersion: 1, payload: {responses, attempts, checked, best, key}}` (STATE-001, STATE-020).
//
// The envelope is `@webnubs/widget-base/state`'s and the payload rules are
// `@webnubs/widget-base/attempts'`. What is here is what a response may be: the index of a bank
// entry, or `null` for an empty slot. `key` names the pairs' answers and the bank's order
// (`stateKeyFor`), so a record made against other answers is discarded, not mis-applied.

import { decodeAttemptPayload, encodeAttemptPayload } from '@webnubs/widget-base/attempts';
import { decodeStateRecord, encodeStateRecord } from '@webnubs/widget-base/state';

/** The one record version this nub reads and writes. */
export const STATE_VERSION = 1;

/**
 * @typedef {{responses: Array<number | null>, attempts: number, checked: boolean, best: number | null, key: string}} Model
 * @typedef {{pairCount: number, bankSize: number, key: string}} Context
 */

/** @param {Model} model */
export function encodeState(model) {
  return encodeStateRecord(STATE_VERSION, encodeAttemptPayload(model));
}

/**
 * Decode a stored record strictly, against the pairs and bank now configured.
 *
 * @param {unknown} value
 * @param {Context} context
 */
export function decodeState(value, { pairCount, bankSize, key }) {
  const isResponse = (response) =>
    Number.isSafeInteger(response) && response >= 0 && response < bankSize;
  return decodeStateRecord(value, STATE_VERSION, (payload) =>
    decodeAttemptPayload(payload, { count: pairCount, key, isResponse }),
  );
}
