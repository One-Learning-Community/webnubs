// What the rating reports, what it refuses to report, and the finding that refusal produces.
//
// ── THIS WIDGET EMITS A RESPONSE AND PROGRESS AND NEVER A SCORED RESULT ──
//
// A rating has no correct answer, so a `result.scored` would be a number the widget does not
// have — invented at the only point in the system where nothing downstream could tell it apart
// from one a learner earned. `TELEMETRY-019` is the specification's own recommendation for a
// widget reporting advancement through content that has no score, and following it here is
// truthful rather than merely compliant.
//
// ── AND HERE IS WHAT THAT COSTS, WHICH IS A FINDING RATHER THAN A DEFECT ──
//
// The completion flag travels ONLY on a scored result. `TELEMETRY-013` obliges that payload to
// carry a `score` between 0 and 1 AND a `complete` boolean, and `TELEMETRY-018` gives
// `progress.changed` a `progress` number and nothing else — so there is no shape in the
// vocabulary that says "finished" without also asserting a score. A widget with no score that
// wanted to report completion has exactly one option, `{score: 0, complete: true}`, and
// `../adapter-projection.test.js` drives that option through the real adapter and records
// `cmi.core.lesson_status = "failed"`: a survey respondent in a gradebook as having failed.
//
// **That is a gap in the neutral vocabulary rather than a defect in this widget**, and it is
// the third independent route to it — Flashcard from the progress side, this widget from the
// no-correctness side, Short Answer from the unknown-score side. Three widgets demanding a
// concept the vocabulary lacks is the evidence, and it is what the specification
// minor is argued from. `WIDG-04`'s requirement text is deliberately NOT rewritten to describe
// what was built.
//
// A future reader who deletes the absent-scored-verb case because it "looks wrong" is the
// reader this paragraph is written for. It is not describing a bug to be fixed here. It is
// holding a finding open.
//
// ── THE ABSENCE IS ASSERTED OVER THE WHOLE STREAM AND OVER MORE THAN THE HAPPY PATH ──
//
// "This event is not a scored result" is true of every event a widget emits right up until the
// one that is. So the absence is a property of a COMPLETE pass — a first answer, a changed
// answer, an unmount and a remount with the stored record read back — and the whole emitted
// verb set is asserted rather than filtered. An absence assertion that only covers the happy
// path is the one that later breaks quietly.

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { all, mount, recordingHost, scaleConfig, settle } from './fixture.js';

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
  vi.restoreAllMocks();
});

/** The five verbs, named once. The one this widget must never emit is the third. */
const START_VERB = 'attempt.started';
const RESPONDED_VERB = 'item.responded';
const SCORED_VERB = 'result.scored';
const PROGRESS_VERB = 'progress.changed';
/**
 * The fifth verb, added by the specification minor this widget's own finding is part of the
 * argument for (`spec/protocol/05-telemetry.md` §3.5, `TELEMETRY-036`..`TELEMETRY-038`). It is
 * how a survey says it is finished without asserting a mark nobody earned.
 */
const UNSCORED_VERB = 'result.unscored';

/**
 * Every key anywhere inside a value, at any depth.
 *
 * A WALK RATHER THAN A LIST OF KNOWN KEYS, and the difference is the whole assertion. Checking
 * that one named key is absent proves nothing about a nested object carrying the same fact,
 * and a nested payload is exactly the shape a widget author reaches for when the flat one has
 * no field for what they want to say.
 *
 * @param {unknown} value
 * @returns {string[]}
 */
function everyKey(value) {
  if (value === null || typeof value !== 'object') return [];
  if (Array.isArray(value)) return value.flatMap(everyKey);
  return Object.entries(value).flatMap(([key, nested]) => [key, ...everyKey(nested)]);
}

/**
 * @param {HTMLElement} element
 * @param {number} index
 * @returns {Promise<void>}
 */
async function choose(element, index) {
  all(element, 'input[type="radio"]')[index].click();
  await settle(element);
}

describe('rating-progress-only', () => {
  it('rating-progress-only records exactly attempt.started, item.responded and progress.changed, in that order', async () => {
    const element = track(await mount(scaleConfig()));

    await choose(element, 3);

    // THE WHOLE LIST IN ORDER, not a filter or a membership test. A membership test passes for
    // a stream that also carried a fourth verb, and the ORDER carries a claim of its own: the
    // attempt must be open before a response is reported into it, and the progress that
    // follows is progress WITHIN that attempt.
    expect(host.events.map((event) => event.verb)).toEqual([
      START_VERB,
      RESPONDED_VERB,
      PROGRESS_VERB,
      // AND THEN THE COMPLETION, WHICH THE FOUR-VERB VOCABULARY COULD NOT CARRY. The order is
      // a claim: the advancement reaches one and only then is the result of record declared
      // final, so a consumer replaying this stream never sees a finished attempt whose
      // advancement had not yet been stated.
      UNSCORED_VERB,
    ]);
  });

  it('rating-progress-only reports progress as a number in range and carries nothing else', async () => {
    // TELEMETRY-018: a `progress` number between 0 and 1 inclusive. The payload is asserted as
    // its whole key set, because the finding this widget records is precisely that there is no
    // second field here to say "and it is finished" — a `complete` key appearing would be a
    // widget quietly extending the vocabulary in a payload.
    const element = track(await mount(scaleConfig()));

    await choose(element, 3);

    const progress = host.events.find((event) => event.verb === PROGRESS_VERB);
    expect(Object.keys(progress.payload)).toEqual(['progress']);
    expect(typeof progress.payload.progress).toBe('number');
    expect(progress.payload.progress).toBeGreaterThanOrEqual(0);
    expect(progress.payload.progress).toBeLessThanOrEqual(1);
    expect(progress.payload.progress).toBe(1);
  });

  it('rating-progress-only opens the attempt once however many times the learner changes their mind', async () => {
    const element = track(await mount(scaleConfig()));

    await choose(element, 0);
    await choose(element, 2);
    await choose(element, 4);

    const verbs = host.events.map((event) => event.verb);
    expect(verbs.filter((verb) => verb === START_VERB)).toHaveLength(1);
    expect(verbs.filter((verb) => verb === RESPONDED_VERB)).toHaveLength(3);
    expect(verbs.filter((verb) => verb === PROGRESS_VERB)).toHaveLength(3);
    expect(verbs[0]).toBe(START_VERB);
  });

  it('rating-progress-only keeps the learner interacting when the host recordEvent service throws', async () => {
    // DELIVERY INDEPENDENCE. `CHANNEL-015` makes a genuine service failure a resolved verdict,
    // so a host that THROWS is defective — and telemetry is a report ABOUT the interaction and
    // never a step IN it. A dropped event degrades the record; it must not cost the learner
    // their answer.
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    host.detach();
    host = recordingHost({ recordEventThrows: true });

    const element = track(await mount(scaleConfig()));
    await choose(element, 3);

    const checked = all(element, 'input[type="radio"]').find((input) => input.checked);
    expect(checked.value).toBe('agree');
    expect(host.stored).toEqual({ stateVersion: 1, payload: { p: 'agree' } });
  });

  it('rating-progress-only does not retry an event a defective host already took', async () => {
    // The fixture's host records BEFORE it throws, which is the harder of the two shapes on
    // purpose: a host that enqueued and then failed has already taken the event, so a widget
    // that retried would emit it twice. Under-emitting once is a gap somebody can see;
    // over-emitting is wrong data nobody can.
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    host.detach();
    host = recordingHost({ recordEventThrows: true });

    const element = track(await mount(scaleConfig()));
    await choose(element, 3);
    await choose(element, 1);

    const verbs = host.events.map((event) => event.verb);
    expect(verbs.filter((verb) => verb === START_VERB)).toHaveLength(1);
  });
});

describe('rating-no-scored-result', () => {
  it('rating-no-scored-result never records a scored result, whichever point the learner picks', async () => {
    // Every point, not one. A widget that scored only its extremes — a plausible thing for
    // somebody to add, reading a five-point scale as agreement to be graded — would pass an
    // assertion driven against the middle.
    const config = scaleConfig();
    for (let index = 0; index < config.points.length; index += 1) {
      const element = track(await mount(config));
      await choose(element, index);
    }

    expect(host.events.some((event) => event.verb === SCORED_VERB)).toBe(false);
  });

  it('rating-no-scored-result never records one across a changed answer and a remount', async () => {
    // THE FULL PASS. An absence assertion that only covers the first interaction is the one
    // that breaks quietly later, and the two places a completion signal would most naturally
    // be added are "the learner settled on an answer" and "the widget came back and found
    // one already stored".
    const config = scaleConfig();

    const first = track(await mount(config));
    await choose(first, 0);
    await choose(first, 4);
    first.remove();
    mounted.pop();

    const second = track(await mount(config));
    await settle(second);
    await choose(second, 2);

    expect(host.events.some((event) => event.verb === SCORED_VERB)).toBe(false);
    expect(new Set(host.events.map((event) => event.verb))).toEqual(
      new Set([START_VERB, RESPONDED_VERB, PROGRESS_VERB, UNSCORED_VERB]),
    );
    // THE COMPLETION IS SIGNALLED, AND IT IS SIGNALLED WITHOUT A NUMBER. This is the pair the
    // whole finding was about: `WIDG-04` asks this widget to report a completion AND never to
    // write a correctness value into a gradebook, and under the four-verb vocabulary doing
    // the first was doing the second. `TELEMETRY-037` is what makes the fifth verb the
    // required move rather than one of two bad ones.
    expect(host.events.some((event) => event.verb === UNSCORED_VERB)).toBe(true);
    for (const event of host.events.filter((entry) => entry.verb === UNSCORED_VERB)) {
      // `TELEMETRY-036`: empty, and the emptiness is the representation.
      expect(Object.keys(event.payload)).toEqual([]);
    }
  });

  it('rating-no-scored-result carries no judgement, score, correctness or completion key anywhere in any payload', async () => {
    // THE VERB IS NOT THE ONLY WAY TO SAY IT. A widget could keep the verb set clean and still
    // put a correctness value into an `item.responded` payload, where the adapter would read
    // it as a judgement. The walk is over every key at every depth, against a closed list of
    // the words that would carry the meaning.
    const element = track(await mount(scaleConfig()));

    await choose(element, 3);
    await choose(element, 0);

    const keys = new Set(host.events.flatMap((event) => everyKey(event.payload)));
    for (const forbidden of [
      'judgement',
      'judgment',
      'score',
      'scaled',
      'complete',
      'completed',
      'correct',
      'success',
      'passed',
      'result',
      'weight',
    ]) {
      expect([...keys], forbidden).not.toContain(forbidden);
    }
  });

  it('rating-no-scored-result emits the ungraded response shape TELEMETRY-011 describes', async () => {
    // The positive half, kept beside the absence so the absence is not the only thing asserted.
    // An event carrying nothing at all would satisfy every prohibition above.
    const element = track(await mount(scaleConfig()));

    await choose(element, 3);

    const responded = host.events.find((event) => event.verb === RESPONDED_VERB);
    expect(Object.keys(responded.payload).sort()).toEqual(['itemId', 'itemKind', 'response']);
    expect(responded.payload.itemKind).toBe('rating');
    expect(responded.payload.response).toBe('agree');
    // The IDENTIFIER, never the label. A report keyed on prose an author will rewrite
    // silently re-attributes last term's answers.
    expect(responded.payload.response).not.toBe('Agree');
  });

  it('rating-no-scored-result is asserted against a stream that can carry the verb, so the absence is not vacuous', async () => {
    // ANTI-VACUITY. Every case above asserts a verb is missing from `host.events`, and all of
    // them pass equally well against a recorder that dropped everything. This drives the
    // forbidden verb through the same recorder and requires it to show up.
    const element = track(await mount(scaleConfig()));
    await choose(element, 3);

    element.services.recordEvent({ verb: SCORED_VERB, payload: { score: 0, complete: true } });

    expect(host.events.some((event) => event.verb === SCORED_VERB)).toBe(true);
  });
});
