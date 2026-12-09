// The three-way outcome mapping (D-08), one assertion per branch.
//
// WHY THIS IS A PURE-FUNCTION TEST AND NOT A BROWSER ONE. `verdictFor` decides what a
// conformance run CLAIMS, and a claim is the artifact a third party reads. Reaching those
// branches through a real analysis would mean manufacturing a widget that violates a rule,
// another that renders too little markup, and a third that makes axe report incomplete —
// three fixtures whose behaviour is a property of axe rather than of this repository, and
// which would drift with every dependency bump. Manufactured observations put a known value
// on the other side of every branch and keep the test about the mapping.
//
// WHY THE SECOND BLOCK EXISTS. The first block asserts the table. The second asserts that
// the function DISCRIMINATES — every outcome named explicitly, including the ordering case
// where a below-floor node count accompanied by a violation must still return `fail`. An
// assertion that has never been seen to fail is a function that returns pass, and this
// repository has found that failure class more than once.
//
// This spec lives in `test/` (singular). `packages/conformance/tests/` is the Playwright
// directory, and the root `vitest.config.ts` node project includes
// `packages/*/test/**/*.test.{js,ts}`.

import { describe, expect, it } from 'vitest';

import { A11Y_TIER_REQUIREMENT, verdictFor } from '../src/assertions/accessibility.js';
import { OUTCOMES } from '../src/assertions/support.js';

/** The floor every case below is measured against. Its value is arbitrary; its role is not. */
const FLOOR = 30;

/**
 * One violating rule, carrying an impact grade the function under test must ignore.
 *
 * THE GRADE IS SUPPLIED PRECISELY BECAUSE NOTHING SHOULD READ IT. A fixture with no
 * `impact` field would let an impact comparison sneak in and pass every case here by
 * reading `undefined` and finding it falsy.
 *
 * @param {string} id
 * @param {string} impact
 * @param {string[]} [selectors]
 * @returns {{id: string, impact: string, selectors: string[]}}
 */
const violating = (id, impact, selectors = [`#${id}`]) => ({ id, impact, selectors });

/**
 * An observation, with every field defaulted to the shape of a clean, well-made run.
 *
 * `contrastNodes` DEFAULTS TO A POSITIVE NUMBER BECAUSE A WELL-MADE RUN HAS ONE. It is the
 * count of nodes `color-contrast` inspected, and a run in which that rule examined nothing is
 * not a clean run — it is a run that did not check the thing this tier names as its reason
 * for running on three engines. The cases below that omit it are asserting the other branch.
 *
 * @param {Partial<{violatingRules: object[], incompleteRules: string[], passedNodes: number,
 *   contrastNodes: number|null, statesReached: string[]}>} [overrides]
 * @returns {object}
 */
const observation = (overrides = {}) => ({
  violatingRules: [],
  incompleteRules: [],
  passedNodes: FLOOR + 1,
  contrastNodes: 9,
  statesReached: ['initial'],
  ...overrides,
});

describe('the D-08 outcome mapping, one assertion per branch', () => {
  it('fails on a violation at the lowest impact grade there is', () => {
    const verdict = verdictFor(
      observation({ violatingRules: [violating('region', 'minor')] }),
      FLOOR,
    );

    expect(verdict.outcome).toBe('fail');
  });

  it('fails on a violation at the highest impact grade there is', () => {
    const verdict = verdictFor(
      observation({ violatingRules: [violating('label', 'critical')] }),
      FLOOR,
    );

    expect(verdict.outcome).toBe('fail');
  });

  it('reports the same outcome at every impact grade, because there is no threshold', () => {
    // THE GRADES ARE ASSERTED AS A SET RATHER THAN INDIVIDUALLY. A threshold implemented
    // anywhere in the function would split this list, and the split would be invisible to a
    // test that only ever supplied one grade.
    const outcomes = ['minor', 'moderate', 'serious', 'critical'].map(
      (impact) =>
        verdictFor(observation({ violatingRules: [violating('x', impact)] }), FLOOR).outcome,
    );

    expect(outcomes).toEqual(['fail', 'fail', 'fail', 'fail']);
  });

  it('carries the violating rules and their selectors into the detail', () => {
    const verdict = verdictFor(
      observation({
        violatingRules: [violating('color-contrast', 'serious', ['.stem', '.option-label'])],
      }),
      FLOOR,
    );

    expect(verdict.detail.violations).toHaveLength(1);
    expect(verdict.detail.violations[0].selectors).toEqual(['.stem', '.option-label']);
  });

  it('passes on a clean run above the floor, and says how much it looked at', () => {
    const verdict = verdictFor(
      observation({ passedNodes: 120, statesReached: ['initial', 'answered'] }),
      FLOOR,
    );

    // E8 EMPTY: A RUN THAT FOUND NOTHING REPORTS SOMETHING. Silence is not a result
    // (CONFORM-006); a `pass` that does not say how much was inspected is a claim nobody
    // can size.
    expect(verdict.outcome).toBe('pass');
    expect(verdict.detail.passedNodes).toBe(120);
    expect(verdict.detail.statesReached).toEqual(['initial', 'answered']);
  });

  it('cannot tell at exactly the floor, and names both numbers in a sentence', () => {
    const verdict = verdictFor(observation({ passedNodes: FLOOR }), FLOOR);

    expect(verdict.outcome).toBe('cantTell');
    expect(verdict.detail.why).toContain(String(FLOOR));
    // A SENTENCE, NOT A CODE. The detail is what a developer reads to find out why a run
    // concluded nothing, and "below floor" sends them to read this function's source.
    expect(verdict.detail.why).toMatch(/inspected .* nodes/);
    expect(verdict.detail.why.length).toBeGreaterThan(80);
  });

  it('passes at one node above the floor, so the comparison boundary is pinned', () => {
    // THE OTHER HALF OF THE BOUNDARY. With only the case above, an off-by-one in the
    // comparison would shift a verdict rather than fail a test — every run near the floor
    // would quietly change outcome and nothing would say so.
    const verdict = verdictFor(observation({ passedNodes: FLOOR + 1 }), FLOOR);

    expect(verdict.outcome).toBe('pass');
  });

  it('cannot tell below the floor, however far below', () => {
    const verdict = verdictFor(observation({ passedNodes: 0 }), FLOOR);

    expect(verdict.outcome).toBe('cantTell');
  });

  it('cannot tell when the engine reported incomplete, and carries the rule ids', () => {
    const verdict = verdictFor(
      observation({ passedNodes: 120, incompleteRules: ['color-contrast', 'aria-hidden-focus'] }),
      FLOOR,
    );

    // E8 PARTIAL: A PARTIALLY-MADE OBSERVATION IS NEVER ROUNDED UP. `pass` here would
    // exonerate a widget precisely to the extent that the engine failed to look at it.
    expect(verdict.outcome).toBe('cantTell');
    expect(verdict.detail.incomplete).toEqual(['color-contrast', 'aria-hidden-focus']);
  });

  it('cannot tell when the contrast rule inspected ZERO nodes, which is what a raw run reports', () => {
    // ── THE CASE THAT MAKES THE CHECK NON-VACUOUS, AND THE ONE TO READ BEFORE CHANGING IT ──
    //
    // Measured against the committed harness on chromium, firefox and webkit:
    // under the RAW reporter every REGISTERED rule gets an array entry whether or not it
    // applied, so `color-contrast` on a page it inspected nothing in comes back `0` and NOT
    // `null`. A guard written as `contrastNodes !== null` is therefore TRUE ON EVERY RAW RUN
    // EVER MADE — it would satisfy the null case below, satisfy every other case in this
    // file, and gate nothing at all.
    //
    // This case is the one that fails against that spelling. If it is ever seen to go red
    // alongside a diff that rewrote the branch as a presence check, the branch is the defect
    // and this case is the reason it was caught.
    const verdict = verdictFor(observation({ contrastNodes: 0, passedNodes: 200 }), FLOOR);

    expect(verdict.outcome).toBe('cantTell');
    expect(verdict.detail.why).toContain('color-contrast');
    expect(verdict.detail.why.length).toBeGreaterThan(80);
  });

  it('cannot tell when no state produced a contrast entry at all', () => {
    const verdict = verdictFor(observation({ contrastNodes: null, passedNodes: 200 }), FLOOR);

    expect(verdict.outcome).toBe('cantTell');
    // THE TWO SENTENCES DIFFER, because the two facts do. `0` says the rule ran and looked
    // at nothing; `null` says it never ran. A reader of a `cantTell` is entitled to which.
    expect(verdict.detail.why).toContain('no entry');
  });

  it('cannot tell when the fold dropped the contrast count entirely', () => {
    // A CALLER THAT FORGOT THE FIELD HAS NOT ESTABLISHED THAT CONTRAST WAS CHECKED. Reading
    // an absent field as "checked" is exactly how this value came to be computed on every
    // analysis, carried through two return shapes, and read by nothing.
    const withoutContrast = observation({ passedNodes: 200 });
    delete withoutContrast.contrastNodes;

    expect(verdictFor(withoutContrast, FLOOR).outcome).toBe('cantTell');
  });

  it('passes at exactly one inspected contrast node, so that boundary is pinned too', () => {
    const verdict = verdictFor(observation({ contrastNodes: 1, passedNodes: 200 }), FLOOR);

    expect(verdict.outcome).toBe('pass');
  });

  it('fails, not cantTell, when a violation accompanies an unmade contrast check', () => {
    // THE ORDERING, ONE BRANCH FURTHER DOWN. `CONFORM-008` reserves `fail` for an OBSERVED
    // violation, and a thin analysis that nonetheless observed one still observed it.
    const verdict = verdictFor(
      observation({ violatingRules: [violating('label', 'critical')], contrastNodes: 0 }),
      FLOOR,
    );

    expect(verdict.outcome).toBe('fail');
  });

  it('reports the contrast count in the detail of every branch, including a pass', () => {
    // A `pass` THAT DOES NOT SAY WHETHER CONTRAST WAS CHECKED IS A CLAIM NOBODY CAN SIZE,
    // which is the same argument `passedNodes` is in the detail for.
    expect(verdictFor(observation({ contrastNodes: 14 }), FLOOR).detail.contrastNodes).toBe(14);
    expect(verdictFor(observation({ contrastNodes: 0 }), FLOOR).detail.contrastNodes).toBe(0);
    expect(verdictFor(observation({ contrastNodes: null }), FLOOR).detail.contrastNodes).toBe(null);
  });

  it('returns exactly the three result fields whichever branch ran', () => {
    const branches = [
      observation({ violatingRules: [violating('region', 'minor')] }),
      observation({ passedNodes: 0 }),
      observation({ contrastNodes: 0 }),
      observation({ incompleteRules: ['color-contrast'] }),
      observation(),
    ];

    for (const input of branches) {
      const verdict = verdictFor(input, FLOOR);
      expect(Object.keys(verdict).sort()).toEqual(['detail', 'outcome', 'requirementId']);
      expect(verdict.requirementId).toBe(A11Y_TIER_REQUIREMENT);
      expect(OUTCOMES).toContain(verdict.outcome);
    }
  });

  it('reports one result object however many states it folded', () => {
    // `mergeAcrossEngines` THROWS WHEN ONE ENGINE REPORTS ONE IDENTIFIER TWICE, and the
    // driver analyses several states of the widget. So the states are folded into a single
    // result before the verdict is taken. One result per state would be a collision, and
    // the collision throw exists because a silent overwrite once produced `pass` and exit 0
    // for a widget the suite had already failed.
    const verdict = verdictFor(
      observation({ statesReached: ['initial', 'answered', 'incorrect', 'retried'] }),
      FLOOR,
    );

    expect(Array.isArray(verdict)).toBe(false);
    expect(verdict.requirementId).toBe(A11Y_TIER_REQUIREMENT);
    expect(verdict.detail.statesReached).toHaveLength(4);
  });

  it('carries a long selector and a long rule id verbatim, never abbreviated', () => {
    // E8 LONG-TEXT. A shortened selector is one a developer cannot paste into a console,
    // which makes the finding a report of a problem rather than a route to it.
    const longSelector = `${'.deeply > '.repeat(40)}.nested-target`;
    const verdict = verdictFor(
      observation({ violatingRules: [violating('color-contrast', 'serious', [longSelector])] }),
      FLOOR,
    );

    expect(verdict.detail.violations[0].selectors[0]).toBe(longSelector);
  });
});

describe('anti-vacuity: every branch has been seen to fire, by name', () => {
  it('produces all three outcomes across four manufactured observations', () => {
    // WITHOUT THIS, A FUNCTION THAT RETURNED `pass` FOR EVERY INPUT WOULD SATISFY ANY CASE
    // ABOVE THAT ONLY ASSERTED A FIELD EXISTS. Each outcome is named here, so the mapping is
    // shown to DISCRIMINATE rather than merely to return something of the right shape.
    const named = {
      violation: verdictFor(observation({ violatingRules: [violating('label', 'minor')] }), FLOOR)
        .outcome,
      belowFloor: verdictFor(observation({ passedNodes: 4 }), FLOOR).outcome,
      contrastUnmade: verdictFor(observation({ contrastNodes: 0 }), FLOOR).outcome,
      incomplete: verdictFor(observation({ incompleteRules: ['color-contrast'] }), FLOOR).outcome,
      clean: verdictFor(observation({ passedNodes: 200 }), FLOOR).outcome,
    };

    expect(named).toEqual({
      violation: 'fail',
      belowFloor: 'cantTell',
      contrastUnmade: 'cantTell',
      incomplete: 'cantTell',
      clean: 'pass',
    });
    expect(new Set(Object.values(named))).toEqual(new Set(['fail', 'cantTell', 'pass']));
  });

  it('fails, not cantTell, when a violation accompanies a below-floor node count', () => {
    // THE ORDERING CASE, AND IT IS THE ONE THAT MATTERS MOST. `CONFORM-008` reserves `fail`
    // for an OBSERVED violation, and this run observed one. Checking the floor first would
    // discard a real finding on the grounds that the analysis was thin — a silent downgrade
    // from `fail` to `cantTell`, which is the direction that makes a suite greener as it
    // gets less able to see.
    const verdict = verdictFor(
      observation({ violatingRules: [violating('label', 'critical')], passedNodes: 0 }),
      FLOOR,
    );

    expect(verdict.outcome).toBe('fail');
  });

  it('fails, not cantTell, when a violation accompanies an incomplete rule', () => {
    const verdict = verdictFor(
      observation({
        violatingRules: [violating('label', 'minor')],
        incompleteRules: ['color-contrast'],
      }),
      FLOOR,
    );

    expect(verdict.outcome).toBe('fail');
  });

  it('cannot tell, not pass, when a below-floor count accompanies no findings at all', () => {
    // The other silent direction. A run that inspected almost nothing reports no violations,
    // and that report is character-for-character the report of a clean pass.
    const verdict = verdictFor(observation({ passedNodes: 1 }), FLOOR);

    expect(verdict.outcome).toBe('cantTell');
  });

  it('prefers the floor to the incomplete branch, so a thin run is described as thin', () => {
    // Both branches say `cantTell`, so the outcome alone cannot show which fired. The DETAIL
    // can, and it is what a developer reads: "the engine could not decide two rules" sends
    // them somewhere different from "the analysis inspected four nodes".
    const verdict = verdictFor(
      observation({ passedNodes: 2, incompleteRules: ['color-contrast'] }),
      FLOOR,
    );

    expect(verdict.outcome).toBe('cantTell');
    expect(verdict.detail.why).toBeDefined();
    expect(verdict.detail.incomplete).toBeUndefined();
  });

  it('zero, one and many violations land on one identifier with a growing detail', () => {
    // E8 ZERO-ONE-MANY. Many findings must not become many results: the identifier is one,
    // and the details are what grow.
    const zero = verdictFor(observation({ passedNodes: 200 }), FLOOR);
    const one = verdictFor(observation({ violatingRules: [violating('label', 'minor')] }), FLOOR);
    const many = verdictFor(
      observation({
        violatingRules: [
          violating('label', 'minor'),
          violating('region', 'moderate'),
          violating('color-contrast', 'serious'),
        ],
      }),
      FLOOR,
    );

    expect(zero.outcome).toBe('pass');
    expect(zero.detail.passedNodes).toBe(200);
    expect(one.outcome).toBe('fail');
    expect(one.detail.violations).toHaveLength(1);
    expect(many.outcome).toBe('fail');
    expect(many.detail.violations).toHaveLength(3);

    for (const verdict of [zero, one, many]) {
      expect(verdict.requirementId).toBe(A11Y_TIER_REQUIREMENT);
    }
  });
});
