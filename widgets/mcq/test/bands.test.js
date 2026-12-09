// D-10's half-open bands, proven by an exhaustive sweep rather than by spot checks.
//
// THE CENTREPIECE IS THE SWEEP AND EVERYTHING ELSE IS A NAMED CASE INSIDE IT. Spot checks on
// a band set answer "does 0.6 land in the 0.5 band" — a question whose answer is yes for
// every off-by-one this file exists to catch. The sweep asks the question D-10 actually
// makes: does EVERY score in the unit interval select EXACTLY ONE band, never zero and never
// two. A gap shows up as a zero and an overlap as a two, and neither has to be guessed at in
// advance.
//
// The sweep runs over two band sets on purpose. The first has bounds that are exactly
// representable as doubles (quarters); the second does not (0.1, 0.333). A tiling that held
// only for the first would be a property of binary fractions rather than of the derivation.
//
// The boundary cases use a real one-representable-step neighbour rather than a hand-chosen
// epsilon. `0.25 - 1e-9` is a number somebody picked; `nextDown(0.25)` is the largest double
// below 0.25, and if the half-open rule is right at that value it is right at every value
// below it. Subtracting an epsilon that happens to be larger than the gap between adjacent
// doubles is how a boundary test passes while testing a point nowhere near the boundary.

import { describe, expect, it } from 'vitest';
import { BandOverlapError, deriveBands, selectBand } from '../src/bands.js';

/** Quarters — every bound exactly representable. */
const QUARTERS = Object.freeze([
  { from: 0, feedback: 'Start here' },
  { from: 0.25, feedback: 'Getting there' },
  { from: 0.5, feedback: 'Halfway' },
  { from: 0.75, feedback: 'Nearly' },
]);

/** Bounds that are not exactly representable as doubles. */
const AWKWARD = Object.freeze([
  { from: 0, feedback: 'Bottom' },
  { from: 0.1, feedback: 'Low' },
  { from: 0.333, feedback: 'Middle' },
  { from: 0.9, feedback: 'Top' },
]);

// Two views over one buffer, so a double can be stepped by one representable unit.
const BITS = new ArrayBuffer(8);
const AS_DOUBLE = new Float64Array(BITS);
const AS_UINT = new BigUint64Array(BITS);

/**
 * The smallest double strictly greater than `x`.
 *
 * @param {number} x
 * @returns {number}
 */
function nextUp(x) {
  if (x === 0) return Number.MIN_VALUE;
  AS_DOUBLE[0] = x;
  AS_UINT[0] += x > 0 ? 1n : -1n;
  return AS_DOUBLE[0];
}

/**
 * The largest double strictly less than `x`.
 *
 * @param {number} x
 * @returns {number}
 */
function nextDown(x) {
  if (x === 0) return -Number.MIN_VALUE;
  AS_DOUBLE[0] = x;
  AS_UINT[0] += x > 0 ? -1n : 1n;
  return AS_DOUBLE[0];
}

/**
 * D-10's rule, restated here rather than imported.
 *
 * The sweep asserts a property of the DERIVATION — that the derived bands tile the unit
 * interval — so it must not ask `selectBand` whether they do. `selectBand` agreeing with
 * this predicate is a separate assertion below, and keeping the two apart is what lets a
 * failure say which half is wrong.
 *
 * @param {{from: number, to: number, upperInclusive: boolean}} band
 * @param {number} score
 * @returns {boolean}
 */
function contains(band, score) {
  if (score < band.from) return false;
  return band.upperInclusive ? score <= band.to : score < band.to;
}

describe('nextUp and nextDown — the step really is one representable unit', () => {
  it('produces a neighbour with nothing between it and the original', () => {
    for (const value of [0.25, 0.5, 0.75, 0.1, 0.333, 0.9, 1]) {
      expect(nextDown(value)).toBeLessThan(value);
      expect(nextUp(value)).toBeGreaterThan(value);
      // Nothing between: the midpoint rounds back to one end or the other.
      expect((nextDown(value) + value) / 2).toBeOneOf([nextDown(value), value]);
    }
  });

  it('steps either side of zero', () => {
    expect(nextUp(0)).toBeGreaterThan(0);
    expect(nextDown(0)).toBeLessThan(0);
  });
});

describe('deriveBands — the derived upper bound comes from the next lower bound', () => {
  it('derives each upper bound from the band above it', () => {
    const bands = deriveBands(QUARTERS);
    expect(bands.map((band) => [band.from, band.to])).toEqual([
      [0, 0.25],
      [0.25, 0.5],
      [0.5, 0.75],
      [0.75, 1],
    ]);
  });

  it('closes the last band at one and leaves every other half-open', () => {
    const bands = deriveBands(QUARTERS);
    expect(bands.map((band) => band.upperInclusive)).toEqual([false, false, false, true]);
  });

  it('carries the authored copy through untouched', () => {
    expect(deriveBands(QUARTERS).map((band) => band.feedback)).toEqual([
      'Start here',
      'Getting there',
      'Halfway',
      'Nearly',
    ]);
  });

  it('handles a single band, which covers the whole interval closed at both ends', () => {
    const bands = deriveBands([{ from: 0, feedback: 'Only' }]);
    expect(bands).toHaveLength(1);
    expect(bands[0]).toMatchObject({ from: 0, to: 1, upperInclusive: true });
    expect(selectBand(bands, 0)).toBe(bands[0]);
    expect(selectBand(bands, 1)).toBe(bands[0]);
  });

  it('freezes what it returns, so a caller cannot author an upper bound after the fact', () => {
    const bands = deriveBands(QUARTERS);
    expect(Object.isFrozen(bands)).toBe(true);
    expect(Object.isFrozen(bands[0])).toBe(true);
  });

  it('returns an empty list rather than throwing when handed something that is not a list', () => {
    expect(deriveBands(undefined)).toEqual([]);
    expect(deriveBands('bands')).toEqual([]);
  });

  it('drops a band whose lower bound is not a finite number rather than ordering against it', () => {
    const bands = deriveBands([
      { from: 0, feedback: 'Bottom' },
      { from: 'half', feedback: 'Unorderable' },
      { from: 0.5, feedback: 'Top' },
    ]);
    expect(bands.map((band) => band.from)).toEqual([0, 0.5]);
  });
});

describe('deriveBands + selectBand — the exhaustive sweep across the unit interval', () => {
  for (const [name, authored, steps] of [
    ['exactly representable bounds', QUARTERS, 10000],
    ['bounds that are not exactly representable', AWKWARD, 10000],
  ]) {
    it(`selects exactly one band for every score, sweeping ${name}`, () => {
      const bands = deriveBands(authored);
      let visited = 0;
      const selectedNames = new Set();

      for (let i = 0; i <= steps; i += 1) {
        const score = i / steps;
        const matches = bands.filter((band) => contains(band, score));

        // Not zero (a gap) and not two (an overlap). Exactly one.
        expect(matches, `score ${score} matched ${matches.length} bands`).toHaveLength(1);
        // And the selector agrees with the rule, which is the other half of the claim.
        expect(selectBand(bands, score)).toBe(matches[0]);

        visited += 1;
        selectedNames.add(matches[0].feedback);
      }

      // Anti-vacuity, twice over. A sweep that ran zero iterations would satisfy every
      // assertion inside the loop, and a sweep that only ever landed in one band would prove
      // nothing about the boundaries between them.
      expect(visited).toBe(steps + 1);
      expect(selectedNames.size).toBe(bands.length);
    });
  }

  it('sweeps a band set with an interior bound one step apart, and still tiles', () => {
    // Adjacent-but-distinct bounds are the tightest input the derivation can be given
    // without becoming the duplicate case.
    const authored = [
      { from: 0, feedback: 'A' },
      { from: 0.5, feedback: 'B' },
      { from: nextUp(0.5), feedback: 'C' },
    ];
    const bands = deriveBands(authored);
    expect(bands[1].to).toBe(nextUp(0.5));
    // The middle band contains exactly one representable value: 0.5 itself.
    expect(selectBand(bands, nextDown(0.5)).feedback).toBe('A');
    expect(selectBand(bands, 0.5).feedback).toBe('B');
    expect(selectBand(bands, nextUp(0.5)).feedback).toBe('C');
  });
});

describe('selectBand — each boundary, and one representable step either side', () => {
  const bands = deriveBands(QUARTERS);

  for (const bound of [0.25, 0.5, 0.75]) {
    it(`puts a score of exactly ${bound} in the band that starts at it`, () => {
      expect(selectBand(bands, bound).from).toBe(bound);
    });

    it(`puts one step below ${bound} in the band before it`, () => {
      expect(selectBand(bands, nextDown(bound)).to).toBe(bound);
      expect(selectBand(bands, nextDown(bound)).from).toBeLessThan(bound);
    });

    it(`puts one step above ${bound} in the band that starts at ${bound}`, () => {
      expect(selectBand(bands, nextUp(bound)).from).toBe(bound);
    });
  }
});

describe('selectBand — the endpoints', () => {
  const bands = deriveBands(QUARTERS);

  it('puts zero in the first band', () => {
    expect(selectBand(bands, 0)).toBe(bands[0]);
    expect(selectBand(bands, 0).feedback).toBe('Start here');
  });

  it('puts one in the LAST band, because the last band is closed', () => {
    // This is the assertion that fails if the last band is made half-open like the others:
    // a perfect score would then fall out of the bottom of the band set entirely, and a
    // learner who got everything right would be the one person who sees no feedback.
    expect(selectBand(bands, 1)).toBe(bands[bands.length - 1]);
    expect(selectBand(bands, 1).feedback).toBe('Nearly');
  });

  it('puts one step below one in the last band too', () => {
    expect(selectBand(bands, nextDown(1))).toBe(bands[bands.length - 1]);
  });

  it('returns absent outside the unit interval and for a non-number', () => {
    expect(selectBand(bands, nextUp(1))).toBeNull();
    expect(selectBand(bands, 1.5)).toBeNull();
    expect(selectBand(bands, nextDown(0))).toBeNull();
    expect(selectBand(bands, -0.5)).toBeNull();
    expect(selectBand(bands, Number.NaN)).toBeNull();
    expect(selectBand(bands, '0.5')).toBeNull();
  });

  it('returns absent for an empty or absent band list rather than throwing', () => {
    expect(selectBand([], 0.5)).toBeNull();
    expect(selectBand(undefined, 0.5)).toBeNull();
  });

  it('returns absent when the lowest band starts above the score', () => {
    // A band set whose first band does not start at zero is a schema violation — `contains`
    // with `minContains: 1` pins exactly one band at zero — so this is the ungated route,
    // and the answer is the same absent result the caller already handles.
    const bands = deriveBands([{ from: 0.5, feedback: 'Top half only' }]);
    expect(selectBand(bands, 0.25)).toBeNull();
  });
});

describe('deriveBands — ordering is by lower bound and the tiebreak is authored order', () => {
  it('produces the same bands from a shuffled array as from a sorted one', () => {
    const shuffled = [QUARTERS[2], QUARTERS[0], QUARTERS[3], QUARTERS[1]];
    expect(deriveBands(shuffled)).toEqual(deriveBands(QUARTERS));
  });

  it('produces the same bands from a reversed array', () => {
    expect(deriveBands([...QUARTERS].reverse())).toEqual(deriveBands(QUARTERS));
  });

  it('preserves authored order between two bands sharing a lower bound', () => {
    // The refusal is what makes this observable: equal lower bounds never both reach a
    // score, so what the stable tiebreak decides is the ORDER THE DIAGNOSTIC NAMES THEM IN.
    // An author reading it is looking at rows in an editor and will check the first-named
    // one first, so naming them in sort order rather than authored order sends them to the
    // wrong row.
    const forwards = [
      { from: 0, feedback: 'Bottom' },
      { from: 0.5, feedback: 'FIRST' },
      { from: 0.5, feedback: 'SECOND' },
    ];
    // `expect.unreachable` in each try block, because a `catch` that never runs would make
    // every assertion inside it disappear and the case would pass having checked nothing.
    try {
      deriveBands(forwards);
      expect.unreachable('deriveBands should have refused a duplicated lower bound');
    } catch (error) {
      expect(error).toBeInstanceOf(BandOverlapError);
      expect(error.bands.map((band) => band.feedback)).toEqual(['FIRST', 'SECOND']);
    }

    const backwards = [
      { from: 0, feedback: 'Bottom' },
      { from: 0.5, feedback: 'SECOND' },
      { from: 0.5, feedback: 'FIRST' },
    ];
    try {
      deriveBands(backwards);
      expect.unreachable('deriveBands should have refused a duplicated lower bound');
    } catch (error) {
      expect(error).toBeInstanceOf(BandOverlapError);
      expect(error.bands.map((band) => band.feedback)).toEqual(['SECOND', 'FIRST']);
    }
  });

  it('sorts distinct bounds correctly however they were authored', () => {
    const authored = [
      { from: 0.9, feedback: 'D' },
      { from: 0, feedback: 'A' },
      { from: 0.333, feedback: 'C' },
      { from: 0.1, feedback: 'B' },
    ];
    expect(deriveBands(authored).map((band) => band.feedback)).toEqual(['A', 'B', 'C', 'D']);
  });
});

describe('deriveBands — the one residual case the shape cannot make unrepresentable', () => {
  const DUPLICATED = Object.freeze([
    { from: 0, feedback: 'Bottom' },
    { from: 0.6, feedback: 'Good' },
    { from: 0.6, feedback: 'Also good' },
  ]);

  it('raises the named error rather than silently dropping one of them', () => {
    expect(() => deriveBands(DUPLICATED)).toThrow(BandOverlapError);
  });

  it('names the duplicated bound in the error', () => {
    try {
      deriveBands(DUPLICATED);
      expect.unreachable('deriveBands should have refused a duplicated lower bound');
    } catch (error) {
      expect(error).toBeInstanceOf(BandOverlapError);
      expect(error.name).toBe('BandOverlapError');
      expect(error.from).toBe(0.6);
      expect(error.message).toContain('0.6');
      expect(error.bands).toHaveLength(2);
    }
  });

  it('is an Error, so an unprepared caller still gets a stack rather than a silent value', () => {
    try {
      deriveBands(DUPLICATED);
      expect.unreachable('deriveBands should have refused a duplicated lower bound');
    } catch (error) {
      expect(error).toBeInstanceOf(Error);
      expect(typeof error.stack).toBe('string');
    }
  });

  it('catches a duplicate authored non-adjacently, because detection runs after the sort', () => {
    expect(() =>
      deriveBands([
        { from: 0.6, feedback: 'One' },
        { from: 0, feedback: 'Bottom' },
        { from: 0.6, feedback: 'Two' },
      ]),
    ).toThrow(BandOverlapError);
  });

  it('lets a caller that catches it still produce a score and a verdict', () => {
    // UI-SPEC E5 `error`: score line and verdict render, band copy does not, diagnostic
    // logged. This is that path written out, so "the caller can still do it" is executed
    // rather than asserted in prose.
    const score = 0.72;
    const threshold = 0.5;
    const diagnostics = [];

    let feedback = null;
    try {
      feedback = selectBand(deriveBands(DUPLICATED), score)?.feedback ?? null;
    } catch (error) {
      if (!(error instanceof BandOverlapError)) throw error;
      diagnostics.push(`feedback bands share the lower bound ${error.from}`);
    }

    expect(feedback).toBeNull();
    expect(score).toBe(0.72);
    expect(score >= threshold).toBe(true);
    expect(diagnostics).toEqual(['feedback bands share the lower bound 0.6']);
  });

  it('does not refuse two bands whose bounds merely differ by one representable step', () => {
    expect(() =>
      deriveBands([
        { from: 0, feedback: 'A' },
        { from: 0.6, feedback: 'B' },
        { from: nextUp(0.6), feedback: 'C' },
      ]),
    ).not.toThrow();
  });
});
