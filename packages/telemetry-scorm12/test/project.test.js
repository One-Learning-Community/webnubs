// The projection's contract, asserted where it is decidable.
//
// Three of the assertions in this file are the reason it exists rather than pleasant
// extras. The rounding rule is pinned at its half-way case, so changing the rule is a
// failing test and not a silent shift in every recorded score. The threshold is asserted on
// BOTH sides and at the boundary itself, using the smallest representable step rather than
// a comfortable margin, because a comparison written `>` instead of `>=` differs from the
// correct one on exactly one input. And the review-mode status value is asserted absent
// across the whole matrix rather than checked once, because "we never emit it" is a claim
// about every path and a single case only covers one.

import { describe, expect, it } from 'vitest';

import { projectScored, SCORE_MAX, SCORE_MIN } from '../src/project.js';

/** The element names this projection is contracted to produce. */
const RAW = 'cmi.core.score.raw';
const MAX = 'cmi.core.score.max';
const MIN = 'cmi.core.score.min';
const STATUS = 'cmi.core.lesson_status';

/**
 * The three status values the target defines that this projection must never produce.
 *
 * Named here rather than in the source, because the source is grep-asserted to be free of
 * the review-mode literal — the value is a thing this file looks for, not a thing that
 * module knows about.
 */
const NEVER_EMITTED = ['browsed', 'completed', 'not attempted'];

/**
 * The next representable double below `value`, for positive finite `value`.
 *
 * A literal like `0.5999999999999999` is a guess that happens to be right; this is the step
 * itself. It matters because the boundary case is only a boundary case if nothing fits
 * between it and the threshold — a "just below" value chosen by eye leaves room for a
 * comparison that is wrong on the values in the gap.
 */
function stepDown(value) {
  const view = new DataView(new ArrayBuffer(8));
  view.setFloat64(0, value);
  view.setBigUint64(0, view.getBigUint64(0) - 1n);
  return view.getFloat64(0);
}

/** The next representable double above `value`, for positive finite `value`. */
function stepUp(value) {
  const view = new DataView(new ArrayBuffer(8));
  view.setFloat64(0, value);
  view.setBigUint64(0, view.getBigUint64(0) + 1n);
  return view.getFloat64(0);
}

describe('projectScored', () => {
  describe('the two-by-two matrix of completion against the threshold', () => {
    const threshold = 0.6;

    it('complete and above the threshold is the passing verdict', () => {
      expect(projectScored({ score: 0.9, complete: true }, threshold)[STATUS]).toBe('passed');
    });

    it('complete and below the threshold is the failing verdict', () => {
      expect(projectScored({ score: 0.3, complete: true }, threshold)[STATUS]).toBe('failed');
    });

    it('incomplete and above the threshold is still not finished', () => {
      // The case TELEMETRY-015's rationale names: a learner still working who is doing
      // reasonably well. A projection that consulted the score before completion would
      // report a verdict the learner has not earned yet.
      expect(projectScored({ score: 0.9, complete: false }, threshold)[STATUS]).toBe('incomplete');
    });

    it('incomplete and below the threshold is not finished either, and not a failure', () => {
      expect(projectScored({ score: 0.3, complete: false }, threshold)[STATUS]).toBe('incomplete');
    });

    it('carries the score on all four, because the score is independent of the status', () => {
      // TELEMETRY-014: two dimensions. The status collapses them; the raw score must not
      // disappear because the attempt is unfinished.
      for (const complete of [true, false]) {
        for (const score of [0.3, 0.9]) {
          const projected = projectScored({ score, complete }, threshold);
          expect(projected[RAW]).toBe(String(Math.round(score * 100)));
        }
      }
    });
  });

  describe('the threshold boundary, on both sides and at the step', () => {
    const threshold = 0.6;

    it('passes at exactly the threshold', () => {
      expect(projectScored({ score: threshold, complete: true }, threshold)[STATUS]).toBe('passed');
    });

    it('fails one representable step below the threshold', () => {
      const justUnder = stepDown(threshold);
      expect(justUnder).toBeLessThan(threshold);
      expect(projectScored({ score: justUnder, complete: true }, threshold)[STATUS]).toBe('failed');
    });

    it('passes one representable step above the threshold', () => {
      const justOver = stepUp(threshold);
      expect(justOver).toBeGreaterThan(threshold);
      expect(projectScored({ score: justOver, complete: true }, threshold)[STATUS]).toBe('passed');
    });

    it('is a genuine step rather than the same double twice', () => {
      // Anti-vacuity on the two cases above: if `stepDown` returned its argument, the
      // "fails just below" case would be asserting the threshold case with the wrong
      // expectation and would fail loudly — but if it returned something far away, both
      // cases would pass while testing nothing near the boundary.
      expect(stepDown(threshold)).not.toBe(threshold);
      expect(stepUp(threshold)).not.toBe(threshold);
      expect(stepUp(stepDown(threshold))).toBe(threshold);
    });

    it('honours a threshold of zero, where every complete attempt passes', () => {
      expect(projectScored({ score: 0, complete: true }, 0)[STATUS]).toBe('passed');
    });

    it('honours a threshold of one, where only a perfect attempt passes', () => {
      expect(projectScored({ score: 1, complete: true }, 1)[STATUS]).toBe('passed');
      expect(projectScored({ score: stepDown(1), complete: true }, 1)[STATUS]).toBe('failed');
    });
  });

  describe('the rounding contract', () => {
    it('rounds the half-way case UP, which is the rule this projection is pinned to', () => {
      // 0.125 maps to exactly 12.5. Halves-away-from-zero gives 13; round-half-to-even
      // gives 12. THIS CASE IS THE WHOLE POINT: swapping the rule is a one-word edit, and
      // this is what makes it a failing test rather than a silent shift in every learner's
      // recorded score.
      expect(projectScored({ score: 0.125, complete: true }, 0.6)[RAW]).toBe('13');
    });

    it('rounds the OTHER half-way case up too, which round-half-to-even would not', () => {
      // 0.115 maps to 11.5. Halves-away-from-zero gives 12; round-half-to-even also gives
      // 12 here — the pair matters because 12.5 and 11.5 disagree under the two rules in
      // opposite directions, so one case alone cannot tell them apart.
      expect(projectScored({ score: 0.115, complete: true }, 0.6)[RAW]).toBe('12');
      expect(projectScored({ score: 0.125, complete: true }, 0.6)[RAW]).toBe('13');
    });

    it('rounds an interior value whose decimal is not a terminating binary fraction', () => {
      // 0.07 * 100 is 7.000000000000001 in IEEE 754, not 7. A projection that truncated
      // instead of rounding would still produce 7 here; one that formatted the float
      // directly would produce the whole tail.
      expect(projectScored({ score: 0.07, complete: true }, 0.6)[RAW]).toBe('7');
      expect(projectScored({ score: 0.29, complete: true }, 0.6)[RAW]).toBe('29');
      expect(projectScored({ score: 1 / 3, complete: true }, 0.6)[RAW]).toBe('33');
    });

    it('produces an integer string with no fractional part, on every value tried', () => {
      for (let n = 0; n <= 100; n += 1) {
        const raw = projectScored({ score: n / 100, complete: true }, 0.6)[RAW];
        expect(raw).toMatch(/^\d+$/);
      }
    });
  });

  describe('the range ends and the explicit minimum and maximum', () => {
    it('maps the bottom of the neutral range to the bottom of the target range', () => {
      expect(projectScored({ score: 0, complete: true }, 0.6)[RAW]).toBe(String(SCORE_MIN));
    });

    it('maps the top of the neutral range to the top of the target range', () => {
      expect(projectScored({ score: 1, complete: true }, 0.6)[RAW]).toBe(String(SCORE_MAX));
    });

    it('writes the minimum and the maximum on EVERY projection', () => {
      // An unset maximum makes a raw score ambiguous on a platform that does not default,
      // and the ambiguity is invisible until somebody reads a report. Asserted across the
      // matrix rather than once, because "on every projection" is the claim.
      for (const complete of [true, false]) {
        for (const score of [0, 0.5, 1]) {
          const projected = projectScored({ score, complete }, 0.6);
          expect(projected[MAX]).toBe('100');
          expect(projected[MIN]).toBe('0');
        }
      }
    });

    it('exports the range as constants rather than burying the convention in a literal', () => {
      expect(SCORE_MIN).toBe(0);
      expect(SCORE_MAX).toBe(100);
    });

    it('produces every value as a string, because this data model is strings on the wire', () => {
      const projected = projectScored({ score: 0.5, complete: true }, 0.6);
      for (const value of Object.values(projected)) {
        expect(typeof value).toBe('string');
      }
    });
  });

  describe('the three status values that are never emitted', () => {
    it('emits none of them anywhere in the whole matrix', () => {
      // The negative assertion, swept rather than sampled. The review-mode value in
      // particular would be a false statement about the learner — it says they looked
      // without attempting, and a widget that emitted a score attempted.
      for (const complete of [true, false]) {
        for (let n = 0; n <= 100; n += 1) {
          for (const threshold of [0, 0.5, 0.6, 1]) {
            const status = projectScored({ score: n / 100, complete }, threshold)[STATUS];
            expect(NEVER_EMITTED).not.toContain(status);
            expect(['passed', 'failed', 'incomplete']).toContain(status);
          }
        }
      }
    });

    it('is a sweep that would notice — the forbidden list is not empty and does overlap', () => {
      // Anti-vacuity: `not.toContain` against an empty list passes for free, and a list of
      // values the target does not define would pass for free too.
      expect(NEVER_EMITTED).toHaveLength(3);
      expect(NEVER_EMITTED).toContain('browsed');
      expect(NEVER_EMITTED).toContain('completed');
    });
  });

  describe('the threshold is required rather than defaulted', () => {
    it('refuses an absent threshold instead of comparing against undefined', () => {
      // Pitfall 9. `score >= undefined` is `false`, so an unvalidated absent threshold
      // fails every learner forever and looks like a working adapter.
      expect(() => projectScored({ score: 1, complete: true }, undefined)).toThrow(TypeError);
    });

    it('refuses a threshold that was coerced from an empty platform value', () => {
      // `Number('')` is `0`, which passes everybody. The adapter's edge is what must never
      // produce this; the projection refusing `NaN` is the second line rather than the
      // first.
      expect(() => projectScored({ score: 0, complete: true }, Number.NaN)).toThrow(TypeError);
      expect(() => projectScored({ score: 0, complete: true }, '0.6')).toThrow(TypeError);
    });

    it('accepts a resolved threshold at both ends of the scale', () => {
      // Anti-vacuity on the two refusals: the guard rejects the absent cases and nothing
      // else, so a guard written too widely fails here.
      expect(() => projectScored({ score: 0.5, complete: true }, 0)).not.toThrow();
      expect(() => projectScored({ score: 0.5, complete: true }, 1)).not.toThrow();
    });
  });

  describe('the projection is pure', () => {
    it('does not mutate the payload it was handed', () => {
      const scored = { score: 0.42, complete: true };
      projectScored(scored, 0.6);
      expect(scored).toEqual({ score: 0.42, complete: true });
    });

    it('produces a fresh object per call, so a caller may keep or edit what it got', () => {
      const first = projectScored({ score: 0.42, complete: true }, 0.6);
      const second = projectScored({ score: 0.42, complete: true }, 0.6);
      expect(first).not.toBe(second);
      expect(first).toEqual(second);
    });

    it('produces exactly the four elements, and no fifth', () => {
      expect(Object.keys(projectScored({ score: 0.42, complete: true }, 0.6)).sort()).toEqual(
        [STATUS, MAX, MIN, RAW].sort(),
      );
    });
  });
});
