// The learner's record for one recording: `{stateVersion: 1, payload: {p: <seconds>, c?: 1}}`
// (STATE-001, STATE-020). The envelope and its checks are `@webnubs/widget-base/state`'s; what is
// here is the payload.
//
// `p` is the furthest point the learner has reached, in whole seconds. It is where playback picks
// up when they come back, and with the recording's length it is their progress. The length is not
// stored: it is a fact about the file, known only once the browser has read it, and an author may
// replace the file.
//
// `c` marks that the recording played to its end. It is a mark and not something worked out from
// `p`, because moving a stopped recording to its last second is not the recording being played, and
// because a replaced, shorter file must not make a learner who never finished look finished.
//
// `t` and `l` are two counts of time, in whole seconds, each left out while it is nothing: `t` the
// clock time the recording has been playing, `l` how much of the recording has gone by. Both count
// a second listen again, so neither can be worked out from `p`.
//
// A payload with any other key is discarded whole. Nothing here identifies the learner or the
// recording.

import { decodeStateRecord, encodeStateRecord, readOwn } from '@webnubs/widget-base/state';

/** The one record version this widget reads and writes. */
export const STATE_VERSION = 1;

const PAYLOAD_KEYS = Object.freeze(['p', 'c', 't', 'l']);

/** The shares of the recording at which progress is reported, before the end. */
export const QUARTERS = Object.freeze([0.25, 0.5, 0.75]);

/**
 * @typedef {{furthest: number, completed: boolean, spent: number, played: number}} Model
 *   Seconds reached, whether the end was played, seconds of the clock, seconds of the recording.
 * @typedef {{p: number, c?: 1, t?: number, l?: number}} Payload
 */

/** @param {unknown} value */
const positive = (value) =>
  typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : 0;

/**
 * @param {Partial<Model>} model
 * @returns {Payload}
 */
function encodePayload({ furthest, completed, spent, played }) {
  /** @type {Payload} */
  const payload = { p: Math.floor(positive(furthest)) };
  if (completed === true) payload.c = 1;
  const t = Math.round(positive(spent));
  const l = Math.round(positive(played));
  if (t > 0) payload.t = t;
  if (l > 0) payload.l = l;
  return payload;
}

/** A count that is absent is none; one that is present must be a count. */
const countIn = (/** @type {object} */ payload, /** @type {string} */ key) => {
  if (!Object.hasOwn(payload, key)) return 0;
  const count = readOwn(payload, key);
  return Number.isInteger(count) && count >= 0 ? count : null;
};

/**
 * The model for a payload, or `undefined` for one this widget cannot read.
 *
 * @param {object} payload
 * @returns {Model | undefined}
 */
function decodePayload(payload) {
  if (
    !Reflect.ownKeys(payload).every((key) => PAYLOAD_KEYS.includes(/** @type {string} */ (key)))
  ) {
    return undefined;
  }
  const furthest = readOwn(payload, 'p');
  if (!Number.isInteger(furthest) || furthest < 0) return undefined;
  const spent = countIn(payload, 't');
  const played = countIn(payload, 'l');
  if (spent === null || played === null) return undefined;
  return { furthest, completed: readOwn(payload, 'c') === 1, spent, played };
}

/**
 * The record for a model. The host does the encoding; this is the JSON value.
 *
 * @param {Partial<Model>} model
 * @returns {{stateVersion: number, payload: Payload}}
 */
export function encodeState(model) {
  return encodeStateRecord(STATE_VERSION, encodePayload(model));
}

/**
 * Decode a stored record strictly: whole, or discarded whole with a reason.
 *
 * @param {unknown} value
 * @returns {{discarded: false, model: Model} | {discarded: true, reason: 'unknown-version' | 'uninterpretable'}}
 */
export function decodeState(value) {
  return decodeStateRecord(value, STATE_VERSION, decodePayload);
}

/** The same record as the widget core takes it: the core adds and removes the envelope. */
export const audioState = Object.freeze({
  version: STATE_VERSION,
  encode: encodePayload,
  decode: decodePayload,
});

/**
 * The share of the recording reached, from 0 to 1. Zero while the length is not known.
 *
 * @param {number} furthest Seconds.
 * @param {number | null | undefined} duration Seconds.
 * @returns {number}
 */
export function progressOf(furthest, duration) {
  if (typeof duration !== 'number' || !Number.isFinite(duration) || duration <= 0) return 0;
  return Math.max(0, Math.min(1, furthest / duration));
}

/**
 * The last quarter mark a share has passed, or 0 before the first. The end is not a quarter mark:
 * it is reported when the recording ends, not when the slider reaches it.
 *
 * @param {number} share
 * @returns {number}
 */
export function quarterOf(share) {
  let passed = 0;
  for (const mark of QUARTERS) if (share >= mark) passed = mark;
  return passed;
}
