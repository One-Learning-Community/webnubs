// The `./attempts` subpath: the scored-attempt loop of a nub that judges several items per
// attempt. Pure functions and a fake services object, so this is a node test.

import { describe, expect, it } from 'vitest';
import {
  attemptLimit,
  attemptsRemain,
  decodeAttemptPayload,
  encodeAttemptPayload,
  recordScoredAttempt,
  retryResponses,
  scoreAttempt,
} from '../src/attempts.js';

describe('attempt limits', () => {
  it('reads an own integer of at least 1', () => {
    expect(attemptLimit({ maxAttempts: 3 })).toBe(3);
  });

  it.each([
    ['absent', {}],
    ['zero', { maxAttempts: 0 }],
    ['fractional', { maxAttempts: 1.5 }],
    ['a string', { maxAttempts: '3' }],
    ['no config', null],
    ['inherited', Object.create({ maxAttempts: 3 })],
  ])('is unlimited when %s', (_, config) => {
    expect(attemptLimit(config)).toBeNull();
  });

  it('remain while under the limit, always when unlimited', () => {
    expect(attemptsRemain(2, 3)).toBe(true);
    expect(attemptsRemain(3, 3)).toBe(false);
    expect(attemptsRemain(99, null)).toBe(true);
  });
});

describe('scoreAttempt', () => {
  it('scores the share right', () => {
    expect(scoreAttempt([true, false, true, false], null)).toEqual({
      correct: 2,
      total: 4,
      score: 0.5,
      best: 0.5,
    });
  });

  it('keeps the best: trying again cannot lower a result', () => {
    expect(scoreAttempt([false, false], 0.5)).toEqual({
      correct: 0,
      total: 2,
      score: 0,
      best: 0.5,
    });
  });
});

describe('recordScoredAttempt', () => {
  it('sends each item, then the score, then one announcement, in that order', () => {
    const calls = [];
    const services = {
      recordEvent: (event) => calls.push(['event', event]),
      announce: (text) => calls.push(['announce', text]),
    };
    recordScoredAttempt(
      services,
      [
        { itemId: 'pair-1', itemKind: 'matching', response: 'Paris', judgement: 'correct' },
        { itemId: 'pair-2', itemKind: 'matching', response: '', judgement: 'incorrect' },
      ],
      { score: 0.5, complete: false, summary: '1 of 2 correct' },
    );
    expect(calls).toEqual([
      [
        'event',
        {
          verb: 'item.responded',
          payload: {
            itemId: 'pair-1',
            itemKind: 'matching',
            response: 'Paris',
            judgement: 'correct',
          },
        },
      ],
      [
        'event',
        {
          verb: 'item.responded',
          payload: { itemId: 'pair-2', itemKind: 'matching', response: '', judgement: 'incorrect' },
        },
      ],
      ['event', { verb: 'result.scored', payload: { score: 0.5, complete: false } }],
      ['announce', '1 of 2 correct'],
    ]);
  });

  it('does nothing without services', () => {
    expect(() =>
      recordScoredAttempt(undefined, [], { score: 0, complete: false, summary: '' }),
    ).not.toThrow();
  });
});

describe('retryResponses', () => {
  it('clears the wrong ones and names the first cleared', () => {
    expect(retryResponses([1, 2, 0], [true, false, false])).toEqual({
      responses: [1, null, null],
      firstCleared: 1,
    });
  });

  it('names none when all are right', () => {
    expect(retryResponses([1], [true])).toEqual({ responses: [1], firstCleared: -1 });
  });
});

describe('the attempt payload', () => {
  const context = {
    count: 2,
    key: 'k',
    isResponse: (value) => Number.isSafeInteger(value) && value >= 0 && value < 3,
  };
  const good = { responses: [0, null], attempts: 1, checked: true, best: 0.5, key: 'k' };

  it('round-trips', () => {
    expect(decodeAttemptPayload(encodeAttemptPayload(good), context)).toEqual(good);
  });

  it('encodes a copy of the responses', () => {
    const responses = [0, null];
    expect(encodeAttemptPayload({ ...good, responses }).responses).not.toBe(responses);
  });

  // eslint-disable-next-line no-sparse-arrays
  const sparse = [, null];
  it.each([
    ['another key', { ...good, key: 'other' }],
    ['a different count', { ...good, responses: [0] }],
    ['an out-of-range response', { ...good, responses: [3, null] }],
    ['attempts below 1', { ...good, attempts: 0 }],
    ['a non-boolean checked', { ...good, checked: 1 }],
    ['checked without a best', { ...good, best: null }],
    ['best above 1', { ...good, best: 1.5 }],
    ['an extra member', { ...good, extra: true }],
    ['a missing member', { responses: [0, null], attempts: 1, checked: true, key: 'k' }],
    ['not an object', 'nope'],
    ['an array', [good]],
    ['a sparse responses array', { ...good, responses: sparse }],
  ])('discards %s', (_, payload) => {
    expect(decodeAttemptPayload(payload, context)).toBeUndefined();
  });
});
