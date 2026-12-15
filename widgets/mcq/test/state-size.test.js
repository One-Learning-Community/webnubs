// The learner-state record: what it costs, what it round-trips, and what it refuses.
//
// THE SIZE ASSERTIONS MEASURE THE REAL OUTPUT OF `encodeState`, NOT A STRING LITERAL. A test
// that measured a literal would keep passing after the encoder started writing something
// else, which is the only way this file could ever be wrong in a direction that matters.
//
// `encodeState` IS THE MEASUREMENT FUNCTION AND `encodeStateValue` IS WHAT CROSSES THE
// BOUNDARY, AND THE FIRST TEST IN THIS FILE IS THE IDENTITY HOLDING THE TWO TOGETHER. Until
// the record became a value this file measured a string the widget then handed to `writeState`, which the
// host stringified a SECOND time before measuring it — so every number below was a true
// statement about a string nothing stored. The widget now hands over the record as a
// VALUE and the host performs the only encoding on the path. That makes `encodeState`'s job
// purely to answer "what does this shape cost", and it is defined as
// `JSON.stringify(encodeStateValue(...))` precisely so it cannot drift from the bytes that
// are actually stored. Test one asserts that definition with `toBe` on the two strings
// rather than on their byte counts: two different strings of equal length would satisfy a
// byte comparison and would still be the bug.
//
// `packages/viewer/test/host-state-bytes.test.js` is the other half of that argument. It
// captures the string that reaches `allocator.admit` at the real boundary and asserts it is
// this file's string. Neither file is sufficient alone: this one pins the table, that one
// pins that the table describes the stored bytes.
//
// THE MEASUREMENT COMES FROM `@webnubs/protocol-types`, NEVER FROM `.length`. `STATE-008`
// fixes the unit as encoded UTF-8 bytes and `STATE-009` forbids characters, unencoded string
// length, and pre-serialisation size — with no exception clause. The two diverge the moment
// anything is non-ASCII, and an option identifier is a string an author chose. Importing the
// shared helper is also what makes a widget author and an adapter author get the SAME
// number, which is the failure `STATE-009` is actually about: two people each writing a
// length check and disagreeing about the unit.
//
// It is imported by relative path because `@webnubs/protocol-types` is not a declared
// dependency of this package and must not become one — the helper belongs in the test, not
// in the shipped module. `packages/protocol-types` has zero runtime dependencies and is
// deliberately absent from the browser-tier boundary rule, so this edge crosses nothing.
//
// THE TWO REJECTED ENCODINGS ARE FIXTURES RATHER THAN A COMMENT, because both are what an
// unguarded refactor produces — one by "making the keys readable", the other by "making the
// record self-describing" — and a comment saying they were considered does not fail when
// somebody reintroduces one.
//
// `decodeState` NOW TAKES THE ALREADY-PARSED RECORD, so the hostile fixtures below are built
// with `JSON.parse` rather than written as object literals wherever the key under test is
// `__proto__`. An object literal `{__proto__: …}` sets a prototype and creates no own key,
// which would make the prototype-pollution cases assert nothing at all. `JSON.parse` creates
// the own property, which is what the adapter's `parseState` hands over.

import { describe, expect, it } from 'vitest';
import { measureStateBytes } from '../../../packages/protocol-types/src/state.js';
import { STATE_VERSION, decodeState, encodeState, encodeStateValue } from '../src/state.js';

/**
 * A budget every canonical shape must clear with room to spare.
 *
 * LOWERED FROM 80 TO 60 ON 2026-09-15, when the record stopped carrying a `stateVersion`
 * and `payload` wrapper and started writing `{v, …}` inline like the four widgets built
 * after this one. A ceiling left at the old value would stop being a budget and start being
 * a number nothing could violate.
 */
const CEILING_BYTES = 60;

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

/**
 * The three shapes the design was measured on.
 *
 * The MODEL and the POLICY are the fixture rather than the encoded string, because both
 * encoders are now under test and each shape has to be put through both. `encoded` is
 * derived here so every assertion below reads the same string.
 */
const CANONICAL = Object.freeze(
  [
    {
      name: 'unsubmitted, single-answer',
      model: { selectedIds: ['b'], attempt: 1 },
      policy: 'highest',
      expected: 23,
    },
    {
      name: 'submitted, single-answer, retained score present',
      model: { selectedIds: ['b'], attempt: 1, scored: true, retainedScore: 0.75 },
      policy: 'highest',
      expected: 38,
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
      expected: 54,
    },
  ].map((shape) => Object.freeze({ ...shape, encoded: encodeState(shape.model, shape.policy) })),
);

/** Same information, keys somebody made readable. Rejected. */
const VERBOSE_KEYS = JSON.stringify({
  v: 1,
  ...{
    selectedOptionIds: ['a', 'b', 'c', 'd', 'e'],
    attemptNumber: 1,
    isScored: true,
    highestScore: 0.75,
  },
});

/** Same information, storing what the learner saw rather than what identifies it. Rejected. */
const OPTION_TEXT = JSON.stringify({
  v: 1,
  ...{ s: ['Alpha', 'Bravo', 'Charlie', 'Delta', 'Echo'], a: 1, d: 1, h: 0.75 },
});

const bytesOf = (serialised) => measureStateBytes(serialised).bytes;

describe('the measurement function is the stringify of the boundary function', () => {
  for (const shape of CANONICAL) {
    it(`produces one string for ${shape.name}, so the table cannot drift from the bytes`, () => {
      // `toBe` ON THE STRINGS, NOT ON THEIR BYTE COUNTS. Two different encodings of the same
      // record can have identical lengths — reordered keys are the obvious case — so a byte
      // comparison would pass for exactly the class of divergence this asserts against.
      expect(JSON.stringify(encodeStateValue(shape.model, shape.policy))).toBe(
        encodeState(shape.model, shape.policy),
      );
    });
  }

  it('returns a record, not a string, so nothing downstream encodes twice', () => {
    const value = encodeStateValue(CANONICAL[0].model, CANONICAL[0].policy);
    expect(typeof value).toBe('object');
    expect(Array.isArray(value)).toBe(false);
    expect(Object.keys(value)).toContain('v');
    expect(value.v).toBe(STATE_VERSION);
  });

  it('carries the field-omission rules with it rather than leaving them behind', () => {
    // The omissions are where the byte numbers come from. If they had stayed with the
    // stringify wrapper, the record crossing the boundary would be the bigger one and the
    // table below would describe a string nothing stored — which is the double-encoding defect restated.
    expect(encodeStateValue({ selectedIds: [], attempt: 1 }, 'highest')).toEqual({
      v: STATE_VERSION,
      a: 1,
    });
    expect(
      encodeStateValue(
        { selectedIds: ['a'], attempt: 2, scored: true, retainedScore: 0.5 },
        'latest',
      ),
    ).toEqual({ v: STATE_VERSION, s: ['a'], a: 2, d: 1 });
    expect(
      encodeStateValue(
        { selectedIds: ['a'], attempt: 2, scored: true, retainedScore: 0.5 },
        'highest',
      ),
    ).toEqual({ v: STATE_VERSION, s: ['a'], a: 2, d: 1, h: 0.5 });
  });

  it('copies the selection rather than aliasing the caller’s array', () => {
    // The record is now handed across a boundary instead of being stringified on the spot,
    // so an alias would be a live reference into the widget's own state sitting in a value
    // the host is about to serialise. The copy predates this change; the exposure does not.
    const selectedIds = ['a', 'b'];
    const value = encodeStateValue({ selectedIds, attempt: 1 }, 'highest');
    expect(value.s).toEqual(['a', 'b']);
    expect(value.s).not.toBe(selectedIds);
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

  it('measures in encoded bytes, not characters, so a non-ASCII identifier is counted honestly', () => {
    const ascii = encodeState({ selectedIds: ['ab'], attempt: 1 }, 'highest');
    const cjk = encodeState({ selectedIds: ['漢字'], attempt: 1 }, 'highest');
    // Identical character counts; the encoded sizes differ by four bytes.
    expect(cjk.length).toBe(ascii.length);
    expect(bytesOf(cjk)).toBe(bytesOf(ascii) + 4);
  });
});

describe('the two rejected encodings, kept as negative fixtures', () => {
  const shipped = CANONICAL[2].encoded;

  it('costs more with verbose keys, and the numbers are the argument', () => {
    expect(
      bytesOf(VERBOSE_KEYS),
      `verbose keys cost ${bytesOf(VERBOSE_KEYS)} bytes against the shipped shape's ${bytesOf(shipped)}`,
    ).toBeGreaterThan(bytesOf(shipped));
    expect(bytesOf(VERBOSE_KEYS)).toBe(103);
    expect(bytesOf(shipped)).toBe(54);
  });

  it('costs more storing option text, and that cost is not even bounded by this widget', () => {
    expect(
      bytesOf(OPTION_TEXT),
      `option text costs ${bytesOf(OPTION_TEXT)} bytes against the shipped shape's ${bytesOf(shipped)}`,
    ).toBeGreaterThan(bytesOf(shipped));
    expect(bytesOf(OPTION_TEXT)).toBe(75);

    // The number above is a property of these five short labels rather than of the design.
    // Lengthen the labels and it grows without anything about the widget changing, which is
    // the actual objection to the shape — habit two exists because a record that scales with
    // an author's prose fits in one deployment and not in another.
    const longer = JSON.stringify({
      v: 1,
      ...{
        s: [
          'The mitochondrion is the powerhouse of the cell',
          'Chloroplasts conduct photosynthesis',
        ],
        a: 1,
        d: 1,
        h: 0.75,
      },
    });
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
  it('restores a single-answer selection', () => {
    const record = encodeStateValue({ selectedIds: ['b'], attempt: 1 }, 'highest');
    expect(decodeState(record, OPTIONS)).toMatchObject({
      restored: true,
      discarded: false,
      model: { selectedIds: ['b'], attempt: 1, scored: false, retainedScore: undefined },
    });
  });

  it('restores a submitted attempt with its retained score', () => {
    const model = { selectedIds: ['b'], attempt: 3, scored: true, retainedScore: 0.75 };
    const result = decodeState(encodeStateValue(model, 'highest'), OPTIONS);
    expect(result.restored).toBe(true);
    expect(result.model).toEqual({
      selectedIds: ['b'],
      attempt: 3,
      scored: true,
      retainedScore: 0.75,
    });
  });

  it('restores the post-submit view rather than an unsubmitted form holding a committed answer', () => {
    const result = decodeState(
      encodeStateValue(
        { selectedIds: ['a'], attempt: 1, scored: true, retainedScore: 1 },
        'highest',
      ),
      OPTIONS,
    );
    expect(result.model.scored).toBe(true);
  });

  it('repopulates a partial multi-selection exactly when every member is still valid', () => {
    const selectedIds = ['a', 'c', 'e'];
    const result = decodeState(encodeStateValue({ selectedIds, attempt: 2 }, 'latest'), OPTIONS);
    expect(result.restored).toBe(true);
    expect(result.model.selectedIds).toEqual(selectedIds);
  });

  it('restores an empty selection, which is what a submitted-with-nothing attempt looks like', () => {
    const model = { selectedIds: [], attempt: 1, scored: true };
    const result = decodeState(encodeStateValue(model, 'latest'), OPTIONS);
    expect(result.restored).toBe(true);
    expect(result.model.selectedIds).toEqual([]);
    expect(result.model.scored).toBe(true);
    // The empty selection is an absence rather than an empty array in the record.
    expect(encodeState(model, 'latest')).not.toContain('"s"');
  });

  it('survives the whole path the host takes: value out, JSON in the middle, record back', () => {
    // THE ROUND TRIP THAT MATTERS IS NOT `encodeStateValue` STRAIGHT INTO `decodeState`. The
    // host stringifies, the platform stores text, and the adapter's `parseState` hands back
    // whatever `JSON.parse` produced. This case walks that whole path so the two ends are
    // asserted against each other rather than against a shared in-memory object.
    const model = { selectedIds: ['a', 'c'], attempt: 4, scored: true, retainedScore: 0.5 };
    const acrossTheWire = JSON.parse(JSON.stringify(encodeStateValue(model, 'highest')));
    const result = decodeState(acrossTheWire, OPTIONS);
    expect(result.restored).toBe(true);
    expect(result.model).toEqual({
      selectedIds: ['a', 'c'],
      attempt: 4,
      scored: true,
      retainedScore: 0.5,
    });
  });

  it('freezes the restored model, so a caller cannot mutate what it was handed', () => {
    const result = decodeState(
      encodeStateValue({ selectedIds: ['a'], attempt: 1 }, 'highest'),
      OPTIONS,
    );
    expect(Object.isFrozen(result)).toBe(true);
    expect(Object.isFrozen(result.model)).toBe(true);
  });
});

describe('the retained score is written only where it is not recomputable', () => {
  const model = { selectedIds: ['a'], attempt: 2, scored: true, retainedScore: 0.5 };

  it('writes it under the retain-the-best policy', () => {
    expect(encodeState(model, 'highest')).toContain('"h"');
    expect(decodeState(encodeStateValue(model, 'highest'), OPTIONS).model.retainedScore).toBe(0.5);
  });

  it('omits it under the policy where it is recomputable from the selection', () => {
    expect(encodeState(model, 'latest')).not.toContain('"h"');
    expect(
      decodeState(encodeStateValue(model, 'latest'), OPTIONS).model.retainedScore,
    ).toBeUndefined();
  });

  it('spends fewer bytes under the policy that does not need it', () => {
    expect(bytesOf(encodeState(model, 'latest'))).toBeLessThan(
      bytesOf(encodeState(model, 'highest')),
    );
  });
});

describe('discard is whole, and it says why', () => {
  const valid = encodeStateValue({ selectedIds: ['a'], attempt: 1 }, 'highest');

  it('discards an unrecognised version and reports it', () => {
    const future = { v: STATE_VERSION + 1, s: ['a'], a: 1 };
    expect(decodeState(future, OPTIONS)).toEqual({
      restored: false,
      discarded: true,
      reason: 'unrecognised-version',
    });
  });

  it('discards an older version too, rather than migrating it', () => {
    const older = { v: 0, s: ['a'], a: 1 };
    expect(decodeState(older, OPTIONS).reason).toBe('unrecognised-version');
  });

  it('does not look at the payload of a record whose version it does not recognise', () => {
    // A well-formed payload under an unknown stamp is still unrecognised-version, not
    // interpretable. Reading it because it happens to parse is the first step of the
    // guessing STATE-005 forbids.
    const future = { v: 99, s: ['a'], a: 1, d: 1, h: 1 };
    expect(decodeState(future, OPTIONS).reason).toBe('unrecognised-version');
  });

  it('DISCARDS THE WHOLE RECORD when a selection names an option the content no longer has', () => {
    // Filtering the unknown member and keeping the rest is the failure this exists to
    // prevent: it hands a learner part of an answer they gave, with nothing telling them it
    // was trimmed and no way to put back what is missing.
    const record = encodeStateValue({ selectedIds: ['a', 'b'], attempt: 1 }, 'highest');
    const shortened = OPTIONS.filter((option) => option.id !== 'b');
    const result = decodeState(record, shortened);

    expect(result.restored).toBe(false);
    expect(result.reason).toBe('unknown-option');
    expect(result.model).toBeUndefined();
    // The assertion that names the bug rather than merely avoiding it: NOT the surviving
    // subset.
    expect(result).not.toMatchObject({ model: { selectedIds: ['a'] } });
  });

  it('discards rather than salvaging even when only one member of many is unknown', () => {
    const record = encodeStateValue({ selectedIds: ['a', 'b', 'c', 'd'], attempt: 1 }, 'highest');
    const shortened = OPTIONS.filter((option) => option.id !== 'd');
    expect(decodeState(record, shortened).restored).toBe(false);
  });

  it('DISCARDS A STRING, WHICH IS WHAT A STRING-ERA STORED RECORD LOOKS LIKE', () => {
    // Decision B: `STATE_VERSION` did not move, because the RECORD did not change — only
    // whether it crosses the boundary as a value or as a string. A record written by the
    // double-encoding code is therefore a string sitting in a platform store, and it comes
    // back as a string. It is discarded to a clean start under a NAMED reason the widget
    // reports through `reportDiscard`, which is the difference between a discard and a
    // disappearance. Accepted because nothing has shipped.
    const stored = encodeState({ selectedIds: ['a'], attempt: 1 }, 'highest');
    expect(typeof stored).toBe('string');
    const result = decodeState(stored, OPTIONS);
    expect(result.restored).toBe(false);
    expect(result.reason).toBe('not-a-record');
    // Not the generic reason: an operator reading the report has to be able to tell "the
    // store held the old shape" apart from "the record was structurally wrong".
    expect(result.reason).not.toBe('uninterpretable');
  });

  it('discards everything that is not a plain object, under that same named reason', () => {
    for (const notARecord of [
      undefined,
      null,
      '',
      '{not json',
      '{"v":1,"a":1}',
      [],
      [{ v: 1, a: 1 }],
      7,
      true,
    ]) {
      const result = decodeState(notARecord, OPTIONS);
      expect(result.restored, JSON.stringify(notARecord) ?? 'undefined').toBe(false);
      expect(result.reason).toBe('not-a-record');
    }
  });

  it('discards a payload carrying a key this shape does not define', () => {
    const extra = { v: 1, s: ['a'], a: 1, z: 'surprise' };
    expect(decodeState(extra, OPTIONS).reason).toBe('uninterpretable');
  });

  it('discards a record carrying a top-level key this shape does not define', () => {
    const extra = { v: 1, a: 1, extra: true };
    expect(decodeState(extra, OPTIONS).reason).toBe('uninterpretable');
  });

  it('discards a structurally wrong payload rather than repairing it', () => {
    const cases = [
      // THE RECORD IS THE PAYLOAD NOW, so a wrong-shaped payload is a wrong-shaped FIELD.
      // The old fixtures put a null, an array and a string where the nested payload object
      // used to sit; that nesting is gone, and a test still naming it would be refused for
      // carrying an unknown key rather than for the reason it is named after.
      { v: 1, a: null },
      { v: 1, a: [] },
      { v: 1, a: 'a' },
      { v: 1, a: 0 },
      { v: 1, a: 1.5 },
      { v: 1, a: '1' },
      { v: 1, s: 'a', a: 1 },
      { v: 1, s: ['a', ''], a: 1 },
      { v: 1, s: ['a', 'a'], a: 1 },
      { v: 1, s: ['a', 7], a: 1 },
      { v: 1, a: 1, d: 0 },
      { v: 1, a: 1, d: true },
      { v: 1, a: 1, h: 1.5 },
      { v: 1, a: 1, h: -1 },
      { v: 1, a: 1, h: '0.5' },
      { v: 1 },
    ];
    for (const record of cases) {
      const result = decodeState(record, OPTIONS);
      expect(result.restored, JSON.stringify(record)).toBe(false);
      expect(result.discarded).toBe(true);
    }
  });

  it('discards rather than adopting a record whose keys are prototype names', () => {
    // THE PARSE WAS NEVER WHAT MADE THIS SAFE, AND ITS REMOVAL IS WHY THIS CASE IS HERE.
    // `decodeState` no longer parses — the object arrives from the adapter's `parseState`,
    // built out of text a platform store held. The record is still never spread and never
    // assigned from; values are read by the literal keys this module names, after a
    // membership test. A payload carrying `__proto__` is refused as an unknown key before
    // anything reads it, and nothing about the running object changes.
    //
    // `JSON.parse` RATHER THAN AN OBJECT LITERAL, because `{__proto__: …}` in source sets a
    // prototype and creates no own key — the literal form would assert nothing. This is also
    // exactly the shape `parseState` produces.
    const hostile = JSON.parse('{"v":1,"a":1,"__proto__":{"polluted":true}}');
    expect(Object.hasOwn(hostile, '__proto__')).toBe(true);
    expect(decodeState(hostile, OPTIONS).restored).toBe(false);
    expect(decodeState(hostile, OPTIONS).reason).toBe('uninterpretable');
    expect({}.polluted).toBeUndefined();
    expect(Object.prototype.polluted).toBeUndefined();

    const hostileTop = JSON.parse('{"v":1,"a":1,"__proto__":{"polluted2":true}}');
    expect(Object.hasOwn(hostileTop, '__proto__')).toBe(true);
    expect(decodeState(hostileTop, OPTIONS).restored).toBe(false);
    expect({}.polluted2).toBeUndefined();
    expect(Object.prototype.polluted2).toBeUndefined();
  });

  it('reads nothing off a null-prototype record either, which is what the adapter hands over', () => {
    // `parseState` returns `Object.create(null)`-based values. A guard written as
    // `record instanceof Object` or one that consulted the prototype chain would refuse a
    // perfectly good record; a guard written as `typeof === 'object'` does not. This case
    // pins which of the two was written.
    const fromAdapter = Object.assign(Object.create(null), {
      v: STATE_VERSION,
      s: ['a'],
      a: 1,
    });
    const result = decodeState(fromAdapter, OPTIONS);
    expect(result.restored).toBe(true);
    expect(result.model.selectedIds).toEqual(['a']);
  });

  it('always answers with both discriminators, so no call site tests for a missing key', () => {
    for (const record of [valid, '{not json', { stateVersion: 9 }]) {
      const result = decodeState(record, OPTIONS);
      expect(typeof result.restored).toBe('boolean');
      expect(typeof result.discarded).toBe('boolean');
      expect(result.restored).toBe(!result.discarded);
    }
  });

  it('reports one of the closed set of reasons, never a free-form string', () => {
    const reasons = new Set([
      'not-a-record',
      'unrecognised-version',
      'uninterpretable',
      'unknown-option',
    ]);
    const seen = new Set();
    for (const record of [
      '',
      '{not json',
      { v: 9, a: 1 },
      { v: 1, a: 0 },
      encodeStateValue({ selectedIds: ['a'], attempt: 1 }, 'highest'),
    ]) {
      const result = decodeState(record, []);
      if (result.discarded) {
        expect(reasons.has(result.reason), result.reason).toBe(true);
        seen.add(result.reason);
      }
    }
    // Anti-vacuity: every one of those inputs is discarded, and they are not all the same
    // failure.
    expect(seen.size).toBeGreaterThanOrEqual(4);
  });
});

describe('encodeStateValue refuses a model this widget could not have produced', () => {
  // THE THROWS MOVED WITH THE BODY RATHER THAN STAYING WITH THE WRAPPER. If they had stayed,
  // the function the widget actually calls would accept a malformed model silently and the
  // asymmetry this module documents — throw on a malformed MODEL, discard on a malformed
  // RECORD — would hold only for the function nothing calls.

  it('throws rather than writing a record with no attempt number', () => {
    expect(() => encodeStateValue({ selectedIds: ['a'] }, 'highest')).toThrow(TypeError);
    expect(() => encodeStateValue({ selectedIds: ['a'], attempt: 0 }, 'highest')).toThrow(
      TypeError,
    );
    expect(() => encodeStateValue({ selectedIds: ['a'], attempt: 1.5 }, 'highest')).toThrow(
      TypeError,
    );
  });

  it('throws on a selection that is not a list of strings', () => {
    expect(() => encodeStateValue({ selectedIds: 'a', attempt: 1 }, 'highest')).toThrow(TypeError);
    expect(() => encodeStateValue({ selectedIds: [1], attempt: 1 }, 'highest')).toThrow(TypeError);
  });

  it('throws on something that is not a model at all', () => {
    expect(() => encodeStateValue(null, 'highest')).toThrow(TypeError);
    expect(() => encodeStateValue('state', 'highest')).toThrow(TypeError);
  });

  it('throws through the measurement function too, since it is defined as the stringify', () => {
    expect(() => encodeState({ selectedIds: ['a'] }, 'highest')).toThrow(TypeError);
    expect(() => encodeState(null, 'highest')).toThrow(TypeError);
    expect(() => encodeState({ selectedIds: [1], attempt: 1 }, 'highest')).toThrow(TypeError);
  });

  it('throws here while decodeState never throws, which is the asymmetry that matters', () => {
    // A malformed model is this widget's own programming error and should reach the person
    // who wrote it. A malformed record is a learner's Tuesday and must not take the page out.
    expect(() => encodeStateValue({}, 'highest')).toThrow();
    for (const hostile of ['', '{', [], null, { stateVersion: 1 }, 'text', 7]) {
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
    expect(encodeStateValue({ selectedIds: ['a'], attempt: 1 }, 'highest').v).toBe(STATE_VERSION);
    expect(JSON.parse(encodeState({ selectedIds: ['a'], attempt: 1 }, 'highest')).v).toBe(
      STATE_VERSION,
    );
  });

  it('did not move when the transport did (decision B)', () => {
    // The record used to cross the boundary as a string and now crosses it as a value.
    // That is a transport fact, not a record fact: the keys, the omissions and the meanings
    // are identical. Bumping the version would have falsely claimed the record changed.
    expect(STATE_VERSION).toBe(1);
  });

  it('is not the content schema version, and nothing here reads one', () => {
    // The two version lines answer different questions. `configVersion` in the form schema
    // says what an author wrote; this says what a learner's stored work looks like. A record
    // carrying a content schema version would be refused as an unknown key.
    const withConfigVersion = { stateVersion: 1, configVersion: 1, payload: { a: 1 } };
    expect(decodeState(withConfigVersion, OPTIONS).restored).toBe(false);
  });
});
