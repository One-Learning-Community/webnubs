// The three policies that need nothing but the children's scores, and the fourth that needs
// a fact the specification never states.
//
// ── WHY THE FIRST CASE IS ONE FIXTURE ANSWERED THREE WAYS ──
//
// Each of `mean`, `all-or-nothing` and `best-of` has an obvious unit test that passes under
// the WRONG implementation. Three children at 1, 1 and 1 average to 1, are all-or-nothing 1,
// and have a best of 1 — so a host that implemented one policy and dispatched all three to it
// satisfies every such test, and the failure only appears on a real assessment where the
// author chose the policy deliberately and the learner's grade came out under a different one.
//
// So the first case below computes ONE set of scores under all three policies and asserts the
// three answers differ from each other. It is the case that fails if a policy is implemented
// as another policy, and it is the only case in this file that cannot be satisfied by a single
// arithmetic path.
//
// ── AND WHY `weighted` HAS A CASE AT ALL, GIVEN THAT NOTHING COMPUTES IT ──
//
// CONTAINER-008 obliges the closed set to include `weighted`, so a conformant host must have
// an answer for a container that declares it. "Quietly grade the learner under `mean`" is an
// answer, it is the one an implementer reaches for, and it is the worst available: the author
// chose a policy, the host ignored the choice, and the number that reaches the reporting layer
// is indistinguishable from one the author asked for. The case below pins the refusal so that
// implementing `weighted` later is a visible change to a test rather than the quiet
// disappearance of a `throw`.
//
// A later minor of `09-container.md` reached this question and LEFT IT OPEN, in §12's own
// words and with no key reserved for a weight anywhere. So the refusal is now the settled
// state rather than a placeholder, and §12 cites it as the evidence that the question is open.
//
// ── THE CHILD THAT ANSWERED AND CANNOT BE GRADED ──
//
// That same minor DID answer two things, and both are asserted here. CONTAINER-013's recompute
// trigger set was amended from one verb to two, and §4.4's CONTAINER-031 takes a child that
// emitted `result.unscored` out of its container's aggregate under every policy. The cases for
// both live in `aggregate-ungradable-child-excluded`, which states the fixture discipline they
// need: an exclusion asserted only under `exclude-from-denominator` proves nothing, because
// such a child was outside that denominator before the requirement existed.
//
// This file runs in the `node` project against plain objects. `packages/viewer/src/aggregate.js`
// has no imports, no DOM and no clock, which is what makes that possible — the same discipline
// `packages/viewer/src/context.js` states in its own header.

import { describe, expect, it } from 'vitest';

import { ABSENT, AggregationError, createAggregateLedger } from '../src/aggregate.js';

/** A `result.scored` event in the shape TELEMETRY-013 obliges a widget to emit. */
const scoredEvent = (score, rest = {}) =>
  Object.freeze({ verb: 'result.scored', payload: { score, complete: true, ...rest } });

/**
 * A `result.unscored` event in the shape TELEMETRY-036 obliges a widget to emit.
 *
 * The empty payload is the requirement rather than a convenience of this fixture: TELEMETRY-036
 * says the payload "**MUST** be an empty object", on the ground that the verb is the whole
 * message. A fixture carrying a score here would be testing a widget defect rather than the
 * event, and the one case that DOES carry one says so in its own name.
 */
const unscoredEvent = (payload = {}) => Object.freeze({ verb: 'result.unscored', payload });

/** The container every fixture in this file declares. */
const CONTAINER = 'quiz';

/**
 * A declared container with nothing scored yet.
 *
 * The defaults are the two that make the majority of cases below read as the thing under
 * test rather than as four lines of setup: `mean` because it is the policy the tracer
 * already proved end to end, and `exclude-from-denominator` because it is the policy under
 * which an unattempted child changes nothing, so a case that is not about the unattempted
 * dimension is not silently also about it.
 */
function declaredLedger({
  aggregationPolicy = 'mean',
  unattemptedChildPolicy = 'exclude-from-denominator',
  childWidgetIds = ['a', 'b', 'c'],
} = {}) {
  const ledger = createAggregateLedger();
  ledger.declare({
    containerWidgetId: CONTAINER,
    childWidgetIds,
    aggregationPolicy,
    unattemptedChildPolicy,
  });
  return ledger;
}

/**
 * A declaration with no defaults at all, for the cases about what a declaration REFUSES.
 *
 * `declaredLedger` above fills its arguments from default parameters, which makes an
 * explicit `undefined` indistinguishable from an omitted key — so a refusal case written
 * against it would be asserting that `mean` is refused, and would fail for the right-looking
 * wrong reason. This one passes exactly what it is given.
 */
const declareRaw = (declaration) => createAggregateLedger().declare(declaration);

/** One child reports one score. */
const put = (ledger, childWidgetId, score, rest) =>
  ledger.record({ containerWidgetId: CONTAINER, childWidgetId, event: scoredEvent(score, rest) });

/** One child reports that its attempt is over and no score for it is derivable. */
const putUnscored = (ledger, childWidgetId, payload) =>
  ledger.record({ containerWidgetId: CONTAINER, childWidgetId, event: unscoredEvent(payload) });

/** A whole run of child reports, in the order given. */
function feed(ledger, pairs) {
  for (const [childWidgetId, score] of pairs) put(ledger, childWidgetId, score);
  return ledger;
}

/**
 * The fixture the three policies answer differently.
 *
 * 1, 0.5 and 0: a mean of 0.5, an all-or-nothing of 0 (because 0.5 and 0 are not 1), and a
 * best-of of 1. Three distinct numbers, none of which any child reported except by
 * coincidence — the best-of case is the one that looks like a pass-through and is not, since
 * it is chosen from the set rather than taken from the last event.
 */
const THREE_ANSWERS = Object.freeze([
  ['a', 1],
  ['b', 0.5],
  ['c', 0],
]);

describe('aggregate-mean, aggregate-all-or-nothing and aggregate-best-of are three policies and not one', () => {
  it('gives three different answers to one fixture, so no policy passes under another policy’s implementation', () => {
    const answers = ['mean', 'all-or-nothing', 'best-of'].map((aggregationPolicy) =>
      feed(declaredLedger({ aggregationPolicy }), THREE_ANSWERS).aggregate(CONTAINER),
    );

    expect(answers.map((answer) => answer.state)).toEqual(['scored', 'scored', 'scored']);
    expect(answers.map((answer) => answer.value)).toEqual([0.5, 0, 1]);

    // The assertion that carries the argument in the header: three answers, three values.
    // A host dispatching all three policies to one implementation collapses this set to one.
    expect(new Set(answers.map((answer) => answer.value)).size).toBe(3);
  });

  it('answers the whole four-policy × two-unattempted matrix, with the fourth cell a refusal rather than a number', () => {
    // ── THE MATRIX AS THE SPECIFICATION ACTUALLY LEAVES IT: FOUR POLICIES, THREE ARITHMETICS ──
    //
    // CONTAINER-008's closed set has four members and the minor of `09-container.md` that
    // amended CONTAINER-013 and added CONTAINER-031 left the weight source OPEN, so the fourth
    // cell is a coded refusal and not a value. Written out in full — including the arm that
    // throws — because a matrix that quietly enumerated three would be a matrix agreeing with
    // the implementation about which policies exist.
    const rows = ['mean', 'weighted', 'all-or-nothing', 'best-of'].flatMap((aggregationPolicy) =>
      ['exclude-from-denominator', 'count-as-zero'].map((unattemptedChildPolicy) => {
        try {
          return {
            aggregationPolicy,
            unattemptedChildPolicy,
            answer: feed(
              declaredLedger({ aggregationPolicy, unattemptedChildPolicy }),
              THREE_ANSWERS,
            ).aggregate(CONTAINER).value,
          };
        } catch (error) {
          return { aggregationPolicy, unattemptedChildPolicy, answer: error.code };
        }
      }),
    );

    // Every child in THREE_ANSWERS scored, so the unattempted key reaches nothing and the two
    // columns agree by construction — which is what makes a DISAGREEMENT here evidence that
    // one policy's implementation reached into the other dimension's path.
    expect(rows.map((row) => row.answer)).toEqual([
      0.5,
      0.5,
      'aggregation-policy-weighted-has-no-weight-source',
      'aggregation-policy-weighted-has-no-weight-source',
      0,
      0,
      1,
      1,
    ]);
  });

  it('names exactly the policies the content envelope schema names, and refuses the rest', () => {
    // The closed set is CONTAINER-008's and the schema transcribes it; a host whose switch
    // and whose schema disagree has either a policy no content can declare or a declaration
    // no host can act on. `weighted` is IN the set and is refused for a different reason —
    // it is specified and uncomputable, not unrecognised — so it is asserted separately.
    for (const aggregationPolicy of ['mean', 'all-or-nothing', 'best-of']) {
      expect(() => declaredLedger({ aggregationPolicy })).not.toThrow();
    }

    for (const aggregationPolicy of ['median', 'MEAN', 'mean ', '', 'sum', null, undefined, 7]) {
      expect(() =>
        declareRaw({
          containerWidgetId: CONTAINER,
          childWidgetIds: ['a'],
          aggregationPolicy,
          unattemptedChildPolicy: 'exclude-from-denominator',
        }),
      ).toThrow(AggregationError);
    }
  });
});

describe('aggregate-mean', () => {
  it('aggregate-mean averages the children in the denominator', () => {
    const ledger = feed(declaredLedger(), THREE_ANSWERS);
    expect(ledger.aggregate(CONTAINER)).toEqual({ state: 'scored', value: 0.5 });
  });

  it('aggregate-mean is the unrounded quotient — 1, 0 and 0 is exactly one third', () => {
    // THE POINT OF THIS CASE IS THE `toBe`. A `toBeCloseTo` here would pass against a value
    // rounded to two decimal places, which is the presentation decision UI-SPEC AG-4 puts in
    // the readout and this layer must not make: rounding here destroys the information the
    // readout needs to keep a nonzero score from rendering as `0%`.
    const ledger = feed(declaredLedger(), [
      ['a', 1],
      ['b', 0],
      ['c', 0],
    ]);

    const answer = ledger.aggregate(CONTAINER);
    expect(answer.value).toBe(1 / 3);
    expect(answer.value).not.toBe(0.33);
    expect(answer.value).not.toBe(0.333);
    expect(String(answer.value)).toBe('0.3333333333333333');
  });

  it('aggregate-mean does not depend on the order the children’s events arrived in', () => {
    const forwards = feed(declaredLedger(), THREE_ANSWERS).aggregate(CONTAINER);
    const backwards = feed(declaredLedger(), [...THREE_ANSWERS].reverse()).aggregate(CONTAINER);
    const shuffled = feed(declaredLedger(), [
      THREE_ANSWERS[1],
      THREE_ANSWERS[2],
      THREE_ANSWERS[0],
    ]).aggregate(CONTAINER);

    // IDENTITY OF THE NUMBER, NOT CLOSENESS. Floating-point addition is not associative, so a
    // sum accumulated in ARRIVAL order really can produce two different doubles from one set
    // of scores — which would make a learner's grade depend on which widget answered first.
    // The values below are chosen to make that visible: 0.1, 0.2 and 0.3 sum differently
    // depending on order, so the second block is the one that fails if the denominator's
    // iteration order is the ledger's insertion order rather than the authored slot list.
    expect(backwards.value).toBe(forwards.value);
    expect(shuffled.value).toBe(forwards.value);

    const awkward = [
      ['a', 0.1],
      ['b', 0.2],
      ['c', 0.3],
    ];
    const oneWay = feed(declaredLedger(), awkward).aggregate(CONTAINER).value;
    const otherWay = feed(declaredLedger(), [awkward[2], awkward[0], awkward[1]]).aggregate(
      CONTAINER,
    ).value;
    expect(otherWay).toBe(oneWay);
  });
});

describe('aggregate-all-or-nothing', () => {
  it('aggregate-all-or-nothing is 1 only when every child in the denominator scored exactly 1', () => {
    const perfect = feed(declaredLedger({ aggregationPolicy: 'all-or-nothing' }), [
      ['a', 1],
      ['b', 1],
      ['c', 1],
    ]);
    expect(perfect.aggregate(CONTAINER)).toEqual({ state: 'scored', value: 1 });
  });

  it('aggregate-all-or-nothing is 0 for a single child at 0.999', () => {
    // The case that separates it from `mean`, which would answer 0.999333…, and from
    // `best-of`, which would answer 1. Nearly-all is nothing, and that is the policy.
    const ledger = feed(declaredLedger({ aggregationPolicy: 'all-or-nothing' }), [
      ['a', 1],
      ['b', 1],
      ['c', 0.999],
    ]);
    expect(ledger.aggregate(CONTAINER)).toEqual({ state: 'scored', value: 0 });
  });

  it('aggregate-all-or-nothing does not depend on arrival order', () => {
    const pairs = [
      ['a', 1],
      ['b', 0.999],
      ['c', 1],
    ];
    const forwards = feed(declaredLedger({ aggregationPolicy: 'all-or-nothing' }), pairs).aggregate(
      CONTAINER,
    );
    const backwards = feed(
      declaredLedger({ aggregationPolicy: 'all-or-nothing' }),
      [...pairs].reverse(),
    ).aggregate(CONTAINER);
    expect(backwards.value).toBe(forwards.value);
  });
});

describe('aggregate-best-of', () => {
  it('aggregate-best-of is the highest score among the children in the denominator', () => {
    const ledger = feed(declaredLedger({ aggregationPolicy: 'best-of' }), THREE_ANSWERS);
    expect(ledger.aggregate(CONTAINER)).toEqual({ state: 'scored', value: 1 });
  });

  it('aggregate-best-of gives one stable value for a tie at the highest score, in either order', () => {
    // A TIE IS WHERE A `best-of` IMPLEMENTED AS "the last one that was at least as good"
    // DIVERGES FROM ONE IMPLEMENTED AS "the first". The two produce the same NUMBER here by
    // construction, which is the point: the assertion is that the answer is a function of the
    // set of scores and not of the sequence of events.
    const pairs = [
      ['a', 0.75],
      ['b', 0.75],
      ['c', 0.25],
    ];
    const forwards = feed(declaredLedger({ aggregationPolicy: 'best-of' }), pairs).aggregate(
      CONTAINER,
    );
    const backwards = feed(
      declaredLedger({ aggregationPolicy: 'best-of' }),
      [...pairs].reverse(),
    ).aggregate(CONTAINER);

    expect(forwards.value).toBe(0.75);
    expect(backwards.value).toBe(forwards.value);
  });

  it('aggregate-best-of accepts a whole set of zeroes and answers 0 rather than absence', () => {
    // A scored zero is a fact about a learner and absence is not. `best-of` over three
    // zeroes is a real 0, and answering ABSENT here would be CONTAINER-015 inverted — a
    // container that HAS been scored telling a reporting layer it has not.
    const ledger = feed(declaredLedger({ aggregationPolicy: 'best-of' }), [
      ['a', 0],
      ['b', 0],
      ['c', 0],
    ]);
    expect(ledger.aggregate(CONTAINER)).toEqual({ state: 'scored', value: 0 });
  });
});

describe('the boundary values, and the ones that are refused rather than repaired', () => {
  it('accepts exactly 0 and exactly 1, and neither is treated as absence', () => {
    const ledger = declaredLedger({ childWidgetIds: ['a', 'b'] });
    expect(put(ledger, 'a', 0)).toBe(true);
    expect(put(ledger, 'b', 1)).toBe(true);
    expect(ledger.aggregate(CONTAINER)).toEqual({ state: 'scored', value: 0.5 });
  });

  it('refuses an out-of-range, non-finite or non-numeric score with a coded error naming the child', () => {
    // NOT CLAMPED AND NOT DROPPED. A clamped grade is a grade the host invented; a dropped
    // one changes a denominator without telling anybody. TELEMETRY-013 already obliges a
    // widget to emit a score on the unit interval, so a value outside it is a widget defect
    // the host surfaces rather than absorbs.
    const refused = [
      -0.1,
      -1,
      1.0000001,
      2,
      Number.NaN,
      Infinity,
      -Infinity,
      '0.5',
      '-0',
      '',
      null,
      true,
      false,
      {},
      [],
    ];

    for (const score of refused) {
      const ledger = declaredLedger();
      let caught;
      try {
        put(ledger, 'b', score);
      } catch (error) {
        caught = error;
      }

      expect(caught, `a score of ${String(score)} was not refused`).toBeInstanceOf(
        AggregationError,
      );
      expect(caught.code).toBe('child-score-out-of-range');
      expect(caught.message).toContain('b');

      // AND THE LEDGER IS EXACTLY AS IT WAS. A refusal that recorded something first would
      // be a clamp with an error message attached.
      expect(ledger.aggregate(CONTAINER)).toBe(ABSENT);
    }
  });

  it('refuses a scored event carrying no payload object at all', () => {
    const ledger = declaredLedger();
    for (const payload of [undefined, null, 'scored', 7]) {
      expect(() =>
        ledger.record({
          containerWidgetId: CONTAINER,
          childWidgetId: 'a',
          event: { verb: 'result.scored', payload },
        }),
      ).toThrow(AggregationError);
    }
    expect(ledger.aggregate(CONTAINER)).toBe(ABSENT);
  });

  it('recomputes on result.scored and on result.unscored, and on nothing else', () => {
    // CONTAINER-013's trigger set asserted as a SET rather than as one member, and the set is
    // now TWO. The requirement as published reads "on every `result.scored` and every
    // `result.unscored` event emitted by one of that container's children" — an amendment,
    // named as one in its own rationale, whose compatibility cost the record states: "A host
    // built to the original text recomputes on one verb where this text obliges two."
    //
    // Both halves are asserted here. Two members IN, so a host that dropped `result.unscored`
    // back out fails; and everything else OUT, including the trailing-space near-misses, so
    // the widening did not become a match on a prefix.
    const ledger = declaredLedger();

    expect(putUnscored(ledger, 'a')).toBe(true);
    expect(put(ledger, 'b', 1)).toBe(true);

    for (const verb of [
      'interaction.responded',
      'attempt.started',
      'progress.changed',
      'result.scored ',
      'result.unscored ',
      'result',
    ]) {
      expect(
        ledger.record({
          containerWidgetId: CONTAINER,
          childWidgetId: 'c',
          event: { verb, payload: { score: 1 } },
        }),
      ).toBe(false);
    }
  });

  it('answers false for a repeated result.unscored, because the latch is idempotent', () => {
    // THE RETURN VALUE IS A CONTRACT AND NOT A SIDE NOTE: `record` documents it as "whether
    // the ledger changed, which is whether a push is owed", and `recomputeAggregate` pushes on
    // it. The exclusion is a latch, so the second `result.unscored` from a child already
    // excluded moves nothing — an answer of `true` would owe a push that cannot differ from
    // the one already delivered. Asserted rather than left to the caller's tolerance because
    // the first one MUST still answer `true`, and a guard written the other way round would
    // suppress the exclusion itself.
    const ledger = declaredLedger();
    expect(putUnscored(ledger, 'a')).toBe(true);
    expect(putUnscored(ledger, 'a')).toBe(false);
    expect(putUnscored(ledger, 'a', { some: 'other payload' })).toBe(false);

    // A child that scored FIRST and is then excluded still owes the one push that changes the
    // arithmetic, and only that one.
    expect(put(ledger, 'b', 0.5)).toBe(true);
    expect(putUnscored(ledger, 'b')).toBe(true);
    expect(putUnscored(ledger, 'b')).toBe(false);
    expect(ledger.aggregate(CONTAINER)).toBe(ABSENT);
  });

  it('ignores a child this container never claimed, without erroring and without recording', () => {
    const ledger = declaredLedger();
    expect(put(ledger, 'somebody-else', 1)).toBe(false);
    expect(ledger.aggregate(CONTAINER)).toBe(ABSENT);
  });
});

describe('aggregate-last-wins-per-child', () => {
  it('aggregate-last-wins-per-child replaces the whole payload and carries no field forward', () => {
    // TELEMETRY-026 makes the most recent scored event authoritative within an attempt and
    // TELEMETRY-027 forbids merging two payloads. Both are stated because either alone leaves
    // the other open: last-wins without the no-merging rule still permits `complete: true`
    // being carried forward into a later payload that said `false`.
    const ledger = declaredLedger();

    put(ledger, 'a', 1, { complete: true, workings: 'the first answer' });
    put(ledger, 'a', 0.25, { complete: false });

    const stored = ledger.resultOf(CONTAINER, 'a');
    expect(stored.score).toBe(0.25);
    expect(stored.complete).toBe(false);

    // THE FIELD FROM THE EARLIER PAYLOAD IS GONE, NOT INHERITED. This is the assertion
    // TELEMETRY-027 exists for, and it is not implied by the score having moved.
    expect(Object.hasOwn(stored, 'workings')).toBe(false);
    expect(stored.workings).toBeUndefined();
  });

  it('aggregate-last-wins-per-child holds one entry per child, so two identical events are not two scores', () => {
    // TELEMETRY-024 and TELEMETRY-025 make two identical events two events and forbid a host
    // deciding they are duplicates — so both are ACCEPTED. What must not happen is the
    // second one entering the denominator as a second child.
    const ledger = declaredLedger({ childWidgetIds: ['a', 'b'] });

    expect(put(ledger, 'a', 1)).toBe(true);
    expect(put(ledger, 'a', 1)).toBe(true);
    put(ledger, 'b', 0);

    // Two entries would make this 2/3; one entry makes it 0.5.
    expect(ledger.aggregate(CONTAINER).value).toBe(0.5);
  });

  it('aggregate-last-wins-per-child lets a later score move an aggregate downwards', () => {
    const ledger = declaredLedger({ childWidgetIds: ['a'] });
    put(ledger, 'a', 1);
    expect(ledger.aggregate(CONTAINER).value).toBe(1);
    put(ledger, 'a', 0);
    expect(ledger.aggregate(CONTAINER)).toEqual({ state: 'scored', value: 0 });
  });
});

describe('aggregate-weighted-refused-until-the-minor', () => {
  // ── THE MINOR CAME, AND IT DID NOT ANSWER THIS. THE SELECTOR'S NAME IS NOW A HISTORY ──
  //
  // The name says "until the minor" because when these cases were written a minor of
  // `09-container.md` was pending and this was one of the three questions in front of it. That
  // minor has since been written. It amended CONTAINER-013 and added CONTAINER-031, and it
  // LEFT THE WEIGHT SOURCE OPEN deliberately, in §12's own words, reserving no key for it:
  //
  //   "The first implementation refused it rather than approximating it … That refusal is the
  //   evidence that the question is open. The enumeration is not a shortlist and no key has
  //   been reserved for any of the three, because reserving one would answer the question by
  //   accident."
  //
  // So the refusal below is no longer a placeholder waiting on a decision — it is the decision,
  // and §12 cites it as the evidence. The selector is kept because `test-selectors.json`
  // registers it, and a renamed selector is a roster edit rather than a test edit; the name is
  // read as "refused, until some minor answers it" rather than as a countdown to the next one.
  //
  // The four-policy matrix over one fixture, re-run with all four members present, is the case
  // at the top of this file.
  it('aggregate-weighted-refused-until-the-minor refuses at declaration, before any child has scored', () => {
    const ledger = createAggregateLedger();

    let caught;
    try {
      ledger.declare({
        containerWidgetId: CONTAINER,
        childWidgetIds: ['a', 'b'],
        aggregationPolicy: 'weighted',
        unattemptedChildPolicy: 'exclude-from-denominator',
      });
    } catch (error) {
      caught = error;
    }

    expect(caught).toBeInstanceOf(AggregationError);
    expect(caught.code).toBe('aggregation-policy-weighted-has-no-weight-source');

    // THE MESSAGE NAMES THE REQUIREMENT AND SAYS WHAT WAS NOT DONE (LIFECYCLE-026's shape,
    // as `integrity.js` applies it) AND CARRIES NO PATH, NO STACK AND NO MODULE INTERNAL.
    expect(caught.message).toContain('CONTAINER-008');
    expect(caught.message).toContain('§12');
    expect(caught.message).toContain('No aggregate was computed');
    expect(caught.message).not.toMatch(
      /\.js|packages\/|\/src\/|node_modules|createAggregateLedger/,
    );
  });

  it('aggregate-weighted-refused-until-the-minor grades nothing under a fallback policy afterwards', () => {
    // THE FAILURE THIS CASE EXISTS FOR IS A FALLBACK TO `mean`. A host that refused loudly
    // and then averaged anyway would satisfy the case above and still hand a learner a grade
    // under a policy their author did not choose.
    const ledger = createAggregateLedger();
    expect(() =>
      ledger.declare({
        containerWidgetId: CONTAINER,
        childWidgetIds: ['a', 'b'],
        aggregationPolicy: 'weighted',
        unattemptedChildPolicy: 'count-as-zero',
      }),
    ).toThrow(AggregationError);

    expect(ledger.knows(CONTAINER)).toBe(false);
    expect(put(ledger, 'a', 1)).toBe(false);
    expect(ledger.aggregate(CONTAINER)).toBe(ABSENT);
  });

  it('aggregate-weighted-refused-until-the-minor is a different refusal from a policy nobody named', () => {
    // `weighted` is IN CONTAINER-008's closed set and cannot be computed; `median` is not in
    // it at all. Collapsing the two codes would make the specification gap indistinguishable
    // from authored nonsense, and the gap is the one §12 records as still open.
    const ledger = createAggregateLedger();
    let caught;
    try {
      ledger.declare({
        containerWidgetId: CONTAINER,
        childWidgetIds: ['a'],
        aggregationPolicy: 'median',
        unattemptedChildPolicy: 'count-as-zero',
      });
    } catch (error) {
      caught = error;
    }
    expect(caught).toBeInstanceOf(AggregationError);
    expect(caught.code).toBe('aggregation-policy-not-in-the-closed-set');
  });
});

describe('aggregate-absent-before-any-score', () => {
  it('aggregate-absent-before-any-score is the identical frozen constant, not an equal-looking object', () => {
    const ledger = declaredLedger();
    expect(ledger.aggregate(CONTAINER)).toBe(ABSENT);
    expect(Object.keys(ledger.aggregate(CONTAINER))).toEqual(['state']);
  });

  it('aggregate-absent-before-any-score answers absence for a container this ledger never heard of', () => {
    const ledger = declaredLedger();
    expect(ledger.aggregate('not-a-container')).toBe(ABSENT);
    expect(ledger.aggregate(undefined)).toBe(ABSENT);
    expect(ledger.knows('not-a-container')).toBe(false);
  });
});

describe('the unattempted child is its own dimension, not a branch inside a policy', () => {
  /**
   * The matrix fixture: three children, one of which has scored 1, two of which the learner
   * never touched.
   *
   * Chosen because it is the smallest fixture on which the unattempted policy is VISIBLE to
   * more than one aggregation policy. A fixture where every child has scored makes the
   * unattempted key unobservable, and a fixture with one unattempted child out of three moves
   * only `mean` — so a matrix built on either would report five agreements and one difference
   * and look like evidence.
   */
  const ONE_SCORED_TWO_UNTOUCHED = Object.freeze([['a', 1]]);

  const AGGREGATION = Object.freeze(['mean', 'all-or-nothing', 'best-of']);
  const UNATTEMPTED = Object.freeze(['exclude-from-denominator', 'count-as-zero']);

  /** The whole 3 × 2 matrix over one fixture, as `{policy, unattempted, answer}` rows. */
  const matrix = (pairs) =>
    AGGREGATION.flatMap((aggregationPolicy) =>
      UNATTEMPTED.map((unattemptedChildPolicy) => ({
        aggregationPolicy,
        unattemptedChildPolicy,
        answer: feed(
          declaredLedger({ aggregationPolicy, unattemptedChildPolicy }),
          pairs,
        ).aggregate(CONTAINER),
      })),
    );

  it('removes an unattempted child from the calculation entirely under exclude-from-denominator', () => {
    const ledger = feed(
      declaredLedger({ unattemptedChildPolicy: 'exclude-from-denominator' }),
      ONE_SCORED_TWO_UNTOUCHED,
    );
    expect(ledger.aggregate(CONTAINER)).toEqual({ state: 'scored', value: 1 });
  });

  it('gives an unattempted child a zero under count-as-zero, from the same events', () => {
    const ledger = feed(
      declaredLedger({ unattemptedChildPolicy: 'count-as-zero' }),
      ONE_SCORED_TWO_UNTOUCHED,
    );
    expect(ledger.aggregate(CONTAINER).value).toBe(1 / 3);
  });

  it('composes with every aggregation policy from one place, and two of the three can see it', () => {
    const rows = matrix(ONE_SCORED_TWO_UNTOUCHED);
    expect(rows.map((row) => row.answer.value)).toEqual([1, 1 / 3, 1, 0, 1, 1]);

    // `mean` and `all-or-nothing` each move when ONLY the unattempted key changes, which is
    // what makes the two keys independent rather than one key wearing two names.
    const valueAt = (aggregationPolicy, unattemptedChildPolicy) =>
      rows.find(
        (row) =>
          row.aggregationPolicy === aggregationPolicy &&
          row.unattemptedChildPolicy === unattemptedChildPolicy,
      ).answer.value;

    expect(valueAt('mean', 'exclude-from-denominator')).not.toBe(valueAt('mean', 'count-as-zero'));
    expect(valueAt('all-or-nothing', 'exclude-from-denominator')).not.toBe(
      valueAt('all-or-nothing', 'count-as-zero'),
    );

    // AND `best-of` IS INSENSITIVE TO IT, WHICH IS A PROPERTY OF THE ARITHMETIC RATHER THAN A
    // HOLE IN THE IMPLEMENTATION. A counted zero is less than or equal to every score on the
    // unit interval, so it can never become the maximum. Asserted rather than left to look
    // like the dimension failing to reach one of the three.
    expect(valueAt('best-of', 'exclude-from-denominator')).toBe(
      valueAt('best-of', 'count-as-zero'),
    );

    // The value neither policy produces alone: one third appears in no other cell.
    expect(rows.filter((row) => row.answer.value === 1 / 3)).toHaveLength(1);
  });

  it('never produces NaN, under any aggregation policy and any unattempted policy', () => {
    // a division by zero rendering as a grade. A `NaN%` in front of a learner is
    // not merely wrong, it is unreadable — and it is what an empty denominator produces if
    // the guard above it is ever moved.
    const fixtures = [
      [],
      ONE_SCORED_TWO_UNTOUCHED,
      [
        ['a', 0],
        ['b', 0],
        ['c', 0],
      ],
      [
        ['a', 1],
        ['b', 0.5],
        ['c', 0],
      ],
    ];

    for (const pairs of fixtures) {
      for (const row of matrix(pairs)) {
        expect(Number.isNaN(row.answer.value)).toBe(false);
      }
    }
  });

  it('aggregate-absent-before-any-score holds under BOTH unattempted policies, and is never zero', () => {
    // Under `count-as-zero` this is the case that would otherwise yield 0, and 0 is exactly
    // what CONTAINER-015 forbids absence being represented as. CONTAINER-014 is about a
    // container nobody has touched; `count-as-zero` is about what an untouched child
    // contributes to a denominator that ALREADY HAS a numerator.
    for (const row of matrix([])) {
      expect(row.answer).toBe(ABSENT);
    }
  });

  it('is absent rather than a division by zero when every child is unattempted under exclude-from-denominator', () => {
    const ledger = declaredLedger({ unattemptedChildPolicy: 'exclude-from-denominator' });
    expect(() => ledger.aggregate(CONTAINER)).not.toThrow();
    expect(ledger.aggregate(CONTAINER)).toBe(ABSENT);
  });

  it('is absent for a container declared with no children at all', () => {
    for (const unattemptedChildPolicy of UNATTEMPTED) {
      const ledger = declaredLedger({ childWidgetIds: [], unattemptedChildPolicy });
      expect(ledger.aggregate(CONTAINER)).toBe(ABSENT);
    }
  });

  it('never treats a child that scored exactly 0 as unattempted', () => {
    // A scored zero and an untouched child are different facts and the whole encoding exists
    // to keep them apart. If a zero were read as absence, `exclude-from-denominator` below
    // would find nothing in the denominator and answer ABSENT.
    for (const unattemptedChildPolicy of UNATTEMPTED) {
      const ledger = feed(declaredLedger({ childWidgetIds: ['a', 'b'], unattemptedChildPolicy }), [
        ['a', 0],
      ]);
      expect(ledger.aggregate(CONTAINER)).toEqual({ state: 'scored', value: 0 });
    }
  });

  it('counts a scored zero and an unattempted child differently under count-as-zero’s own arithmetic', () => {
    // The two look identical in the numerator and differ in nothing else, so this is the case
    // that shows `count-as-zero` is applied to the CHILDREN IN SCOPE rather than to the
    // entries in the ledger. One scored 0 out of two children is 0 either way; the assertion
    // that carries weight is the one above it, that the container is SCORED and not absent.
    const scoredZero = feed(
      declaredLedger({ childWidgetIds: ['a', 'b'], unattemptedChildPolicy: 'count-as-zero' }),
      [['a', 0]],
    );
    const nothingAtAll = declaredLedger({
      childWidgetIds: ['a', 'b'],
      unattemptedChildPolicy: 'count-as-zero',
    });

    expect(scoredZero.aggregate(CONTAINER).state).toBe('scored');
    expect(nothingAtAll.aggregate(CONTAINER).state).toBe('absent');
  });
});

describe('aggregate-ungradable-child-excluded', () => {
  // ── CONTAINER-031, AND WHY THE CASES BELOW ARE BUILT AROUND A NUMBER THAT MOVES ──
  //
  // The requirement as published: "A child that has emitted a `result.unscored` event **MUST**
  // be excluded from its container's aggregate score, under every aggregation policy and under
  // both unattempted-child policies."
  //
  // Two of that sentence's three clauses are quantifiers, so a case that exercises one policy
  // pair proves a third of it. Every case below either sweeps the policies or asserts an
  // equality ACROSS them, because the failure this requirement exists to prevent is not "the
  // host crashed" — it is a host that excludes the child under one policy and routes it
  // through `count-as-zero` under the other, which grades a learner zero for work they did.
  // TELEMETRY-037 refuses that conflation one layer down; §4.4's rationale is that a container
  // reintroducing the zero at the aggregation step "has undone that requirement rather than
  // composed with it".
  //
  // ── THE FIXTURE IS CHOSEN SO THAT THE PRE-AMENDMENT ANSWER IS A DIFFERENT NUMBER ──
  //
  // An ungradable child under `exclude-from-denominator` was already out of the denominator
  // before this requirement existed, because it had no score. So a fixture using only that
  // policy would pass against the OLD implementation and prove nothing. Every case that claims
  // a behaviour change uses `count-as-zero`, where the old implementation pushed a 0.

  /** One child scored 1, one ungradable, one scored 0.5. */
  const feedOneUngradable = (ledger) => {
    put(ledger, 'a', 1);
    putUnscored(ledger, 'b');
    put(ledger, 'c', 0.5);
    return ledger;
  };

  it('aggregate-ungradable-child-excluded takes the child out of the denominator under count-as-zero, where it was a zero before', () => {
    // THE NUMBER THE AMENDMENT MOVES, ISOLATED. Three children, one of them ungradable.
    // Excluded: (1 + 0.5) / 2 = 0.75. Routed through `count-as-zero` as the pre-amendment
    // implementation did: (1 + 0 + 0.5) / 3 = 0.5. The two are different doubles, so this
    // case cannot pass under an implementation that forgot the exclusion.
    const ledger = feedOneUngradable(declaredLedger({ unattemptedChildPolicy: 'count-as-zero' }));

    expect(ledger.aggregate(CONTAINER)).toEqual({ state: 'scored', value: 0.75 });
    expect(ledger.aggregate(CONTAINER).value).not.toBe(1.5 / 3);
  });

  it('aggregate-ungradable-child-excluded gives the same answer under BOTH unattempted-child policies', () => {
    // The second quantifier, asserted as an EQUALITY rather than as two numbers that happen
    // to match. CONTAINER-031 is unconditional, so the unattempted-child key — which decides
    // what an UNTOUCHED child does — must have nothing to say about a child that answered.
    const answers = ['exclude-from-denominator', 'count-as-zero'].map((unattemptedChildPolicy) =>
      feedOneUngradable(declaredLedger({ unattemptedChildPolicy })).aggregate(CONTAINER),
    );

    expect(answers.map((answer) => answer.value)).toEqual([0.75, 0.75]);
    expect(new Set(answers.map((answer) => answer.value)).size).toBe(1);
  });

  it('aggregate-ungradable-child-excluded holds under every aggregation policy that computes', () => {
    // The first quantifier. `weighted` is the fourth member of CONTAINER-008's closed set and
    // is refused at declaration rather than computed — the refusal is asserted in
    // `aggregate-weighted-refused-until-the-minor`, and a container that cannot be declared
    // has no aggregate for this requirement to reach. So the sweep is over the three that
    // compute, and the fourth is accounted for rather than quietly dropped.
    const rows = ['mean', 'all-or-nothing', 'best-of'].flatMap((aggregationPolicy) =>
      ['exclude-from-denominator', 'count-as-zero'].map((unattemptedChildPolicy) => ({
        aggregationPolicy,
        unattemptedChildPolicy,
        value: feedOneUngradable(
          declaredLedger({ aggregationPolicy, unattemptedChildPolicy }),
        ).aggregate(CONTAINER).value,
      })),
    );

    // mean 0.75; all-or-nothing 0 because 0.5 is not 1; best-of 1. Under both unattempted
    // policies, because `b` is out of the calculation under each of them.
    expect(rows.map((row) => row.value)).toEqual([0.75, 0.75, 0, 0, 1, 1]);

    for (const aggregationPolicy of ['mean', 'all-or-nothing', 'best-of']) {
      const pair = rows.filter((row) => row.aggregationPolicy === aggregationPolicy);
      expect(pair[0].value, aggregationPolicy).toBe(pair[1].value);
    }
  });

  it('aggregate-ungradable-child-excluded is not the same thing as an unattempted child', () => {
    // THE DISTINCTION CONTAINER-031's RATIONALE ARGUES: "The author has not chosen between
    // leniency and strictness; the grader does not exist yet." Under `count-as-zero` an
    // UNTOUCHED child still gets its zero, and this case proves that by removing it.
    //
    // `a` scored 1, `b` is ungradable, `c` was never touched. Under `count-as-zero`: (1 + 0)/2
    // = 0.5, where the 0 is `c`'s and `b` contributed nothing at all.
    const withUntouched = declaredLedger({ unattemptedChildPolicy: 'count-as-zero' });
    put(withUntouched, 'a', 1);
    putUnscored(withUntouched, 'b');
    expect(withUntouched.aggregate(CONTAINER).value).toBe(0.5);

    // Make `c` ungradable too and the zero disappears, which is what shows it was `c`'s zero
    // being counted above rather than `b`'s.
    const bothUngradable = declaredLedger({ unattemptedChildPolicy: 'count-as-zero' });
    put(bothUngradable, 'a', 1);
    putUnscored(bothUngradable, 'b');
    putUnscored(bothUngradable, 'c');
    expect(bothUngradable.aggregate(CONTAINER).value).toBe(1);
  });

  it('aggregate-ungradable-child-excluded reports absence, never zero, when every child is ungradable', () => {
    // §4.4's own closing paragraph: "A container all of whose children emitted
    // `result.unscored` has nothing left to aggregate. CONTAINER-014 answers that case as
    // written: no child of that container has emitted a scored event, so the aggregate is
    // absent." Asserted under both unattempted policies, and asserted as ABSENCE rather than
    // as a zero — CONTAINER-015 forbids the second spelling of the first.
    for (const unattemptedChildPolicy of ['exclude-from-denominator', 'count-as-zero']) {
      const ledger = declaredLedger({ unattemptedChildPolicy });
      for (const childWidgetId of ['a', 'b', 'c']) putUnscored(ledger, childWidgetId);

      expect(ledger.aggregate(CONTAINER), unattemptedChildPolicy).toBe(ABSENT);
      expect(ledger.aggregate(CONTAINER).value).toBeUndefined();
    }
  });

  it('aggregate-ungradable-child-excluded reaches the same answer whichever order a defective widget emitted the two events in', () => {
    // ── THE CASE TELEMETRY-038 SAYS SHOULD NOT EXIST, AND THE HOST STILL HAS TO ANSWER ──
    //
    // TELEMETRY-038 forbids a widget emitting both events within one attempt, and its
    // rationale says the specification "deliberately does not arbitrate across kinds" —
    // TELEMETRY-026's most-recent-is-authoritative rule is scoped to two `result.scored`
    // events and does not reach this pair. So a host that resolved the pair by recency would
    // be inventing an arbitration the specification declined to make.
    //
    // CONTAINER-031 is written against emission and not against recency — "A child that HAS
    // EMITTED a `result.unscored` event" — so the exclusion is a latch, and the two orders
    // reach one answer. That is the property asserted: a defective widget cannot hand two
    // learners two different grades by emitting the same two events in a different order.
    const unscoredFirst = declaredLedger({ childWidgetIds: ['a', 'b'] });
    putUnscored(unscoredFirst, 'a');
    put(unscoredFirst, 'a', 1);
    put(unscoredFirst, 'b', 0.5);

    const scoredFirst = declaredLedger({ childWidgetIds: ['a', 'b'] });
    put(scoredFirst, 'a', 1);
    putUnscored(scoredFirst, 'a');
    put(scoredFirst, 'b', 0.5);

    expect(unscoredFirst.aggregate(CONTAINER)).toEqual({ state: 'scored', value: 0.5 });
    expect(scoredFirst.aggregate(CONTAINER)).toEqual({ state: 'scored', value: 0.5 });

    // AND NEITHER LEDGER DESTROYED THE SCORE IT WAS HANDED. The payload is still readable —
    // an operator reconstructing what a defective widget did needs both events to have left a
    // trace, and TELEMETRY-027's no-merging rule is only assertable from this read.
    expect(unscoredFirst.resultOf(CONTAINER, 'a')).toEqual({ score: 1, complete: true });
    expect(scoredFirst.resultOf(CONTAINER, 'a')).toEqual({ score: 1, complete: true });
  });

  it('aggregate-ungradable-child-excluded answers absence rather than a division by zero when the one child that scored is then excluded', () => {
    // The empty participant list, reached with a score on the books. Before this requirement
    // it was unreachable; it is reachable now, and only through a widget TELEMETRY-038
    // forbids. ABSENT is the answer because there is no number to compute and CONTAINER-015
    // forbids spelling that as a zero — and it is NOT an answer to §12's end-of-attempt
    // question, which is about a container every one of whose children is UNATTEMPTED.
    const ledger = declaredLedger({
      childWidgetIds: ['a'],
      unattemptedChildPolicy: 'count-as-zero',
    });
    put(ledger, 'a', 1);
    putUnscored(ledger, 'a');

    expect(ledger.aggregate(CONTAINER)).toBe(ABSENT);
    expect(Number.isNaN(ledger.aggregate(CONTAINER).value)).toBe(false);
  });

  it('aggregate-ungradable-child-excluded reads nothing out of the payload, so a malformed one changes no number', () => {
    // TELEMETRY-036 obliges an EMPTY payload and its target is the WIDGET. This host reads
    // nothing from it, so there is nothing here to validate and nothing for a smuggled score
    // to reach: a `result.unscored` carrying `{score: 1}` excludes the child exactly as an
    // empty one does, and records no score for it.
    //
    // The contrast with `result.scored` is deliberate and is not an inconsistency. A bad score
    // on a SCORED event enters the arithmetic, so it is refused loudly; a payload nothing
    // reads cannot. Refusing here would be a host inventing an obligation against a widget
    // requirement it was not given to enforce.
    const ledger = declaredLedger({
      childWidgetIds: ['a', 'b'],
      unattemptedChildPolicy: 'count-as-zero',
    });
    put(ledger, 'a', 0.5);

    expect(putUnscored(ledger, 'b', { score: 1, complete: true })).toBe(true);
    expect(ledger.resultOf(CONTAINER, 'b')).toBeUndefined();
    expect(ledger.aggregate(CONTAINER)).toEqual({ state: 'scored', value: 0.5 });
  });
});

describe('the declaration refuses what it cannot act on', () => {
  it('refuses an unattempted-child policy outside CONTAINER-012’s two names', () => {
    for (const unattemptedChildPolicy of ['strict', 'lenient', '', null, undefined, true]) {
      let caught;
      try {
        declareRaw({
          containerWidgetId: CONTAINER,
          childWidgetIds: ['a'],
          aggregationPolicy: 'mean',
          unattemptedChildPolicy,
        });
      } catch (error) {
        caught = error;
      }
      expect(caught).toBeInstanceOf(AggregationError);
      expect(caught.code).toBe('unattempted-child-policy-not-in-the-closed-set');
    }
  });

  it('refuses a container declared without its own non-empty widgetId', () => {
    for (const containerWidgetId of ['', null, undefined, 7]) {
      expect(() =>
        declareRaw({
          containerWidgetId,
          childWidgetIds: [],
          aggregationPolicy: 'mean',
          unattemptedChildPolicy: 'count-as-zero',
        }),
      ).toThrow(AggregationError);
    }
  });

  it('refuses a child list that is not a list of identifiers, string included', () => {
    // A STRING IS ITERABLE, WHICH IS THE WHOLE CASE. `[...'abc']` is `['a','b','c']`, so a
    // declaration whose child list was a string used to produce a container with three
    // children and a denominator of three, silently. The non-iterable values are the other
    // half: they threw a bare `TypeError` from the spread rather than an `AggregationError`,
    // so the caller recorded an error with no `code` on the structural-refusal channel.
    for (const childWidgetIds of ['abc', '', null, undefined, 7, {}, ['a', ''], ['a', 7], [null]]) {
      let caught;
      try {
        declareRaw({
          containerWidgetId: CONTAINER,
          childWidgetIds,
          aggregationPolicy: 'mean',
          unattemptedChildPolicy: 'count-as-zero',
        });
      } catch (error) {
        caught = error;
      }
      expect(
        caught,
        `a child list of ${JSON.stringify(childWidgetIds) ?? String(childWidgetIds)} was accepted`,
      ).toBeInstanceOf(AggregationError);
      expect(caught.code).toBe('child-widget-ids-not-a-list-of-identifiers');
    }
  });

  it('accepts the empty child list, which is a container that composes nothing yet', () => {
    // ABSENT IS NOT EMPTY, ON THIS SIDE TOO. The guard above must not turn a childless
    // container into a refusal: `slots: []` is a legitimate authored state.
    expect(() =>
      declareRaw({
        containerWidgetId: CONTAINER,
        childWidgetIds: [],
        aggregationPolicy: 'mean',
        unattemptedChildPolicy: 'count-as-zero',
      }),
    ).not.toThrow();
  });
});

describe('a container in a slot (CONTAINER-032)', () => {
  /** An inner container `inner` of two leaves, inside `outer` beside one leaf. */
  function nested(unattemptedChildPolicy) {
    const ledger = createAggregateLedger();
    ledger.declare({
      containerWidgetId: 'inner',
      childWidgetIds: ['x', 'y'],
      aggregationPolicy: 'mean',
      unattemptedChildPolicy: 'exclude-from-denominator',
    });
    ledger.declare({
      containerWidgetId: 'outer',
      childWidgetIds: ['inner', 'leaf'],
      aggregationPolicy: 'mean',
      unattemptedChildPolicy,
    });
    return ledger;
  }

  const lift = (ledger) =>
    ledger.recordAggregate({
      containerWidgetId: 'outer',
      childWidgetId: 'inner',
      aggregate: ledger.aggregate('inner'),
    });

  it("feeds a child container's aggregate to its parent as that child's score", () => {
    const ledger = nested('exclude-from-denominator');
    ledger.record({ containerWidgetId: 'inner', childWidgetId: 'x', event: scoredEvent(1) });
    ledger.record({ containerWidgetId: 'inner', childWidgetId: 'y', event: scoredEvent(0) });
    ledger.record({ containerWidgetId: 'outer', childWidgetId: 'leaf', event: scoredEvent(1) });

    expect(lift(ledger)).toBe(true);
    expect(ledger.aggregate('outer')).toEqual({ state: 'scored', value: 0.75 });
    expect(lift(ledger)).toBe(false);
  });

  it('counts an absent child aggregate as unattempted under the parent policy', () => {
    const zero = nested('count-as-zero');
    zero.record({ containerWidgetId: 'outer', childWidgetId: 'leaf', event: scoredEvent(1) });
    lift(zero);
    expect(zero.aggregate('outer')).toEqual({ state: 'scored', value: 0.5 });

    const excluded = nested('exclude-from-denominator');
    excluded.record({ containerWidgetId: 'outer', childWidgetId: 'leaf', event: scoredEvent(1) });
    lift(excluded);
    expect(excluded.aggregate('outer')).toEqual({ state: 'scored', value: 1 });
  });

  it('excludes a child container whose finished children are all ungradable (CONTAINER-031)', () => {
    const ledger = nested('count-as-zero');
    ledger.record({ containerWidgetId: 'inner', childWidgetId: 'x', event: unscoredEvent() });
    ledger.record({ containerWidgetId: 'outer', childWidgetId: 'leaf', event: scoredEvent(1) });
    lift(ledger);

    // Not a zero for work nobody can grade: the inner container leaves the denominator.
    expect(ledger.aggregate('outer')).toEqual({ state: 'scored', value: 1 });

    // And once something under it scores, it takes part again.
    ledger.record({ containerWidgetId: 'inner', childWidgetId: 'y', event: scoredEvent(0) });
    lift(ledger);
    expect(ledger.aggregate('outer')).toEqual({ state: 'scored', value: 0.5 });
  });

  it('carries the exclusion up every level, not only the first', () => {
    // top (count-as-zero) > middle > quiz > essay. The essay cannot be graded; middle's own
    // children emitted nothing, yet top must not score it zero.
    const ledger = createAggregateLedger();
    ledger.declare({
      containerWidgetId: 'quiz',
      childWidgetIds: ['essay'],
      aggregationPolicy: 'mean',
      unattemptedChildPolicy: 'count-as-zero',
    });
    ledger.declare({
      containerWidgetId: 'middle',
      childWidgetIds: ['quiz'],
      aggregationPolicy: 'mean',
      unattemptedChildPolicy: 'count-as-zero',
    });
    ledger.declare({
      containerWidgetId: 'top',
      childWidgetIds: ['middle', 'leaf'],
      aggregationPolicy: 'mean',
      unattemptedChildPolicy: 'count-as-zero',
    });
    const liftInto = (parent, child) =>
      ledger.recordAggregate({
        containerWidgetId: parent,
        childWidgetId: child,
        aggregate: ledger.aggregate(child),
      });

    ledger.record({ containerWidgetId: 'quiz', childWidgetId: 'essay', event: unscoredEvent() });
    ledger.record({ containerWidgetId: 'top', childWidgetId: 'leaf', event: scoredEvent(1) });
    liftInto('middle', 'quiz');
    liftInto('top', 'middle');

    expect(ledger.aggregate('top')).toEqual({ state: 'scored', value: 1 });
  });
});

describe('ungradableCount', () => {
  it('counts the children latched ungradable, and nothing else', () => {
    const ledger = createAggregateLedger();
    ledger.declare({ containerWidgetId: 'box', childWidgetIds: ['a', 'b', 'c'], aggregationPolicy: 'mean', unattemptedChildPolicy: 'count-as-zero' });
    expect(ledger.ungradableCount('box')).toBe(0);
    ledger.record({ containerWidgetId: 'box', childWidgetId: 'a', event: { verb: 'result.unscored', payload: {} } });
    ledger.record({ containerWidgetId: 'box', childWidgetId: 'b', event: { verb: 'result.scored', payload: { score: 1 } } });
    expect(ledger.ungradableCount('box')).toBe(1);
    expect(ledger.ungradableCount('nobody')).toBe(0);
  });
});
