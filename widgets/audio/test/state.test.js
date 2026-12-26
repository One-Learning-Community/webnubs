// The learner's record: how far they have listened and whether they reached the end.
import { describe, expect, it } from 'vitest';
import {
  QUARTERS,
  STATE_VERSION,
  audioState,
  decodeState,
  encodeState,
  progressOf,
  quarterOf,
} from '../src/state.js';

const UNINTERPRETABLE = { discarded: true, reason: 'uninterpretable' };

const record = (payload) => ({ stateVersion: 1, payload });
const model = (furthest, completed = false, spent = 0, played = 0) => ({
  furthest,
  completed,
  spent,
  played,
});

describe('encodeState', () => {
  it('writes the furthest whole second, and the finished mark only once finished', () => {
    expect(encodeState(model(12.9))).toEqual({ stateVersion: 1, payload: { p: 12 } });
    expect(encodeState(model(12.9, true))).toEqual({ stateVersion: 1, payload: { p: 12, c: 1 } });
  });

  it('writes zero for a position that is not one', () => {
    for (const position of [-3, Number.NaN, Number.POSITIVE_INFINITY, null, undefined, '4']) {
      expect(encodeState(model(position))).toEqual(record({ p: 0 }));
    }
  });

  it('writes the version this widget reads', () => {
    expect(STATE_VERSION).toBe(1);
    expect(decodeState(encodeState(model(12.9, true, 30.4, 45.6)))).toEqual({
      discarded: false,
      model: model(12, true, 30, 46),
    });
  });
});

describe('the two counts of time', () => {
  it('are written in whole seconds, and left out while they are nothing', () => {
    expect(encodeState(model(12, false, 30.4, 45.6))).toEqual(record({ p: 12, t: 30, l: 46 }));
    expect(encodeState(model(12, true, 0.2, 0))).toEqual(record({ p: 12, c: 1 }));
    expect(encodeState(model(12, false, Number.NaN, -4))).toEqual(record({ p: 12 }));
  });

  it('are read back, and are nothing in a record without them', () => {
    expect(decodeState(record({ p: 12, t: 30, l: 46 })).model).toMatchObject({
      spent: 30,
      played: 46,
    });
    expect(decodeState(record({ p: 12 })).model).toMatchObject({ spent: 0, played: 0 });
  });

  it('discard a record in which either is not a whole number of seconds from zero up', () => {
    for (const count of [-1, 1.5, '3', null, Number.NaN]) {
      expect(decodeState(record({ p: 3, t: count })), `t ${count}`).toEqual(UNINTERPRETABLE);
      expect(decodeState(record({ p: 3, l: count })), `l ${count}`).toEqual(UNINTERPRETABLE);
    }
  });
});

describe('decodeState', () => {
  it('reads back what was written', () => {
    expect(decodeState(record({ p: 12 }))).toEqual({ discarded: false, model: model(12) });
    expect(decodeState(record({ p: 12, c: 1 }))).toEqual({
      discarded: false,
      model: model(12, true),
    });
  });

  it('discards anything that is not a record', () => {
    for (const value of [
      null,
      undefined,
      'x',
      7,
      [],
      {},
      { p: 3 },
      { stateVersion: 1 },
      { payload: { p: 3 } },
      { stateVersion: '1', payload: { p: 3 } },
      { stateVersion: 1, payload: [3] },
      { stateVersion: 1, payload: { p: 3 }, extra: true },
    ]) {
      expect(decodeState(value), JSON.stringify(value)).toEqual(UNINTERPRETABLE);
    }
  });

  it('discards a record of another version as one it does not know', () => {
    for (const stateVersion of [0, 2, 9]) {
      expect(decodeState({ stateVersion, payload: { p: 3 } })).toEqual({
        discarded: true,
        reason: 'unknown-version',
      });
    }
  });

  it('legacy-record: discards the flat shape an earlier version saved', () => {
    for (const value of [
      { v: 1, p: 12 },
      { v: 1, p: 12, c: 1 },
      { v: 1, p: 12, c: 1, t: 30, l: 46 },
    ]) {
      expect(decodeState(value), JSON.stringify(value)).toEqual(UNINTERPRETABLE);
    }
  });

  it('discards a payload with a key it does not know', () => {
    expect(decodeState(record({ p: 3, v: 1 }))).toEqual(UNINTERPRETABLE);
    expect(decodeState(record({ p: 3, c: 1, t: 2, l: 2, x: 0 }))).toEqual(UNINTERPRETABLE);
    expect(decodeState(record({ c: 1 }))).toEqual(UNINTERPRETABLE);
  });

  it('discards a record whose position is not a whole number of seconds from zero up', () => {
    for (const p of [-1, 1.5, '3', null, undefined, Number.NaN]) {
      expect(decodeState(record({ p })), String(p)).toEqual(UNINTERPRETABLE);
    }
  });

  it('reads only its own properties', () => {
    expect(decodeState(Object.create(record({ p: 3 })))).toEqual(UNINTERPRETABLE);
    expect(decodeState(record(Object.create({ p: 3 })))).toEqual(UNINTERPRETABLE);
    const getter = Object.defineProperty({}, 'p', { get: () => 3, enumerable: true });
    expect(decodeState(record(getter))).toEqual(UNINTERPRETABLE);
  });

  it('treats any finished mark but 1 as not finished', () => {
    expect(decodeState(record({ p: 3, c: true })).model.completed).toBe(false);
    expect(decodeState(record({ p: 3, c: 0 })).model.completed).toBe(false);
  });
});

describe('the state the widget core takes', () => {
  it('is the same payload, without the envelope', () => {
    expect(audioState.version).toBe(STATE_VERSION);
    expect(audioState.encode(model(12.9, true, 30, 46))).toEqual({ p: 12, c: 1, t: 30, l: 46 });
    expect(audioState.decode({ p: 12, c: 1, t: 30, l: 46 })).toEqual(model(12, true, 30, 46));
    expect(audioState.decode({ p: 12, x: 1 })).toBeUndefined();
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
