// D-08's arithmetic, asserted at the two endpoints, at the floor, and everywhere in between.
//
// The endpoints are compared by IDENTITY and the interior by TOLERANCE, and the split is the
// point rather than an inconsistency. `totalCorrect / totalCorrect` is exactly 1 for every
// integer count and the floor produces a positive zero, so a `toBeCloseTo` at the endpoints
// would accept 0.9999999 and 1.0000001 as passing marks — which is the difference between a
// learner who got everything right and one who did not. Interior values are quotients of
// small integers and are compared with a stated precision, because asserting 2/3 by identity
// is asserting a property of IEEE-754 rather than a property of the formula.
//
// THE SELECT-EVERYTHING CASE IS ASSERTED ON THREE DIFFERENT SHAPES, INCLUDING THE ONE WHERE
// IT DOES NOT SCORE ZERO. "Selecting everything scores zero" is true of every question with
// at least as many distractors as keys and false of a question with more keys than
// distractors, where it scores `(keys − distractors) / keys`. Asserting only the first would
// leave this file agreeing with a sentence rather than with the formula, and would make a
// future "fix" that clamps the whole-set selection to zero look correct — it would put a
// cliff in the middle of the scale. Both are here, and the third case names the property
// that IS unconditional.
//
// The sweep at the end is not decoration. It is the only assertion here that covers inputs
// nobody thought to name: every subset of a five-option question, 32 of them, each asserted
// to land in the unit interval. A formula that produced a negative number for one particular
// mix of right and wrong answers would pass every named case above and fail here.

import { describe, expect, it } from 'vitest';
import { scoreSelection } from '../src/score.js';

/**
 * The ordinary shape: one key, three distractors. Selecting everything scores
 * `(1 − 3) / 1 = −2` before the floor, so this is the fixture on which removing the floor
 * produces a negative score rather than merely a different one.
 */
const ONE_OF_FOUR = Object.freeze([
  { id: 'a', label: 'A', correct: true },
  { id: 'b', label: 'B', correct: false },
  { id: 'c', label: 'C', correct: false },
  { id: 'd', label: 'D', correct: false },
]);

/**
 * Two keys, two distractors. Break-even sits at one of each, and the smallest positive score
 * the formula can produce here is one half.
 */
const TWO_OF_FOUR = Object.freeze([
  { id: 'a', label: 'A', correct: true },
  { id: 'b', label: 'B', correct: true },
  { id: 'c', label: 'C', correct: false },
  { id: 'd', label: 'D', correct: false },
]);

/**
 * Three keys, two distractors. Thirds are reachable, so the tolerance comparison has
 * something to say — and this is the shape where selecting everything does NOT score zero.
 */
const THREE_OF_FIVE = Object.freeze([
  { id: 'a', label: 'A', correct: true },
  { id: 'b', label: 'B', correct: true },
  { id: 'c', label: 'C', correct: true },
  { id: 'd', label: 'D', correct: false },
  { id: 'e', label: 'E', correct: false },
]);

const idsOf = (options) => options.map((option) => option.id);

describe('scoreSelection — the endpoints, exactly', () => {
  it('scores a fully correct selection exactly 1, compared by identity', () => {
    expect(scoreSelection(['a', 'b', 'c'], THREE_OF_FIVE)).toBe(1);
    expect(scoreSelection(['a', 'b'], TWO_OF_FOUR)).toBe(1);
    expect(scoreSelection(['a'], ONE_OF_FOUR)).toBe(1);
  });

  it('scores a fully incorrect selection exactly 0', () => {
    expect(scoreSelection(['b', 'c', 'd'], ONE_OF_FOUR)).toBe(0);
    expect(scoreSelection(['d', 'e'], THREE_OF_FIVE)).toBe(0);
  });

  it('returns a positive zero, so no diagnostic ever prints -0', () => {
    expect(Object.is(scoreSelection(['b', 'c', 'd'], ONE_OF_FOUR), 0)).toBe(true);
  });
});

describe('scoreSelection — the symmetry that makes the number mean something', () => {
  it('scores selecting nothing exactly 0', () => {
    expect(scoreSelection([], ONE_OF_FOUR)).toBe(0);
    expect(scoreSelection([], TWO_OF_FOUR)).toBe(0);
    expect(scoreSelection([], THREE_OF_FIVE)).toBe(0);
  });

  it('scores selecting every option exactly 0 when the distractors outnumber the keys', () => {
    // (1 − 3) / 1 = −2 before the floor. Remove the floor and this is where it shows.
    expect(scoreSelection(idsOf(ONE_OF_FOUR), ONE_OF_FOUR)).toBe(0);
  });

  it('scores selecting every option exactly 0 when keys and distractors are equal', () => {
    // (2 − 2) / 2 = 0 with no floor needed — the penalty alone does it.
    expect(scoreSelection(idsOf(TWO_OF_FOUR), TWO_OF_FOUR)).toBe(0);
  });

  it('scores select-everything and select-nothing the same on both of those shapes', () => {
    expect(scoreSelection(idsOf(ONE_OF_FOUR), ONE_OF_FOUR)).toBe(scoreSelection([], ONE_OF_FOUR));
    expect(scoreSelection(idsOf(TWO_OF_FOUR), TWO_OF_FOUR)).toBe(scoreSelection([], TWO_OF_FOUR));
  });

  it('does NOT score select-everything 0 when the keys outnumber the distractors', () => {
    // (3 − 2) / 3 = 1/3, and this is correct rather than a gap in the floor. Clamping the
    // whole-set selection to zero would mean deselecting one wrong answer took a learner
    // from 0 to 2/3 and selecting one more took them back — a cliff in the middle of the
    // scale. The unconditional property is asserted in the next case instead.
    expect(scoreSelection(idsOf(THREE_OF_FIVE), THREE_OF_FIVE)).toBeCloseTo(1 / 3, 12);
  });

  it('never lets select-everything score more than selecting the keys alone', () => {
    for (const options of [ONE_OF_FOUR, TWO_OF_FOUR, THREE_OF_FIVE]) {
      const keysOnly = scoreSelection(
        options.filter((option) => option.correct).map((option) => option.id),
        options,
      );
      expect(scoreSelection(idsOf(options), options)).toBeLessThanOrEqual(keysOnly);
    }
  });

  it('never lets select-everything score full marks while a distractor exists', () => {
    for (const options of [ONE_OF_FOUR, TWO_OF_FOUR, THREE_OF_FIVE]) {
      expect(scoreSelection(idsOf(options), options)).toBeLessThan(1);
    }
  });
});

describe('scoreSelection — the floor, at break-even and one step either side', () => {
  it('scores break-even exactly 0', () => {
    // One right, one wrong, two keys: (1 − 1) / 2 = 0.
    expect(scoreSelection(['a', 'c'], TWO_OF_FOUR)).toBe(0);
  });

  it('scores one wrong answer past break-even 0 rather than a negative number', () => {
    // (1 − 2) / 2 = −0.5 before the floor.
    const score = scoreSelection(['a', 'c', 'd'], TWO_OF_FOUR);
    expect(score).toBe(0);
    expect(score).toBeGreaterThanOrEqual(0);
  });

  it('scores one step above break-even the smallest positive value the formula can produce', () => {
    // (2 − 1) / 2 = 0.5, which is 1/totalCorrect — the smallest positive quotient available,
    // because the numerator is a difference of two integer counts.
    expect(scoreSelection(['a', 'b', 'c'], TWO_OF_FOUR)).toBe(0.5);
    // And on a three-key question the same step is a third rather than a half.
    expect(scoreSelection(['a', 'b', 'c', 'd', 'e'].slice(0, 3), THREE_OF_FIVE)).toBe(1);
    expect(scoreSelection(['a', 'd', 'e'], THREE_OF_FIVE)).toBe(0);
    expect(scoreSelection(['a', 'b', 'd', 'e'], THREE_OF_FIVE)).toBe(0);
    expect(scoreSelection(['a', 'b', 'c', 'd'], THREE_OF_FIVE)).toBeCloseTo(2 / 3, 12);
  });

  it('never returns a negative number for any subset of any of the three shapes', () => {
    for (const options of [ONE_OF_FOUR, TWO_OF_FOUR, THREE_OF_FIVE]) {
      for (const selection of subsetsOf(idsOf(options))) {
        expect(scoreSelection(selection, options)).toBeGreaterThanOrEqual(0);
      }
    }
  });
});

describe('scoreSelection — interior values, within a stated tolerance', () => {
  it('scores two of three keys with nothing wrong at 2/3', () => {
    expect(scoreSelection(['a', 'b'], THREE_OF_FIVE)).toBeCloseTo(2 / 3, 12);
  });

  it('scores one of three keys with nothing wrong at 1/3', () => {
    expect(scoreSelection(['a'], THREE_OF_FIVE)).toBeCloseTo(1 / 3, 12);
  });

  it('subtracts a wrong answer at the same weight a right one adds', () => {
    // (3 − 1) / 3 = 2/3, the same value as two right and none wrong.
    expect(scoreSelection(['a', 'b', 'c', 'd'], THREE_OF_FIVE)).toBeCloseTo(
      scoreSelection(['a', 'b'], THREE_OF_FIVE),
      12,
    );
  });
});

describe('scoreSelection — the small and the degenerate', () => {
  const ONE_OPTION_CORRECT = Object.freeze([{ id: 'a', correct: true }]);

  it('scores a single option that is correct at 1 when selected', () => {
    expect(scoreSelection(['a'], ONE_OPTION_CORRECT)).toBe(1);
  });

  it('scores a single option that is correct at 0 when not selected', () => {
    expect(scoreSelection([], ONE_OPTION_CORRECT)).toBe(0);
  });

  it('scores a single-key question among distractors at 1 or at 0', () => {
    expect(scoreSelection(['a'], ONE_OF_FOUR)).toBe(1);
    expect(scoreSelection(['b'], ONE_OF_FOUR)).toBe(0);
    expect(scoreSelection(['a', 'b'], ONE_OF_FOUR)).toBe(0);
  });

  it('scores 0 rather than NaN when the content declares no correct option', () => {
    // A schema violation — `minContains: 1` refuses it under both branches of the D-11
    // `allOf` — so this is unreachable through the install gate. The guard exists because
    // content reaches a renderer by routes that never passed one, and NaN in a score line is
    // a worse failure than zero.
    const noKey = [
      { id: 'a', correct: false },
      { id: 'b', correct: false },
    ];
    expect(scoreSelection(['a'], noKey)).toBe(0);
    expect(Number.isNaN(scoreSelection(['a'], noKey))).toBe(false);
  });

  it('scores 0 rather than NaN when the option list is empty or absent', () => {
    expect(scoreSelection(['a'], [])).toBe(0);
    expect(scoreSelection(['a'], undefined)).toBe(0);
  });
});

describe('scoreSelection — a selection is a set, and it names options that exist', () => {
  it('counts a repeated identifier once', () => {
    expect(scoreSelection(['c', 'c', 'c'], TWO_OF_FOUR)).toBe(scoreSelection(['c'], TWO_OF_FOUR));
    // Counted three times this would be (2 − 3)/2, which floors to the same 0 — so the
    // assertion that can actually tell the difference is the positive-side one.
    expect(scoreSelection(['a', 'b', 'c', 'c'], TWO_OF_FOUR)).toBe(0.5);
  });

  it('ignores an identifier naming no option rather than penalising it', () => {
    expect(scoreSelection(['a', 'b', 'ghost'], TWO_OF_FOUR)).toBe(1);
  });

  it('ignores a non-string member', () => {
    expect(scoreSelection(['a', 'b', null, 7], TWO_OF_FOUR)).toBe(1);
  });

  it('scores 0 when handed something that is not a list', () => {
    expect(scoreSelection(undefined, TWO_OF_FOUR)).toBe(0);
    expect(scoreSelection('ab', TWO_OF_FOUR)).toBe(0);
  });

  it('is not confused by an option identifier that names an inherited property', () => {
    const hostile = [
      { id: 'constructor', correct: true },
      { id: '__proto__', correct: false },
      { id: 'toString', correct: false },
    ];
    expect(scoreSelection(['constructor'], hostile)).toBe(1);
    expect(scoreSelection(['toString'], hostile)).toBe(0);
    expect(scoreSelection(['hasOwnProperty'], hostile)).toBe(0);
  });
});

describe('scoreSelection — the exhaustive sweep over every subset', () => {
  it('lands every one of the 32 subsets of a five-option question in the unit interval', () => {
    const seen = [];
    for (const selection of subsetsOf(idsOf(THREE_OF_FIVE))) {
      const score = scoreSelection(selection, THREE_OF_FIVE);
      expect(Number.isFinite(score)).toBe(true);
      expect(score).toBeGreaterThanOrEqual(0);
      expect(score).toBeLessThanOrEqual(1);
      seen.push(score);
    }
    // Anti-vacuity: a sweep that visited nothing, or that only ever saw the same number,
    // would satisfy every assertion above perfectly.
    expect(seen).toHaveLength(32);
    expect(new Set(seen).size).toBeGreaterThan(1);
    expect(Math.max(...seen)).toBe(1);
    expect(Math.min(...seen)).toBe(0);
  });

  it('sweeps the other two shapes to the same conclusion', () => {
    for (const options of [ONE_OF_FOUR, TWO_OF_FOUR]) {
      const ids = idsOf(options);
      const subsets = subsetsOf(ids);
      expect(subsets).toHaveLength(2 ** ids.length);
      for (const selection of subsets) {
        const score = scoreSelection(selection, options);
        expect(score).toBeGreaterThanOrEqual(0);
        expect(score).toBeLessThanOrEqual(1);
      }
    }
  });

  it('never produces a score above 1, including when unknown identifiers are mixed in', () => {
    for (const selection of subsetsOf(idsOf(THREE_OF_FIVE))) {
      expect(scoreSelection([...selection, 'ghost'], THREE_OF_FIVE)).toBeLessThanOrEqual(1);
    }
  });
});

/**
 * Every subset of a list, as arrays, in bitmask order.
 *
 * @param {ReadonlyArray<string>} ids
 * @returns {Array<string[]>}
 */
function subsetsOf(ids) {
  const out = [];
  for (let mask = 0; mask < 1 << ids.length; mask += 1) {
    const subset = [];
    for (let bit = 0; bit < ids.length; bit += 1) {
      if (mask & (1 << bit)) subset.push(ids[bit]);
    }
    out.push(subset);
  }
  return out;
}
