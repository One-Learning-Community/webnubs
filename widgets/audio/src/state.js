// The learner's record for one recording: `{v: 1, p: <seconds>, c?: 1}`.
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
// a second listen again, so neither can be worked out from `p`. They are kept so a learner who
// comes back goes on from what they had; a record written before they existed reads as none.
//
// Nothing here identifies the learner or the recording.

import { readOwn } from '@webnubs/widget-base/state';

const VERSION = 1;

/** The shares of the recording at which progress is reported, before the end. */
export const QUARTERS = Object.freeze([0.25, 0.5, 0.75]);

/** @param {unknown} value */
const positive = (value) =>
  typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : 0;

/**
 * @param {unknown} furthest Seconds.
 * @param {boolean} [completed]
 * @param {unknown} [spent] Seconds of the clock.
 * @param {unknown} [played] Seconds of the recording.
 * @returns {{v: 1, p: number, c?: 1, t?: number, l?: number}}
 */
export function encodeState(furthest, completed = false, spent = 0, played = 0) {
  /** @type {{v: 1, p: number, c?: 1, t?: number, l?: number}} */
  const record = { v: VERSION, p: Math.floor(positive(furthest)) };
  if (completed) record.c = 1;
  const t = Math.round(positive(spent));
  const l = Math.round(positive(played));
  if (t > 0) record.t = t;
  if (l > 0) record.l = l;
  return record;
}

/** A count that is absent is none; one that is present must be a count. */
const countIn = (/** @type {unknown} */ value, /** @type {string} */ key) => {
  if (!Object.hasOwn(/** @type {object} */ (value), key)) return 0;
  const count = readOwn(value, key);
  return Number.isInteger(count) && count >= 0 ? count : null;
};

/**
 * @param {unknown} value
 * @returns {{discarded: true, reason: string} | {discarded: false, furthest: number, completed: boolean, spent: number, played: number}}
 */
export function decodeState(value) {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) {
    return { discarded: true, reason: 'not-a-record' };
  }
  if (readOwn(value, 'v') !== VERSION) return { discarded: true, reason: 'unrecognised-version' };
  const furthest = readOwn(value, 'p');
  if (!Number.isInteger(furthest) || furthest < 0) {
    return { discarded: true, reason: 'uninterpretable' };
  }
  const spent = countIn(value, 't');
  const played = countIn(value, 'l');
  if (spent === null || played === null) return { discarded: true, reason: 'uninterpretable' };
  return { discarded: false, furthest, completed: readOwn(value, 'c') === 1, spent, played };
}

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
