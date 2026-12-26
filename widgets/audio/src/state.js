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
// Nothing here identifies the learner or the recording.

import { readOwn } from '@webnubs/widget-base/state';

const VERSION = 1;

/** The shares of the recording at which progress is reported, before the end. */
export const QUARTERS = Object.freeze([0.25, 0.5, 0.75]);

/**
 * @param {unknown} furthest Seconds.
 * @param {boolean} [completed]
 * @returns {{v: 1, p: number, c?: 1}}
 */
export function encodeState(furthest, completed = false) {
  const seconds =
    typeof furthest === 'number' && Number.isFinite(furthest) && furthest > 0
      ? Math.floor(furthest)
      : 0;
  const record = { v: VERSION, p: seconds };
  return completed ? { ...record, c: 1 } : record;
}

/**
 * @param {unknown} value
 * @returns {{discarded: true, reason: string} | {discarded: false, furthest: number, completed: boolean}}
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
  return { discarded: false, furthest, completed: readOwn(value, 'c') === 1 };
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
