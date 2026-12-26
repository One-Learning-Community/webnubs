// The saved record: which regions the learner has opened, by position.
import { describe, expect, it } from 'vitest';

import { decodeState, encodeState, progressOf, STATE_VERSION } from '../src/state.js';

const record = (payload) => ({ stateVersion: 1, payload });

describe('encodeState', () => {
  it('writes a versioned record of sorted, unique indexes', () => {
    expect(encodeState({ opened: [2, 0, 2, 1] })).toEqual({
      stateVersion: 1,
      payload: { o: [0, 1, 2] },
    });
  });

  it('writes an empty record', () => {
    expect(encodeState({ opened: [] })).toEqual({ stateVersion: 1, payload: { o: [] } });
  });

  it('writes version 1', () => {
    expect(STATE_VERSION).toBe(1);
  });
});

describe('the completion mark', () => {
  it('is written only once the activity was reported complete', () => {
    expect(encodeState({ opened: [0, 1], completed: true })).toEqual(record({ o: [0, 1], c: 1 }));
    expect(encodeState({ opened: [0, 1], completed: false })).toEqual(record({ o: [0, 1] }));
  });

  it('is read back, and anything else there is not a mark', () => {
    expect(decodeState(record({ o: [0], c: 1 }), 3).model.completed).toBe(true);
    expect(decodeState(record({ o: [0], c: true }), 3).model.completed).toBe(false);
    expect(decodeState(record({ o: [0] }), 3).model.completed).toBe(false);
  });
});

describe('decodeState', () => {
  it('reads back what was written', () => {
    expect(decodeState(encodeState({ opened: [0, 2] }), 3)).toEqual({
      discarded: false,
      model: { opened: [0, 2], completed: false },
    });
  });

  it('drops indexes the content no longer has', () => {
    expect(decodeState(record({ o: [0, 2, 3, 4] }), 3)).toEqual({
      discarded: false,
      model: { opened: [0, 2], completed: false },
    });
  });

  it('drops anything that is not a whole, non-negative number', () => {
    expect(decodeState(record({ o: [1, -1, 1.5, '2', null, 1] }), 5)).toEqual({
      discarded: false,
      model: { opened: [1], completed: false },
    });
  });

  const uninterpretable = {
    'nothing stored': undefined,
    null: null,
    'a string': 'opened',
    'a list': [0, 1],
    'no version': { payload: { o: [0] } },
    'a version that is not a whole number': { stateVersion: '1', payload: { o: [0] } },
    'no payload': { stateVersion: 1 },
    'a payload that is a list': { stateVersion: 1, payload: [0] },
    'a key beside the version and the payload': { stateVersion: 1, payload: { o: [0] }, o: [0] },
    'indexes that are not a list': record({ o: '0,1' }),
    'no indexes': record({}),
  };
  for (const [name, value] of Object.entries(uninterpretable)) {
    it(`discards ${name}`, () => {
      expect(decodeState(value, 3)).toEqual({ discarded: true, reason: 'uninterpretable' });
    });
  }

  it('discards another version, and says so', () => {
    expect(decodeState({ stateVersion: 2, payload: { o: [0] } }, 3)).toEqual({
      discarded: true,
      reason: 'unknown-version',
    });
  });

  it('does not read an inherited record', () => {
    expect(decodeState(Object.create(record({ o: [0] })), 3).discarded).toBe(true);
  });

  it('does not read inherited indexes', () => {
    expect(decodeState(record(Object.create({ o: [0] })), 3).discarded).toBe(true);
  });
});

describe('a record saved before the shared shape', () => {
  const legacy = {
    'the regions opened': { v: 1, o: [0, 2] },
    'the regions opened, complete': { v: 1, o: [0, 1, 2], c: 1 },
    'an empty record': { v: 1, o: [] },
  };
  for (const [name, value] of Object.entries(legacy)) {
    it(`discards ${name}`, () => {
      expect(decodeState(value, 3)).toEqual({ discarded: true, reason: 'uninterpretable' });
    });
  }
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
