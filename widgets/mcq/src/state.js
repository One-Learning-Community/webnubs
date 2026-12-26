// The learner's work as a stored record: small, and discarded whole when it cannot be read.
//
// The record is `{stateVersion, payload}`, written and read through the shared helpers in
// `@webnubs/widget-base/state`. This file owns the payload only, and keeps the three habits of
// section 8 of `spec/protocol/06-state.md`:
//
//   1. Store answers, not interactions: the selection the learner arrived at, never the path.
//   2. Store identifiers, not content: option ids, never an option's label, so the record does
//      not grow with the author's prose or break when a typo is fixed.
//   3. Store nothing recomputable: the retained score is written only under the keep-the-best
//      policy, where it is a fact about attempts that are gone.
//
// Measured in `test/state-size.test.js` against the real output of `encodeState`:
//
//   | Shape                                              | Encoded bytes |
//   |----------------------------------------------------|--------------:|
//   | Unsubmitted, one option selected                    |            46 |
//   | Submitted, one selected, retained score present     |            61 |
//   | Submitted, five of eight selected, score present    |            77 |
//   | The same with verbose payload keys (rejected)       |           126 |
//   | The same storing option text (rejected)             |            98 |
//
// The widget assumes no share of the budget (STATE-013): the host measures and allocates, and
// this module never measures or trims. Discard is whole, never partial (STATE-003 to
// STATE-006): a selection naming an option the content no longer has discards the record; the
// rest is never kept as a partial answer the learner did not give.

import { decodeStateRecord, encodeStateRecord, readOwn } from '@webnubs/widget-base/state';

/**
 * This record's version: a monotonic integer, independent of the content schema version and of
 * every package's semver. Bumping it discards every stored record.
 */
export const STATE_VERSION = 1;

/**
 * The payload keys, and the closed set the decoder allows.
 *
 *   `s`: selected option identifiers. Absent means the empty selection.
 *   `a`: the attempt number, counting from one.
 *   `d`: present and `1` when the current attempt has been scored. `0` is never written.
 *   `h`: the retained best score, present only under the keep-the-best policy.
 */
const PAYLOAD_KEYS = Object.freeze(['s', 'a', 'd', 'h']);

/** The retry policy under which the retained best score is not recomputable, so is written. */
const POLICY_RETAINING_BEST = 'highest';

/** The one reason of this widget's own: a stored selection names an option the content lacks. */
const UNKNOWN_OPTION = 'unknown-option';

/**
 * The record for a model. The host does the encoding; this is the JSON value.
 *
 * Fields are written only when they carry something: no `s` for an empty selection, no `d`
 * before scoring, no `h` under the policy where the retained score is recomputable.
 *
 * This throws on a malformed model while {@link decodeState} discards a malformed record: the
 * model is this widget's own code, the record is storage.
 *
 * @param {{selectedIds?: ReadonlyArray<string>, attempt: number, scored?: boolean,
 *   retainedScore?: number}} model The widget's own state.
 * @param {string} policy The configured retry policy.
 * @returns {{stateVersion: number, payload: {s?: string[], a: number, d?: 1, h?: number}}}
 * @throws {TypeError} When the model is not one this widget could have produced.
 */
export function encodeState(model, policy) {
  if (model === null || typeof model !== 'object') {
    throw new TypeError('encodeState expects a state model object.');
  }
  if (!Number.isInteger(model.attempt) || model.attempt < 1) {
    throw new TypeError('encodeState expects an attempt number that is an integer of at least 1.');
  }

  const selectedIds = model.selectedIds ?? [];
  if (!Array.isArray(selectedIds) || selectedIds.some((id) => typeof id !== 'string')) {
    throw new TypeError('encodeState expects selectedIds to be an array of strings.');
  }

  const payload = {};
  // Copied, not aliased: the record is handed to the host as a live object.
  if (selectedIds.length > 0) payload.s = [...selectedIds];
  payload.a = model.attempt;
  if (model.scored === true) payload.d = 1;
  if (
    policy === POLICY_RETAINING_BEST &&
    typeof model.retainedScore === 'number' &&
    Number.isFinite(model.retainedScore)
  ) {
    payload.h = model.retainedScore;
  }

  return encodeStateRecord(STATE_VERSION, payload);
}

/**
 * The identifiers of the options the content has now.
 *
 * @param {unknown} options
 * @returns {Set<string>}
 */
function knownIds(options) {
  const known = new Set();
  if (!Array.isArray(options)) return known;
  for (const option of options) {
    const id = readOwn(option, 'id');
    if (typeof id === 'string') known.add(id);
  }
  return known;
}

/**
 * Read a stored record back, or say why it was discarded. Never throws.
 *
 * The envelope and its version are `decodeStateRecord`'s; the payload rules are here. A key
 * this shape does not define is refused, never ignored, and every value is read as an own data
 * property after that check.
 *
 * @param {unknown} value The stored value, as the host returned it.
 * @param {ReadonlyArray<{id?: unknown}>} options The current content's option list. A selection
 *   is interpretable only against the options that exist now.
 * @returns {{discarded: false, model: {selectedIds: string[], attempt: number, scored: boolean,
 *   retainedScore: number | undefined}}
 *   | {discarded: true, reason: 'unknown-version' | 'uninterpretable' | 'unknown-option'}}
 */
export function decodeState(value, options) {
  let unknownOption = false;

  const result = decodeStateRecord(value, STATE_VERSION, (payload) => {
    if (!Reflect.ownKeys(payload).every((key) => PAYLOAD_KEYS.includes(key))) return undefined;

    const attempt = readOwn(payload, 'a');
    if (!Number.isInteger(attempt) || attempt < 1) return undefined;

    let scored = false;
    if (Object.hasOwn(payload, 'd')) {
      // `1` is the only value ever written; anything else did not come from this encoder.
      if (readOwn(payload, 'd') !== 1) return undefined;
      scored = true;
    }

    let retainedScore;
    if (Object.hasOwn(payload, 'h')) {
      const retained = readOwn(payload, 'h');
      if (typeof retained !== 'number' || !Number.isFinite(retained)) return undefined;
      if (retained < 0 || retained > 1) return undefined;
      retainedScore = retained;
    }

    let selectedIds = [];
    if (Object.hasOwn(payload, 's')) {
      const stored = readOwn(payload, 's');
      if (!Array.isArray(stored)) return undefined;
      if (stored.some((id) => typeof id !== 'string' || id.length === 0)) return undefined;
      // A selection is a set: a repeat did not come from this encoder.
      if (new Set(stored).size !== stored.length) return undefined;

      // The whole record, not the unknown members: filtering would hand the learner part of
      // an answer they gave.
      const known = knownIds(options);
      if (stored.some((id) => !known.has(id))) {
        unknownOption = true;
        return undefined;
      }
      selectedIds = [...stored];
    }

    return Object.freeze({ selectedIds, attempt, scored, retainedScore });
  });

  return unknownOption ? { discarded: true, reason: UNKNOWN_OPTION } : result;
}
