// What the deck reports, what it refuses to report, and the finding that refusal produces.
//
// ── THE DECK EMITS PROGRESS AND NEVER A SCORED RESULT ──
//
// `TELEMETRY-019` is the specification's own recommendation for a widget reporting
// advancement through content that has no score, and following it here is truthful rather
// than merely compliant: a deck HAS no score. The two alternatives were considered and
// both rejected for the same reason, which is that each writes a
// number that means nothing into a field every consumer reads as attainment. A terminal
// `result.scored {score: 1, complete: true}` is a perfect mark for turning cards over. A
// self-assessed recall rating is a SELF-REPORT rather than an assessment, and it lands in
// `cmi.core.score.raw` looking exactly like one.
//
// ── AND HERE IS WHAT THAT COSTS, WHICH IS THIS WIDGET'S MOST IMPORTANT FINDING ──
//
// The completion flag travels ONLY on a scored result (`TELEMETRY-013`). So a widget that
// follows `TELEMETRY-019` correctly can reach `progress: 1` and never signal completion, and
// a record-keeping adapter's status therefore stays incomplete permanently — measured, not
// supposed: `packages/telemetry-scorm12/src/index.js` drops every progress event with a
// one-per-session diagnostic because the target has no field for a progress fraction, and
// `projectScored` is the only writer of `cmi.core.lesson_status`.
//
// **That is a gap in the neutral vocabulary rather than a defect in this widget**, found
// before the contract freezes by the widget built to find things, and the case below asserts
// it as CORRECT behaviour with the reason attached to the assertion. Any fix is a change to
// the closed four-verb set or to the scored payload, and both are specification minors that
// deserve their own decision rather than being made in passing by a flashcard. The trigger is
// deferred until before v1 contract freeze, and no later than
// Phase 7.
//
// A future reader who deletes the completion-gap case because it "looks wrong" is the reader
// its message is written for. It is not describing a bug to be fixed here. It is holding a
// finding open.
//
// ── THE RESOLUTION, APPENDED BENEATH THE FINDING RATHER THAN REPLACING IT ──
//
// THE SPECIFICATION MINOR THE PARAGRAPHS ABOVE ASKED FOR WAS WRITTEN. `TELEMETRY-013` still
// puts the completion flag on the scored payload only, and every sentence above is still true
// of the four-verb vocabulary it was written against — but §3.5 of
// `spec/protocol/05-telemetry.md` added a fifth verb, `result.unscored`, whose whole message
// is that the result of record is final and has no score. `TELEMETRY-036` makes its payload
// empty, `TELEMETRY-037` obliges a widget in this deck's position to emit it rather than a
// fabricated `result.scored`, and `TELEMETRY-038` forbids emitting both in one attempt. §3.5's
// opening paragraph names THIS DECK'S ROUTE as the first of the three the verb was made from.
//
// The specification carries the text; the deck wires it into `reportProgress`, which now calls
// `reportUnscoredResult` when progress reaches one. So the completion-gap case below no longer
// asserts an absence — it asserts that the deck says it is finished with the verb that carries
// no number, and that `result.scored` is still nowhere in the stream. The prohibition the old
// message shouted is intact and is now the load-bearing half of the case rather than the
// consolation for it.
//
// ── THE ABSENCES ARE ASSERTED OVER THE WHOLE STREAM, NOT PER EVENT ──
//
// "This event is not a scored result" is true of every event a widget emits right up until
// the one that is. The absence that matters is a property of a complete pass through the
// deck, so the pass is run and the whole emitted verb set is asserted.

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import {
  all,
  mount,
  mountWithMotion,
  one,
  oneCardDeck,
  recordingHost,
  settle,
  threeCardDeck,
} from './fixture.js';

let host = null;
const mounted = [];

/** @param {HTMLElement} element */
function track(element) {
  mounted.push(element);
  return element;
}

beforeEach(() => {
  host = recordingHost();
});

afterEach(() => {
  host?.detach();
  host = null;
  while (mounted.length > 0) mounted.pop().remove();
});

/** The five verbs, named once. The one this deck must never emit is the third. */
const START_VERB = 'attempt.started';
const PROGRESS_VERB = 'progress.changed';
const SCORED_VERB = 'result.scored';
const RESPONDED_VERB = 'item.responded';
/**
 * The fifth verb, added by the specification minor this deck's own finding is part of the
 * argument for (`spec/protocol/05-telemetry.md` §3.5, `TELEMETRY-036`..`TELEMETRY-038`).
 * This deck emits it when progress reaches one, and NOT `result.scored` — the distinction
 * every case below turns on.
 */
const UNSCORED_VERB = 'result.unscored';

/** The reduced-motion path is used wherever a flip happens: it makes the flip synchronous. */
const NO_MOTION = true;

/** The identity the fixture's host pushes onto every element it mounts. */
const PUSHED_IDENTIFIERS = Object.freeze(['instance-1', 'deck-1']);

/**
 * Every key anywhere inside a value, at any depth.
 *
 * A WALK RATHER THAN A LIST OF KNOWN KEYS, and the difference is the whole assertion. Checking
 * that one named key is absent proves nothing about a nested object that carries the same
 * fact, and the shape a widget author reaches for when they want to say where they are is
 * exactly the one nobody thought to name. The question being asked is "does anything in here
 * identify a parent", which is a question about the whole object.
 *
 * @param {unknown} value
 * @param {string[]} [keys]
 * @returns {string[]}
 */
function everyKey(value, keys = []) {
  if (value === null || typeof value !== 'object') return keys;
  for (const [key, inner] of Object.entries(value)) {
    keys.push(key);
    everyKey(inner, keys);
  }
  return keys;
}

/**
 * Every string anywhere inside a value, at any depth.
 *
 * @param {unknown} value
 * @param {string[]} [found]
 * @returns {string[]}
 */
function everyString(value, found = []) {
  if (typeof value === 'string') {
    found.push(value);
    return found;
  }
  if (value === null || typeof value !== 'object') return found;
  for (const inner of Object.values(value)) everyString(inner, found);
  return found;
}

/**
 * A key naming where a widget sits rather than what a learner did.
 *
 * Spelled out as alternatives rather than as a short list, because the failure being caught is
 * a well-meaning addition and a well-meaning addition picks its own word.
 */
const CONTEXT_KEY =
  /parent|container|ancestor|ancestry|sibling|page|position|placement|context|instance|widget|origin|host|route|path|selector|slot/i;

/** A key that would carry a completion state. `TELEMETRY-013` puts it on the scored payload. */
const COMPLETION_KEY = /^(complete|completed|completion|finished|done|status)$/i;

/** Words a completion surface would be built out of, in this widget's own language. */
const CELEBRATION = /complete|congratulat|finished|well done|you did it|end of deck|start over/i;

/** Every verb the host has been handed, in order. */
const verbs = () => host.events.map((event) => event.verb);

/** Every progress event the host has been handed, in order. */
const progressEvents = () => host.events.filter((event) => event.verb === PROGRESS_VERB);

/**
 * Walk from the current card towards the last, one activation at a time.
 *
 * @param {HTMLElement} element
 * @param {number} steps
 * @returns {Promise<void>}
 */
async function walkToEnd(element, steps) {
  for (let step = 0; step < steps; step += 1) {
    one(element, '.next').click();
    await settle(element);
  }
}

/**
 * The shape of the rendered tree: every element inside the deck, by class.
 *
 * @param {HTMLElement} element
 * @returns {string[]}
 */
const shapeOf = (element) =>
  all(element, '.deck *')
    .map((node) => node.className)
    .sort();

describe('deck-progress-only', () => {
  it('emits a progress event when the learner moves to another card', async () => {
    const element = track(await mount(threeCardDeck()));

    one(element, '.next').click();
    await settle(element);

    expect(verbs()).toEqual([START_VERB, PROGRESS_VERB]);
    expect(progressEvents()).toHaveLength(1);
    expect(progressEvents()[0].payload).toEqual({ progress: 2 / 3 });
  });

  it('emits no scored verb anywhere across a full pass through every card', async () => {
    // THE ABSENCE IS ASSERTED OVER THE WHOLE STREAM. A per-event check is true of every event
    // right up until the one that is a scored result, and the event a widget would add is the
    // terminal one — so the only observation that can catch it is a complete pass.
    const element = track(await mountWithMotion(threeCardDeck(), NO_MOTION));

    one(element, '.flip').click();
    await settle(element);
    await walkToEnd(element, 2);
    one(element, '.flip').click();
    await settle(element);

    const emitted = new Set(verbs());
    expect(emitted.has(SCORED_VERB)).toBe(false);
    expect(emitted.has(RESPONDED_VERB)).toBe(false);
    // `result.unscored` IS PRESENT AND `result.scored` IS NOT, WHICH IS THE WHOLE OF THE
    // DISTINCTION THIS CASE EXISTS FOR. A full pass reaches the last card, so the deck states
    // that it is finished — and it states it with the verb that carries no number rather than
    // with the one that would write a perfect mark into a gradebook for turning cards over.
    expect(emitted.has(UNSCORED_VERB)).toBe(true);
    expect([...emitted].sort()).toEqual([START_VERB, PROGRESS_VERB, UNSCORED_VERB].sort());
    expect(host.events.length).toBeGreaterThan(1);
  });

  it('reports a progress value of one at the last card', async () => {
    const element = track(await mount(threeCardDeck()));

    await walkToEnd(element, 2);

    expect(one(element, '.position').textContent.trim()).toBe('3 of 3');
    expect(progressEvents()).toHaveLength(2);
    expect(progressEvents().at(-1).payload).toEqual({ progress: 1 });
  });

  it('emits no progress event for a flip, because advancement is a change of card', async () => {
    // Turning a card over is not advancement through the deck. A widget that reported it as
    // progress would report a learner who flipped one card four times as having advanced four
    // times, and the fraction would stop meaning the thing its name says.
    const element = track(await mountWithMotion(threeCardDeck(), NO_MOTION));

    one(element, '.flip').click();
    await settle(element);
    one(element, '.flip').click();
    await settle(element);

    expect(verbs()).toEqual([START_VERB]);
    expect(progressEvents()).toHaveLength(0);
  });
});

describe('telemetry-payload-context-free', () => {
  it('carries the advancement figure and nothing that identifies a parent', async () => {
    // `TELEMETRY-020`. The scan is programmatic and recursive rather than a check of one known
    // key: the question is whether ANYTHING in the event says where the widget is, and a
    // widget author who wanted to say it would not use the key this test happened to name.
    const element = track(await mountWithMotion(threeCardDeck(), NO_MOTION));

    one(element, '.flip').click();
    await settle(element);
    await walkToEnd(element, 2);

    expect(host.events.length).toBeGreaterThan(2);

    for (const event of host.events) {
      const offending = everyKey(event).filter((key) => CONTEXT_KEY.test(key));
      expect(offending).toEqual([]);

      const strings = everyString(event.payload);
      for (const identifier of PUSHED_IDENTIFIERS) {
        expect(strings.some((value) => value.includes(identifier))).toBe(false);
      }
    }

    // The host derives the context from the ORIGIN of the event (`TELEMETRY-021`), with
    // certainty, because it instantiated the widget. The identifiers it pushed are on the
    // element and are deliberately in nothing the element hands back.
    expect(element.contentInstanceId).toBe('instance-1');
    expect(element.widgetId).toBe('deck-1');
  });

  it('emits events with only the top-level properties the vocabulary defines', async () => {
    const element = track(await mount(threeCardDeck()));

    one(element, '.next').click();
    await settle(element);

    for (const event of host.events) {
      expect(Object.keys(event).sort()).toEqual(['payload', 'verb']);
      expect(typeof event.payload).toBe('object');
      expect(event.payload).not.toBeNull();
    }
    expect(host.events[0].payload).toEqual({});
    expect(Object.keys(host.events[1].payload)).toEqual(['progress']);
  });
});

describe('completion-gap', () => {
  it('reaches full progress and says so with the verb that carries no score', async () => {
    // ── READ THIS BEFORE CHANGING THIS CASE ──
    //
    // THIS CASE USED TO ASSERT AN ABSENCE AND IT NOW ASSERTS A PRESENCE, AND THE SWAP IS THE
    // POINT RATHER THAN A RELAXATION. The old message said, in capitals, "Change it when the
    // specification changes, and not before". The specification changed:
    // `spec/protocol/05-telemetry.md` §3.5 defines `result.unscored`, and §3.5's own opening
    // paragraph names this deck's route as the first of the three that produced it. So the
    // deck now says it is finished — with the verb that carries no number.
    //
    // THE PROHIBITION SURVIVES INTACT AND IS NOW THE LOAD-BEARING HALF. `result.scored` is
    // still forbidden here for exactly the reason the old message gave: it would write a
    // perfect mark into a gradebook for turning cards over. `TELEMETRY-037` is what turns that
    // from this widget's preference into an obligation, and `TELEMETRY-038` is what stops a
    // widget hedging by emitting both.
    const element = track(await mount(threeCardDeck()));

    await walkToEnd(element, 2);

    const finalProgress = progressEvents().at(-1).payload.progress;
    expect(finalProgress).toBe(1);

    // THE COMPLETION IS IN THE VERB AND IN NOTHING ELSE. `TELEMETRY-036` makes the payload of
    // `result.unscored` empty, and this is the assertion that keeps it that way: a
    // `complete: true` added here would be a second spelling of what `progress.changed`
    // already said under `TELEMETRY-019`, and it is refused by the event schema. The key walk
    // is kept from the old case unchanged, because the fact it was checking — that no
    // completion FIELD travels anywhere in this stream — is still true and is still the thing
    // a well-meaning addition would break.
    const completionKeys = host.events.flatMap((event) =>
      everyKey(event).filter((key) => COMPLETION_KEY.test(key)),
    );

    expect(
      completionKeys,
      'A completion key has appeared in this deck’s stream. The deck signals completion with ' +
        'the `result.unscored` VERB, whose payload TELEMETRY-036 makes empty — a `complete` ' +
        'field would say what progress.changed already says under TELEMETRY-019, and two ' +
        'spellings of one fact hand every reader a choice for no gain.',
    ).toEqual([]);

    expect(
      verbs().includes(UNSCORED_VERB),
      'the deck reached full progress and did not state that its result of record is final. ' +
        'TELEMETRY-037 obliges a widget whose result is final and whose score is not ' +
        'derivable to emit result.unscored; a deck that stays silent leaves a record-keeping ' +
        'adapter’s status at incomplete permanently, which is the finding this file’s header ' +
        'holds open and this line is the resolution of.',
    ).toBe(true);

    expect(
      verbs().includes(SCORED_VERB),
      'DO NOT make anything pass by emitting a terminal scored result: that writes a perfect ' +
        'mark into a gradebook for turning cards over. TELEMETRY-037 requires result.unscored ' +
        'INSTEAD of result.scored, not as well as it, and TELEMETRY-038 forbids both in one ' +
        'attempt.',
    ).toBe(false);

    // The payload is empty, asserted directly rather than inferred from the key walk above,
    // which would also pass for a payload carrying a key the regular expression does not name.
    const unscored = host.events.filter((event) => event.verb === UNSCORED_VERB);
    expect(unscored).toHaveLength(1);
    expect(Object.keys(unscored[0].payload)).toEqual([]);
  });

  it('renders no completion surface at the last card', async () => {
    // The interface stays as honest as the vocabulary (N-6). A widget that drew a completion
    // screen anyway would be asserting in pixels a fact its telemetry cannot carry, and the
    // learner would see "finished" while the record said otherwise.
    const element = track(await mount(threeCardDeck()));

    const atFirstCard = shapeOf(element);
    await walkToEnd(element, 2);

    expect(shapeOf(element)).toEqual(atFirstCard);
    expect(element.renderRoot.textContent).not.toMatch(CELEBRATION);
    expect(one(element, '.next').getAttribute('aria-disabled')).toBe('true');
    expect(one(element, '.flip')).not.toBeNull();
    expect(one(element, '.position').textContent.trim()).toBe('3 of 3');
  });

  it('renders no completion surface on a one-card deck, which is at full progress on sight', async () => {
    // A one-card deck is at the last card before the learner does anything, so it is the
    // cheapest possible route to a completion screen and the one an implementation would
    // reach by accident.
    const element = track(await mountWithMotion(oneCardDeck(), NO_MOTION));

    one(element, '.flip').click();
    await settle(element);

    expect(element.renderRoot.textContent).not.toMatch(CELEBRATION);
    expect(verbs()).toEqual([START_VERB]);
    expect(one(element, '.next').getAttribute('aria-disabled')).toBe('true');
    expect(one(element, '.previous').getAttribute('aria-disabled')).toBe('true');
  });
});

describe('telemetry-delivery-independent', () => {
  // THE MIRROR OF `announcement-delivery-independent`, ONE SERVICE OVER. The announce guard
  // was written because `goToCard` announces before it reports progress and persists. The two
  // `recordEvent` calls sit on the SAME path — one of them a line EARLIER than the
  // announcement — and were unguarded, so a host whose telemetry adapter threw took the
  // announcement, the progress event and the learner's saved position with it, out of a
  // button's click handler. The learner saw the card advance, heard nothing, and came back
  // the next day to card one.

  it('still announces and still persists when the host recordEvent service throws', async () => {
    host.detach();
    host = recordingHost({ recordEventThrows: true });
    const element = track(await mountWithMotion(threeCardDeck(), NO_MOTION));

    one(element, '.next').click();
    await settle(element);

    // Every step AFTER the throwing call happened. `writes` is the one that matters: it is
    // the learner's position, and it is the only fact in this list that is not also on screen.
    expect(one(element, '.position').textContent.trim()).toBe('2 of 3');
    expect(host.announcements).toHaveLength(1);
    expect(host.writes).toEqual([{ stateVersion: 1, payload: { i: 1 } }]);
    expect(verbs()).toEqual([START_VERB, PROGRESS_VERB]);
  });

  it('emits the attempt start once only, even though the host threw and took nothing', async () => {
    // THE DECISION THIS CASE HOLDS OPEN. `attemptUnderway` is set BEFORE the call, so a throw
    // consumes the marker and the start is never re-emitted. The alternative — set it only on
    // success — retries against a host that has already enqueued the event and then failed
    // (which is the shape the fixture models), inflating every attempt count built on the
    // stream. That is verbatim the hazard `startAttempt`'s docstring names as its own reason
    // for existing, so the flag records a fact about the LEARNER and not about delivery.
    host.detach();
    host = recordingHost({ recordEventThrows: true });
    const element = track(await mountWithMotion(threeCardDeck(), NO_MOTION));

    one(element, '.flip').click();
    await settle(element);
    await walkToEnd(element, 2);

    expect(verbs().filter((verb) => verb === START_VERB)).toEqual([START_VERB]);
    expect(progressEvents()).toHaveLength(2);
    expect(host.writes).toEqual([
      { stateVersion: 1, payload: { i: 1 } },
      { stateVersion: 1, payload: { i: 2 } },
    ]);
  });
});
