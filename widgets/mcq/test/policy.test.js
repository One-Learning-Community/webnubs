// D-09: what a retry does to the recorded score.
//
// The two policies are asserted over SEQUENCES rather than over single pairs, because the
// failure this guards against is cumulative. A `highest` implementation that compared
// against the current attempt instead of against the retained value would agree with every
// two-attempt case and diverge on the third, which is the first attempt where a learner has
// actually practised — 0.8, 0.4, 0.6 must retain 0.8 and not 0.6.
//
// The improving sequence is here for the opposite reason: it is the case where the two
// policies AGREE, so a test suite containing only improving sequences would pass against an
// implementation that ignored the policy argument entirely.

import { describe, expect, it } from 'vitest';
import { applyScorePolicy } from '../src/score.js';

/**
 * Run a sequence of attempt scores through a policy, starting from no previous value.
 *
 * @param {string} policy
 * @param {ReadonlyArray<number>} attempts
 * @returns {number|undefined} What is retained after the last attempt.
 */
function retainAcross(policy, attempts) {
  let retained;
  for (const attempt of attempts) {
    retained = applyScorePolicy(policy, retained, attempt);
  }
  return retained;
}

describe('applyScorePolicy — the default retains the best', () => {
  it('retains the first score across a worsening sequence', () => {
    expect(retainAcross('highest', [0.8, 0.4, 0.2])).toBe(0.8);
  });

  it('retains the best across a sequence that dips and partly recovers', () => {
    // The case a "compare against the current attempt" bug agrees with for two attempts and
    // gets wrong on the third.
    expect(retainAcross('highest', [0.8, 0.4, 0.6])).toBe(0.8);
  });

  it('retains the last score across an improving sequence', () => {
    expect(retainAcross('highest', [0.2, 0.4, 0.8])).toBe(0.8);
  });

  it('does not penalise a learner for practising', () => {
    const beforePractice = retainAcross('highest', [0.9]);
    const afterPractice = retainAcross('highest', [0.9, 0.3]);
    expect(afterPractice).toBe(beforePractice);
  });

  it('retains a genuine zero rather than treating it as no previous value', () => {
    // A learner who scored 0 and then 0 again has a retained 0, not an undefined.
    expect(retainAcross('highest', [0, 0])).toBe(0);
    // And a previous 0 is compared, so an improvement replaces it.
    expect(applyScorePolicy('highest', 0, 0.5)).toBe(0.5);
  });
});

describe('applyScorePolicy — the other policy takes the last', () => {
  it('takes the last score across a worsening sequence', () => {
    expect(retainAcross('latest', [0.8, 0.4, 0.2])).toBe(0.2);
  });

  it('takes the last score across an improving sequence', () => {
    expect(retainAcross('latest', [0.2, 0.4, 0.8])).toBe(0.8);
  });

  it('replaces a better previous score with a worse current one', () => {
    expect(applyScorePolicy('latest', 0.9, 0.1)).toBe(0.1);
  });

  it('diverges from the default on exactly the sequences where practising went badly', () => {
    const worsening = [0.8, 0.4, 0.2];
    expect(retainAcross('latest', worsening)).not.toBe(retainAcross('highest', worsening));
    const improving = [0.2, 0.4, 0.8];
    expect(retainAcross('latest', improving)).toBe(retainAcross('highest', improving));
  });
});

describe('applyScorePolicy — the first attempt, under both policies', () => {
  it('retains its own score when there is no previous value', () => {
    expect(applyScorePolicy('highest', undefined, 0.6)).toBe(0.6);
    expect(applyScorePolicy('latest', undefined, 0.6)).toBe(0.6);
  });

  it('treats null as absent too', () => {
    expect(applyScorePolicy('highest', null, 0.6)).toBe(0.6);
    expect(applyScorePolicy('latest', null, 0.6)).toBe(0.6);
  });

  it('retains a first-attempt zero as a real score under both policies', () => {
    expect(applyScorePolicy('highest', undefined, 0)).toBe(0);
    expect(applyScorePolicy('latest', undefined, 0)).toBe(0);
  });

  it('treats a non-finite previous value as absent rather than propagating it', () => {
    expect(applyScorePolicy('highest', Number.NaN, 0.4)).toBe(0.4);
    expect(applyScorePolicy('highest', Number.POSITIVE_INFINITY, 0.4)).toBe(0.4);
  });
});

describe('applyScorePolicy — an unrecognised policy falls back to the non-destructive one', () => {
  it('retains the best for a typo', () => {
    expect(applyScorePolicy('hightest', 0.9, 0.1)).toBe(0.9);
    expect(retainAcross('hightest', [0.8, 0.4, 0.2])).toBe(0.8);
  });

  it('retains the best for an absent policy', () => {
    expect(applyScorePolicy(undefined, 0.9, 0.1)).toBe(0.9);
  });

  it('is not fooled by a policy name that resolves on a prototype', () => {
    // The lookup is a null-prototype map behind a membership test. Against an ordinary
    // object literal every one of these would resolve to an inherited function and be
    // called as a retainer.
    for (const hostile of ['constructor', '__proto__', 'toString', 'hasOwnProperty']) {
      expect(applyScorePolicy(hostile, 0.9, 0.1)).toBe(0.9);
    }
  });
});

describe('applyScorePolicy — attempt limits are orthogonal and are not an argument here', () => {
  it('takes exactly three arguments, so no attempt count can reach it', () => {
    // The interaction between `maxAttempts` and the policy lives entirely in what the widget
    // SAYS — under the default, exhausting the allowance is inert because the retained value
    // is already the best; under the other, exhaustion freezes the last attempt. Neither
    // statement changes an arithmetic result, and an arity of three is what keeps a future
    // reader from looking for one here.
    expect(applyScorePolicy).toHaveLength(3);
  });

  it('gives the same answer on the final attempt as on any other, under the default', () => {
    // Exhaustion is inert under `highest`: the tenth attempt is scored the same way as the
    // second, because there is nothing a final attempt can take away.
    expect(applyScorePolicy('highest', 0.9, 0.1)).toBe(applyScorePolicy('highest', 0.9, 0.1));
    expect(applyScorePolicy('highest', 0.9, 0.1)).toBe(0.9);
  });
});
