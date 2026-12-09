// The cross-run merge rule, one assertion per row of the published table.
//
// WHY THIS FILE IS A TABLE AND NOT A LIST OF SENTENCES. The rule it checks is
// normative text — `spec/protocol/10-host-channel.md` §5, CHANNEL-022 — and it is
// normative precisely because "the two verdicts must agree" is ambiguous the moment
// one run reports `cantTell`, which a run under an uncooperative host legitimately
// will. A reader holding the specification open beside this file should be able to
// line the two up row by row. Prose could not be lined up with anything.
//
// THE THIRD OUTCOME IS THE ENTIRE POINT. Implemented as equality, the rule raises a
// false alarm on every observation the uncooperative host prevented. Implemented
// leniently, it absorbs the `pass`/`fail` divergence the double run exists to
// produce. Both errors are silent, and both would make a conformance claim mean
// something other than what a third party would predict from the published text.
//
// This spec lives in `test/` (singular). `packages/conformance/tests/` is the
// Playwright directory, and the root `vitest.config.ts` node project includes
// `packages/*/test/**/*.test.{js,ts}`. Nothing here needs a browser: the property
// under test is a fold over two arrays of plain objects.

import { describe, expect, it } from 'vitest';

import {
  A11Y_TIER_REQUIREMENT,
  DERIVED_FLOOR_MARGIN,
  verdictFor,
} from '../src/assertions/accessibility.js';
import { OUTCOMES } from '../src/assertions/support.js';
import { RUN_MERGE_RULE, mergeAcrossEngines, mergeAcrossRuns, summarise } from '../src/reporter.js';

/** The label the reference run carries everywhere in this file. */
const REFERENCE = 'a cooperative host';

/** The label the second run carries everywhere in this file. */
const OTHER = 'an uncooperative host';

/**
 * One result, in the three-field shape every assertion in this package returns.
 *
 * @param {string} requirementId
 * @param {'pass'|'fail'|'cantTell'} outcome
 * @param {string} [detail]
 * @returns {object}
 */
function entry(requirementId, outcome, detail = `${outcome} from a run`) {
  return { requirementId, outcome, detail };
}

/**
 * Merge one requirement's two outcomes and hand back the single merged result.
 *
 * @param {'pass'|'fail'|'cantTell'} reference
 * @param {'pass'|'fail'|'cantTell'} other
 * @returns {object}
 */
function mergePair(reference, other) {
  const merged = mergeAcrossRuns([
    { label: REFERENCE, results: [entry('CHANNEL-021', reference)] },
    { label: OTHER, results: [entry('CHANNEL-021', other)] },
  ]);
  expect(merged).toHaveLength(1);
  return merged[0];
}

describe('the published merge table, one assertion per row', () => {
  // THE FIVE ROWS OF THE SPECIFICATION'S TABLE, IN ITS OWN ORDER. The document's
  // `fail | anything` row covers three ordered combinations; each gets its own
  // assertion below rather than being asserted once and trusted, because "anything"
  // is exactly the kind of quantifier an implementation satisfies for two of three
  // values.

  it('pass and pass merge to pass — the requirement holds under both', () => {
    expect(mergePair('pass', 'pass').outcome).toBe('pass');
  });

  it('pass then fail merges to fail — the finding the double run exists to produce', () => {
    expect(mergePair('pass', 'fail').outcome).toBe('fail');
  });

  it('fail in the reference run merges to fail whatever the other run reported', () => {
    // All three, because CONFORM-008 says a violation observed is a violation
    // regardless of what happened afterwards, and "regardless" is a claim about the
    // whole set rather than about the case somebody happened to write a test for.
    expect(mergePair('fail', 'pass').outcome).toBe('fail');
    expect(mergePair('fail', 'fail').outcome).toBe('fail');
    expect(mergePair('fail', 'cantTell').outcome).toBe('fail');
  });

  it('pass and cantTell merge to cantTell — an unmade observation, not a divergence', () => {
    // Reporting `pass` here would exonerate the widget precisely to the extent the
    // uncooperative host prevented looking. That sentence is the prohibition this
    // plan carries, and this is the assertion that holds it.
    expect(mergePair('pass', 'cantTell').outcome).toBe('cantTell');
  });

  it('cantTell and cantTell merge to cantTell — nothing was observed either time', () => {
    expect(mergePair('cantTell', 'cantTell').outcome).toBe('cantTell');
  });

  it('cantTell then pass merges to cantTell — the rule is symmetric on that pair', () => {
    // ASSERTED EXPLICITLY BECAUSE THE TABLE READS AS THOUGH IT IS NOT. The document
    // writes the pair one way round only, with the cooperative run's column first, and
    // an implementation that read the columns as ordered would return `pass` here —
    // absorbing an unmade observation into a compliance in exactly the direction the
    // rule exists to forbid, and doing it only when the runs happened to be supplied
    // in the other order.
    expect(mergePair('cantTell', 'pass').outcome).toBe('cantTell');
  });

  it('cantTell then fail merges to fail, symmetrically with the row above it', () => {
    expect(mergePair('cantTell', 'fail').outcome).toBe('fail');
  });
});

describe('the rule is a value rather than a chain of conditionals', () => {
  it('RUN_MERGE_RULE is frozen and covers the closed three-value set exhaustively', () => {
    expect(Object.isFrozen(RUN_MERGE_RULE)).toBe(true);

    // Nine ordered pairs over three outcomes. A table with a hole in it is a table
    // whose missing row is decided by whatever the lookup does with `undefined`, and
    // that decision would be made silently and in the wrong place.
    expect(RUN_MERGE_RULE).toHaveLength(OUTCOMES.length * OUTCOMES.length);

    const seen = new Set();
    for (const row of RUN_MERGE_RULE) {
      expect(Object.isFrozen(row)).toBe(true);
      const [reference, other] = row.pair;
      expect(OUTCOMES).toContain(reference);
      expect(OUTCOMES).toContain(other);
      expect(OUTCOMES).toContain(row.merged);
      expect(typeof row.why, `the ${reference}/${other} row states no reason`).toBe('string');
      expect(row.why.length).toBeGreaterThan(0);
      const key = `${reference}+${other}`;
      expect(seen.has(key), `${key} appears twice in the table`).toBe(false);
      seen.add(key);
    }
  });

  it('every row of the table is the rule the merge actually applies', () => {
    // The table and the fold cannot disagree, because the fold is driven from the
    // table — and this is what proves that rather than assuming it. A rule published
    // as a value and then not used is worse than no published rule at all.
    for (const row of RUN_MERGE_RULE) {
      const [reference, other] = row.pair;
      expect(mergePair(reference, other).outcome, `${reference} + ${other}`).toBe(row.merged);
    }
  });
});

describe('a cross-run merge cannot lose a finding', () => {
  it('two results for one requirement from one run throw, naming the run and both outcomes', () => {
    let thrown;
    try {
      mergeAcrossRuns([
        {
          label: REFERENCE,
          results: [entry('CHANNEL-009', 'pass'), entry('CHANNEL-009', 'fail')],
        },
      ]);
    } catch (error) {
      thrown = error;
    }

    expect(
      thrown,
      'a duplicate result within one run was absorbed rather than refused. That is the ' +
        'silent overwrite review finding CR-01 recorded one level down, one level up.',
    ).toBeInstanceOf(Error);
    expect(thrown.message, 'the throw does not name the requirement').toContain('CHANNEL-009');
    expect(thrown.message, 'the throw does not name the run').toContain(REFERENCE);
    expect(thrown.message, 'the throw does not name the first outcome').toContain('pass');
    expect(thrown.message, 'the throw does not name the second outcome').toContain('fail');
  });

  it('a requirement present in only one run is carried through, never dropped', () => {
    const merged = mergeAcrossRuns([
      { label: REFERENCE, results: [entry('CHANNEL-009', 'pass'), entry('MODULE-010', 'fail')] },
      { label: OTHER, results: [entry('CHANNEL-009', 'pass')] },
    ]);

    const identifiers = merged.map((result) => result.requirementId);
    expect(identifiers).toContain('MODULE-010');

    const orphan = merged.find((result) => result.requirementId === 'MODULE-010');
    expect(orphan.outcome, 'the outcome of the only run that reported it').toBe('fail');
    expect(
      orphan.detail[OTHER],
      'the merged detail does not say that the other run never reported this requirement',
    ).toMatch(/did not report/i);
  });

  it('runs that saw the identical thing collapse to one detail rather than repeating it', () => {
    // NOT COSMETIC, AND THIS ASSERTION EXISTS SO IT IS NOT "SIMPLIFIED" AWAY. The
    // completion pass gives every unevaluated identifier the same 500-character
    // explanation, so a three-run report without this repeats it three times for each
    // of them — and the single entry that actually differs between the runs, which is
    // the whole product of a double run, is buried in the repetition. A finding nobody
    // can find in the output has not been reported.
    const same = 'only one pinned build was supplied, so coexistence was not exercised';
    const merged = mergeAcrossRuns([
      { label: REFERENCE, results: [entry('MODULE-017', 'cantTell', same)] },
      { label: OTHER, results: [entry('MODULE-017', 'cantTell', same)] },
    ]);
    expect(merged[0].detail).toBe(same);
  });

  it('the merged detail names which run produced which outcome, as an object', () => {
    const merged = mergePair('pass', 'cantTell');
    expect(
      typeof merged.detail,
      'the merged detail is a string, so which run saw what is a sentence a consumer has to ' +
        'parse rather than a field it can read',
    ).toBe('object');
    expect(Object.keys(merged.detail).sort()).toEqual([REFERENCE, OTHER].sort());
    expect(merged.detail[REFERENCE]).toContain('pass');
    expect(merged.detail[OTHER]).toContain('cantTell');
  });
});

describe('the merge is total, and its output is the closed set', () => {
  it('a single run is returned unchanged', () => {
    // The identity case, and it is load-bearing rather than pedantic: the command
    // line calls this on one run whenever neither comparison flag was passed, so a
    // fold that mangled the single-run case would change every ordinary run's output.
    const results = [entry('CHANNEL-001', 'pass'), entry('CHANNEL-004', 'cantTell')];
    expect(mergeAcrossRuns([{ label: REFERENCE, results }])).toEqual(results);
  });

  it('every merged outcome is a member of the three-value closed set', () => {
    // ANTI-VACUITY FOR `summarise`, WHICH INCREMENTS A FIXED THREE-KEY OBJECT. An
    // outcome outside the set would not throw there — it would produce a `NaN` total
    // in the human summary and a count nobody could reconcile.
    const merged = mergeAcrossRuns([
      {
        label: REFERENCE,
        results: OUTCOMES.map((outcome, index) => entry(`CHANNEL-00${index + 1}`, outcome)),
      },
      {
        label: OTHER,
        results: OUTCOMES.map((outcome, index) =>
          entry(`CHANNEL-00${index + 1}`, OUTCOMES[(index + 1) % OUTCOMES.length]),
        ),
      },
    ]);

    expect(merged).toHaveLength(OUTCOMES.length);
    for (const result of merged) expect(OUTCOMES).toContain(result.outcome);

    const { counts, total } = summarise(merged);
    expect(total).toBe(OUTCOMES.length);
    expect(counts.pass + counts.fail + counts.cantTell).toBe(OUTCOMES.length);
  });

  it('an empty list of runs merges to no results rather than throwing', () => {
    expect(mergeAcrossRuns([])).toEqual([]);
  });
});

describe('the accessibility tier folds its states into one result, and the merge proves it', () => {
  // WHY THIS BLOCK IS IN THIS FILE RATHER THAN BESIDE THE ASSERTION. The property is
  // not "the assertion returns an object" - it is that what the assertion returns
  // survives the fold the reporter puts every result through. `mergeAcrossEngines`
  // THROWS when one engine reports one identifier twice, and that throw was added
  // after a silent overwrite produced a `pass` and exit 0 for a widget the suite had
  // already failed (review finding CR-01). The tier analyses several states of one
  // widget, so it is the first assertion in this package with a real opportunity to
  // return two results for one identifier. A case that only inspected the assertion's
  // return value would pass whether or not the merge tolerated it.
  //
  // THE VALUE UNDER TEST IS THE REAL ONE. It comes from `verdictFor`, the function the
  // assertion actually terminates through, rather than from a hand-written object
  // shaped like its output - so a change to that function's return shape is a failure
  // here rather than a divergence nobody notices.

  /**
   * The empty conformant harness's passed-node count, measured.
   *
   * SIXTEEN, IDENTICAL ON CHROMIUM, FIREFOX AND WEBKIT, for both `harness.html` and
   * `frame.html`. It is written here as a NUMBER and not imported, because the tier
   * derives its floor from a fresh pre-mount analysis in every run rather than from a
   * constant - there is nothing to import, and that absence is the point. This value
   * exists so these cases grade against a floor of the size a real run produces.
   */
  const EMPTY_HARNESS_NODES = 16;

  /** The tier's states, as the assertion folds them before grading once. */
  const STATES = [
    'initial render',
    'after activating "Glucose" at ["webnubs-mcq#question","div > div:nth-of-type(1)"]',
    'after activating "Check answer" at ["webnubs-mcq#question","button.submit"]',
  ];

  /**
   * The tier's result for one engine, produced through the real verdict function.
   *
   * `contrastNodes` IS SUPPLIED AS A POSITIVE NUMBER AND NOT PARAMETERISED, because every
   * case in this block is about the FLOOR and the merge. `verdictFor` reports `cantTell`
   * when the contrast rule inspected nothing, so an observation that omitted the count
   * would send every case here down a branch none of them is asking about — and the
   * failures would read as though the floor had moved. `test/a11y-verdict.test.js` owns
   * that branch, including the `0` case that makes the check non-vacuous.
   *
   * @param {{violatingRules?: object[], passedNodes?: number, contrastNodes?: number}}
   *   [observation]
   * @returns {object}
   */
  const tierResult = ({ violatingRules = [], passedNodes = 121, contrastNodes = 12 } = {}) =>
    verdictFor(
      { violatingRules, incompleteRules: [], passedNodes, contrastNodes, statesReached: STATES },
      EMPTY_HARNESS_NODES + DERIVED_FLOOR_MARGIN,
    );

  it('the margin is a number, so the floor these cases grade against is one', () => {
    // ANTI-VACUITY, AND IT IS FIRST BECAUSE WITHOUT IT THIS WHOLE BLOCK IS A
    // DECORATION. `verdictFor` compares `passedNodes <= floor`, and `x <= NaN` is
    // false for every x - so a missing or misspelled margin makes the floor branch
    // unreachable and every case below reports `pass` for the wrong reason. Measured
    // once against an absent export: all three cases went green.
    expect(typeof DERIVED_FLOOR_MARGIN).toBe('number');
    expect(Number.isFinite(DERIVED_FLOOR_MARGIN)).toBe(true);
    expect(Number.isFinite(EMPTY_HARNESS_NODES + DERIVED_FLOOR_MARGIN)).toBe(true);
  });

  it('a widget that contributed nothing is graded cantTell against the derived floor', () => {
    // THE FLOOR IS LOAD-BEARING AND THIS IS WHERE THAT IS PROVED. A bare custom
    // element with an open shadow root and nothing in it measured 17 passed nodes on
    // all three engines against an empty harness's 16 - one node of contribution.
    // The margin has to put that on the cantTell side of the line while leaving a
    // minimal but real widget (measured 23) on the graded side.
    const nothing = tierResult({ passedNodes: EMPTY_HARNESS_NODES + 1 });
    expect(nothing.outcome).toBe('cantTell');

    const minimal = tierResult({ passedNodes: EMPTY_HARNESS_NODES + 7 });
    expect(minimal.outcome).toBe('pass');
  });

  it('the reference Flashcard rendering an empty wrapper is on the cantTell side', () => {
    // THE MEASUREMENT THAT MOVED THE MARGIN FROM FOUR TO FIVE, PINNED SO A REVERT IS
    // A RED TEST RATHER THAN A QUIET RETURN OF A FALSE PASS. We measured the
    // built Flashcard mounted the way `runProtocolSuite` mounts it - with no
    // configuration - at 21 passed nodes on all three engines, five above the empty
    // harness's 16. What it had rendered at that moment was one `div`, no text and no
    // focusable control, because `renderWidget()` returns an empty wrapper until a
    // configuration is assigned and this tier assigns none.
    //
    // At a margin of four the floor was 20 and this was graded `pass`. It is the exact
    // document the floor exists to refuse to grade, so five is the smallest margin that
    // tells the truth about it.
    const emptyWrapper = tierResult({ passedNodes: EMPTY_HARNESS_NODES + 5 });
    expect(
      emptyWrapper.outcome,
      'a widget contributing five nodes was graded rather than reported unmade, so the ' +
        'margin is back below five and the tier passes a render of nothing again',
    ).toBe('cantTell');
  });

  it('six nodes of contribution is graded, so the margin is pinned from above too', () => {
    // THE CONTROL FOR THE CASE ABOVE, AND WITHOUT IT THE MARGIN COULD BE RAISED
    // ARBITRARILY AND EVERY cantTell CASE HERE WOULD STILL PASS. The module's claim is
    // "a widget must contribute six nodes to be graded at all" - not five, and not
    // seven. This case is what makes the second half of that sentence assertable: at a
    // margin of six the floor is 22 and this contribution would be reported unmade.
    const smallestGraded = tierResult({ passedNodes: EMPTY_HARNESS_NODES + 6 });
    expect(
      smallestGraded.outcome,
      'the smallest contribution the module documents as gradeable was reported unmade, ' +
        'so the margin has risen past what was measured and real widgets are now unmeasured',
    ).toBe('pass');
  });

  it('one engine analysing three states still reports the identifier exactly once', () => {
    const results = [entry('MODULE-011', 'pass'), tierResult(), entry('FOCUS-001', 'pass')];

    const merged = mergeAcrossEngines([{ engine: 'chromium', results }]);

    const tier = merged.filter((result) => result.requirementId === A11Y_TIER_REQUIREMENT);
    expect(
      tier,
      'the tier reported its identifier more than once, so the merge kept one and the ' +
        'others are gone from the results file without a word',
    ).toHaveLength(1);
    expect(tier[0].outcome).toBe('pass');
    expect(tier[0].detail.statesReached).toStrictEqual(STATES);
  });

  it('three engines each reporting once merge worst-first into one entry', () => {
    const violation = [{ id: 'color-contrast', selectors: [[['webnubs-mcq', '.option']]] }];

    const merged = mergeAcrossEngines([
      { engine: 'chromium', results: [tierResult()] },
      { engine: 'firefox', results: [tierResult({ violatingRules: violation })] },
      { engine: 'webkit', results: [tierResult()] },
    ]);

    expect(merged).toHaveLength(1);
    expect(merged[0].requirementId).toBe(A11Y_TIER_REQUIREMENT);
    // Worst-first: a widget that fails on one of three supported engines has failed,
    // and contrast is precisely the measurement three engines may disagree about.
    expect(merged[0].outcome).toBe('fail');
    // The disagreement is itself the finding, so the detail names which engine said what.
    expect(Object.keys(merged[0].detail).sort()).toStrictEqual(['chromium', 'firefox', 'webkit']);
  });

  it('the guard is live: a tier that enumerated its states rather than folding them throws', () => {
    // THE CONTROL FOR THE TWO CASES ABOVE. Without it they assert that a merge of one
    // result yields one result, which is true of a merge that lost findings silently.
    // This is the arrangement the fold exists to prevent - one result per analysed
    // state - and it must be loud.
    const perState = STATES.map((state) =>
      verdictFor(
        { violatingRules: [], incompleteRules: [], passedNodes: 121, statesReached: [state] },
        16 + DERIVED_FLOOR_MARGIN,
      ),
    );

    expect(() => mergeAcrossEngines([{ engine: 'chromium', results: perState }])).toThrow(
      /reported twice by chromium/,
    );
  });
});
