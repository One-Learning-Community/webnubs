// The learner's record: how far they have listened and whether they reached the end.
import { describe, expect, it } from 'vitest';
import { QUARTERS, decodeState, encodeState, progressOf, quarterOf } from '../src/state.js';

describe('encodeState', () => {
  it('writes the furthest whole second, and the finished mark only once finished', () => {
    expect(encodeState(12.9)).toEqual({ v: 1, p: 12 });
    expect(encodeState(12.9, true)).toEqual({ v: 1, p: 12, c: 1 });
  });

  it('writes zero for a position that is not one', () => {
    for (const position of [-3, Number.NaN, Number.POSITIVE_INFINITY, null, undefined, '4']) {
      expect(encodeState(position)).toEqual({ v: 1, p: 0 });
    }
  });
});

describe('the two counts of time', () => {
  it('are written in whole seconds, and left out while they are nothing', () => {
    expect(encodeState(12, false, 30.4, 45.6)).toEqual({ v: 1, p: 12, t: 30, l: 46 });
    expect(encodeState(12, true, 0.2, 0)).toEqual({ v: 1, p: 12, c: 1 });
    expect(encodeState(12, false, Number.NaN, -4)).toEqual({ v: 1, p: 12 });
  });

  it('are read back, and are nothing in a record written before they existed', () => {
    expect(decodeState({ v: 1, p: 12, t: 30, l: 46 })).toMatchObject({ spent: 30, played: 46 });
    expect(decodeState({ v: 1, p: 12 })).toMatchObject({ spent: 0, played: 0 });
  });

  it('discard a record in which either is not a whole number of seconds from zero up', () => {
    for (const count of [-1, 1.5, '3', null, Number.NaN]) {
      expect(decodeState({ v: 1, p: 3, t: count }).discarded, `t ${count}`).toBe(true);
      expect(decodeState({ v: 1, p: 3, l: count }).discarded, `l ${count}`).toBe(true);
    }
  });
});

describe('decodeState', () => {
  it('reads back what was written', () => {
    expect(decodeState({ v: 1, p: 12 })).toEqual({
      discarded: false,
      furthest: 12,
      completed: false,
      spent: 0,
      played: 0,
    });
    expect(decodeState({ v: 1, p: 12, c: 1 })).toEqual({
      discarded: false,
      furthest: 12,
      completed: true,
      spent: 0,
      played: 0,
    });
  });

  it('discards anything that is not a record of this version', () => {
    for (const value of [null, 'x', 7, [], { p: 3 }, { v: 2, p: 3 }]) {
      expect(decodeState(value).discarded, JSON.stringify(value)).toBe(true);
    }
  });

  it('discards a record whose position is not a whole number of seconds from zero up', () => {
    for (const p of [-1, 1.5, '3', null, undefined, Number.NaN]) {
      expect(decodeState({ v: 1, p }).discarded, String(p)).toBe(true);
    }
  });

  it('reads only its own properties', () => {
    const inherited = Object.create({ v: 1, p: 3 });
    expect(decodeState(inherited).discarded).toBe(true);
  });

  it('treats any finished mark but 1 as not finished', () => {
    expect(decodeState({ v: 1, p: 3, c: true }).completed).toBe(false);
    expect(decodeState({ v: 1, p: 3, c: 0 }).completed).toBe(false);
  });
});

describe('progressOf', () => {
  it('is the share of the recording reached, never above one', () => {
    expect(progressOf(15, 60)).toBe(0.25);
    expect(progressOf(90, 60)).toBe(1);
    expect(progressOf(0, 60)).toBe(0);
  });

  it('is zero while the length is unknown, endless or nothing', () => {
    for (const duration of [null, undefined, 0, -5, Number.NaN, Number.POSITIVE_INFINITY]) {
      expect(progressOf(30, duration)).toBe(0);
    }
  });
});

describe('quarterOf', () => {
  it('names the last quarter mark a share has passed', () => {
    expect(QUARTERS).toEqual([0.25, 0.5, 0.75]);
    expect(quarterOf(0)).toBe(0);
    expect(quarterOf(0.24)).toBe(0);
    expect(quarterOf(0.25)).toBe(0.25);
    expect(quarterOf(0.6)).toBe(0.5);
    expect(quarterOf(0.99)).toBe(0.75);
    expect(quarterOf(1)).toBe(0.75);
  });
});
