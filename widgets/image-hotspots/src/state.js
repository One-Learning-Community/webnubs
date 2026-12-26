// The saved record: `{stateVersion: 1, payload: {o: [<region index>, ...]}}`, the regions a
// learner has opened, with `c: 1` in the payload once the activity has been reported complete.
// The envelope and its checks are `@webnubs/widget-base/state`'s.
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

import { decodeStateRecord, encodeStateRecord, readOwn } from '@webnubs/widget-base/state';

/** The one record version this widget reads and writes. */
export const STATE_VERSION = 1;

const sortedUnique = (indexes) => [...new Set(indexes)].sort((a, b) => a - b);

/**
 * The record for a model.
 *
 * @param {{opened: number[], completed?: boolean}} model `completed`: whether completion has
 *   been reported.
 */
export function encodeState({ opened, completed = false }) {
  const payload = { o: sortedUnique(opened) };
  return encodeStateRecord(STATE_VERSION, completed ? { ...payload, c: 1 } : payload);
}

/**
 * @param {unknown} value The stored record.
 * @param {number} regionCount How many regions the content has now.
 * @returns {{discarded: false, model: {opened: number[], completed: boolean}} | {discarded: true, reason: string}}
 */
export function decodeState(value, regionCount) {
  return decodeStateRecord(value, STATE_VERSION, (payload) => {
    const stored = readOwn(payload, 'o');
    if (!Array.isArray(stored)) return undefined;
    const opened = stored.filter(
      (index) => Number.isInteger(index) && index >= 0 && index < regionCount,
    );
    return { opened: sortedUnique(opened), completed: readOwn(payload, 'c') === 1 };
  });
}

/** The share of regions opened, 0 to 1. */
export function progressOf(opened, regionCount) {
  if (regionCount <= 0) return 0;
  return Math.min(1, opened.length / regionCount);
}
