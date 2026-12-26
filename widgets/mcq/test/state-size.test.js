// The learner-state record: what it costs, what it round-trips, and what it refuses.
//
// THE SIZE ASSERTIONS MEASURE THE REAL OUTPUT OF `encodeState`, NOT A STRING LITERAL. The
// widget hands the host a record as a value and the host does the only encoding, so the bytes
// measured here are `JSON.stringify` of exactly what `encodeState` returns. A test that
// measured a literal would keep passing after the encoder started writing something else.
//
// THE MEASUREMENT COMES FROM `@webnubs/protocol-types`, NEVER FROM `.length`. `STATE-008`
// fixes the unit as encoded UTF-8 bytes and `STATE-009` forbids characters, unencoded string
// length, and pre-serialisation size. The two diverge the moment anything is non-ASCII, and an
// option identifier is a string an author chose.
//
// It is imported by relative path because `@webnubs/protocol-types` is not a declared
// dependency of this package and must not become one: the helper belongs in the test, not in
// the shipped module.
//
// THE TWO REJECTED PAYLOADS ARE FIXTURES RATHER THAN A COMMENT, because both are what an
// unguarded refactor produces (readable keys, or stored option text) and a comment saying they
// were considered does not fail when somebody reintroduces one.
//
// The prototype-pollution fixtures are built with `JSON.parse`, because an object literal
// `{__proto__: …}` sets a prototype and creates no own key, which would assert nothing.

import { describe, expect, it } from 'vitest';
import { measureStateBytes } from '../../../packages/protocol-types/src/state.js';
import { STATE_VERSION, decodeState, encodeState } from '../src/state.js';

/**
 * A budget every canonical shape must clear.
 *
 * RAISED FROM 60 TO 80 ON 2026-12-26, when the record moved into the shared
 * `{stateVersion, payload}` envelope. The envelope costs 23 bytes over the flat `{v, …}` record
 * it replaced (`{"stateVersion":1,"payload":{` and `}}` against `{"v":1,` and `}`), which takes
 * the three shapes from 23, 38 and 54 bytes to 46, 61 and 77. The largest is 2% of the 4,096
 * characters SCORM 1.2 allows a whole attempt's `suspend_data`.
 */
const CEILING_BYTES = 80;

/** What the shared envelope adds around any payload, in bytes: `{"stateVersion":1,"payload":` and `}`. */
const ENVELOPE_BYTES = 29;

/** The option list a restored selection is interpreted against. */
const OPTIONS = Object.freeze([
  { id: 'a', label: 'Alpha', correct: true },
  { id: 'b', label: 'Bravo', correct: true },
  { id: 'c', label: 'Charlie', correct: false },
  { id: 'd', label: 'Delta', correct: false },
  { id: 'e', label: 'Echo', correct: false },
  { id: 'f', label: 'Foxtrot', correct: false },
  { id: 'g', label: 'Golf', correct: false },
  { id: 'h', label: 'Hotel', correct: false },
]);

/** The record as the host encodes it: the bytes that get stored. */
const encoded = (model, policy) => JSON.stringify(encodeState(model, policy));

/** A stored record around a payload, for the cases the encoder would never write. */
const stored = (payload, stateVersion = STATE_VERSION) => ({ stateVersion, payload });

/** The three shapes the design was measured on. */
const CANONICAL = Object.freeze(
  [
    {
      name: 'unsubmitted, single-answer',
      model: { selectedIds: ['b'], attempt: 1 },
      policy: 'highest',
      expected: 46,
    },
    {
      name: 'submitted, single-answer, retained score present',
      model: { selectedIds: ['b'], attempt: 1, scored: true, retainedScore: 0.75 },
      policy: 'highest',
      expected: 61,
    },
    {
      name: 'submitted, five of eight selected, retained score present',
      model: {
        selectedIds: ['a', 'b', 'c', 'd', 'e'],
        attempt: 1,
        scored: true,
        retainedScore: 0.75,
      },
      policy: 'highest',
      expected: 77,
    },
  ].map((shape) => Object.freeze({ ...shape, encoded: encoded(shape.model, shape.policy) })),
);

/** Same information, payload keys somebody made readable. Rejected. */
const VERBOSE_KEYS = JSON.stringify(
  stored({
    selectedOptionIds: ['a', 'b', 'c', 'd', 'e'],
    attemptNumber: 1,
    isScored: true,
    highestScore: 0.75,
  }),
);

/** Same information, storing what the learner saw rather than what identifies it. Rejected. */
const OPTION_TEXT = JSON.stringify(
  stored({ s: ['Alpha', 'Bravo', 'Charlie', 'Delta', 'Echo'], a: 1, d: 1, h: 0.75 }),
);

const bytesOf = (serialised) => measureStateBytes(serialised).bytes;

describe('the encoder writes the shared record', () => {
  it('returns a record, not a string, so nothing downstream encodes twice', () => {
    const value = encodeState(CANONICAL[0].model, CANONICAL[0].policy);
    expect(value).toEqual({ stateVersion: STATE_VERSION, payload: { s: ['b'], a: 1 } });
    expect(Object.keys(value)).toEqual(['stateVersion', 'payload']);
  });

  it('writes no flat `v` stamp, which is the record an earlier version wrote', () => {
    const value = encodeState(CANONICAL[2].model, CANONICAL[2].policy);
    expect(Object.hasOwn(value, 'v')).toBe(false);
    expect(Object.hasOwn(value.payload, 'v')).toBe(false);
  });

  it('omits every field that carries nothing', () => {
    // The omissions are where the byte numbers come from.
    expect(encodeState({ selectedIds: [], attempt: 1 }, 'highest')).toEqual(stored({ a: 1 }));
    expect(
      encodeState({ selectedIds: ['a'], attempt: 2, scored: true, retainedScore: 0.5 }, 'latest'),
    ).toEqual(stored({ s: ['a'], a: 2, d: 1 }));
    expect(
      encodeState({ selectedIds: ['a'], attempt: 2, scored: true, retainedScore: 0.5 }, 'highest'),
    ).toEqual(stored({ s: ['a'], a: 2, d: 1, h: 0.5 }));
  });

  it('copies the selection rather than aliasing the caller’s array', () => {
    // The record is handed across a boundary as a live object, so an alias would be a
    // reference into the widget's own state inside a value the host is about to serialise.
    const selectedIds = ['a', 'b'];
    const value = encodeState({ selectedIds, attempt: 1 }, 'highest');
    expect(value.payload.s).toEqual(['a', 'b']);
    expect(value.payload.s).not.toBe(selectedIds);
  });
});

describe('the three canonical shapes, measured', () => {
  for (const shape of CANONICAL) {
    it(`encodes ${shape.name} in under ${CEILING_BYTES} bytes`, () => {
      const measured = measureStateBytes(shape.encoded, CEILING_BYTES);
      expect(measured.bytes, `${shape.name} encoded as ${shape.encoded}`).toBeLessThan(
        CEILING_BYTES,
      );
      expect(measured.withinBudget).toBe(true);
      expect(measured.overageBytes).toBe(0);
    });

    it(`encodes ${shape.name} at exactly ${shape.expected} bytes`, () => {
      // Exact rather than "under the ceiling", so a change that made the record bigger while
      // staying inside the ceiling has to be noticed and re-justified rather than absorbed.
      expect(bytesOf(shape.encoded), shape.encoded).toBe(shape.expected);
    });
  }

  it('spends exactly the envelope on top of the payload, and nothing else', () => {
    // The figure in the ceiling's note, measured rather than stated.
    for (const shape of CANONICAL) {
      const payload = JSON.stringify(encodeState(shape.model, shape.policy).payload);
      expect(bytesOf(shape.encoded) - bytesOf(payload), shape.name).toBe(ENVELOPE_BYTES);
    }
  });

  it('measures in encoded bytes, not characters, so a non-ASCII identifier is counted honestly', () => {
    const ascii = encoded({ selectedIds: ['ab'], attempt: 1 }, 'highest');
    const cjk = encoded({ selectedIds: ['漢字'], attempt: 1 }, 'highest');
    // Identical character counts; the encoded sizes differ by four bytes.
    expect(cjk.length).toBe(ascii.length);
    expect(bytesOf(cjk)).toBe(bytesOf(ascii) + 4);
  });
});

describe('the two rejected payloads, kept as negative fixtures', () => {
  const shipped = CANONICAL[2].encoded;

  it('costs more with verbose keys, and the numbers are the argument', () => {
    expect(
      bytesOf(VERBOSE_KEYS),
      `verbose keys cost ${bytesOf(VERBOSE_KEYS)} bytes against the shipped shape's ${bytesOf(shipped)}`,
    ).toBeGreaterThan(bytesOf(shipped));
    expect(bytesOf(VERBOSE_KEYS)).toBe(126);
    expect(bytesOf(shipped)).toBe(77);
  });

  it('costs more storing option text, and that cost is not even bounded by this widget', () => {
    expect(
      bytesOf(OPTION_TEXT),
      `option text costs ${bytesOf(OPTION_TEXT)} bytes against the shipped shape's ${bytesOf(shipped)}`,
    ).toBeGreaterThan(bytesOf(shipped));
    expect(bytesOf(OPTION_TEXT)).toBe(98);

    // The number above is a property of these five short labels rather than of the design.
    // Lengthen the labels and it grows without anything about the widget changing.
    const longer = JSON.stringify(
      stored({
        s: [
          'The mitochondrion is the powerhouse of the cell',
          'Chloroplasts conduct photosynthesis',
        ],
        a: 1,
        d: 1,
        h: 0.75,
      }),
    );
    expect(bytesOf(longer)).toBeGreaterThan(bytesOf(OPTION_TEXT));
    expect(bytesOf(longer)).toBeGreaterThan(CEILING_BYTES);
  });

  it('never writes an option label into the record', () => {
    for (const shape of CANONICAL) {
      for (const option of OPTIONS) {
        expect(shape.encoded).not.toContain(option.label);
      }
    }
  });
});

describe('the record round-trips exactly', () => {
  it('restores a single-answer selection, as exactly {discarded, model}', () => {
    const record = encodeState({ selectedIds: ['b'], attempt: 1 }, 'highest');
    expect(decodeState(record, OPTIONS)).toEqual({
      discarded: false,
      model: { selectedIds: ['b'], attempt: 1, scored: false, retainedScore: undefined },
    });
    expect(Object.keys(decodeState(record, OPTIONS))).toEqual(['discarded', 'model']);
  });

  it('restores a submitted attempt with its retained score', () => {
    const model = { selectedIds: ['b'], attempt: 3, scored: true, retainedScore: 0.75 };
    const result = decodeState(encodeState(model, 'highest'), OPTIONS);
    expect(result.discarded).toBe(false);
    expect(result.model).toEqual({
      selectedIds: ['b'],
      attempt: 3,
      scored: true,
      retainedScore: 0.75,
    });
  });

  it('restores the post-submit view rather than an unsubmitted form holding a committed answer', () => {
    const result = decodeState(
      encodeState({ selectedIds: ['a'], attempt: 1, scored: true, retainedScore: 1 }, 'highest'),
      OPTIONS,
    );
    expect(result.model.scored).toBe(true);
  });

  it('repopulates a partial multi-selection exactly when every member is still valid', () => {
    const selectedIds = ['a', 'c', 'e'];
    const result = decodeState(encodeState({ selectedIds, attempt: 2 }, 'latest'), OPTIONS);
    expect(result.discarded).toBe(false);
    expect(result.model.selectedIds).toEqual(selectedIds);
  });

  it('restores an empty selection, which is what a submitted-with-nothing attempt looks like', () => {
    const model = { selectedIds: [], attempt: 1, scored: true };
    const result = decodeState(encodeState(model, 'latest'), OPTIONS);
    expect(result.discarded).toBe(false);
    expect(result.model.selectedIds).toEqual([]);
    expect(result.model.scored).toBe(true);
    // The empty selection is an absence rather than an empty array in the record.
    expect(encoded(model, 'latest')).not.toContain('"s"');
  });

  it('survives the whole path the host takes: value out, JSON in the middle, record back', () => {
    // The host stringifies, the platform stores text, and the adapter hands back whatever
    // `JSON.parse` produced.
    const model = { selectedIds: ['a', 'c'], attempt: 4, scored: true, retainedScore: 0.5 };
    const acrossTheWire = JSON.parse(JSON.stringify(encodeState(model, 'highest')));
    const result = decodeState(acrossTheWire, OPTIONS);
    expect(result.discarded).toBe(false);
    expect(result.model).toEqual({
      selectedIds: ['a', 'c'],
      attempt: 4,
      scored: true,
      retainedScore: 0.5,
    });
  });

  it('freezes the restored model, and hands over a copy of the stored selection', () => {
    const record = encodeState({ selectedIds: ['a'], attempt: 1 }, 'highest');
    const result = decodeState(record, OPTIONS);
    expect(Object.isFrozen(result.model)).toBe(true);
    expect(result.model.selectedIds).not.toBe(record.payload.s);
  });
});

describe('the retained score is written only where it is not recomputable', () => {
  const model = { selectedIds: ['a'], attempt: 2, scored: true, retainedScore: 0.5 };

  it('writes it under the retain-the-best policy', () => {
    expect(encoded(model, 'highest')).toContain('"h"');
    expect(decodeState(encodeState(model, 'highest'), OPTIONS).model.retainedScore).toBe(0.5);
  });

  it('omits it under the policy where it is recomputable from the selection', () => {
    expect(encoded(model, 'latest')).not.toContain('"h"');
    expect(decodeState(encodeState(model, 'latest'), OPTIONS).model.retainedScore).toBeUndefined();
  });

  it('spends fewer bytes under the policy that does not need it', () => {
    expect(bytesOf(encoded(model, 'latest'))).toBeLessThan(bytesOf(encoded(model, 'highest')));
  });
});

describe('discard is whole, and it says why', () => {
  const valid = encodeState({ selectedIds: ['a'], attempt: 1 }, 'highest');

  it('discards an unknown version and reports it, as exactly {discarded, reason}', () => {
    const future = stored({ s: ['a'], a: 1 }, STATE_VERSION + 1);
    expect(decodeState(future, OPTIONS)).toEqual({ discarded: true, reason: 'unknown-version' });
    expect(Object.keys(decodeState(future, OPTIONS))).toEqual(['discarded', 'reason']);
  });

  it('discards an older version too, rather than migrating it', () => {
    expect(decodeState(stored({ s: ['a'], a: 1 }, 0), OPTIONS).reason).toBe('unknown-version');
  });

  it('does not look at the payload of a record whose version it does not know', () => {
    // A payload that would be refused on its own terms, and one naming an option the content
    // lacks, are both reported as the version: the payload was never read.
    expect(decodeState(stored({ a: 0 }, 99), OPTIONS).reason).toBe('unknown-version');
    expect(decodeState(stored({ s: ['gone'], a: 1 }, 99), OPTIONS).reason).toBe('unknown-version');
  });

  it('discards a version stamp that is not an integer as uninterpretable', () => {
    for (const stateVersion of ['1', 1.5, null, true]) {
      expect(decodeState(stored({ a: 1 }, stateVersion), OPTIONS)).toEqual({
        discarded: true,
        reason: 'uninterpretable',
      });
    }
  });

  it('DISCARDS THE FLAT RECORD AN EARLIER VERSION WROTE, every field of it valid', () => {
    // No compatibility, by decision: nothing was in real use. The old `{v: 1, …}` record is not
    // read, repaired or migrated; the learner starts clean.
    for (const flat of [
      { v: 1, a: 1 },
      { v: 1, s: ['a'], a: 1 },
      { v: 1, s: ['a', 'b'], a: 2, d: 1, h: 0.5 },
    ]) {
      expect(decodeState(flat, OPTIONS), JSON.stringify(flat)).toEqual({
        discarded: true,
        reason: 'uninterpretable',
      });
    }
  });

  it('DISCARDS THE WHOLE RECORD when a selection names an option the content no longer has', () => {
    // Filtering the unknown member and keeping the rest is the failure this exists to
    // prevent: it hands a learner part of an answer they gave, with nothing telling them it
    // was trimmed and no way to put back what is missing.
    const record = encodeState({ selectedIds: ['a', 'b'], attempt: 1 }, 'highest');
    const shortened = OPTIONS.filter((option) => option.id !== 'b');
    const result = decodeState(record, shortened);

    expect(result).toEqual({ discarded: true, reason: 'unknown-option' });
    // The assertion that names the bug rather than merely avoiding it: NOT the surviving
    // subset.
    expect(result).not.toMatchObject({ model: { selectedIds: ['a'] } });
  });

  it('discards rather than salvaging even when only one member of many is unknown', () => {
    const record = encodeState({ selectedIds: ['a', 'b', 'c', 'd'], attempt: 1 }, 'highest');
    const shortened = OPTIONS.filter((option) => option.id !== 'd');
    expect(decodeState(record, shortened)).toEqual({ discarded: true, reason: 'unknown-option' });
  });

  it('knows an option only by an own string id, and no options means no known option', () => {
    const record = encodeState({ selectedIds: ['a'], attempt: 1 }, 'highest');
    for (const options of [undefined, null, 'a', [], [null, 'a', { id: 7 }, {}]]) {
      expect(decodeState(record, options).reason, JSON.stringify(options)).toBe('unknown-option');
    }
    // A record with no selection needs no option to be read.
    expect(decodeState(stored({ a: 1 }), undefined).discarded).toBe(false);
  });

  it('reports a structural fault ahead of an unknown option', () => {
    // The selection is checked last, so a record wrong in two ways is the general reason.
    expect(decodeState(stored({ s: ['gone'], a: 0 }), OPTIONS).reason).toBe('uninterpretable');
    expect(decodeState(stored({ s: ['gone', 'gone'], a: 1 }), OPTIONS).reason).toBe(
      'uninterpretable',
    );
  });

  it('discards a string, which is what a doubly encoded record looks like', () => {
    const text = encoded({ selectedIds: ['a'], attempt: 1 }, 'highest');
    expect(decodeState(text, OPTIONS)).toEqual({ discarded: true, reason: 'uninterpretable' });
  });

  it('discards everything that is not a plain object', () => {
    for (const notARecord of [
      undefined,
      null,
      '',
      '{not json',
      '{"stateVersion":1,"payload":{"a":1}}',
      [],
      [stored({ a: 1 })],
      7,
      true,
      new Map(),
    ]) {
      expect(decodeState(notARecord, OPTIONS), String(notARecord)).toEqual({
        discarded: true,
        reason: 'uninterpretable',
      });
    }
  });

  it('discards a payload carrying a key this shape does not define', () => {
    expect(decodeState(stored({ s: ['a'], a: 1, z: 'surprise' }), OPTIONS).reason).toBe(
      'uninterpretable',
    );
    // The old stamp inside a payload is one more unknown key.
    expect(decodeState(stored({ v: 1, a: 1 }), OPTIONS).reason).toBe('uninterpretable');
  });

  it('discards a record carrying a top-level key the envelope does not define', () => {
    const extra = { stateVersion: 1, payload: { a: 1 }, extra: true };
    expect(decodeState(extra, OPTIONS).reason).toBe('uninterpretable');
    expect(decodeState({ stateVersion: 1 }, OPTIONS).reason).toBe('uninterpretable');
    expect(decodeState({ payload: { a: 1 } }, OPTIONS).reason).toBe('uninterpretable');
  });

  it('discards a structurally wrong payload rather than repairing it', () => {
    const cases = [
      null,
      [],
      'a',
      {},
      { a: null },
      { a: [] },
      { a: 'a' },
      { a: 0 },
      { a: -1 },
      { a: 1.5 },
      { a: '1' },
      { s: ['a'] },
      { s: 'a', a: 1 },
      { s: { 0: 'a' }, a: 1 },
      { s: ['a', ''], a: 1 },
      { s: ['a', 'a'], a: 1 },
      { s: ['a', 7], a: 1 },
      { a: 1, d: 0 },
      { a: 1, d: true },
      { a: 1, d: undefined },
      { a: 1, h: 1.5 },
      { a: 1, h: -1 },
      { a: 1, h: '0.5' },
      { a: 1, h: null },
      { a: 1, h: Number.NaN },
      { a: 1, h: Number.POSITIVE_INFINITY },
    ];
    for (const payload of cases) {
      expect(decodeState(stored(payload), OPTIONS), JSON.stringify(payload)).toEqual({
        discarded: true,
        reason: 'uninterpretable',
      });
    }
  });

  it('accepts the retained score at both ends of its range', () => {
    expect(decodeState(stored({ a: 1, h: 0 }), OPTIONS).model.retainedScore).toBe(0);
    expect(decodeState(stored({ a: 1, h: 1 }), OPTIONS).model.retainedScore).toBe(1);
  });

  it('discards rather than adopting a record whose keys are prototype names', () => {
    // The record is never spread and never assigned from; values are read as own data
    // properties, after the key check. `JSON.parse` creates the own `__proto__` property a
    // stored record would carry.
    const inPayload = JSON.parse(
      '{"stateVersion":1,"payload":{"a":1,"__proto__":{"polluted":true}}}',
    );
    expect(Object.hasOwn(inPayload.payload, '__proto__')).toBe(true);
    expect(decodeState(inPayload, OPTIONS)).toEqual({ discarded: true, reason: 'uninterpretable' });
    expect({}.polluted).toBeUndefined();
    expect(Object.prototype.polluted).toBeUndefined();

    const atTop = JSON.parse('{"stateVersion":1,"payload":{"a":1},"__proto__":{"polluted2":true}}');
    expect(Object.hasOwn(atTop, '__proto__')).toBe(true);
    expect(decodeState(atTop, OPTIONS)).toEqual({ discarded: true, reason: 'uninterpretable' });
    expect({}.polluted2).toBeUndefined();
    expect(Object.prototype.polluted2).toBeUndefined();
  });

  it('reads nothing a record merely inherits, and runs no getter', () => {
    // An attempt number on the prototype is not this record's attempt number.
    const inherited = Object.create({ a: 1 });
    expect(decodeState(stored(inherited), OPTIONS).reason).toBe('uninterpretable');

    let ran = false;
    const withGetter = {};
    Object.defineProperty(withGetter, 'a', {
      enumerable: true,
      get() {
        ran = true;
        return 1;
      },
    });
    expect(decodeState(stored(withGetter), OPTIONS).reason).toBe('uninterpretable');
    expect(ran).toBe(false);

    // A key that is not enumerable, or is a symbol, is still a key this shape does not define.
    const hidden = { a: 1 };
    Object.defineProperty(hidden, 'z', { value: 1, enumerable: false });
    expect(decodeState(stored(hidden), OPTIONS).reason).toBe('uninterpretable');
    expect(decodeState(stored({ a: 1, [Symbol('z')]: 1 }), OPTIONS).reason).toBe('uninterpretable');
  });

  it('reads a null-prototype record, which is what an adapter may hand over', () => {
    const payload = Object.assign(Object.create(null), { s: ['a'], a: 1 });
    const fromAdapter = Object.assign(Object.create(null), {
      stateVersion: STATE_VERSION,
      payload,
    });
    const result = decodeState(fromAdapter, OPTIONS);
    expect(result.discarded).toBe(false);
    expect(result.model.selectedIds).toEqual(['a']);
  });

  it('reports one of the closed set of reasons, never a free-form string', () => {
    const reasons = new Set(['unknown-version', 'uninterpretable', 'unknown-option']);
    const seen = new Set();
    for (const record of [
      '',
      '{not json',
      { v: 1, a: 1 },
      stored({ a: 1 }, 9),
      stored({ a: 0 }),
      valid,
    ]) {
      // Against no options, so the valid record is the unknown-option case.
      const result = decodeState(record, []);
      expect(result.discarded, JSON.stringify(record)).toBe(true);
      expect(reasons.has(result.reason), result.reason).toBe(true);
      seen.add(result.reason);
    }
    // Anti-vacuity: the inputs between them reach every reason.
    expect([...seen].sort()).toEqual([...reasons].sort());
  });
});

describe('encodeState refuses a model this widget could not have produced', () => {
  it('throws rather than writing a record with no attempt number', () => {
    expect(() => encodeState({ selectedIds: ['a'] }, 'highest')).toThrow(TypeError);
    expect(() => encodeState({ selectedIds: ['a'], attempt: 0 }, 'highest')).toThrow(TypeError);
    expect(() => encodeState({ selectedIds: ['a'], attempt: 1.5 }, 'highest')).toThrow(TypeError);
  });

  it('throws on a selection that is not a list of strings', () => {
    expect(() => encodeState({ selectedIds: 'a', attempt: 1 }, 'highest')).toThrow(TypeError);
    expect(() => encodeState({ selectedIds: [1], attempt: 1 }, 'highest')).toThrow(TypeError);
  });

  it('throws on something that is not a model at all', () => {
    expect(() => encodeState(null, 'highest')).toThrow(TypeError);
    expect(() => encodeState('state', 'highest')).toThrow(TypeError);
  });

  it('throws here while decodeState never throws, which is the asymmetry that matters', () => {
    // A malformed model is this widget's own programming error and should reach the person
    // who wrote it. A malformed record is a learner's Tuesday and must not take the page out.
    expect(() => encodeState({}, 'highest')).toThrow();
    for (const hostile of ['', '{', [], null, { stateVersion: 1 }, 'text', 7, stored(null)]) {
      expect(() => decodeState(hostile, OPTIONS)).not.toThrow();
    }
  });
});

describe('the state version is independent of everything else', () => {
  it('is a monotonic integer starting at one', () => {
    expect(Number.isInteger(STATE_VERSION)).toBe(true);
    expect(STATE_VERSION).toBe(1);
  });

  it('is stamped on every record', () => {
    expect(encodeState({ selectedIds: ['a'], attempt: 1 }, 'highest').stateVersion).toBe(
      STATE_VERSION,
    );
  });

  it('is not the content schema version, and nothing here reads one', () => {
    // `configVersion` in the form schema says what an author wrote; this says what a learner's
    // stored work looks like. A record carrying one is refused, in the envelope or the payload.
    const inEnvelope = { stateVersion: 1, configVersion: 1, payload: { a: 1 } };
    expect(decodeState(inEnvelope, OPTIONS).reason).toBe('uninterpretable');
    expect(decodeState(stored({ a: 1, configVersion: 1 }), OPTIONS).reason).toBe('uninterpretable');
  });
});
