// The learner's own ORDER reaching the target-specific branch.
//
// `test/browser/element.test.js` proves the widget EMITS the event. This proves the event
// ARRIVES — that `itemKind: 'ordering'` becomes `cmi.interactions.0.type = 'sequencing'` in a
// platform's data model, carrying the learner's arrangement as the comma-separated identifier list
// that type expects. D-09 is explicit that the first half alone does not discharge `WIDG-06`: a
// widget emitting a verb nothing downstream could project would satisfy every assertion in that
// file and deliver nothing.
//
// ══ THIS IS THE THIRD AND LAST OF THE THREE BRANCHES THIS PHASE LIGHTS UP ══
//
// Measured 2026-08-30, before this phase's first wave landed, `itemKind: 'choice'` was the only
// value ever passed to `recordEvent` ANYWHERE in this repository — the viewer's error-checking,
// no-LMS, commit-policy and over-budget tests, and the MCQ's own emission. Six of
// `ITEM_KIND_TO_TYPE`'s seven keys had never been read by anything, and the table is declared
// `const` rather than `export const`, so no test could iterate it to find that out. The Rating
// lit `rating -> likert`; the Short Answer lit `text-entry -> fill-in`; this file lights `ordering -> sequencing`.
//
// THE ARITHMETIC, STATED SO THE REMAINING GAP IS A NUMBER RATHER THAN A FEELING. With this plan
// complete, THREE of `TELEMETRY-009`'s seven `itemKind` values are emitted by a widget in this
// repository and reach their SCORM branch end to end — `rating`, `text-entry` and `ordering` —
// plus `choice`, which was already reached before the phase began. **Four of seven.** The three
// still unreached by any widget are `numeric`, `matching` and `other`.
//
// ══ WHAT IS DIFFERENT HERE, AND IT IS THE WHOLE REASON THIS FILE IS NOT A COPY ══
//
// Every projection asserted before this one carried a SINGLE value: an option id, a card id, a
// scale point, a typed string. This widget's `response` is the first payload in the project that
// is a LIST, and the first whose MEANING IS ITS ORDER rather than its membership. That changes
// what a wrong projection looks like: a list of the right identifiers in the wrong order is
// exactly as plausible, in a report, as a list in the right one, and nothing downstream could tell
// them apart. So the arrangement driven below deliberately differs from the content's declared
// order, and the assertion is about the LEARNER'S order rather than the author's.
//
// It is also the first widget in the line whose judgement can be `partial`, which is where this
// target's second documented lossy projection becomes visible in a data model.
//
// ══ THE TWO TRAPS, BOTH OF WHICH PRODUCE A PASSING TEST THAT PROVES NOTHING ══
//
// FIRST: NEVER ASSERT AGAINST THE ADAPTER'S RECORDING SINK. `createScorm12Adapter` holds
// `const sink = platform === null ? { events: [] } : null;` — it exists ONLY when no platform was
// found, and when it is non-null every `recordEvent` branch pushes the event and RETURNS BEFORE
// the projection runs. A test written against it therefore asserts the widget's emission a second
// time and never reaches the branch at all, which is precisely the test D-09 says does not
// discharge the requirement. Every assertion below reads `api.store`.
//
// SECOND: `cmi.interactions.*` IS WRITE-ONLY IN THE DOUBLE, BY DESIGN. `LMSGetValue` returns the
// empty string for it — the double deliberately models the PERMISSIVE platform, the one that hides
// an adapter's mistakes rather than reporting them. Read `api.store` directly; reading through the
// API would compare every expectation against `''` and fail for a reason that looks like a
// projection bug.

import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

import { createScorm12Adapter } from '../../../packages/telemetry-scorm12/src/index.js';
import { createFakeScorm12Api } from '../../../packages/telemetry-scorm12/test/fake-api.js';
import { scoreArrangement } from '../src/score.js';

const HERE = dirname(fileURLToPath(import.meta.url));
const ELEMENT_SOURCE = readFileSync(resolve(HERE, '../src/index.js'), 'utf8');

/**
 * The source with its comments removed, so a scan matches CODE and never the argument for it.
 *
 * NOT OPTIONAL ON THIS FILE, AND THE REASON IS MEASURABLE. `src/index.js`'s header contains the
 * sentence "`result.unscored` DOES NOT APPLY TO THIS WIDGET", written there deliberately because
 * the other two widgets in this phase both emit that verb and the absence had to be explained. A
 * scan of the RAW source for `result.unscored` therefore matches the very prose the widget was
 * required to write, and would report a widget emitting a verb it does not emit. Measured on this
 * file: `result.unscored` is present in the raw source and absent from the comment-stripped code.
 */
const ELEMENT_CODE = ELEMENT_SOURCE.replaceAll(/\/\*[\s\S]*?\*\//g, '').replaceAll(
  /\/\/[^\n]*/g,
  '',
);

/**
 * The separator this target's identifier-list grammar uses.
 *
 * ── WHAT IS VERIFIED AND WHAT IS ASSUMED, KEPT APART ──
 *
 * VERIFIED, from the adapter's own source: `renderResponse`'s array branch is
 * `response.map(String).join(',')`, and its docstring says in as many words that an array "becomes
 * the comma-separated identifier list this target's choice type specifies". That is a fact about
 * this repository and it is what the assertions below actually test.
 *
 * ASSUMED, and recorded as an assumption rather than presented as a finding: that a comma-separated
 * identifier list is the grammar SCORM 1.2 specifies for the `sequencing` interaction type
 * specifically. Research finding F-4 and Assumptions Log row A1 are explicit that this is inferred
 * BY SYMMETRY with the `choice` type, whose grammar is documented, and that it was NOT confirmed
 * against the primary run-time manual, which was not retrievable.
 *
 * SO THE SEPARATOR LIVES IN THIS CONSTANT AND NOWHERE ELSE. If the assumption turns out wrong, the
 * correction is this one line plus the adapter's own join — not a hunt through string literals in
 * a test file. Being wrong about it costs nothing else: no value is refused, truncated or altered
 * on account of it.
 */
const RESPONSE_SEPARATOR = ',';

/** The item the widget reports against, taken from `test/browser/fixture.js`'s `orderingConfig`. */
const ITEM_ID = 'brew-sequence';
const CONTENT_INSTANCE = 'instance-1';

/**
 * The author's own order — the target the score is measured against.
 *
 * Transcribed from the browser fixture rather than imported, because that fixture imports the
 * ELEMENT and this is a node test with no DOM. The anti-drift block below is what keeps the
 * transcription honest.
 */
const TARGET = Object.freeze(['step-boil', 'step-pour', 'step-wait', 'step-strain']);

/**
 * Four arrangements a learner can actually reach, named by what they are worth.
 *
 * REAL ARRANGEMENTS RATHER THAN PAYLOADS ASSEMBLED TO PRODUCE FOUR ANSWERS. Each score below is
 * computed by the widget's own `scoreArrangement` at drive time, so a change to the score model
 * moves these cases with it instead of leaving them asserting a number the widget stopped
 * producing. With four items the most pairs that can be inverted is six, which is what gives the
 * two interior cases small, checkable denominators.
 */
const ARRANGEMENTS = Object.freeze({
  /** Zero inversions of six. Exactly 1. */
  perfect: Object.freeze([...TARGET]),
  /** One inversion of six — the first two exchanged. Five sixths. */
  oneSwap: Object.freeze(['step-pour', 'step-boil', 'step-wait', 'step-strain']),
  /** Two inversions of six. Two thirds. */
  twoInversions: Object.freeze(['step-pour', 'step-wait', 'step-boil', 'step-strain']),
  /** Every pair inverted — the author's order reversed, which is also the STARTING order. */
  reversed: Object.freeze([...TARGET].reverse()),
});

/**
 * The score-to-judgement rule, transcribed from `WidgetClass.submitAttempt`.
 *
 * Exactly one is `correct`, exactly zero is `incorrect`, anything between is `partial`. The
 * endpoints are compared by IDENTITY rather than against a tolerance because `src/score.js` makes
 * them exact and argues why: `1 − 0` and `1 − 1` have no floating-point residue, and a tolerance
 * would accept `0.9999999` as a perfect answer.
 *
 * @param {number} score
 * @returns {string}
 */
function judgementFor(score) {
  if (score === 1) return 'correct';
  if (score === 0) return 'incorrect';
  return 'partial';
}

/**
 * A fresh double and an adapter wired straight to it.
 *
 * `findApi` IS INJECTED, so no window walk and no opener chain is involved. The API-discovery
 * algorithm has its own tests; putting it on this path would mean a change there could fail this
 * file for a reason that has nothing to do with projections.
 *
 * @param {object} [options]
 * @returns {{api: object, adapter: object}}
 */
function build(options = {}) {
  const api = createFakeScorm12Api();
  const adapter = createScorm12Adapter({
    findApi: () => api,
    contentInstanceId: CONTENT_INSTANCE,
    logger: { error: () => {}, warn: () => {}, info: () => {} },
    ...options,
  });
  return { api, adapter };
}

/**
 * Drive one complete ordering interaction, exactly as the element sequences it.
 *
 * `attempt.started` on the learner's first move, then the response and the scored result together
 * on submission. The score and the judgement are DERIVED here rather than passed in, by the same
 * two steps the element takes, so no case below can quietly assert a judgement the widget would
 * not have produced for the arrangement beside it.
 *
 * @param {ReadonlyArray<string>} arrangement The learner's order, as identifiers.
 * @param {object} [options]
 * @returns {{api: object, adapter: object, score: number, judgement: string}}
 */
function driveArrangement(arrangement, options = {}) {
  const { api, adapter } = build(options);
  const score = scoreArrangement([...arrangement], [...TARGET]);
  const judgement = judgementFor(score);

  adapter.recordEvent({ verb: 'attempt.started', payload: {} });
  adapter.recordEvent({
    verb: 'item.responded',
    payload: { itemId: ITEM_ID, itemKind: 'ordering', response: [...arrangement], judgement },
  });
  adapter.recordEvent({ verb: 'result.scored', payload: { score, complete: true } });

  return { api, adapter, score, judgement };
}

describe('the emission this file asserts against has not drifted from the element', () => {
  // Anti-drift, first, because everything below is written against a transcribed payload and a
  // transcription is only evidence while it still matches its source.

  it('still emits the ordering item kind from the element', () => {
    expect(ELEMENT_CODE).toContain("const ITEM_KIND = 'ordering'");
    expect(ELEMENT_CODE).toContain('itemKind: ITEM_KIND');
  });

  it('still sends the arrangement as an ARRAY and joins nothing into a string', () => {
    // THE PROPERTY THAT MAKES THIS UNIT OWE THE ADAPTER NO CHANGE AT ALL. Joining here would move
    // a target-specific decision into the neutral surface, which `TELEMETRY-017`'s rationale
    // forbids: a decision an adapter that knows the target can derive does not belong in an event
    // every widget author has to emit. A comma-joined string would also be LOSSY — nothing
    // downstream could tell an identifier containing a comma from two identifiers.
    //
    // AND THE LAYER THAT DOES JOIN IS NOW CLOSED, WHICH THIS NOTE USED TO LEAVE OPEN. This case
    // asserts only that the WIDGET does not join. `renderResponse` in the SCORM 1.2 adapter
    // still does, one layer later, and until `packages/telemetry-scorm12/test/
    // ambiguous-response.test.js` the ambiguity named above was recorded in a comment and
    // nowhere else. That file measures the collision, and the adapter now reports it at the
    // `item.responded` write site — writing the value unchanged, because escaping would put a
    // backslash into a grammar that has no escape. It is fixed there rather than here because
    // the loss belongs to one target's grammar and a widget must not encode it.
    expect(ELEMENT_CODE).toContain('const response = [...this.currentOrder()]');
    expect(ELEMENT_CODE).toContain('response,');
    expect(ELEMENT_CODE).not.toMatch(/response(?:\s*)\.join\(/);
    expect(ELEMENT_CODE).not.toMatch(/response: [^,\n]*\.join\(/);
  });

  it('still derives the three judgements by the rule this file transcribes', () => {
    expect(ELEMENT_CODE).toContain("let judgement = 'partial'");
    expect(ELEMENT_CODE).toContain("if (score === 1) judgement = 'correct'");
    expect(ELEMENT_CODE).toContain("else if (score === 0) judgement = 'incorrect'");
  });

  it('still emits result.scored and never result.unscored', () => {
    // `TELEMETRY-037` requires `result.unscored` of a widget whose result of record is final and
    // for which NO SCORE IS DERIVABLE. An ordering's score is derivable by construction — the
    // author declared the target — so this widget emits the scored result, and `TELEMETRY-038`
    // makes emitting both within one attempt a violation.
    //
    // SCANNED AGAINST THE COMMENT-STRIPPED CODE, and this assertion is the one that would fail
    // against the raw source: the element's header explains the absence in prose, naming the verb.
    expect(ELEMENT_CODE).toContain("this.record('result.scored'");
    expect(ELEMENT_CODE).not.toContain('result.unscored');
    expect(ELEMENT_SOURCE).toContain('result.unscored');
  });
});

describe('the ordering projection reaches the sequencing branch', () => {
  it('writes sequencing into cmi.interactions.0.type — the first execution of that branch', () => {
    // THE ASSERTION THIS PLAN EXISTS FOR. `ITEM_KIND_TO_TYPE.ordering` is `'sequencing'`, and
    // until this line ran nothing in this repository had ever read that key. See the file header
    // for the measurement and for the four-of-seven arithmetic.
    const { api } = driveArrangement(ARRANGEMENTS.oneSwap);

    expect(api.store.get('cmi.interactions.0.type')).toBe('sequencing');
  });

  it('carries the item alongside the sequencing type', () => {
    const { api } = driveArrangement(ARRANGEMENTS.oneSwap);

    expect(api.store.get('cmi.interactions.0.id')).toBe(ITEM_ID);
  });

  it('writes no weighting, because the payload carries none', () => {
    // `TELEMETRY-012` permits a weight and the adapter writes one only when the payload has a
    // numeric one. Asserted rather than assumed: an adapter that defaulted the field would put a
    // number in a report that no widget ever said.
    const { api } = driveArrangement(ARRANGEMENTS.oneSwap);

    expect(api.store.has('cmi.interactions.0.weighting')).toBe(false);
  });
});

describe('the LEARNER’S order survives as a comma-separated identifier list', () => {
  it('writes the arrangement in the order the learner made, not the order the author declared', () => {
    // THE CASE THE WHOLE FILE TURNS ON. `oneSwap` differs from `TARGET` in its first two members,
    // so an adapter — or a widget — that reported the AUTHOR'S order would produce a perfectly
    // well-formed record of an answer the learner did not give, and no reader of that report could
    // tell. Asserted against the learner's order AND asserted to differ from the author's, because
    // the second is what makes the first non-vacuous.
    const { api } = driveArrangement(ARRANGEMENTS.oneSwap);
    const written = api.store.get('cmi.interactions.0.student_response');

    expect(written).toBe(ARRANGEMENTS.oneSwap.join(RESPONSE_SEPARATOR));
    expect(written).toBe('step-pour,step-boil,step-wait,step-strain');
    expect(written).not.toBe(TARGET.join(RESPONSE_SEPARATOR));
  });

  it('writes every identifier exactly once, in position, with nothing added or dropped', () => {
    // Split back apart on the separator, so the claim is about the LIST rather than about a string
    // that happens to contain the right substrings. A projection that dropped a member, or that
    // wrote the array's `toString`, would produce something that still contains every identifier.
    const { api } = driveArrangement(ARRANGEMENTS.twoInversions);
    const written = api.store.get('cmi.interactions.0.student_response');

    expect(written.split(RESPONSE_SEPARATOR)).toEqual([...ARRANGEMENTS.twoInversions]);
    expect(written.split(RESPONSE_SEPARATOR)).toHaveLength(TARGET.length);
    expect(new Set(written.split(RESPONSE_SEPARATOR)).size).toBe(TARGET.length);
    expect(written).not.toContain('[object');
  });

  it('writes the reversed arrangement as a different list from the perfect one', () => {
    // ANTI-VACUITY FOR THE TWO CASES ABOVE. "The store holds this string" is also true of a store
    // that held everything; two arrangements over the SAME four identifiers producing two
    // different records is what makes the projection order-sensitive rather than merely present.
    const perfect = driveArrangement(ARRANGEMENTS.perfect);
    const reversed = driveArrangement(ARRANGEMENTS.reversed);

    const a = perfect.api.store.get('cmi.interactions.0.student_response');
    const b = reversed.api.store.get('cmi.interactions.0.student_response');

    expect(a).not.toBe(b);
    expect(a.split(RESPONSE_SEPARATOR).sort()).toEqual(b.split(RESPONSE_SEPARATOR).sort());
  });
});

describe('partial projects onto wrong, which is this target’s second documented lossy projection', () => {
  // ⚠️ NOT A DEFECT, AND THE CITATION IS HERE SO THE NEXT READER DOES NOT FILE IT AS ONE.
  // `JUDGEMENT_TO_RESULT`'s own header in `packages/telemetry-scorm12/src/index.js` states the
  // choice in full: "`TELEMETRY-010` defines `partial`; SCORM 1.2's result vocabulary has no
  // equivalent, and the only two candidates are the wrong verdict or a decimal. The decimal is
  // rejected because the neutral event carries no fraction to put in it — `weight` is an item's
  // relative contribution and explicitly not a score — so producing one would mean inventing a
  // number and recording it as if the widget had said it. The wrong verdict is chosen instead: it
  // loses information, which is what a lossy projection does, rather than fabricating it."
  //
  // The alternative is worse in a way that is easy to miss: a fabricated decimal is INDISTINGUISH-
  // ABLE, in a report, from a number a widget really reported. A lost distinction can at least be
  // recognised as lost.

  it('partial projects to wrong for an arrangement scoring strictly between 0 and 1', () => {
    const { api, score, judgement } = driveArrangement(ARRANGEMENTS.oneSwap);

    expect(score).toBeGreaterThan(0);
    expect(score).toBeLessThan(1);
    expect(judgement).toBe('partial');
    expect(api.store.get('cmi.interactions.0.result')).toBe('wrong');
  });

  it('partial projects onto the SAME value a fully wrong answer projects onto — that is the loss', () => {
    // THE THREE-WAY MAPPING IN ONE PLACE, INCLUDING THE COLLISION. A learner five sixths of the
    // way there and a learner who reversed the whole sequence land on one word, and after this
    // line nothing downstream can tell them apart. Written as an explicit equality rather than as
    // two separate assertions, because the equality IS the finding.
    const nearlyRight = driveArrangement(ARRANGEMENTS.oneSwap);
    const entirelyWrong = driveArrangement(ARRANGEMENTS.reversed);
    const right = driveArrangement(ARRANGEMENTS.perfect);

    expect(nearlyRight.judgement).toBe('partial');
    expect(entirelyWrong.judgement).toBe('incorrect');
    expect(right.judgement).toBe('correct');

    expect(right.api.store.get('cmi.interactions.0.result')).toBe('correct');
    expect(nearlyRight.api.store.get('cmi.interactions.0.result')).toBe('wrong');
    expect(entirelyWrong.api.store.get('cmi.interactions.0.result')).toBe('wrong');

    // The collision, said outright.
    expect(nearlyRight.api.store.get('cmi.interactions.0.result')).toBe(
      entirelyWrong.api.store.get('cmi.interactions.0.result'),
    );
    // AND THE SCORE IS WHERE THE DISTINCTION SURVIVES. The interaction result loses it; the
    // gradebook keeps it. That is the whole reason the loss is acceptable rather than merely
    // tolerated, and it would stop being true if anything ever collapsed the two.
    expect(nearlyRight.api.store.get('cmi.core.score.raw')).not.toBe(
      entirelyWrong.api.store.get('cmi.core.score.raw'),
    );
  });
});

describe('the scored result reaches the gradebook under the adapter’s rounding', () => {
  it('rounds an interior score DOWN and another interior score UP, from real arrangements', () => {
    // THE ROUNDING ASSERTED EXPLICITLY, BECAUSE A SCORE MODEL PRODUCING QUOTIENTS OF SMALL
    // INTEGERS MEETING A ROUNDING RULE IS WHERE AN OFF-BY-ONE LIVES. Both directions are driven
    // from arrangements a learner can reach on the four-item fixture:
    //
    //   one inversion of six  -> 5/6 -> 83.333… -> 83   (down)
    //   two inversions of six -> 4/6 -> 66.666… -> 67   (up)
    //
    // A rule swapped for round-half-to-even, or a truncation, is a one-word edit no type checker
    // and no reviewer would catch, and it would shift scores silently across every report already
    // written. The `up` case is what a truncation would fail.
    const down = driveArrangement(ARRANGEMENTS.oneSwap);
    const up = driveArrangement(ARRANGEMENTS.twoInversions);

    expect(down.score).toBeCloseTo(5 / 6, 12);
    expect(up.score).toBeCloseTo(4 / 6, 12);

    expect(down.api.store.get('cmi.core.score.raw')).toBe('83');
    expect(up.api.store.get('cmi.core.score.raw')).toBe('67');
    // Said the other way, so the direction of each is part of the assertion rather than a
    // coincidence of two literals.
    expect(Number(down.api.store.get('cmi.core.score.raw'))).toBeLessThan(down.score * 100);
    expect(Number(up.api.store.get('cmi.core.score.raw'))).toBeGreaterThan(up.score * 100);
  });

  it('writes the endpoints exactly, with the scale alongside them', () => {
    const perfect = driveArrangement(ARRANGEMENTS.perfect);
    const reversed = driveArrangement(ARRANGEMENTS.reversed);

    expect(perfect.api.store.get('cmi.core.score.raw')).toBe('100');
    expect(reversed.api.store.get('cmi.core.score.raw')).toBe('0');
    // Written on every projection, so a reader of the record knows what scale the raw score is on
    // rather than assuming a percentage.
    expect(perfect.api.store.get('cmi.core.score.max')).toBe('100');
    expect(perfect.api.store.get('cmi.core.score.min')).toBe('0');
  });

  it('passes only a fully correct attempt when no threshold was declared anywhere', () => {
    // `DEFAULT_PASS_THRESHOLD` is 1, and the adapter falls back to it when the content declared no
    // threshold and the platform's mastery value is empty. THE CONSEQUENCE IS WORTH STATING RATHER
    // THAN LEAVING TO BE DISCOVERED FROM A REPORT: this widget carries partial credit, and under
    // the default threshold every partial attempt is nonetheless `failed`. The score keeps the
    // distinction; the status does not.
    const perfect = driveArrangement(ARRANGEMENTS.perfect);
    const nearlyRight = driveArrangement(ARRANGEMENTS.oneSwap);

    expect(perfect.api.store.get('cmi.core.lesson_status')).toBe('passed');
    expect(nearlyRight.api.store.get('cmi.core.lesson_status')).toBe('failed');
  });

  it('passes a partial attempt when the content declares a threshold it clears', () => {
    // D-04 gives content the authority. The same arrangement that failed above passes here with
    // nothing changed but the threshold — which is what makes the case above a statement about the
    // DEFAULT rather than about partial credit being unreachable.
    const nearlyRight = driveArrangement(ARRANGEMENTS.oneSwap, { passThreshold: 0.75 });

    expect(nearlyRight.api.store.get('cmi.core.lesson_status')).toBe('passed');
    expect(nearlyRight.api.store.get('cmi.core.score.raw')).toBe('83');
    // The interaction result is unchanged, because the threshold is an attempt-level judgement and
    // the item-level one is the widget's. `TELEMETRY-015` keeps the two from collapsing.
    expect(nearlyRight.api.store.get('cmi.interactions.0.result')).toBe('wrong');
  });
});

describe('the harness reports the projection rather than agreeing with everything', () => {
  it('projects choice to choice through the same harness — the control probe', () => {
    // ANTI-VACUITY. Every assertion above has the form "the store holds this value", which a store
    // that held everything would also satisfy. Driving a DIFFERENT itemKind through the identical
    // harness and getting a DIFFERENT type is what makes a passing `sequencing` a fact about the
    // projection rather than a fact about the double.
    //
    // `choice` is the right control precisely because it is the one branch that was already
    // exercised before this phase: if this probe ever disagrees with the rest of the repository,
    // the harness is wrong rather than the projection. It also drives the same ARRAY branch of
    // `renderResponse`, so the separator is exercised under a second type.
    const { api, adapter } = build();

    adapter.recordEvent({ verb: 'attempt.started', payload: {} });
    adapter.recordEvent({
      verb: 'item.responded',
      payload: { itemId: 'q1', itemKind: 'choice', response: ['a', 'b'], judgement: 'correct' },
    });

    expect(api.store.get('cmi.interactions.0.type')).toBe('choice');
    expect(api.store.get('cmi.interactions.0.result')).toBe('correct');
    expect(api.store.get('cmi.interactions.0.student_response')).toBe(
      ['a', 'b'].join(RESPONSE_SEPARATOR),
    );
  });

  it('does not read interactions back through the API, which is write-only by design', () => {
    // Records the trap as a behaviour rather than as a comment. `LMSGetValue` returns `''` for
    // every interaction element, so a future author who "simplifies" the assertions above to read
    // through the API gets a green run of nothing — this is what tells them why.
    const { api } = driveArrangement(ARRANGEMENTS.oneSwap);

    expect(api.LMSGetValue('cmi.interactions.0.type')).toBe('');
    expect(api.store.get('cmi.interactions.0.type')).toBe('sequencing');
  });
});
