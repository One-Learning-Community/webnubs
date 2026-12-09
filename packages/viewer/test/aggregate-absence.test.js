// "No score yet" must not arrive at a reporting layer as "scored zero", and the proof is
// taken from the bytes rather than from the shape upstream of them.
//
// ── WHAT THIS FILE ASSERTS THAT `aggregate.test.js` CANNOT ──
//
// Every behavioural case in this package's other aggregate file asserts on the OBJECT the
// ledger returns. That object is where a `null` would be caught anyway: `toBe(ABSENT)` fails
// the moment absence stops being the frozen constant, and `Object.keys` fails the moment it
// grows a key. The boundary is where it would NOT be caught, and the failure is a known
// one — the aggregate is correctly discriminated in the
// viewer, is serialised for an adapter or a report, and arrives as `0`.
//
// So the assertions below run over a STRING, and they look for a numeric key by name in that
// string rather than by property access on a parsed object. A key that survived serialisation
// under any value at all — `0`, `null`, `""` — is a key a downstream `?? 0` or `|| 0` will
// find, and the discriminant a careful reader was supposed to check is exactly the thing a
// careless one skips.
//
// ── THE BOUNDARY IS MODELLED, AND SAYING SO IS PART OF THE ASSERTION ──
//
// `host-state-bytes.test.js` captures the actual string handed to `allocator.admit`, because
// that boundary EXISTS: a real caller really serialises learner state and really hands it
// over. The aggregate has no such consumer yet. The viewer pushes it to a container as a
// property (D-16) and nothing in this repository serialises it, so there is no live call site
// to intercept and a test claiming to capture one would be describing itself.
//
// What is real here is the VALUE: every string below is `JSON.stringify` over an object the
// ledger actually returned, never over a shape written out by hand. `JSON.stringify` is what
// an adapter or a report does, and doing it here pins the encoding BEFORE the consumer exists
// — which is the only moment at which pinning it is free. When a real reporting boundary
// arrives, this file's `serialise` should be replaced by an interception at that call site
// and the assertions below should survive the change untouched.
//
// ── AND THE ANTI-VACUITY CASE IS NOT DECORATION ──
//
// A scanner that reports nothing against the real source and also reports nothing against a
// manufactured violation is a scanner that is switched off. `no-context-in-payload.test.js`
// and `no-hardcoded-origin.test.js` both carry the same discipline and for the same reason.
// The manufactured shape here is the specific one the encoding exists to forbid: the absent
// discriminant with a `value: null` beside it, which is `0` with one coercion still to go.

import { describe, expect, it } from 'vitest';

import { ABSENT, createAggregateLedger } from '../src/aggregate.js';

/**
 * The names a reporting layer would reach for, and the ones a `?? 0` would find.
 *
 * `value` is the scored arm's own member, so it is on this list too — the assertion is not
 * "no key called value exists anywhere", it is "the ABSENT arm carries none of these", and a
 * list that omitted the one key the scored arm actually uses would be a list that could not
 * catch the regression it exists for.
 */
const NUMERIC_KEYS = Object.freeze(['score', 'scaled', 'percent', 'value', 'raw', 'points', 'percentage']);

/**
 * Which numeric keys are present IN THE STRING.
 *
 * By name in the serialised text rather than by property access on a parsed object, because
 * `JSON.parse(...).value` cannot distinguish `{"value":null}` from a key that is not there —
 * both read `undefined` — and the whole subject of this file is the difference between those
 * two.
 *
 * @param {string} serialised
 * @returns {string[]}
 */
const numericKeysIn = (serialised) => NUMERIC_KEYS.filter((key) => new RegExp(`"${key}"\\s*:`).test(serialised));

/**
 * What a report or an adapter hands onwards for one container.
 *
 * @param {string} containerWidgetId
 * @param {object} aggregate The value the ledger returned. Never one written out by hand.
 * @returns {string}
 */
const serialise = (containerWidgetId, aggregate) => JSON.stringify({ containerWidgetId, aggregate });

const CONTAINER = 'quiz';

/** A declared container, with the two policies named explicitly at every call. */
function declared({ unattemptedChildPolicy = 'exclude-from-denominator', childWidgetIds = ['a', 'b'] } = {}) {
  const ledger = createAggregateLedger();
  ledger.declare({
    containerWidgetId: CONTAINER,
    childWidgetIds,
    aggregationPolicy: 'mean',
    unattemptedChildPolicy,
  });
  return ledger;
}

const put = (ledger, childWidgetId, score) =>
  ledger.record({
    containerWidgetId: CONTAINER,
    childWidgetId,
    event: { verb: 'result.scored', payload: { score, complete: true } },
  });

describe('aggregate-absence-at-the-serialised-boundary', () => {
  it('aggregate-absence-at-the-serialised-boundary carries no numeric key in the bytes, under any value', () => {
    const serialised = serialise(CONTAINER, declared().aggregate(CONTAINER));

    expect(numericKeysIn(serialised)).toEqual([]);

    // The whole string, character for character. A weaker assertion would pass against an
    // absent arm that had grown a key this file's list does not name.
    expect(serialised).toBe('{"containerWidgetId":"quiz","aggregate":{"state":"absent"}}');
  });

  it('aggregate-absence-at-the-serialised-boundary round-trips with its numeric-key set still empty', () => {
    const parsed = JSON.parse(serialise(CONTAINER, declared().aggregate(CONTAINER))).aggregate;

    expect(Object.keys(parsed)).toEqual(['state']);
    expect(parsed.state).toBe('absent');
    expect(numericKeysIn(JSON.stringify(parsed))).toEqual([]);
  });

  it('aggregate-absence-at-the-serialised-boundary gives a reader that ignores the discriminant undefined, never 0', () => {
    // STATED EXPLICITLY RATHER THAN IMPLIED BY THE KEY LIST ABOVE. D-06's claim is about what
    // a CARELESS reader gets, and the careless reader is the one this encoding is for.
    const parsed = JSON.parse(serialise(CONTAINER, declared().aggregate(CONTAINER))).aggregate;

    for (const key of NUMERIC_KEYS) {
      expect(Object.hasOwn(parsed, key)).toBe(false);
      expect(parsed[key]).toBeUndefined();
    }

    // The two operators that turn a present `null` into a grade of zero find nothing to
    // default, because there is nothing there to be null.
    expect(parsed.value ?? 'nothing to default').toBe('nothing to default');
    expect(parsed.score || 'nothing to default').toBe('nothing to default');
  });

  it('aggregate-absence-at-the-serialised-boundary is refused by the same check when the wrong shape is manufactured', () => {
    // THE ANTI-VACUITY CASE. Every assertion above reports nothing; this one proves that
    // reporting nothing is a finding rather than the check being switched off.
    const wrong = JSON.stringify({ containerWidgetId: CONTAINER, aggregate: { state: 'absent', value: null } });

    expect(numericKeysIn(wrong)).toEqual(['value']);
    expect(() => expect(numericKeysIn(wrong)).toEqual([])).toThrow();

    // And the two shapes a careless encoder produces instead are caught by the same check.
    expect(numericKeysIn(JSON.stringify({ state: 'absent', score: 0 }))).toEqual(['score']);
    expect(numericKeysIn(JSON.stringify({ state: 'absent', percent: null }))).toEqual(['percent']);
  });

  it('aggregate-absence-at-the-serialised-boundary is one absent arm, reached by every route, asserted by identity', () => {
    // THREE ABSENT ARMS IS THREE PLACES ONE OF THEM CAN GAIN A KEY. `toBe`, never `toEqual`:
    // deep equality passes against a fresh object literal per call site, which is precisely
    // the arrangement that lets one of them drift.
    const everyRoute = [
      // A container identity that is not a string at all.
      declared().aggregate(undefined),
      declared().aggregate(7),
      // A container this ledger never heard of.
      declared().aggregate('somebody-elses-container'),
      // Declared, and no child has scored (CONTAINER-014).
      declared().aggregate(CONTAINER),
      // Declared under `count-as-zero`, and still no child has scored — the route that would
      // otherwise produce a real 0, which is what CONTAINER-015 forbids absence being.
      declared({ unattemptedChildPolicy: 'count-as-zero' }).aggregate(CONTAINER),
      // Every child unattempted under `exclude-from-denominator`: nothing in the denominator,
      // and the answer is absence rather than a division by zero.
      declared({ unattemptedChildPolicy: 'exclude-from-denominator' }).aggregate(CONTAINER),
      // A container declared with an empty slot list.
      declared({ childWidgetIds: [] }).aggregate(CONTAINER),
      declared({ childWidgetIds: [], unattemptedChildPolicy: 'count-as-zero' }).aggregate(CONTAINER),
    ];

    for (const arm of everyRoute) {
      expect(arm).toBe(ABSENT);
      expect(numericKeysIn(serialise(CONTAINER, arm))).toEqual([]);
    }

    // One identity across every route, stated as a set so a new route cannot join quietly.
    expect(new Set(everyRoute).size).toBe(1);

    // AND IT CANNOT BE MUTATED INTO A SCORE. The constant is frozen, so a reporting layer
    // that tried to default it in place changes nothing.
    expect(Object.isFrozen(ABSENT)).toBe(true);
  });

  it('aggregate-absence-at-the-serialised-boundary is distinguishable from a scored zero in the bytes', () => {
    // The other half of CONTAINER-015, and the reason the absent arm's emptiness is worth
    // anything: a learner who attempted everything and got everything wrong must not
    // serialise the same way as a learner who attempted nothing.
    const ledger = declared();
    put(ledger, 'a', 0);

    const scoredZero = serialise(CONTAINER, ledger.aggregate(CONTAINER));
    const absent = serialise(CONTAINER, declared().aggregate(CONTAINER));

    expect(scoredZero).not.toBe(absent);
    expect(scoredZero).toBe('{"containerWidgetId":"quiz","aggregate":{"state":"scored","value":0}}');
  });

  it('aggregate-absence-at-the-serialised-boundary sees exactly one numeric member on the scored arm, unrounded', () => {
    const ledger = declared({ childWidgetIds: ['a', 'b', 'c'] });
    put(ledger, 'a', 1);
    put(ledger, 'b', 0);
    put(ledger, 'c', 0);

    const serialised = serialise(CONTAINER, ledger.aggregate(CONTAINER));

    // ONE numeric key, not two. A pre-rounded percent travelling beside the value would be
    // two representations of one fact, and the failure that arrangement invites is a reader
    // taking whichever one the sender forgot to keep in step.
    expect(numericKeysIn(serialised)).toEqual(['value']);
    expect(Object.keys(JSON.parse(serialised).aggregate).sort()).toEqual(['state', 'value']);

    // AND THE VALUE SURVIVES THE ROUND TRIP UNROUNDED. UI-SPEC AG-4's away-from-the-boundary
    // rule needs to know whether a value was strictly above 0; a value rounded before this
    // point cannot answer that, and the readout would have no way back.
    expect(serialised).toContain('"value":0.3333333333333333');
    expect(JSON.parse(serialised).aggregate.value).toBe(1 / 3);
  });
});
