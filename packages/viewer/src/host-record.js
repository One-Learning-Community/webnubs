// The host's own record, and the result a top-level entry reports.
//
// ── WHY THIS EXISTS ──
//
// A page grades what it placed, and since containers nest, what it placed is often a container
// whose score is the host's arithmetic (CONTAINER-009, CONTAINER-013, CONTAINER-032). The viewer
// computed that number and told nobody but the container element, and it computed it from this
// page load's events only — restoring a widget's state emits no event — so after a reload the
// running score vanished and a gated step locked again. This module is the two halves of the
// fix that are pure data: what the viewer keeps between sessions, and what it tells the page.
//
// ── THE RECORD HOLDS OBSERVATIONS, NEVER RESULTS ──
//
// For each LEAF: its latest scored payload, whether it has ever sent `result.unscored`, and the
// aspects the host saw it reach (CONTAINER-029). Nothing for containers: their aggregates and
// aspects derive from their slots on replay exactly as they do live. Storing derived numbers
// would put a second copy of the scoring rules into the store, and a container whose author
// changed its policy between visits would then report the old policy's number.
//
// `scored` and `unscored` are kept apart rather than as "the latest result event" because the
// ledger LATCHES `result.unscored` — CONTAINER-031 is written against emission, not recency — so
// a defective widget that sent both would replay differently from how it ran live if only the
// last event were kept. `host-record.test.js` replays against a live ledger for every policy.
//
// ── A RECORD THE VIEWER CANNOT READ IS DISCARDED WHOLE ──
//
// STATE-003 to STATE-005's reasoning, applied to the host's own record: an unknown version or a
// malformed entry is refused entirely and nothing in it is repaired or partially adopted. A
// record that names a widget the content no longer has is not malformed — the author removed a
// child — so that entry alone is dropped.

import { ABSENT, SCORED_VERB, UNSCORED_VERB } from './aggregate.js';

/** The record's own version, on STATE-001's model: an integer that moves only with this format. */
export const HOST_RECORD_VERSION = 1;

/** The keys an observation may carry. Anything else is a record this version did not write. */
const OBSERVATION_KEYS = new Set(['scored', 'unscored', 'aspects']);
const ASPECT_KEYS = ['attempted', 'responded', 'complete'];

/**
 * @typedef {{attempted: boolean, responded: boolean, complete: boolean}} Aspects
 * @typedef {{scored?: {score: number, complete?: boolean}, unscored: boolean, aspects: Aspects}} Observation
 * @typedef {{state: 'absent'} | {state: 'scored', value: number}} Score
 * @typedef {{widgetId: string, score: Score, ungradable: boolean, aspects: Aspects}} Result
 */

const isScore = (value) => typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 1;
const isPlainObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);

/**
 * One leaf's observation after one event.
 *
 * @param {Observation | undefined} before
 * @param {unknown} event
 * @param {Aspects} aspects The leaf's aspects after the event, as `aspectsAfter` computed them.
 * @returns {Observation} The same object when nothing changed, so a caller can skip a write.
 */
export function observationAfter(before, event, aspects) {
  const previous = before ?? Object.freeze({ unscored: false, aspects });
  const verb = /** @type {any} */ (event)?.verb;
  /** @type {Observation} */
  let next = previous;

  if (verb === SCORED_VERB) {
    const payload = /** @type {any} */ (event).payload;
    const score = isPlainObject(payload) ? payload.score : undefined;
    // An out-of-range score is the ledger's refusal to make (it throws and is logged); the record
    // does not keep a number the arithmetic would not accept.
    if (isScore(score)) {
      const scoredPayload = typeof payload.complete === 'boolean' ? { score, complete: payload.complete } : { score };
      if (previous.scored?.score !== scoredPayload.score || previous.scored?.complete !== scoredPayload.complete) {
        next = { ...next, scored: Object.freeze(scoredPayload) };
      }
    }
  } else if (verb === UNSCORED_VERB && previous.unscored !== true) {
    next = { ...next, unscored: true };
  }

  if (!sameAspects(previous.aspects, aspects)) next = { ...next, aspects };

  return next === previous ? previous : Object.freeze(next);
}

/**
 * The events that rebuild one leaf's contribution to its container's ledger.
 *
 * Order does not matter to the ledger (the unscored latch is order-independent), and nothing
 * here reaches telemetry: these are fed to `ledger.record` and nowhere else.
 *
 * @param {Observation} observation
 * @returns {Array<{verb: string, payload: object}>}
 */
export function replayEvents(observation) {
  const events = [];
  if (observation.scored !== undefined) events.push({ verb: SCORED_VERB, payload: { ...observation.scored } });
  if (observation.unscored) events.push({ verb: UNSCORED_VERB, payload: {} });
  return events;
}

/**
 * The record to store, as a plain JSON value with its keys sorted.
 *
 * @param {Map<string, Observation>} observed
 * @returns {{recordVersion: number, observed: Record<string, Observation>}}
 */
export function encodeRecord(observed) {
  /** @type {Record<string, Observation>} */
  const out = {};
  for (const widgetId of [...observed.keys()].sort()) {
    const observation = /** @type {Observation} */ (observed.get(widgetId));
    /** @type {any} */
    const entry = {};
    if (observation.scored !== undefined) entry.scored = { ...observation.scored };
    entry.unscored = observation.unscored === true;
    entry.aspects = {
      attempted: observation.aspects.attempted === true,
      responded: observation.aspects.responded === true,
      complete: observation.aspects.complete === true,
    };
    out[widgetId] = entry;
  }
  return { recordVersion: HOST_RECORD_VERSION, observed: out };
}

/**
 * Read a stored record, or refuse it whole.
 *
 * @param {unknown} value What the adapter's `readHostRecord` returned as `value`.
 * @param {(widgetId: string) => boolean} isLeaf Whether the current content has this leaf.
 * @returns {{ok: true, observed: Map<string, Observation>} | {ok: false, reason: 'version' | 'shape'}}
 */
export function decodeRecord(value, isLeaf) {
  if (!isPlainObject(value)) return { ok: false, reason: 'shape' };
  const record = /** @type {any} */ (value);
  if (Number.isInteger(record.recordVersion) && record.recordVersion !== HOST_RECORD_VERSION) {
    return { ok: false, reason: 'version' };
  }
  if (record.recordVersion !== HOST_RECORD_VERSION || !isPlainObject(record.observed)) {
    return { ok: false, reason: 'shape' };
  }

  /** @type {Map<string, Observation>} */
  const observed = new Map();
  for (const widgetId of Object.keys(record.observed)) {
    if (widgetId === '__proto__') return { ok: false, reason: 'shape' };
    const observation = decodeObservation(record.observed[widgetId]);
    if (observation === null) return { ok: false, reason: 'shape' };
    if (isLeaf(widgetId)) observed.set(widgetId, observation);
  }
  // `JSON.parse` turns a `"__proto__"` key into an own property that `Object.keys` lists, and an
  // object literal turns it into the prototype, which it does not. Either way it is not a widget.
  if (Object.getPrototypeOf(record.observed) !== Object.prototype) return { ok: false, reason: 'shape' };
  return { ok: true, observed };
}

/**
 * @param {unknown} entry
 * @returns {Observation | null}
 */
function decodeObservation(entry) {
  if (!isPlainObject(entry)) return null;
  const raw = /** @type {any} */ (entry);
  for (const key of Object.keys(raw)) if (!OBSERVATION_KEYS.has(key)) return null;
  if (typeof raw.unscored !== 'boolean') return null;
  if (!isPlainObject(raw.aspects)) return null;
  if (Object.keys(raw.aspects).length !== ASPECT_KEYS.length) return null;
  for (const key of ASPECT_KEYS) if (typeof raw.aspects[key] !== 'boolean') return null;

  /** @type {any} */
  const observation = {
    unscored: raw.unscored,
    aspects: Object.freeze({
      attempted: raw.aspects.attempted,
      responded: raw.aspects.responded,
      complete: raw.aspects.complete,
    }),
  };
  if (raw.scored !== undefined) {
    if (!isPlainObject(raw.scored) || !isScore(raw.scored.score)) return null;
    for (const key of Object.keys(raw.scored)) if (key !== 'score' && key !== 'complete') return null;
    if (raw.scored.complete !== undefined && typeof raw.scored.complete !== 'boolean') return null;
    observation.scored = Object.freeze(
      raw.scored.complete === undefined ? { score: raw.scored.score } : { score: raw.scored.score, complete: raw.scored.complete },
    );
  }
  return Object.freeze(observation);
}

/**
 * What a top-level leaf reports. Absent is a real value and never a zero (CONTAINER-015).
 *
 * A leaf that sent `result.unscored` is absent and ungradable even if it also scored, which is
 * how the ledger treats the same leaf as a child (the latch, CONTAINER-031).
 *
 * @param {Observation | undefined} observation
 * @returns {{score: Score, ungradable: boolean}}
 */
export function leafResult(observation) {
  if (observation?.unscored === true) return { score: ABSENT, ungradable: true };
  if (observation?.scored !== undefined) {
    return { score: { state: 'scored', value: observation.scored.score }, ungradable: false };
  }
  return { score: ABSENT, ungradable: false };
}

/**
 * What a top-level container reports.
 *
 * `ungradable` is true only when the score is absent BECAUSE something below sent
 * `result.unscored`. A container with one unscored and one scored child reports its score and
 * `ungradable: false`, even though the ledger's register is non-empty.
 *
 * @param {Score} aggregate The ledger's aggregate for the container.
 * @param {number} ungradableCount How many of its children the ledger holds as ungradable.
 * @returns {{score: Score, ungradable: boolean}}
 */
export function containerResult(aggregate, ungradableCount) {
  if (aggregate?.state === 'scored') return { score: { state: 'scored', value: aggregate.value }, ungradable: false };
  return { score: ABSENT, ungradable: ungradableCount > 0 };
}

/**
 * @param {Aspects | undefined} a
 * @param {Aspects | undefined} b
 */
function sameAspects(a, b) {
  return (
    a?.attempted === b?.attempted && a?.responded === b?.responded && a?.complete === b?.complete
  );
}

/**
 * Whether two reports say the same thing, so a page is not told one value twice.
 *
 * @param {Result | undefined} a
 * @param {Result | undefined} b
 * @returns {boolean}
 */
export function sameResult(a, b) {
  if (a === undefined || b === undefined) return false;
  return (
    a.widgetId === b.widgetId &&
    a.ungradable === b.ungradable &&
    a.score.state === b.score.state &&
    /** @type {any} */ (a.score).value === /** @type {any} */ (b.score).value &&
    sameAspects(a.aspects, b.aspects)
  );
}
