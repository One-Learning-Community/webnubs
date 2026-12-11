// webnubs-true-false's stored record: `{stateVersion: 1, payload: {attempt, response, checked, best}}`
// (STATE-001, STATE-020).
//
// THE DECODER IS STRICT. A record is accepted whole or discarded whole (STATE-003..006): the
// version must be 1, the payload must carry exactly these four keys with exactly these types,
// and the combination must be one this nub can produce. Every value is read as an own data
// property, so a stored record never reaches through a prototype chain or runs a getter.
// Meaning comes from `stateVersion` alone (STATE-002); a record of another version is not
// repaired or guessed at, it is reported as `unknown-version`. The envelope, the shape checks
// and the own-property reads are `@webnubs/widget-base/state`'s; what is here is this nub's
// payload and the combinations it can produce.
//
// - `attempt`: the attempt in progress or last checked, an integer of at least 1.
// - `response`: the learner's choice in that attempt, `true`, `false`, or `null` for none.
// - `checked`: whether that attempt has been checked. A checked attempt has a response.
// - `best`: the best score across checked attempts, 0 or 1, or `null` before any check.
//   A checked attempt implies a best.

import {
  decodeStateRecord,
  encodeStateRecord,
  hasExactKeys,
  readOwn,
} from '@webnubs/widget-base/state';

/** The one record version this nub reads and writes. */
export const STATE_VERSION = 1;

const PAYLOAD_KEYS = Object.freeze(['attempt', 'response', 'checked', 'best']);

/**
 * @typedef {{attempt: number, response: boolean | null, checked: boolean, best: 0 | 1 | null}} Model
 */

/**
 * The record for a model. The host does the encoding; this is the JSON value.
 *
 * @param {Model} model
 * @returns {{stateVersion: number, payload: Model}}
 */
export function encodeState(model) {
  return encodeStateRecord(STATE_VERSION, {
    attempt: model.attempt,
    response: model.response,
    checked: model.checked,
    best: model.best,
  });
}

/**
 * This nub's payload, or `undefined` for anything it cannot interpret. The envelope has
 * already been checked by `decodeStateRecord`; this is what the stored work means.
 *
 * @param {object} payload
 * @returns {Model | undefined}
 */
function decodePayload(payload) {
  if (!hasExactKeys(payload, PAYLOAD_KEYS)) return undefined;

  const attempt = readOwn(payload, 'attempt');
  const response = readOwn(payload, 'response');
  const checked = readOwn(payload, 'checked');
  const best = readOwn(payload, 'best');

  if (!Number.isSafeInteger(attempt) || attempt < 1) return undefined;
  if (response !== true && response !== false && response !== null) return undefined;
  if (checked !== true && checked !== false) return undefined;
  if (best !== 0 && best !== 1 && best !== null) return undefined;
  // Combinations this nub cannot produce are not a record of anything it did.
  if (checked && (response === null || best === null)) return undefined;

  return { attempt, response, checked, best };
}

/**
 * Decode a stored record strictly.
 *
 * @param {unknown} value
 * @returns {{discarded: false, model: Model} | {discarded: true, reason: 'unknown-version' | 'uninterpretable'}}
 */
export function decodeState(value) {
  return decodeStateRecord(value, STATE_VERSION, decodePayload);
}

/**
 * The same record, as the widget core takes it: the core wraps `encode`'s payload in the
 * envelope and hands `decode` the unwrapped payload. The Solid build of this widget uses it
 * too, which is what makes a learner's saved answer work in either build.
 */
export const trueFalseState = Object.freeze({
  version: STATE_VERSION,
  encode: (model) => ({
    attempt: model.attempt,
    response: model.response,
    checked: model.checked,
    best: model.best,
  }),
  decode: decodePayload,
});
