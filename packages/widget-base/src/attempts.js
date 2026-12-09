// The `./attempts` subpath: the scored-attempt loop of a nub that judges several items per
// attempt (webnubs-fill-blanks, webnubs-matching). Lit-free, host-provided like `./state`.
//
// The record ENVELOPE (`stateVersion`) stays with `./state`'s `encodeStateRecord` and
// `decodeStateRecord`. What is here is the payload inside it,
// `{responses, attempts, checked, best, key}`, and the telemetry a checked attempt produces.
//
// THE DECODER IS STRICT, and strict against the activity configured NOW. A payload is accepted
// whole or discarded whole (STATE-003..006):
//
// - `responses`: one per item, each `null` or accepted by the nub's `isResponse`. A different
//   count is from edited content, and applying it would put answers against the wrong items.
// - `attempts`: the attempt in progress or last checked, an integer of at least 1.
// - `checked`: whether that attempt has been checked. A checked attempt implies a best.
// - `best`: the best score across checked attempts, in [0, 1], or `null` before any check.
// - `key`: what the responses were made against, chosen by the nub. A different key means the
//   responses no longer mean what they meant, so the payload is discarded.

import { announceOrWarn, recordEventOrWarn } from './guard.js';
import { hasExactKeys, isPlainObject, readOwn } from './own.js';

const PAYLOAD_KEYS = Object.freeze(['responses', 'attempts', 'checked', 'best', 'key']);

/**
 * The authored attempt limit, read as an own member: an integer of at least 1, or null for
 * unlimited.
 *
 * @param {unknown} config
 * @returns {number | null}
 */
export function attemptLimit(config) {
  const max = readOwn(config, 'maxAttempts');
  return Number.isInteger(max) && max >= 1 ? max : null;
}

/**
 * Whether a checked attempt may be followed by another.
 *
 * @param {number} attempts
 * @param {number | null} max
 */
export function attemptsRemain(attempts, max) {
  return max === null || attempts < max;
}

/**
 * This attempt's share right, and the best so far: trying again cannot lower a result.
 *
 * @param {readonly boolean[]} judged
 * @param {number | null} previousBest
 * @returns {{correct: number, total: number, score: number, best: number}}
 */
export function scoreAttempt(judged, previousBest) {
  const total = judged.length;
  const correct = judged.filter(Boolean).length;
  const score = total === 0 ? 0 : correct / total;
  return {
    correct,
    total,
    score,
    best: previousBest === null ? score : Math.max(previousBest, score),
  };
}

/**
 * Record a checked attempt: one `item.responded` per item, one `result.scored`, and one
 * announcement of the summary (A11Y-007: one per action). Synchronous: the verdict never waits
 * on the host. Nothing is sent without services. Each call is guarded on its own, so a host
 * that throws on one never costs the rest (F-86).
 *
 * @param {{recordEvent: (event: object) => unknown, announce: (text: string) => unknown} | undefined} services
 * @param {readonly {itemId: string, itemKind: string, response: string, judgement: 'correct' | 'incorrect'}[]} items
 * @param {{score: number, complete: boolean, summary: string}} result
 * @param {string} [logPrefix] The nub's console prefix for a warning.
 */
export function recordScoredAttempt(services, items, { score, complete, summary }, logPrefix) {
  if (services === undefined) return;
  for (const { itemId, itemKind, response, judgement } of items) {
    recordEventOrWarn(
      services,
      { verb: 'item.responded', payload: { itemId, itemKind, response, judgement } },
      logPrefix,
    );
  }
  recordEventOrWarn(services, { verb: 'result.scored', payload: { score, complete } }, logPrefix);
  announceOrWarn(services, summary, logPrefix);
}

/**
 * Keep what is right and clear what is wrong, for the next attempt. `firstCleared` is where
 * the learner is put, or -1 when nothing was cleared.
 *
 * @template T
 * @param {readonly T[]} responses
 * @param {readonly boolean[]} judged
 * @returns {{responses: (T | null)[], firstCleared: number}}
 */
export function retryResponses(responses, judged) {
  return {
    responses: responses.map((response, index) => (judged[index] ? response : null)),
    firstCleared: judged.indexOf(false),
  };
}

/**
 * The payload for a model. The caller wraps it in `./state`'s envelope.
 *
 * @param {{responses: readonly unknown[], attempts: number, checked: boolean, best: number | null, key: string}} model
 */
export function encodeAttemptPayload({ responses, attempts, checked, best, key }) {
  return { responses: [...responses], attempts, checked, best, key };
}

/**
 * Decode a payload strictly against the activity now configured. `undefined` means discard.
 *
 * @param {unknown} payload
 * @param {{count: number, key: string, isResponse: (value: unknown) => boolean}} context
 */
export function decodeAttemptPayload(payload, { count, key, isResponse }) {
  if (!isPlainObject(payload) || !hasExactKeys(payload, PAYLOAD_KEYS)) return undefined;

  const responses = readOwn(payload, 'responses');
  const attempts = readOwn(payload, 'attempts');
  const checked = readOwn(payload, 'checked');
  const best = readOwn(payload, 'best');

  if (readOwn(payload, 'key') !== key) return undefined;
  if (!Array.isArray(responses) || responses.length !== count) return undefined;
  const values = [];
  for (let index = 0; index < responses.length; index += 1) {
    if (!Object.hasOwn(responses, index)) return undefined;
    const value = readOwn(responses, String(index));
    if (value !== null && !isResponse(value)) return undefined;
    values.push(value);
  }
  if (!Number.isSafeInteger(attempts) || attempts < 1) return undefined;
  if (checked !== true && checked !== false) return undefined;
  if (best !== null && !(typeof best === 'number' && best >= 0 && best <= 1)) return undefined;
  if (checked && best === null) return undefined;

  return { responses: values, attempts, checked, best, key };
}
