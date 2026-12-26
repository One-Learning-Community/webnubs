// webnubs-rating's stored record: `{stateVersion: 1, payload: {p: <pointId>}}` (STATE-001,
// STATE-020). The envelope, the shape checks and the own-property reads are
// `@webnubs/widget-base/state`'s; what is here is what the payload means for this nub.
//
// THE PAYLOAD IS THE CHOSEN POINT'S IDENTIFIER AND NOTHING ELSE. Not the scale or the prompt
// (authored content the host already has, and a stored copy would outlive an author's edit), not
// a timestamp (a fact about a person in a store this widget does not own), and not the point's
// position (an index moves when an author inserts a point, so the answer would silently become
// a different one).
//
// THE DECODER IS STRICT, against the scale now configured. A record is accepted whole or
// discarded whole (STATE-003..006). An identifier the scale no longer has is a discard as
// `unknown-point`, never a snap to a neighbour (STATE-005): a neighbour is a different answer,
// and the stored value is the datum this widget exists to collect. Identifiers are compared
// exactly, with no trimming or case folding.

import {
  decodeStateRecord,
  encodeStateRecord,
  hasExactKeys,
  readOwn,
} from '@webnubs/widget-base/state';

/** The one record version this nub reads and writes. */
export const STATE_VERSION = 1;

const PAYLOAD_KEYS = Object.freeze(['p']);

/**
 * The record for a chosen point. Throws on anything but a non-empty string: the identifier
 * comes from a point this widget rendered, so a bad one is a programming error.
 *
 * @param {string} pointId
 * @returns {{stateVersion: number, payload: {p: string}}}
 */
export function encodeState(pointId) {
  if (typeof pointId !== 'string' || pointId === '') {
    throw new TypeError('encodeState expects the chosen point identifier as a non-empty string.');
  }
  return encodeStateRecord(STATE_VERSION, { p: pointId });
}

/**
 * Decode a stored record strictly, against the scale's current point identifiers. Never throws.
 *
 * @param {unknown} value The stored value, as the host returned it.
 * @param {ReadonlyArray<string>} pointIds Anything that is not an array is an empty scale.
 * @returns {{discarded: false, model: string} | {discarded: true, reason: 'unknown-version' | 'uninterpretable' | 'unknown-point'}}
 */
export function decodeState(value, pointIds) {
  const result = decodeStateRecord(value, STATE_VERSION, (payload) => {
    if (!hasExactKeys(payload, PAYLOAD_KEYS)) return undefined;
    const pointId = readOwn(payload, 'p');
    return typeof pointId === 'string' && pointId !== '' ? pointId : undefined;
  });
  if (result.discarded) return result;
  const known = Array.isArray(pointIds) ? pointIds : [];
  return known.includes(result.model) ? result : { discarded: true, reason: 'unknown-point' };
}
