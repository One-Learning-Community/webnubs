// The inversion-distance model, asserted at both endpoints, across a hand-computed interior,
// at every guard, and against the model it is not.
//
// EVERY EXPECTED VALUE IN THIS FILE WAS COUNTED BY HAND AND THE COUNT IS WRITTEN BESIDE IT.
// That is the difference between a test and a second copy of the implementation: a file that
// computed `1 − inversions/D` to work out what to expect would agree with `scoreArrangement`
// no matter what either of them did. The table in `INVERSION_TABLE` names the arrangement, the
// target positions it maps to, the inverted pairs counted off one by one, and the resulting
// score as a fraction of small integers. Anybody can check a row with a pencil.
//
// THE ENDPOINTS ARE COMPARED BY IDENTITY AND THE INTERIOR BY TOLERANCE, and the split is the
// point rather than an inconsistency. `1 − 0` is exactly one and `1 − 1` is exactly zero for
// every integer count, so a tolerance at the endpoints would accept `0.9999999` as a perfect
// arrangement — which is the difference between a learner who got the order entirely right and
// one who did not. Five sixths is not representable in binary, so asserting it by identity
// would be asserting a property of IEEE-754 rather than a property of the formula.
//
// THE COMPARISON AGAINST AN EXACT-POSITION SCORER IS NOT DECORATION AND IT IS NOT A SECOND
// IMPLEMENTATION. It is the mechanical form of `WIDG-06`'s "distinct from MCQ's": it runs one
// arrangement through a naive position-matching scorer written inline below and asserts the
// two numbers differ. Position matching is what this module would become under a
// simplification that looked like a tidy-up — it is shorter, easier to explain, and wrong —
// and every named case in this file would still pass after that change. This one would not.

import { describe, expect, it } from 'vitest';
import { SCORE_TOLERANCE, scoreArrangement } from '../src/score.js';

/**
 * A four-item target. `D = 4 × 3 / 2 = 6`, so every score here is a sixth of something and the
 * interior is rich enough to be worth tabulating.
 */
const FOUR = Object.freeze(['a', 'b', 'c', 'd']);

/** A two-item target. `D = 1`, so the score is binary and there is no interior at all. */
const TWO = Object.freeze(['a', 'b']);

/** A five-item target. `D = 10`, used for the rotation the exact-position scorer scores zero. */
const FIVE = Object.freeze(['a', 'b', 'c', 'd', 'e']);

/**
 * Assert an interior value within the module's stated tolerance.
 *
 * Written against `SCORE_TOLERANCE` itself rather than against a `toBeCloseTo` digit count, so
 * the assertion uses the number the module publishes. If that constant is ever loosened to
 * paper over a real disagreement, every interior case here loosens with it and the loosening
 * is one line in a diff rather than a digit nobody looks at.
 *
 * @param {number} actual
 * @param {number} expected
 */
function expectWithinTolerance(actual, expected) {
  expect(Math.abs(actual - expected)).toBeLessThanOrEqual(SCORE_TOLERANCE);
}

/**
 * The hand-computed table. Target is {@link FOUR} throughout, so `D = 6`.
 *
 * `ranks` is the arrangement rewritten as target positions. `inverted` lists the pairs of
 * positions that are out of order, counted off individually — the length of that list is the
 * inversion count, and it is written out rather than summarised so a wrong row is visible
 * rather than merely wrong.
 */
const INVERSION_TABLE = Object.freeze([
  {
    arrangement: ['a', 'b', 'c', 'd'],
    ranks: [0, 1, 2, 3],
    inverted: [],
    score: 1, // 1 − 0/6
  },
  {
    arrangement: ['b', 'a', 'c', 'd'],
    ranks: [1, 0, 2, 3],
    inverted: [[1, 0]],
    score: 5 / 6, // 1 − 1/6
  },
  {
    arrangement: ['a', 'c', 'b', 'd'],
    ranks: [0, 2, 1, 3],
    inverted: [[2, 1]],
    score: 5 / 6, // 1 − 1/6
  },
  {
    arrangement: ['a', 'b', 'd', 'c'],
    ranks: [0, 1, 3, 2],
    inverted: [[3, 2]],
    score: 5 / 6, // 1 − 1/6
  },
  {
    arrangement: ['b', 'c', 'd', 'a'],
    ranks: [1, 2, 3, 0],
    inverted: [
      [1, 0],
      [2, 0],
      [3, 0],
    ],
    score: 1 / 2, // 1 − 3/6
  },
  {
    arrangement: ['b', 'd', 'a', 'c'],
    ranks: [1, 3, 0, 2],
    inverted: [
      [1, 0],
      [3, 0],
      [3, 2],
    ],
    score: 1 / 2, // 1 − 3/6
  },
  {
    arrangement: ['c', 'd', 'a', 'b'],
    ranks: [2, 3, 0, 1],
    inverted: [
      [2, 0],
      [2, 1],
      [3, 0],
      [3, 1],
    ],
    score: 1 / 3, // 1 − 4/6
  },
  {
    arrangement: ['d', 'c', 'b', 'a'],
    ranks: [3, 2, 1, 0],
    inverted: [
      [3, 2],
      [3, 1],
      [3, 0],
      [2, 1],
      [2, 0],
      [1, 0],
    ],
    score: 0, // 1 − 6/6
  },
]);

/**
 * The model this one is NOT: the count of items sitting at their target index, over `n`.
 *
 * Written here rather than imported because nothing in `src/` should contain it. It exists so
 * the disagreement below is a disagreement with a real scorer rather than with a number
 * somebody typed, and so the rejected alternative is on the record in executable form.
 *
 * @param {ReadonlyArray<string>} arrangement
 * @param {ReadonlyArray<string>} target
 * @returns {number}
 */
function scoreByExactPosition(arrangement, target) {
  if (target.length === 0) return 0;
  let matches = 0;
  for (let i = 0; i < target.length; i += 1) {
    if (arrangement[i] === target[i]) matches += 1;
  }
  return matches / target.length;
}

describe('ordering score — the endpoints, exactly', () => {
  it('scores a perfect arrangement exactly 1, compared by identity', () => {
    expect(scoreArrangement(['a', 'b', 'c', 'd'], FOUR)).toBe(1);
    expect(scoreArrangement(['a', 'b'], TWO)).toBe(1);
    expect(scoreArrangement(['a', 'b', 'c', 'd', 'e'], FIVE)).toBe(1);
  });

  it('scores a fully reversed arrangement exactly 0, compared by identity', () => {
    // `n(n−1)/2` inversions in each case: 6 of 6, 1 of 1, 10 of 10.
    expect(scoreArrangement(['d', 'c', 'b', 'a'], FOUR)).toBe(0);
    expect(scoreArrangement(['b', 'a'], TWO)).toBe(0);
    expect(scoreArrangement(['e', 'd', 'c', 'b', 'a'], FIVE)).toBe(0);
  });

  it('returns a positive zero, so no diagnostic ever prints -0', () => {
    expect(Object.is(scoreArrangement(['d', 'c', 'b', 'a'], FOUR), 0)).toBe(true);
  });
});

describe('ordering score — the hand-computed interior', () => {
  it.each(INVERSION_TABLE)(
    'scores $arrangement at $score, from $inverted.length inverted pairs',
    ({ arrangement, ranks, inverted, score }) => {
      // The row's own arithmetic first, so a row transcribed wrongly fails as a bad row rather
      // than as a bad implementation. `D` is 6 for every row here because the target is FOUR.
      expect(ranks).toEqual(arrangement.map((id) => FOUR.indexOf(id)));

      // WITHIN TOLERANCE RATHER THAN BY IDENTITY, AND THIS FILE LEARNED THE LESSON THE HARD
      // WAY IN ITS OWN BOOKKEEPING. `1 / 3` written as a literal is `0.3333333333333333`;
      // `1 − 4 / 6` evaluated as this row's fraction is `0.33333333333333337`. They are the
      // same rational number reached by two routes, and `toBe` reports them as different — the
      // exact trap this file's header warns about for interior scores, met one level up in the
      // transcription check. The row is still checked; it is checked as arithmetic rather than
      // as bit patterns.
      expectWithinTolerance(score, 1 - inverted.length / 6);

      expectWithinTolerance(scoreArrangement(arrangement, FOUR), score);
    },
  );

  it('scores a single adjacent swap at five sixths — the case a learner meets most often', () => {
    // One pair out of order out of six possible, so one adjacent swap puts it right. This is
    // the row the reorder keyboard produces from a perfect arrangement with one keystroke, and
    // it is asserted on its own because it is the number an author will be asked about.
    expectWithinTolerance(scoreArrangement(['b', 'a', 'c', 'd'], FOUR), 5 / 6);
  });

  it('has no interior at all on a two-item list, and says so', () => {
    // `D = 1`, so the only scores available are 1 and 0. Worth pinning: somebody looking at a
    // two-item question and seeing no partial credit should find it asserted rather than
    // conclude the model is broken.
    expect(scoreArrangement(['a', 'b'], TWO)).toBe(1);
    expect(scoreArrangement(['b', 'a'], TWO)).toBe(0);
  });
});

describe('ordering score — the guards', () => {
  it('ignores an identifier that names no item rather than penalising it', () => {
    // `['a','b','ghost','c','d']` reduces to `[0,1,2,3]` — the ghost contributes no position,
    // so it can neither invert a pair nor enlarge the denominator. A learner's score cannot be
    // moved by a string the content does not contain, which is the whole reason for the rule.
    expect(scoreArrangement(['a', 'b', 'ghost', 'c', 'd'], FOUR)).toBe(1);
    // And the same holds when the arrangement is wrong: the ghost changes nothing about how
    // wrong it is.
    expectWithinTolerance(scoreArrangement(['b', 'ghost', 'a', 'c', 'd'], FOUR), 5 / 6);
  });

  it('ignores a member that is not a string', () => {
    // Numbers, objects, nulls and holes all arrive from a parse of stored text somewhere. None
    // of them is an identifier and none of them may move a score.
    expect(scoreArrangement(['a', 1, 'b', null, 'c', { id: 'd' }, 'd'], FOUR)).toBe(1);
  });

  it('counts a repeated identifier once, keeping its first occurrence', () => {
    // `['a','a','b','c','d']` reduces to `[0,1,2,3]`, not to `[0,0,1,2,3]`. Keeping the FIRST
    // is what leaves every other item where the learner put it: dropping the earlier `a` from
    // `['a','b','a','c','d']` would reduce to `[1,0,2,3]` and invent an inversion.
    expect(scoreArrangement(['a', 'a', 'b', 'c', 'd'], FOUR)).toBe(1);
    expect(scoreArrangement(['a', 'b', 'a', 'c', 'd'], FOUR)).toBe(1);
  });

  it('keeps the first position when the TARGET repeats an identifier', () => {
    // A duplicate in the target is the author's defect, not the learner's. `['a','b','a','c']`
    // indexes as a→0, b→1, c→2 — three contiguous positions, so `D` is 3 rather than a value
    // computed against a gap. The arrangement `['a','b','c']` is therefore perfect.
    expect(scoreArrangement(['a', 'b', 'c'], ['a', 'b', 'a', 'c'])).toBe(1);
    expect(scoreArrangement(['c', 'b', 'a'], ['a', 'b', 'a', 'c'])).toBe(0);
  });

  it('scores fewer than two recognisable items at zero rather than dividing by zero', () => {
    // Every one of these has `n < 2` after the guards, so `n(n−1)/2` is zero and the quotient
    // would be NaN. Zero rather than one, because a broken question that hands out full marks
    // is indistinguishable in a gradebook from a correct one that does.
    expect(scoreArrangement([], [])).toBe(0);
    expect(scoreArrangement(['a'], ['a'])).toBe(0);
    expect(scoreArrangement([], FOUR)).toBe(0);
    expect(scoreArrangement(['a'], FOUR)).toBe(0);
    expect(scoreArrangement(['ghost', 'phantom'], FOUR)).toBe(0);
  });

  it('returns a number for every non-array input rather than throwing', () => {
    // Content and stored state both reach a renderer by routes that never passed the install
    // gate. A TypeError out of a score line takes the page down; a zero does not.
    for (const bad of [null, undefined, 42, 'abcd', {}, true]) {
      expect(typeof scoreArrangement(bad, FOUR)).toBe('number');
      expect(Number.isNaN(scoreArrangement(bad, FOUR))).toBe(false);
      expect(typeof scoreArrangement(['a', 'b'], bad)).toBe('number');
      expect(Number.isNaN(scoreArrangement(['a', 'b'], bad))).toBe(false);
      expect(scoreArrangement(bad, bad)).toBe(0);
    }
  });
});

describe('ordering score — is not position matching, and this is what proves it', () => {
  it('disagrees with an exact-position scorer on a rotation', () => {
    // `['e','a','b','c','d']` is the target rotated by one. Every item is displaced, so exact
    // position scores it ZERO — a learner who has the sequence entirely right bar one move.
    // Inversion distance sees four inverted pairs out of ten and scores it 0.6.
    const rotated = ['e', 'a', 'b', 'c', 'd'];

    const byInversion = scoreArrangement(rotated, FIVE);
    const byPosition = scoreByExactPosition(rotated, FIVE);

    expectWithinTolerance(byInversion, 0.6); // 1 − 4/10, counted by hand
    expect(byPosition).toBe(0); // 0 of 5 items at their target index

    // The disagreement itself, asserted rather than left to be read off the two numbers above.
    // This is the assertion a simplification to position matching would fail.
    expect(byInversion).not.toBe(byPosition);
    expect(byInversion - byPosition).toBeGreaterThan(0.5);
  });

  it('agrees with the position scorer only where every model must agree', () => {
    // Anti-vacuity for the case above: the two models are not simply always different, so the
    // disagreement is a property of the rotation rather than of the comparison. Both score a
    // perfect arrangement 1, which is the one place a scoring model has no freedom.
    expect(scoreArrangement(FOUR, FOUR)).toBe(1);
    expect(scoreByExactPosition(FOUR, FOUR)).toBe(1);
  });
});

describe('ordering score — the sweep nobody thought to name', () => {
  it('lands every permutation of four items in the unit interval, on a sixth', () => {
    // All 24 permutations. A formula producing a value outside the interval, or one that is
    // not a multiple of a sixth away from 1, would pass every named case above and fail here.
    const permutations = permute(['a', 'b', 'c', 'd']);
    expect(permutations).toHaveLength(24);

    const scores = permutations.map((p) => scoreArrangement(p, FOUR));

    for (const score of scores) {
      expect(score).toBeGreaterThanOrEqual(0);
      expect(score).toBeLessThanOrEqual(1);
      // `1 − k/6` for an integer k in 0…6, checked by recovering k and asserting it is whole.
      const k = (1 - score) * 6;
      expect(Math.abs(k - Math.round(k))).toBeLessThanOrEqual(SCORE_TOLERANCE);
    }

    // Exactly one arrangement is perfect and exactly one is fully reversed. Any model that
    // handed 1 to more than one arrangement would be answering a coarser question than this
    // one, and the count is the cheapest way to see that.
    expect(scores.filter((s) => s === 1)).toHaveLength(1);
    expect(scores.filter((s) => s === 0)).toHaveLength(1);
  });
});

/**
 * Every permutation of a list, by insertion. Small and obvious rather than clever, because a
 * sweep is only worth having if the thing generating it is beyond suspicion.
 *
 * @param {ReadonlyArray<string>} items
 * @returns {string[][]}
 */
function permute(items) {
  if (items.length <= 1) return [[...items]];
  const out = [];
  for (let i = 0; i < items.length; i += 1) {
    const rest = [...items.slice(0, i), ...items.slice(i + 1)];
    for (const tail of permute(rest)) out.push([items[i], ...tail]);
  }
  return out;
}
