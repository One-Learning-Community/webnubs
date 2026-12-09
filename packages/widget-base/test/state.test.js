// `@webnubs/widget-base/state`: the per-nub state plumbing, written once.
//
// Node project, no DOM. Everything under test is plain functions over an `AbortSignal`,
// an `EventTarget` and a host services object, and Node supplies all three. A test that
// needed a document here would be a sign the subpath had stopped being Lit-free and
// DOM-free, which `subpaths-import-nothing.test.js` asserts from the other side.
//
// The bounded calls are graded on the four ways a host service can fail a widget
// (CHANNEL-014, CHANNEL-015, LIFECYCLE-014): it never answers, the element leaves the
// page, it throws or rejects, or it answers with something that is not an object. And on
// the one property that makes the other four safe to rely on: the promise never rejects.

import { readFileSync } from 'node:fs';

import { afterEach, describe, expect, it, vi } from 'vitest';

import { DEFAULT_TIMEOUT_MS } from '../src/codes.js';
import {
  STATE_DEADLINE_MS,
  STATE_DISCARDED_EVENT,
  beginAttempt,
  createConfigGate,
  decodeStateRecord,
  encodeStateRecord,
  hasExactKeys,
  isPlainObject,
  readOwn,
  readStateBounded,
  reportStateDiscard,
  writeStateBounded,
} from '../src/state.js';

const SCOPE = Object.freeze({ contentInstanceId: 'ci-1', widgetId: 'w-1' });

/** A host whose read and write never settle, recording the signal each was handed. */
function silentHost() {
  const seen = { read: null, write: null };
  return {
    seen,
    services: {
      readState(_scope, { signal }) {
        seen.read = signal;
        return new Promise(() => {});
      },
      writeState(_scope, _value, { signal }) {
        seen.write = signal;
        return new Promise(() => {});
      },
    },
  };
}

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('readStateBounded and writeStateBounded', () => {
  it("pass the host's object answer through, with the scope, the value and a signal", async () => {
    const calls = [];
    const services = {
      readState: (scope, options) => {
        calls.push(['read', scope, options.signal instanceof AbortSignal]);
        return Promise.resolve({ ok: true, found: true, value: { a: 1 } });
      },
      writeState: (scope, value, options) => {
        calls.push(['write', scope, value, options.signal instanceof AbortSignal]);
        return { ok: true };
      },
    };
    const lifetime = new AbortController().signal;

    await expect(readStateBounded(services, SCOPE, lifetime, 1000)).resolves.toEqual({
      ok: true,
      found: true,
      value: { a: 1 },
    });
    await expect(writeStateBounded(services, SCOPE, { b: 2 }, lifetime, 1000)).resolves.toEqual({
      ok: true,
    });
    expect(calls).toEqual([
      ['read', SCOPE, true],
      ['write', SCOPE, { b: 2 }, true],
    ]);
  });

  it('settle as timeout at the deadline and abort the signal the host holds with a TimeoutError', async () => {
    vi.useFakeTimers();
    const { seen, services } = silentHost();
    const lifetime = new AbortController().signal;

    const read = readStateBounded(services, SCOPE, lifetime, 250);
    const write = writeStateBounded(services, SCOPE, { x: 1 }, lifetime, 250);
    await vi.advanceTimersByTimeAsync(249);
    expect(seen.read.aborted).toBe(false);
    expect(seen.write.aborted).toBe(false);
    await vi.advanceTimersByTimeAsync(1);

    await expect(read).resolves.toEqual({ ok: false, code: 'timeout' });
    await expect(write).resolves.toEqual({ ok: false, code: 'timeout' });
    for (const signal of [seen.read, seen.write]) {
      expect(signal.aborted).toBe(true);
      expect(signal.reason).toBeInstanceOf(DOMException);
      expect(signal.reason.name).toBe('TimeoutError');
    }
  });

  it('settle as aborted without calling the host when the lifetime is already aborted', async () => {
    const readState = vi.fn();
    const writeState = vi.fn();
    const controller = new AbortController();
    controller.abort();

    await expect(
      readStateBounded({ readState, writeState }, SCOPE, controller.signal, 1000),
    ).resolves.toEqual({ ok: false, code: 'aborted' });
    await expect(
      writeStateBounded({ readState, writeState }, SCOPE, {}, controller.signal, 1000),
    ).resolves.toEqual({ ok: false, code: 'aborted' });
    expect(readState).not.toHaveBeenCalled();
    expect(writeState).not.toHaveBeenCalled();
  });

  it("settle as aborted when the lifetime aborts mid-call, handing the host the lifetime's reason", async () => {
    const { seen, services } = silentHost();
    const controller = new AbortController();
    const reason = new Error('disconnected');

    const read = readStateBounded(services, SCOPE, controller.signal, 60_000);
    const write = writeStateBounded(services, SCOPE, 1, controller.signal, 60_000);
    controller.abort(reason);

    await expect(read).resolves.toEqual({ ok: false, code: 'aborted' });
    await expect(write).resolves.toEqual({ ok: false, code: 'aborted' });
    expect(seen.read.aborted).toBe(true);
    expect(seen.read.reason).toBe(reason);
    expect(seen.write.reason).toBe(reason);
  });

  it('settle as transport on a throw, a rejection, a null answer and a string answer', async () => {
    const lifetime = new AbortController().signal;
    const answers = [
      () => {
        throw new Error('sync');
      },
      () => Promise.reject(new Error('async')),
      () => Promise.resolve(null),
      () => 'ok',
    ];
    for (const answer of answers) {
      const services = { readState: answer, writeState: answer };
      await expect(readStateBounded(services, SCOPE, lifetime, 1000)).resolves.toEqual({
        ok: false,
        code: 'transport',
      });
      await expect(writeStateBounded(services, SCOPE, 0, lifetime, 1000)).resolves.toEqual({
        ok: false,
        code: 'transport',
      });
    }
  });

  it('never reject, even when the services object has no such method', async () => {
    const lifetime = new AbortController().signal;
    const outcomes = await Promise.allSettled([
      readStateBounded({}, SCOPE, lifetime, 1000),
      writeStateBounded(null, SCOPE, 0, lifetime, 1000),
    ]);
    expect(outcomes.map((outcome) => outcome.status)).toEqual(['fulfilled', 'fulfilled']);
    expect(outcomes.map((outcome) => outcome.value.code)).toEqual(['transport', 'transport']);
  });

  it('hand out a fresh failure object per settlement, so a widget may mutate the one it got', async () => {
    const lifetime = new AbortController().signal;
    const services = { readState: () => null, writeState: () => null };
    const first = await readStateBounded(services, SCOPE, lifetime, 1000);
    const second = await readStateBounded(services, SCOPE, lifetime, 1000);
    expect(first).not.toBe(second);
    expect(Object.isFrozen(first)).toBe(false);
    first.detail = 'mine';
    expect(second).toEqual({ ok: false, code: 'transport' });
  });

  it("remove the lifetime's abort listener once the call settles, on every route", async () => {
    vi.useFakeTimers();
    const controller = new AbortController();
    const added = vi.spyOn(controller.signal, 'addEventListener');
    const removed = vi.spyOn(controller.signal, 'removeEventListener');

    await readStateBounded({ readState: () => ({ ok: true }) }, SCOPE, controller.signal, 100);
    await readStateBounded({ readState: () => null }, SCOPE, controller.signal, 100);
    const pending = readStateBounded(silentHost().services, SCOPE, controller.signal, 100);
    await vi.advanceTimersByTimeAsync(100);
    await pending;

    expect(added).toHaveBeenCalledTimes(3);
    expect(removed).toHaveBeenCalledTimes(3);
    for (const [index, call] of removed.mock.calls.entries()) {
      expect(call[0]).toBe('abort');
      expect(call[1]).toBe(added.mock.calls[index][1]);
    }
  });

  it('accept an undefined lifetime as one that never aborts, for a nub with no controller', async () => {
    vi.useFakeTimers();
    const services = {
      readState: () => ({ ok: true, found: false }),
      writeState: () => ({ ok: true }),
    };
    await expect(readStateBounded(services, SCOPE, undefined, 100)).resolves.toEqual({
      ok: true,
      found: false,
    });
    await expect(writeStateBounded(services, SCOPE, 1, undefined, 100)).resolves.toEqual({
      ok: true,
    });

    const pending = writeStateBounded(silentHost().services, SCOPE, 1, undefined, 100);
    await vi.advanceTimersByTimeAsync(100);
    await expect(pending).resolves.toEqual({ ok: false, code: 'timeout' });
  });
});

describe('the deadline default', () => {
  it('is the channel default, one five-second number', () => {
    expect(STATE_DEADLINE_MS).toBe(5000);
    expect(STATE_DEADLINE_MS).toBe(DEFAULT_TIMEOUT_MS);
  });

  it.each([0, -1, Number.NaN, Number.POSITIVE_INFINITY, '100', undefined])(
    'replaces an invalid deadline (%s) with the default',
    async (deadline) => {
      vi.useFakeTimers();
      const { services } = silentHost();
      let settled = false;
      const pending = readStateBounded(services, SCOPE, undefined, deadline).then((answer) => {
        settled = true;
        return answer;
      });
      await vi.advanceTimersByTimeAsync(STATE_DEADLINE_MS - 1);
      expect(settled).toBe(false);
      await vi.advanceTimersByTimeAsync(1);
      await expect(pending).resolves.toEqual({ ok: false, code: 'timeout' });
    },
  );
});

describe('encodeStateRecord', () => {
  it('wraps a payload as {stateVersion, payload}, with exactly those keys (STATE-001, STATE-020)', () => {
    const record = encodeStateRecord(1, { a: 1 });
    expect(record).toEqual({ stateVersion: 1, payload: { a: 1 } });
    expect(Reflect.ownKeys(record)).toEqual(['stateVersion', 'payload']);
  });

  it.each([0, -1, 1.5, '1', Number.NaN, undefined, null])(
    'throws a TypeError for a version that is not a positive integer (%s)',
    (version) => {
      expect(() => encodeStateRecord(version, {})).toThrow(TypeError);
      // Named, so a missing export (itself a TypeError) cannot pass this case.
      expect(() => encodeStateRecord(version, {})).toThrow(/stateVersion/);
    },
  );
});

describe('decodeStateRecord', () => {
  const decodePayload = (payload) => (readOwn(payload, 'ok') === true ? { ok: true } : undefined);
  const uninterpretable = { discarded: true, reason: 'uninterpretable' };

  it('returns the model for a whole record of the expected version', () => {
    expect(decodeStateRecord({ stateVersion: 1, payload: { ok: true } }, 1, decodePayload)).toEqual(
      { discarded: false, model: { ok: true } },
    );
    const bare = Object.assign(Object.create(null), { stateVersion: 1, payload: { ok: true } });
    expect(decodeStateRecord(bare, 1, decodePayload)).toEqual({
      discarded: false,
      model: { ok: true },
    });
  });

  it('hands the payload, and only the payload, to the nub decoder', () => {
    const seen = [];
    decodeStateRecord({ stateVersion: 3, payload: { ok: true } }, 3, (payload) => {
      seen.push(payload);
      return 1;
    });
    expect(seen).toEqual([{ ok: true }]);
  });

  it('reports another integer version as unknown-version (STATE-002)', () => {
    for (const version of [2, 0, -4]) {
      expect(
        decodeStateRecord({ stateVersion: version, payload: { ok: true } }, 1, decodePayload),
      ).toEqual({ discarded: true, reason: 'unknown-version' });
    }
  });

  it.each([
    ['a string', 'record'],
    ['null', null],
    ['an array', [1, { ok: true }]],
    ['undefined', undefined],
    ['an extra key', { stateVersion: 1, payload: { ok: true }, extra: 1 }],
    ['a missing payload', { stateVersion: 1 }],
    ['a missing version', { payload: { ok: true } }],
    ['a non-integer version', { stateVersion: 1.5, payload: { ok: true } }],
    ['a string version', { stateVersion: '1', payload: { ok: true } }],
    ['an array payload', { stateVersion: 1, payload: [] }],
    ['a null payload', { stateVersion: 1, payload: null }],
    ['a class-instance payload', { stateVersion: 1, payload: new Date(0) }],
    [
      'a class-instance record',
      Object.assign(new (class Record {})(), { stateVersion: 1, payload: {} }),
    ],
    ['a symbol key', { stateVersion: 1, payload: { ok: true }, [Symbol('x')]: 1 }],
  ])('discards %s as uninterpretable', (_label, value) => {
    expect(decodeStateRecord(value, 1, decodePayload)).toEqual(uninterpretable);
  });

  it('discards when the nub decoder returns undefined, and when it throws', () => {
    const record = { stateVersion: 1, payload: { ok: false } };
    expect(decodeStateRecord(record, 1, decodePayload)).toEqual(uninterpretable);
    expect(
      decodeStateRecord({ stateVersion: 1, payload: {} }, 1, () => {
        throw new Error('bad payload');
      }),
    ).toEqual(uninterpretable);
  });

  it('never invokes an accessor standing in for the payload or the version', () => {
    let reads = 0;
    const record = { stateVersion: 1 };
    Object.defineProperty(record, 'payload', {
      enumerable: true,
      get() {
        reads += 1;
        return { ok: true };
      },
    });
    expect(decodeStateRecord(record, 1, decodePayload)).toEqual(uninterpretable);

    const versioned = { payload: { ok: true } };
    Object.defineProperty(versioned, 'stateVersion', {
      enumerable: true,
      get() {
        reads += 1;
        return 1;
      },
    });
    expect(decodeStateRecord(versioned, 1, decodePayload)).toEqual(uninterpretable);
    expect(reads).toBe(0);
  });

  it('never throws, even on a proxy whose traps throw', () => {
    const hostile = new Proxy(
      {},
      {
        ownKeys() {
          throw new Error('trap');
        },
        getPrototypeOf() {
          throw new Error('trap');
        },
      },
    );
    expect(() => decodeStateRecord(hostile, 1, decodePayload)).not.toThrow();
    expect(decodeStateRecord(hostile, 1, decodePayload)).toEqual(uninterpretable);
  });
});

describe('reportStateDiscard', () => {
  it('dispatches one composed, bubbling event carrying only the reason (STATE-006, F-10)', () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const target = new EventTarget();
    const events = [];
    target.addEventListener(STATE_DISCARDED_EVENT, (event) => events.push(event));

    reportStateDiscard(target, 'unknown-version', '[nub] discarded');

    expect(STATE_DISCARDED_EVENT).toBe('webnubs-state-discarded');
    expect(events).toHaveLength(1);
    expect(events[0]).toBeInstanceOf(CustomEvent);
    expect(events[0].detail).toEqual({ reason: 'unknown-version' });
    expect(events[0].bubbles).toBe(true);
    expect(events[0].composed).toBe(true);
  });

  it('writes the diagnostic once when it is a non-empty string, and not at all otherwise', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    reportStateDiscard(new EventTarget(), 'uninterpretable', '[nub] record discarded');
    expect(warn.mock.calls).toEqual([['[nub] record discarded']]);

    warn.mockClear();
    for (const diagnostic of ['', undefined, null, 7]) {
      reportStateDiscard(new EventTarget(), 'uninterpretable', diagnostic);
    }
    expect(warn).not.toHaveBeenCalled();
  });
});

describe('the own-property readers', () => {
  it('readOwn reads an own data property and nothing else', () => {
    let reads = 0;
    const source = Object.create({ inherited: 1 });
    source.own = 2;
    Object.defineProperty(source, 'accessor', {
      get() {
        reads += 1;
        return 3;
      },
    });
    expect(readOwn(source, 'own')).toBe(2);
    expect(readOwn(source, 'inherited')).toBeUndefined();
    expect(readOwn(source, 'accessor')).toBeUndefined();
    expect(readOwn(source, 'constructor')).toBeUndefined();
    expect(reads).toBe(0);
    for (const primitive of [null, undefined, 'own', 1, true]) {
      expect(readOwn(primitive, 'own')).toBeUndefined();
    }
  });

  it('isPlainObject accepts {} and a null prototype, and rejects arrays, null and instances', () => {
    expect(isPlainObject({})).toBe(true);
    expect(isPlainObject(Object.create(null))).toBe(true);
    for (const value of [[], null, undefined, new Date(0), new (class Thing {})(), 'x', 1]) {
      expect(isPlainObject(value)).toBe(false);
    }
  });

  it('hasExactKeys counts every own key, so a symbol key fails it', () => {
    expect(hasExactKeys({ a: 1, b: 2 }, ['a', 'b'])).toBe(true);
    expect(hasExactKeys({ a: 1 }, ['a', 'b'])).toBe(false);
    expect(hasExactKeys({ a: 1, b: 2, c: 3 }, ['a', 'b'])).toBe(false);
    expect(hasExactKeys({ a: 1, [Symbol('s')]: 2 }, ['a'])).toBe(false);
    const hidden = { a: 1 };
    Object.defineProperty(hidden, 'b', { value: 2, enumerable: false });
    expect(hasExactKeys(hidden, ['a'])).toBe(false);
  });
});

describe('createConfigGate (LIFECYCLE-010, FORM-026)', () => {
  const SCHEMA = Object.freeze({ type: 'object' });

  it('validates once per config identity', () => {
    const validate = vi.fn(() => ({ valid: true }));
    const isValidConfig = createConfigGate(validate);
    const config = { a: 1 };

    expect(isValidConfig(config, SCHEMA)).toBe(true);
    expect(isValidConfig(config, SCHEMA)).toBe(true);
    expect(isValidConfig(config, SCHEMA)).toBe(true);
    expect(validate).toHaveBeenCalledTimes(1);
    expect(validate).toHaveBeenCalledWith(config, SCHEMA);
  });

  it('re-validates a new identity, even one with equal contents', () => {
    const validate = vi.fn((config) => ({ valid: config.ok === true }));
    const isValidConfig = createConfigGate(validate);

    expect(isValidConfig({ ok: true }, SCHEMA)).toBe(true);
    expect(isValidConfig({ ok: false }, SCHEMA)).toBe(false);
    expect(isValidConfig({ ok: true }, SCHEMA)).toBe(true);
    expect(validate).toHaveBeenCalledTimes(3);
  });

  it('is false for an invalid config, and for anything but a strict valid: true verdict', () => {
    for (const verdict of [{ valid: false }, { valid: 'true' }, {}, null, undefined]) {
      const isValidConfig = createConfigGate(() => verdict);
      expect(isValidConfig({}, SCHEMA)).toBe(false);
    }
  });

  it('is false before any config, without calling the validator', () => {
    const validate = vi.fn(() => ({ valid: true }));
    const isValidConfig = createConfigGate(validate);
    expect(isValidConfig(null, SCHEMA)).toBe(false);
    expect(isValidConfig(undefined, SCHEMA)).toBe(false);
    expect(validate).not.toHaveBeenCalled();
  });

  it('keeps one memo per gate, so two elements never share a verdict', () => {
    const validate = vi.fn(() => ({ valid: true }));
    const first = createConfigGate(validate);
    const second = createConfigGate(validate);
    const config = {};
    first(config, SCHEMA);
    second(config, SCHEMA);
    expect(validate).toHaveBeenCalledTimes(2);
  });

  it('imports no validator: each adopter passes its own widget-bundled one', () => {
    const source = readFileSync(new URL('../src/state.js', import.meta.url), 'utf8');
    const specifiers = [
      ...source.matchAll(/\bfrom\s*['"]([^'"]+)['"]/g),
      ...source.matchAll(/\bimport\s*\(\s*['"]([^'"]+)['"]\s*\)/g),
    ].map(([, specifier]) => specifier);
    // Anti-vacuity: the scan sees the module's own relative imports.
    expect(specifiers.length).toBeGreaterThan(0);
    expect(specifiers.filter((specifier) => specifier.includes('content-validate'))).toEqual([]);
  });
});

describe('beginAttempt (TELEMETRY-006, TELEMETRY-007)', () => {
  it('records attempt.started with an empty payload, once per underway period', () => {
    const recordEvent = vi.fn();
    const target = { attemptUnderway: false };

    expect(beginAttempt(target, { recordEvent })).toBe(true);
    expect(beginAttempt(target, { recordEvent })).toBe(false);
    expect(beginAttempt(target, { recordEvent })).toBe(false);

    expect(target.attemptUnderway).toBe(true);
    expect(recordEvent.mock.calls).toEqual([[{ verb: 'attempt.started', payload: {} }]]);
    expect(Reflect.ownKeys(recordEvent.mock.calls[0][0].payload)).toEqual([]);

    // The nub resets the flag on retry; the next learner action starts the next attempt.
    target.attemptUnderway = false;
    beginAttempt(target, { recordEvent });
    expect(recordEvent).toHaveBeenCalledTimes(2);
  });

  it('records nothing when the attempt is already underway, as after a restore', () => {
    const recordEvent = vi.fn();
    expect(beginAttempt({ attemptUnderway: true }, { recordEvent })).toBe(false);
    expect(recordEvent).not.toHaveBeenCalled();
  });

  it('marks the attempt underway with no host, and emits nothing', () => {
    const target = { attemptUnderway: false };
    expect(() => beginAttempt(target, undefined)).not.toThrow();
    expect(target.attemptUnderway).toBe(true);
  });
});
