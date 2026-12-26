// The Rating's learner state: what it carries, what it costs, and what it refuses.
//
// 1. THE SHAPE. `{stateVersion: 1, payload: {p: <pointId>}}` and nothing else, asserted over the
//    SET of keys so a third key appearing is a failure.
// 2. THE COST. A two-point scale and a fifty-point scale produce byte-identical records at the
//    same answer. Measured in ENCODED BYTES, never `.length` (STATE-008, STATE-009), with a
//    case whose two counts differ and a rejected scale-carrying shape so the equality is not
//    vacuous.
// 3. THE REFUSAL. Every malformed shape is discarded whole (STATE-003..005), including an
//    identifier naming a point an author has since removed, which is never snapped to a
//    neighbour, and the flat `{v: 1, p}` record an earlier version wrote.
//
// `measureStateBytes` is imported by relative path because `@webnubs/protocol-types` is not a
// dependency of this package: measurement belongs to the host (STATE-014) and to this test,
// never to the shipped module.

import { describe, expect, it } from 'vitest';
import { measureStateBytes } from '../../../packages/protocol-types/src/state.js';
import { STATE_VERSION, decodeState, encodeState } from '../src/state.js';

/** The record as the host would serialise it. */
const serialised = (pointId) => JSON.stringify(encodeState(pointId));

/** A well-formed record around any payload. */
const record = (payload) => ({ stateVersion: STATE_VERSION, payload });

/**
 * A scale of `count` points, shaped like the published form schema's point item.
 *
 * The scales are real rather than bare lists so the size case below is measuring the distance
 * between "the state knows the scale" and "the state knows an identifier", rather than
 * comparing two integers somebody typed.
 *
 * @param {number} count
 * @returns {Array<{id: string, label: string}>}
 */
const scaleOf = (count) =>
  Array.from({ length: count }, (_, index) => ({
    id: `point-${index + 1}`,
    label: `The label a learner reads on point ${index + 1}`,
  }));

const SMALL_SCALE = scaleOf(2);
const LARGE_SCALE = scaleOf(50);

/** The learner chose the same point in both scales. That is the point of the comparison. */
const SHARED_ANSWER = 'point-2';

/** @param {ReadonlyArray<{id: string}>} scale */
const idsOf = (scale) => scale.map((point) => point.id);

const bytesOf = (serialised) => measureStateBytes(serialised).bytes;

/**
 * The shape this codec's header rejected: a record that carries the scale it is an answer to.
 *
 * Kept as a fixture rather than as a sentence, because a comment saying it was considered does
 * not fail when somebody reintroduces it.
 *
 * @param {ReadonlyArray<object>} scale
 * @param {string} pointId
 * @returns {string}
 */
const encodeRejectedScaleCarryingShape = (scale, pointId) =>
  JSON.stringify(record({ p: pointId, points: scale }));

describe('the record shape', () => {
  it('carries a version stamp and a payload of the chosen point identifier and nothing else', () => {
    const value = encodeState('agree');
    // The SET, not two lookups: a third key appearing is what this fails on.
    expect(Object.keys(value).sort()).toEqual(['payload', 'stateVersion']);
    expect(Object.keys(value.payload)).toEqual(['p']);
    expect(value).toEqual({ stateVersion: 1, payload: { p: 'agree' } });
    expect(STATE_VERSION).toBe(1);
  });

  it('restores the identifier it encoded', () => {
    expect(decodeState(encodeState('agree'), ['disagree', 'agree'])).toEqual({
      discarded: false,
      model: 'agree',
    });
    // And after the trip through JSON a host makes.
    expect(decodeState(JSON.parse(serialised('agree')), ['agree'])).toEqual({
      discarded: false,
      model: 'agree',
    });
  });

  it('throws on an identifier this widget could not have produced', () => {
    // The identifier comes from a point this widget rendered, so a bad one is a programming
    // error. A malformed RECORD is a learner's Tuesday and must not take the page out.
    expect(() => encodeState('')).toThrow(TypeError);
    expect(() => encodeState(3)).toThrow(TypeError);
    expect(() => encodeState(null)).toThrow(TypeError);
    expect(() => encodeState(undefined)).toThrow(TypeError);
    expect(() => encodeState(['agree'])).toThrow(TypeError);
  });
});

describe('discard whole, never a partial read and never a snap', () => {
  it('discards another version stamp without throwing (STATE-003)', () => {
    for (const stored of [
      { stateVersion: 999, payload: { p: 'agree' } },
      { stateVersion: 2, payload: { p: 'agree' } },
      { stateVersion: 0, payload: { p: 'agree' } },
    ]) {
      expect(decodeState(stored, ['agree']), JSON.stringify(stored)).toEqual({
        discarded: true,
        reason: 'unknown-version',
      });
    }
  });

  it('discards a point the content no longer has, WHOLE, rather than snapping to a neighbour', () => {
    // An author replaces a five-point scale with a three-point one; a learner returns holding
    // `agree-strong`. Snapping to `agree` would record an answer they did not give.
    const survivors = ['disagree', 'neutral-point', 'agree'];
    const result = decodeState(record({ p: 'agree-strong' }), survivors);
    // The whole result, so no survivor can ride along as a `model`.
    expect(result).toEqual({ discarded: true, reason: 'unknown-point' });
    expect(Object.keys(result).sort()).toEqual(['discarded', 'reason']);
  });

  it('discards against an empty or unusable scale rather than treating it as permission', () => {
    for (const scale of [[], undefined, null, 'agree', 42, { agree: true }]) {
      expect(decodeState(record({ p: 'agree' }), scale), String(scale)).toEqual({
        discarded: true,
        reason: 'unknown-point',
      });
    }
  });

  it('discards anything that is not a record at all', () => {
    for (const stored of [
      null,
      undefined,
      'agree',
      3,
      true,
      [],
      ['agree'],
      '{"stateVersion":1,"pay',
    ]) {
      expect(() => decodeState(stored, ['agree'])).not.toThrow();
      expect(decodeState(stored, ['agree']), String(stored)).toEqual({
        discarded: true,
        reason: 'uninterpretable',
      });
    }
  });

  it('discards the flat record an earlier version wrote, whatever it names', () => {
    // No compatibility: `{v: 1, p}` is not read. It is not a version mismatch either, because
    // it carries no `stateVersion` to compare.
    for (const stored of [
      { v: 1, p: 'agree' },
      { v: 1, p: 'gone' },
      { v: 999, p: 'agree' },
      { v: 1 },
      { v: 1, p: 'agree', stateVersion: 1 },
      { v: 1, p: 'agree', stateVersion: 1, payload: { p: 'agree' } },
    ]) {
      expect(decodeState(stored, ['agree']), JSON.stringify(stored)).toEqual({
        discarded: true,
        reason: 'uninterpretable',
      });
    }
  });

  it('discards a recognised version whose structure does not fit (STATE-004)', () => {
    for (const stored of [
      { stateVersion: STATE_VERSION },
      { payload: { p: 'agree' } },
      { stateVersion: '1', payload: { p: 'agree' } },
      { stateVersion: 1.5, payload: { p: 'agree' } },
      { stateVersion: STATE_VERSION, payload: { p: 'agree' }, at: 1_700_000_000 },
      record(null),
      record('agree'),
      record(['agree']),
      record({}),
      record({ p: '' }),
      record({ p: 3 }),
      record({ p: null }),
      record({ p: ['agree'] }),
      record({ p: 'agree', at: 1_700_000_000 }),
      record({ p: 'agree', points: [] }),
      record({ v: 1, p: 'agree' }),
    ]) {
      expect(decodeState(stored, ['agree']), JSON.stringify(stored)).toEqual({
        discarded: true,
        reason: 'uninterpretable',
      });
    }
  });

  it('reads the identifier as an own data property, never through a prototype or a getter', () => {
    const inherited = record(Object.create({ p: 'agree' }));
    expect(decodeState(inherited, ['agree']).discarded).toBe(true);
    let ran = false;
    const getter = record(
      Object.defineProperty({}, 'p', {
        enumerable: true,
        get() {
          ran = true;
          return 'agree';
        },
      }),
    );
    expect(decodeState(getter, ['agree'])).toEqual({ discarded: true, reason: 'uninterpretable' });
    expect(ran).toBe(false);
  });

  it('answers with exactly a model or exactly a reason', () => {
    const restored = decodeState(record({ p: 'agree' }), ['agree']);
    const discarded = decodeState({ stateVersion: 999, payload: {} }, ['agree']);
    expect(Object.keys(restored).sort()).toEqual(['discarded', 'model']);
    expect(Object.keys(discarded).sort()).toEqual(['discarded', 'reason']);
  });

  it('reports every discard under a reason from the closed set', () => {
    // A reason outside the set would render as blank at exactly the moment somebody is trying
    // to find out what happened to a learner's attempt.
    const reasons = [
      decodeState('not a record', ['agree']),
      decodeState({ stateVersion: 999, payload: { p: 'agree' } }, ['agree']),
      decodeState(record({ p: 'agree', mystery: true }), ['agree']),
      decodeState(record({ p: 'gone' }), ['agree']),
    ].map((result) => result.reason);
    expect(reasons).toEqual([
      'uninterpretable',
      'unknown-version',
      'uninterpretable',
      'unknown-point',
    ]);
  });

  it('does not case-fold, trim or otherwise normalise an identifier into a match', () => {
    // Every one of these is a NEAR miss, which is exactly the shape a repair would be written
    // for. The author's identifier is the author's identifier.
    for (const stored of ['Agree', 'agree ', ' agree', 'agre', 'agrees', 'AGREE']) {
      expect(decodeState(record({ p: stored }), ['agree']), stored).toEqual({
        discarded: true,
        reason: 'unknown-point',
      });
    }
  });
});

describe('the record costs the same at every scale size', () => {
  it('encodes a two-point scale and a fifty-point scale to identical bytes', () => {
    const small = serialised(SHARED_ANSWER);
    const large = serialised(SHARED_ANSWER);
    expect(decodeState(JSON.parse(small), idsOf(SMALL_SCALE)).model).toBe(SHARED_ANSWER);
    expect(decodeState(JSON.parse(large), idsOf(LARGE_SCALE)).model).toBe(SHARED_ANSWER);
    // Byte-EQUALITY, not a bound. A bound is satisfied by a record that grows and happens to
    // still fit.
    expect(bytesOf(large)).toBe(bytesOf(small));
    expect(large).toBe(small);
  });

  it('is measured against a rejected shape that does scale, so the equality is not vacuous', () => {
    const rejectedSmall = encodeRejectedScaleCarryingShape(SMALL_SCALE, SHARED_ANSWER);
    const rejectedLarge = encodeRejectedScaleCarryingShape(LARGE_SCALE, SHARED_ANSWER);
    expect(bytesOf(rejectedLarge)).toBeGreaterThan(bytesOf(rejectedSmall));
    expect(bytesOf(rejectedLarge)).toBeGreaterThan(bytesOf(serialised(SHARED_ANSWER)) * 20);
    // And the decoder refuses it.
    expect(decodeState(JSON.parse(rejectedSmall), idsOf(SMALL_SCALE)).discarded).toBe(true);
  });

  it('is measured in ENCODED BYTES and not in characters, on a record where the two differ', () => {
    // The form schema puts no pattern on a point identifier, so an author writing a French
    // scale can publish `très-d'accord`. Its `è` is two bytes in UTF-8 and one character in
    // JavaScript, which is what lets this record tell the two measurements apart.
    const accented = serialised("très-d'accord");
    expect(bytesOf(accented)).toBeGreaterThan(accented.length);
    // Exactly, so a helper that silently switched to `.length` fails here.
    expect(bytesOf(accented)).toBe(accented.length + 1);
    const ascii = serialised('agree');
    expect(bytesOf(ascii)).toBe(ascii.length);
  });

  it('stays far under the whole-attempt budget at every identifier a real scale carries', () => {
    // A bound, because identifiers are the author's and their length is not this widget's to
    // fix. The envelope is 37 bytes around the identifier (`{"stateVersion":1,"payload":{"p":""}}`);
    // the flat record before it was 14, and its bound here was 30. Against the 4096-byte
    // whole-attempt total, which this widget may not assume a share of (STATE-012, STATE-013),
    // either is a rounding error.
    expect(bytesOf(serialised('x'))).toBe(38);
    for (const point of LARGE_SCALE) {
      expect(bytesOf(serialised(point.id))).toBeLessThan(50);
    }
  });
});
