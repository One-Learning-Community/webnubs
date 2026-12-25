// The saved record: which regions the learner has opened, by position.
import { describe, expect, it } from 'vitest';

import { decodeState, encodeState, progressOf } from '../src/state.js';

describe('encodeState', () => {
  it('writes a versioned record of sorted, unique indexes', () => {
    expect(encodeState([2, 0, 2, 1])).toEqual({ v: 1, o: [0, 1, 2] });
  });

  it('writes an empty record', () => {
    expect(encodeState([])).toEqual({ v: 1, o: [] });
  });
});

describe('the completion mark', () => {
  it('is written only once the activity was reported complete', () => {
    expect(encodeState([0, 1], true)).toEqual({ v: 1, o: [0, 1], c: 1 });
    expect(encodeState([0, 1], false)).toEqual({ v: 1, o: [0, 1] });
  });

  it('is read back, and anything else there is not a mark', () => {
    expect(decodeState({ v: 1, o: [0], c: 1 }, 3).completed).toBe(true);
    expect(decodeState({ v: 1, o: [0], c: true }, 3).completed).toBe(false);
    expect(decodeState({ v: 1, o: [0] }, 3).completed).toBe(false);
  });
});

describe('decodeState', () => {
  it('reads back what was written', () => {
    expect(decodeState(encodeState([0, 2]), 3)).toEqual({
      discarded: false,
      opened: [0, 2],
      completed: false,
    });
  });

  it('drops indexes the content no longer has', () => {
    expect(decodeState({ v: 1, o: [0, 2, 3, 4] }, 3)).toEqual({
      discarded: false,
      opened: [0, 2],
      completed: false,
    });
  });

  it('drops anything that is not a whole, non-negative number', () => {
    expect(decodeState({ v: 1, o: [1, -1, 1.5, '2', null, 1] }, 5)).toEqual({
      discarded: false,
      opened: [1],
      completed: false,
    });
  });

  const refused = {
    'nothing stored': undefined,
    null: null,
    'a string': 'opened',
    'a list': [0, 1],
    'another version': { v: 2, o: [0] },
    'no version': { o: [0] },
    'indexes that are not a list': { v: 1, o: '0,1' },
  };
  for (const [name, value] of Object.entries(refused)) {
    it(`discards ${name}`, () => {
      expect(decodeState(value, 3)).toMatchObject({ discarded: true, opened: [] });
    });
  }

  it('says why a record was discarded', () => {
    expect(decodeState({ v: 2, o: [] }, 3).reason).toEqual(expect.any(String));
  });

  it('does not read an inherited record', () => {
    expect(decodeState(Object.create({ v: 1, o: [0] }), 3).discarded).toBe(true);
  });
});

describe('progressOf', () => {
  it('is the share of regions opened', () => {
    expect(progressOf([0], 4)).toBe(0.25);
    expect(progressOf([0, 1, 2, 3], 4)).toBe(1);
  });

  it('is nothing when there are no regions', () => {
    expect(progressOf([], 0)).toBe(0);
  });

  it('never passes one', () => {
    expect(progressOf([0, 1, 2], 2)).toBe(1);
  });
});
