// Gating, evaluated where the facts already are: a condition is three facts and nothing
// else, and everything the grammar does not name is refused rather than answered.
//
// CONTAINER-020 puts a gating condition in the container's content envelope "as a condition
// over observed sibling state", and its rationale says what a condition is — "a comparison
// over named observable aspects, not a predicate function". ENVELOPE-035 is that sentence
// given a shape: one governed slot, one observed slot, one aspect, one value, compared for
// equality. There are no operators, no negation, no nesting and no combinators, which is
// what lets a validator check the whole grammar exhaustively and lets one assertion cover it.
//
// THIS MODULE HAS NO IMPORTS, NO DOM AND NO GLOBAL READ, on `context.js`'s and
// `aggregate.js`'s stated discipline. Every input arrives as an argument, so its tests run
// under Node against plain objects while the browser tier drives it through a real viewer.
// It does not know what an element is and it never writes one.
//
// ── AN UNRECOGNISED CONDITION IS REFUSED, AND NEVER EVALUATED TO FALSE ──
//
// This is the single most important property of the file, so it is argued here rather than
// left to be inferred from the throws below. A permissive evaluator — one that answers
// `false` for an aspect it does not publish, a slot it does not hold, or a key it does not
// understand — produces a gate that silently never opens. To a learner that is indis-
// tinguishable from a gate whose condition has not been met: the step is locked, nothing
// says why, and there is no error anywhere for an operator to act on. The learner is stuck
// and the page looks like it is working. Refusing loudly makes the same defect a visible one
// that lands on the container's own refusal surface at boot.
//
// A later hand will want to add a "safe default" here. That is what this paragraph is for:
// the default is not safe, it is invisible.
//
// ── WHAT THE HOST PUBLISHES, AND WHY THE LIST BELOW IS NOT A SECOND COPY OF IT ──
//
// CONTAINER-028 closes the observable set in the specification — `attempted`, `responded`
// and `complete`, "and no others" — and CONTAINER-019 forbids a host making anything else
// observable. This module may not import, so it cannot read `spec/requirements.json` at
// runtime; it keeps ONE exported constant and `packages/viewer/test/gating.test.js` compares
// that constant against CONTAINER-028's own generated record. A divergence therefore fails
// the build rather than sitting quiet, which is the property that matters — the local copy
// exists for the module's purity, not as a licence for it to drift.
//
// ── D-12: THREE REQUIREMENTS SHIP WITH NO EXECUTING CODE, AND HERE IS THE RECORD ──
//
// CONTAINER-016, CONTAINER-018 and CONTAINER-019 describe a sibling-observation CHANNEL: the
// third of the three channel shapes, in which an observing widget subscribes through the
// host to a named aspect of another widget's state and receives updates from the host.
// NOTHING IN THIS IMPLEMENTATION EXERCISES THAT CHANNEL. D-11 evaluates gating host-side end
// to end — the host reads the condition from content, evaluates it against state it already
// holds, and pushes the affected child its own availability under CONTAINER-021 — so the
// subscribe path has no caller at all. CONTAINER-019 is honoured in substance (nothing
// outside the closed set is ever answered, and this file is where that is enforced) and
// unexercised in mechanism.
//
// The cost is real and is not glossed. §5's rationale for naming the third shape is that "an
// unnamed mechanism gets built once per implementation, each time slightly differently, and
// none of those versions is testable against anything" — a mechanism this reference
// implementation never builds is a mechanism the reference implementation cannot show anyone
// how to build. And §11's original argument for building a container at all was precisely
// that gating needs this shape: it declined to build a throwaway container before the
// channel existed because doing so "would have had to simulate the fourth, which is the one
// most likely to be wrong".
//
// Building the subscribe path here with no caller was considered and rejected on §11's own
// grounds. §11 refused a simulation because "simulating the mechanism whose absence
// motivated §5 would have proved exactly nothing about it"; a subscription exercised only by
// a test that invents its own subscriber is that same simulation with the labels swapped. It
// would have made the coverage look complete and proved nothing about the mechanism.
//
// All three are recorded against WIDG-07 in the project's requirements, so the absence is
// carried in the project's own accounting rather than only in this comment.

import { CONTAINER_STRUCTURE_NOTICE } from './container-plan.js';

/**
 * CONTAINER-028's closed set, in the order §5.1's table declares it.
 *
 * ── EVERY MEMBER IS A BOOLEAN, AND THE SET IS CLOSED IN BOTH DIRECTIONS ──
 *
 * Each aspect is about what a learner has DONE with a widget rather than how well they did
 * it, and each is derived by the host from events the widget already emits (CONTAINER-029).
 * §5.2 records what was deliberately left out — a child's score, a child's response and a
 * child's progress — and the reason is the same for all three: a gating condition tests for
 * equality, and an aspect whose useful comparisons are ordered is an invitation to add a
 * comparison operator, which is a different feature needing its own specification minor.
 *
 * @type {readonly string[]}
 */
export const OBSERVABLE_ASPECTS = Object.freeze(['attempted', 'responded', 'complete']);

/**
 * The whole grammar, as keys (ENVELOPE-035).
 *
 * Named as a constant rather than written at the comparison site so that a test can point at
 * the grammar as a THING and enumerate it, which is what turns "the grammar is closed" from
 * a claim in a comment into an assertion that fails when it stops being true.
 *
 * @type {readonly string[]}
 */
export const GATE_CONDITION_KEYS = Object.freeze(['slotId', 'observedSlotId', 'aspect', 'equals']);

/** TELEMETRY-001's verb for the start of an attempt; §5.1's basis for `attempted`. */
export const ATTEMPT_STARTED_VERB = 'attempt.started';

/** §5.1's basis for `responded`. */
export const ITEM_RESPONDED_VERB = 'item.responded';

/** §5.1's basis for `complete`, when the payload's own `complete` is true. */
export const RESULT_SCORED_VERB = 'result.scored';

/** §5.1's other basis for `complete`: a finished attempt with no derivable score. */
export const RESULT_UNSCORED_VERB = 'result.unscored';

/**
 * The three aspects of a widget the host has instantiated and heard nothing from.
 *
 * ── THIS IS NOT THE ABSENT CASE, AND THE DIFFERENCE IS CONTAINER-030 ──
 *
 * §5.1: "A host observing a widget's event stream has a basis for all three from the moment
 * that widget is instantiated." So a child that exists and has done nothing is three honest
 * falses, and a condition reading `attempted equals false` against it is SATISFIED.
 *
 * Absence is the other case — a slot carrying no child, or a widget whose state the host
 * holds nothing for — and CONTAINER-030 makes a condition naming an absent aspect
 * UNSATISFIED whatever it compares against. That is represented here by the observation map
 * having no entry for the slot at all, never by a record of falses, because a defaulted
 * aspect is "a gate that opens because nothing happened".
 *
 * Frozen and shared: the record is read, never edited, and one identity lets an unchanged
 * derivation be asserted by identity rather than by deep comparison.
 *
 * @type {Readonly<{attempted: boolean, responded: boolean, complete: boolean}>}
 */
export const NO_ASPECTS_OBSERVED = Object.freeze({
  attempted: false,
  responded: false,
  complete: false,
});

/**
 * A refusal to evaluate a gating condition.
 *
 * ── ONE CLASS, SEVERAL CODES, ON `aggregate.js`'s AND `integrity.js`'s SHAPE ──
 *
 * Every refusal in this file has the same outcome: no availability is decided and none is
 * invented. A second class would be a distinction no caller could act on. The machine-
 * readable `code` carries the difference that matters for a report, and it is the stable
 * half; the message is prose for whoever is looking, and it carries no stack, no path and no
 * module internal (LIFECYCLE-026).
 */
export class GatingError extends Error {
  /**
   * @param {string} code Stable, machine-readable reason.
   * @param {string} message
   * @param {{containerWidgetId?: string, slotId?: string, aspect?: string}} [detail]
   */
  constructor(code, message, detail = {}) {
    super(message);
    this.name = 'GatingError';
    this.code = code;
    // A content fault in the container's own entry, so the structure notice, which sends the
    // reader to whoever published the content, not the delivery notice (UI-SPEC CW-8).
    this.noticeCopy = CONTAINER_STRUCTURE_NOTICE;
    this.containerWidgetId = detail.containerWidgetId;
    this.slotId = detail.slotId;
    this.aspect = detail.aspect;
  }
}

/**
 * Whether a value is a member of an observable aspect's value domain.
 *
 * Every one of the three is a boolean, so this is where the domain is closed. The ENVELOPE-035
 * schema admits a string, a number, a boolean or null at `equals` and cannot do better: the
 * aspect set is HOST surface rather than envelope surface, so a schema enum there would be a
 * second copy of a list that lives in `09-container.md`. The schema's job is to say the value
 * is a scalar; closing it to the aspect's own domain is this host's, and this is the only
 * place it happens.
 *
 * @param {unknown} value
 * @returns {boolean}
 */
const inAspectDomain = (value) => typeof value === 'boolean';

/**
 * The aspect record after one event, derived by the host from the stream it already holds.
 *
 * CONTAINER-029: derived "without a widget declaring, registering, opting into, or being
 * asked for that value". Nothing here reads a field a widget invented; it reads the verb, and
 * for one verb the payload's own `complete`, both of which TELEMETRY already defines.
 *
 * ── MONOTONIC. NOTHING TAKES AN OBSERVATION BACK ──
 *
 * §5.1 says each aspect is true "once the host has observed" the event that makes it true,
 * which is a statement about the host's observation rather than about the widget's current
 * condition. A `result.scored` carrying `complete: false` arriving after one carrying
 * `complete: true` does not un-finish an attempt the host watched finish, and a gate that
 * re-locked a step a learner had already unlocked would be taking work away from them on an
 * event they did not cause. This is deliberately NOT TELEMETRY-027's last-wins rule: that
 * rule governs the SCORE, where the latest payload is the whole answer, and observation is
 * not a payload.
 *
 * Returns the SAME record by identity when nothing changed, so a caller can tell "no change"
 * from "changed to the same values" without a deep comparison.
 *
 * @param {Readonly<{attempted: boolean, responded: boolean, complete: boolean}>} observed
 * @param {unknown} event
 * @returns {Readonly<{attempted: boolean, responded: boolean, complete: boolean}>}
 */
export function aspectsAfter(observed, event) {
  const previous =
    observed === null || typeof observed !== 'object' ? NO_ASPECTS_OBSERVED : observed;
  const verb = /** @type {any} */ (event)?.verb;

  if (verb === ATTEMPT_STARTED_VERB && previous.attempted !== true) {
    return Object.freeze({ ...previous, attempted: true });
  }

  if (verb === ITEM_RESPONDED_VERB && previous.responded !== true) {
    return Object.freeze({ ...previous, responded: true });
  }

  if (previous.complete !== true) {
    const finished =
      verb === RESULT_UNSCORED_VERB ||
      (verb === RESULT_SCORED_VERB && /** @type {any} */ (event)?.payload?.complete === true);

    if (finished) return Object.freeze({ ...previous, complete: true });
  }

  return previous;
}

/**
 * The observable aspects of a child container, derived from its own slots (CONTAINER-033).
 *
 * A container emits no attempt of its own, so a gate observing one reads what is under it:
 * attempted or responded once any slot is, complete only when every slot is. A slot the host
 * has observed nothing for counts as none of the three. When NOTHING under the container has
 * been observed the answer is absent rather than a record of falses, on CONTAINER-030's
 * reasoning for a leaf: a defaulted aspect is a gate that opens because nothing happened.
 *
 * @param {ReadonlyArray<Readonly<{attempted: boolean, responded: boolean, complete: boolean}> | undefined>} slotAspects
 *   One entry per slot, in slot order; `undefined` for a slot observed nothing for.
 * @returns {Readonly<{attempted: boolean, responded: boolean, complete: boolean}> | undefined}
 */
export function containerAspects(slotAspects) {
  if (!slotAspects.some((aspects) => aspects !== undefined)) return undefined;
  return Object.freeze({
    attempted: slotAspects.some((aspects) => aspects?.attempted === true),
    responded: slotAspects.some((aspects) => aspects?.responded === true),
    complete: slotAspects.every((aspects) => aspects?.complete === true),
  });
}

/**
 * Check one condition against the grammar and against this container's own slot list.
 *
 * ORDER MATTERS AND IS DELIBERATE: shape, then keys, then references, then aspect, then
 * value. A condition that is the wrong shape has no keys worth naming, and a condition
 * naming a slot that does not exist should say so rather than complain about its aspect.
 *
 * @param {unknown} candidate
 * @param {ReadonlySet<string>} declared The slot ids this container declares.
 * @param {string} containerWidgetId
 * @returns {{slotId: string, observedSlotId: string, aspect: string, equals: boolean}}
 */
function checkCondition(candidate, declared, containerWidgetId) {
  if (candidate === null || typeof candidate !== 'object' || Array.isArray(candidate)) {
    throw new GatingError(
      'gate-condition-not-an-object',
      'A gating condition is an object carrying exactly four keys. Something that is not ' +
        'one was declared in this activity’s gates, and no availability was decided for any ' +
        'of this container’s children.',
      { containerWidgetId },
    );
  }

  const present = Object.keys(candidate);

  for (const key of present) {
    if (GATE_CONDITION_KEYS.includes(key)) continue;

    throw new GatingError(
      'gate-condition-key-not-in-the-grammar',
      `A gating condition carries "${key}", which is not one of the four keys a condition ` +
        `may have: "${GATE_CONDITION_KEYS.join('", "')}". No availability was decided. The ` +
        'grammar is one sibling, one aspect and one value compared for equality — there are ' +
        'no operators, no negation, no nesting and no combinators in it, and a condition ' +
        'that needs one of those is a request for a specification minor rather than a ' +
        'branch a host may add. ENVELOPE-035.',
      { containerWidgetId },
    );
  }

  for (const key of GATE_CONDITION_KEYS) {
    if (Object.hasOwn(candidate, key)) continue;

    throw new GatingError(
      'gate-condition-key-missing',
      `A gating condition is missing "${key}". All four of ` +
        `"${GATE_CONDITION_KEYS.join('", "')}" are required, and no availability was ` +
        'decided. An omitted key is a malformed condition rather than a defaulted one: ' +
        'guessing the missing half would gate a learner’s work on a comparison nobody ' +
        'wrote. ENVELOPE-035.',
      { containerWidgetId },
    );
  }

  const { slotId, observedSlotId, aspect, equals } = /** @type {any} */ (candidate);

  if (typeof slotId !== 'string' || !declared.has(slotId)) {
    throw new GatingError(
      'gate-slot-not-declared',
      `A gating condition governs the slot "${String(slotId)}", which this container does ` +
        'not declare. No availability was decided. Both ends of a condition name slots of ' +
        'the container’s own entry, which is what makes the sibling relation structural: a ' +
        'gate that reached outwards would be a condition over something that is not a ' +
        'sibling. ENVELOPE-035.',
      { containerWidgetId, slotId: String(slotId) },
    );
  }

  if (typeof observedSlotId !== 'string' || !declared.has(observedSlotId)) {
    throw new GatingError(
      'gate-observed-slot-not-declared',
      `A gating condition observes the slot "${String(observedSlotId)}", which this ` +
        'container does not declare. No availability was decided. A gate may not reach ' +
        'across containers or to a top-level widget; the sibling set is the container’s own ' +
        'slot list. ENVELOPE-035.',
      { containerWidgetId, slotId },
    );
  }

  if (slotId === observedSlotId) {
    throw new GatingError(
      'gate-slot-observes-itself',
      `The slot "${slotId}" is gated on its own state. No availability was decided. A step ` +
        'whose availability depends on what has been done in that same step can only ever ' +
        'answer one way, and whichever way it answers is a gate that means nothing.',
      { containerWidgetId, slotId },
    );
  }

  if (typeof aspect !== 'string' || !OBSERVABLE_ASPECTS.includes(aspect)) {
    throw new GatingError(
      'gate-aspect-not-observable',
      `A gating condition names the aspect "${String(aspect)}", which this host does not ` +
        `publish as observable. The observable set is closed at ` +
        `"${OBSERVABLE_ASPECTS.join('", "')}" and no availability was decided for the slot ` +
        `"${slotId}". CONTAINER-019 forbids a host making any other aspect of a widget’s ` +
        'state available to a sibling, and CONTAINER-028 fixes the set in the specification ' +
        'rather than per host — an aspect the set cannot express is a request for a ' +
        'specification minor that names one. This is refused rather than answered false ' +
        'because a gate that silently never opens looks exactly like a gate whose condition ' +
        'has not been met.',
      { containerWidgetId, slotId, aspect: String(aspect) },
    );
  }

  if (!inAspectDomain(equals)) {
    throw new GatingError(
      'gate-value-not-in-the-aspect-domain',
      `A gating condition compares the aspect "${aspect}" against a value that is not one ` +
        'of the two that aspect can hold. Every observable aspect is a boolean, and no ' +
        `availability was decided for the slot "${slotId}". Nothing in a condition is ` +
        'interpreted, coerced or evaluated: a value outside the domain is a malformed ' +
        'condition, and a host that coerced it would be deciding a comparison the author ' +
        'did not write.',
      { containerWidgetId, slotId, aspect },
    );
  }

  return { slotId, observedSlotId, aspect, equals };
}

/**
 * Check a whole `gates` array, and answer with the conditions it declares.
 *
 * Exported and callable WITHOUT an observation, so the viewer can turn a malformed gate into
 * a boot-time refusal recorded against the container's own widget entry — which renders the
 * ordinary refusal surface at that container's own place in the flow — rather than into a
 * surprise at the first event a child emits.
 *
 * `timed` says the container's slots carry times (ENVELOPE-044). On such a container a
 * condition must observe a slot EARLIER in `slotIds` than the one it governs (ENVELOPE-046):
 * a timed container cannot let a learner past a locked slot's moment, so a gate waiting on a
 * later slot waits on something the learner can never reach. A stepper lets a learner step
 * over a locked step, so the same gate is legitimate there, and `timed` defaults to `false`.
 *
 * @param {{containerWidgetId?: string, slotIds: readonly string[], gates: unknown, timed?: boolean}} declaration
 * @returns {ReadonlyArray<{slotId: string, observedSlotId: string, aspect: string, equals: boolean}>}
 */
export function checkGates({ containerWidgetId, slotIds, gates, timed = false }) {
  // An entry with no `gates` key carries no gating, which is the ordinary case and not a
  // degraded one. The absence of a gate is never a closed gate.
  if (gates === undefined || gates === null) return Object.freeze([]);

  if (!Array.isArray(gates)) {
    throw new GatingError(
      'gates-not-an-array',
      'This activity’s gates are not a list. ENVELOPE-035 makes `gates` an array of ' +
        'conditions, and no availability was decided for any of this container’s children.',
      { containerWidgetId },
    );
  }

  const declared = new Set(slotIds);

  /** @type {Map<string, object>} The governed slot, so a second condition over it is caught. */
  const governed = new Map();

  for (const candidate of gates) {
    const checked = checkCondition(candidate, declared, containerWidgetId);

    if (timed && slotIds.indexOf(checked.observedSlotId) > slotIds.indexOf(checked.slotId)) {
      throw new GatingError(
        'gate-observes-later-slot',
        `The slot "${checked.slotId}" waits on "${checked.observedSlotId}", which comes ` +
          'after it. No availability was decided. On a timed container a learner cannot ' +
          'pass a locked slot to reach a later one, so this gate could never open ' +
          '(ENVELOPE-046).',
        { containerWidgetId, slotId: checked.slotId },
      );
    }

    if (governed.has(checked.slotId)) {
      // ── TWO CONDITIONS OVER ONE SLOT IS A COMBINATOR, AND THE GRAMMAR HAS NONE ──
      //
      // ENVELOPE-035 makes `gates` an array and does not say that two members may govern the
      // same slot. Something would have to combine them, and "no operators, no negation, no
      // nesting, and no combinators" leaves nothing to combine them WITH — so a host that
      // and-ed them would be implementing a conjunction the specification does not define,
      // and one that or-ed them would implement a different one just as defensibly. Two
      // hosts would then grade identical content differently, which is the forward-
      // compatibility claim this protocol exists to make, broken quietly.
      //
      // Refused rather than chosen. Whether the grammar should admit a conjunction is a
      // question for a specification minor with a use case behind it; the project's
      // requirements record it. Nothing in this comment proposes an answer.
      throw new GatingError(
        'gate-slot-conditioned-twice',
        `Two gating conditions govern the slot "${checked.slotId}". No availability was ` +
          'decided. Combining two conditions requires a combinator, and the grammar has ' +
          'none — a host that combined them would be defining an operator the specification ' +
          'does not, and a second host would be free to define it differently.',
        { containerWidgetId, slotId: checked.slotId },
      );
    }

    governed.set(checked.slotId, checked);
  }

  return Object.freeze([...governed.values()]);
}

/**
 * Every declared slot's availability, as a `Map` with an entry for every slot.
 *
 * ── AN ENTRY FOR EVERY SLOT, GATED OR NOT ──
 *
 * A consumer never has to distinguish "no entry" from "available", because there is no such
 * thing as no entry. That is the same argument `applyPreferences` makes for assigning all
 * three preferences unconditionally: an absence is answered by whoever reads it, silently
 * and in either direction.
 *
 * ── A `Map`, NEVER A BARE OBJECT ──
 *
 * A slotId is authored data: it arrives in the content envelope, which is exactly "from
 * outside", and `__proto__` and `constructor` resolve to something on almost any object.
 * `channel.js` lines 66-74 give the rule and the reason, and `context.js` and `aggregate.js`
 * both keep it.
 *
 * @param {{
 *   containerWidgetId?: string,
 *   slotIds: readonly string[],
 *   gates: unknown,
 *   observed: ReadonlyMap<string, {attempted: boolean, responded: boolean, complete: boolean}>,
 * }} evaluation
 * @returns {Map<string, boolean>}
 */
export function evaluateGates({ containerWidgetId, slotIds, gates, observed }) {
  const conditions = checkGates({ containerWidgetId, slotIds, gates });

  /** @type {Map<string, boolean>} */
  const availability = new Map();

  for (const slotId of slotIds) availability.set(slotId, true);

  for (const { slotId, observedSlotId, aspect, equals } of conditions) {
    const aspects = observed instanceof Map ? observed.get(observedSlotId) : undefined;

    // CONTAINER-030. The host has no basis on which to derive this aspect — the slot carries
    // no child, or the child was never instantiated — so the aspect is ABSENT rather than
    // false, and a condition naming an absent aspect is unsatisfied WHATEVER it compares
    // against. Fail-closed is the direction chosen deliberately: a gate that stays shut
    // because the host does not know is a visible defect, and a gate that opens because the
    // host does not know is an invisible one.
    if (aspects === null || typeof aspects !== 'object') {
      availability.set(slotId, false);
      continue;
    }

    availability.set(slotId, aspects[aspect] === equals);
  }

  return availability;
}
