// The saved record: `{v: 1, o: [<region index>, ...]}`, the regions a learner has opened, with
// `c: 1` added once the activity has been reported complete.
//
// THE MARK IS NOT DERIVABLE. "Every region opened" is true of a record the moment an author
// removes the one region a learner had not opened, and nothing was reported then. Without the
// mark the widget could not tell that learner from one who finished, and would report neither.
//
// BY POSITION, NOT BY ID. A region has no identifier: nothing an author types would be a better
// key than its place in the list, and an author-facing ID is a field nobody can be given a reason
// to fill in. The cost is stated: if an author reorders regions, a learner's ticks move with the
// positions. Nothing is graded from this record, so the cost is a tick on the wrong region.
//
// An index the content no longer has is dropped (STATE-005: never snapped to a neighbour). A
// record of another shape or version is discarded whole, with a reason.

import { readOwn } from '@webnubs/widget-base/state';

const VERSION = 1;

/**
 * @param {number[]} opened
 * @param {boolean} [completed] Whether completion has been reported.
 */
export function encodeState(opened, completed = false) {
  const record = { v: VERSION, o: [...new Set(opened)].sort((a, b) => a - b) };
  return completed ? { ...record, c: 1 } : record;
}

/**
 * @param {unknown} value The stored record.
 * @param {number} regionCount How many regions the content has now.
 * @returns {{discarded: false, opened: number[], completed: boolean} | {discarded: true, opened: number[], reason: string}}
 */
export function decodeState(value, regionCount) {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) {
    return { discarded: true, opened: [], reason: 'not-a-record' };
  }
  if (readOwn(value, 'v') !== VERSION) {
    return { discarded: true, opened: [], reason: 'unrecognised-version' };
  }
  const stored = readOwn(value, 'o');
  if (!Array.isArray(stored)) return { discarded: true, opened: [], reason: 'uninterpretable' };
  const opened = stored.filter(
    (index) => Number.isInteger(index) && index >= 0 && index < regionCount,
  );
  return {
    discarded: false,
    opened: [...new Set(opened)].sort((a, b) => a - b),
    completed: readOwn(value, 'c') === 1,
  };
}

/** The share of regions opened, 0 to 1. */
export function progressOf(opened, regionCount) {
  if (regionCount <= 0) return 0;
  return Math.min(1, opened.length / regionCount);
}
