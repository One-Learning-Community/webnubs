// The Rating's learner state: what it carries, what it costs, and what it refuses.
//
// THREE CLAIMS ARE UNDER TEST AND EACH ONE IS A DIFFERENT KIND OF CLAIM.
//
//   1. THE SHAPE. The record is a version stamp and the chosen point's identifier and nothing
//      else. Asserted over the SET of keys rather than by reading two of them, so a third key
//      appearing is a failure rather than an unnoticed addition.
//   2. THE COST. A two-point scale and a fifty-point scale produce byte-identical records at
//      the same answer, because what is stored is one identifier either way. Measured in
//      ENCODED BYTES through the shared helper, never `.length`, because `STATE-008` fixes the
//      unit and `STATE-009` forbids the character count WITH NO EXCEPTION CLAUSE — and there
//      is a case below whose two counts differ, so the assertion is about the distinction
//      rather than about a string that happens to be ASCII.
//   3. THE REFUSAL. Every malformed shape discards to an unanswered question (`STATE-003`,
//      `STATE-004`, `STATE-005`), including the one that looks most like a value worth saving:
//      an identifier naming a point an author has since removed.
//
// THE UNKNOWN-POINT CASE IS THE ONE THIS FILE EXISTS FOR. Snapping to a surviving neighbour is
// the obvious, friendly, wrong answer: it shows the learner — and records in the report — an
// answer they did not give, silently, and on this widget the stored value IS the datum the
// whole thing exists to collect. So the assertion below checks the answer is cleared AND
// separately that it is not any of the points that still exist, because a bare "not the stored
// one" would still pass for a snap.
//
// THE SIZE CASE HAS A NEGATIVE FIXTURE FOR THE SAME REASON THE FLASHCARD'S AND THE MCQ'S DO.
// "These two numbers are equal" is a sentence satisfied by a measurement that always returns
// the same number, so the shape this codec's header rejected — a record that stores the scale
// it is an answer to — is kept here and measured, and it is what makes the equality mean
// something.
//
// `measureStateBytes` is imported by relative path because `@webnubs/protocol-types` is not a
// declared dependency of this package and must not become one: the helper belongs in the test,
// never in the shipped module. A widget that measured its own state would be a widget one step
// from trimming it to fit, and trimming is forbidden outright — `STATE-014` puts measurement
// and refusal on the host, the only party that can see the whole attempt.

import { describe, expect, it } from 'vitest';
import { measureStateBytes } from '../../../packages/protocol-types/src/state.js';
import { STATE_VERSION, decodeState, encodeState, encodeStateValue } from '../src/state.js';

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
  JSON.stringify({ v: STATE_VERSION, p: pointId, points: scale });

describe('the record shape', () => {
  it('carries a version stamp and the chosen point identifier and nothing else', () => {
    const value = encodeStateValue('agree');
    expect(typeof value).toBe('object');
    expect(Array.isArray(value)).toBe(false);
    // The SET, not two lookups: a third key appearing is what this fails on.
    expect(Object.keys(value).sort()).toEqual(['p', 'v']);
    expect(value.v).toBe(STATE_VERSION);
    expect(value.p).toBe('agree');
  });

  it('restores the identifier it encoded', () => {
    const restored = decodeState(encodeStateValue('agree'), ['disagree', 'agree']);
    expect(restored).toEqual({
      restored: true,
      discarded: false,
      value: 'agree',
      reason: null,
    });
  });

  it('measures the same string it hands across the boundary', () => {
    // `toBe` on the strings rather than on their byte counts: two different encodings of one
    // record can have equal lengths, so a byte comparison passes for the divergence this is
    // asserting against.
    expect(encodeState('agree')).toBe(JSON.stringify(encodeStateValue('agree')));
  });

  it('throws on an identifier this widget could not have produced', () => {
    // The asymmetry is deliberate and is the Flashcard's: the identifier comes from a point
    // this widget itself rendered, so a bad one is a programming error that should surface at
    // the developer who wrote it. A malformed RECORD is a learner's Tuesday and must not take
    // the page out.
    expect(() => encodeStateValue('')).toThrow(TypeError);
    expect(() => encodeStateValue(3)).toThrow(TypeError);
    expect(() => encodeStateValue(null)).toThrow(TypeError);
    expect(() => encodeStateValue(undefined)).toThrow(TypeError);
    expect(() => encodeStateValue(['agree'])).toThrow(TypeError);
  });
});

describe('discard to an unanswered question, never a partial read and never a snap', () => {
  it('discards an unrecognised version stamp without throwing (STATE-003)', () => {
    const result = decodeState({ v: 999, p: 'agree' }, ['agree']);
    expect(result.discarded).toBe(true);
    expect(result.restored).toBe(false);
    expect(result.value).toBeNull();
    expect(result.reason).toBe('unrecognised-version');
  });

  it('discards a point the content no longer has, WHOLE, rather than snapping to a neighbour', () => {
    // THE CASE THIS FILE EXISTS FOR. An author replaces a five-point scale with a three-point
    // one; a learner returns holding `agree-strong`. Snapping to `agree` shows the learner —
    // and records in the report — an answer they did not give, and nobody is told.
    const survivors = ['disagree', 'neutral-point', 'agree'];
    const result = decodeState({ v: STATE_VERSION, p: 'agree-strong' }, survivors);

    expect(result.discarded).toBe(true);
    expect(result.value).toBeNull();
    expect(result.reason).toBe('unknown-point');
    // Checked separately from `toBeNull()`, because the failure being guarded against is not
    // "returns nothing" — it is "returns one of these", and a snap to any of them would be a
    // different answer silently substituted for the learner's.
    for (const survivor of survivors) expect(result.value).not.toBe(survivor);
  });

  it('discards against an empty or unusable scale rather than treating it as permission', () => {
    // An unconfigured or invalid question has no answer to restore to, and inventing one would
    // be the inference `STATE-005` forbids.
    for (const scale of [[], undefined, null, 'agree', 42, { agree: true }]) {
      const result = decodeState({ v: STATE_VERSION, p: 'agree' }, scale);
      expect(result.discarded, JSON.stringify(scale ?? String(scale))).toBe(true);
      expect(result.value).toBeNull();
      expect(result.reason).toBe('unknown-point');
    }
  });

  it('discards anything that is not a record at all', () => {
    for (const record of [null, undefined, 'agree', 3, true, [], ['agree']]) {
      const result = decodeState(record, ['agree']);
      expect(result.discarded, String(record)).toBe(true);
      expect(result.value).toBeNull();
      expect(result.reason).toBe('not-a-record');
    }
  });

  it('discards a truncated string without throwing, because it is not a record either', () => {
    // A record arrives here PARSED, so a truncated JSON string never reaches this module as an
    // object — the host's parse fails first and hands over whatever it hands over. The case is
    // kept because the string is what somebody testing by hand will pass, and the answer must
    // be a verdict rather than an exception however it arrives.
    expect(() => decodeState('{"v":1,"p":"ag', ['agree'])).not.toThrow();
    expect(decodeState('{"v":1,"p":"ag', ['agree']).reason).toBe('not-a-record');
  });

  it('discards a recognised version whose structure does not fit (STATE-004)', () => {
    for (const record of [
      { v: STATE_VERSION },
      { v: STATE_VERSION, p: '' },
      { v: STATE_VERSION, p: 3 },
      { v: STATE_VERSION, p: null },
      { v: STATE_VERSION, p: ['agree'] },
      { v: STATE_VERSION, p: 'agree', at: 1_700_000_000 },
      { v: STATE_VERSION, p: 'agree', points: [] },
    ]) {
      const result = decodeState(record, ['agree']);
      expect(result.discarded, JSON.stringify(record)).toBe(true);
      expect(result.value).toBeNull();
      expect(result.reason).toBe('uninterpretable');
    }
  });

  it('always answers with both flags and a value, so a caller cannot forget the failure', () => {
    const restored = decodeState({ v: STATE_VERSION, p: 'agree' }, ['agree']);
    const discarded = decodeState({ v: 999 }, ['agree']);
    for (const result of [restored, discarded]) {
      expect(Object.keys(result).sort()).toEqual(['discarded', 'reason', 'restored', 'value']);
      expect(result.restored).toBe(!result.discarded);
    }
    expect(restored.reason).toBeNull();
    expect(typeof discarded.reason).toBe('string');
  });

  it('reports every discard under a reason from the closed set', () => {
    // A reason outside the set would render as blank at exactly the moment somebody is trying
    // to find out what happened to a learner's attempt.
    const reasons = [
      decodeState('not a record', ['agree']),
      decodeState({ v: 999, p: 'agree' }, ['agree']),
      decodeState({ v: STATE_VERSION, p: 'agree', mystery: true }, ['agree']),
      decodeState({ v: STATE_VERSION, p: 'gone' }, ['agree']),
    ].map((result) => result.reason);
    expect(reasons).toEqual([
      'not-a-record',
      'unrecognised-version',
      'uninterpretable',
      'unknown-point',
    ]);
  });

  it('does not case-fold, trim or otherwise normalise an identifier into a match', () => {
    // Every one of these is a NEAR miss, which is exactly the shape a repair would be written
    // for. The author's identifier is the author's identifier; a decoder that made `Agree`
    // match `agree` would be agreeing with a scale that does not exist.
    for (const stored of ['Agree', 'agree ', ' agree', 'agre', 'agrees', 'AGREE']) {
      const result = decodeState({ v: STATE_VERSION, p: stored }, ['agree']);
      expect(result.discarded, stored).toBe(true);
      expect(result.reason).toBe('unknown-point');
    }
  });
});

describe('the record costs the same at every scale size', () => {
  it('encodes a two-point scale and a fifty-point scale to identical bytes', () => {
    const small = encodeState(SHARED_ANSWER);
    const large = encodeState(SHARED_ANSWER);
    expect(decodeState(JSON.parse(small), idsOf(SMALL_SCALE)).value).toBe(SHARED_ANSWER);
    expect(decodeState(JSON.parse(large), idsOf(LARGE_SCALE)).value).toBe(SHARED_ANSWER);
    // Byte-EQUALITY, not a bound. A bound is satisfied by a record that grows and happens to
    // still fit, which is the shape the budget question comes back through.
    expect(bytesOf(large)).toBe(bytesOf(small));
    expect(large).toBe(small);
  });

  it('is measured against a rejected shape that does scale, so the equality is not vacuous', () => {
    const rejectedSmall = encodeRejectedScaleCarryingShape(SMALL_SCALE, SHARED_ANSWER);
    const rejectedLarge = encodeRejectedScaleCarryingShape(LARGE_SCALE, SHARED_ANSWER);
    expect(bytesOf(rejectedLarge)).toBeGreaterThan(bytesOf(rejectedSmall));
    expect(bytesOf(rejectedLarge)).toBeGreaterThan(bytesOf(encodeState(SHARED_ANSWER)) * 20);
  });

  it('is measured in ENCODED BYTES and not in characters, on a record where the two differ', () => {
    // `STATE-009` forbids the character count with no exception clause, and the form schema
    // puts no pattern on a point identifier — `type: string, minLength: 1` — so an author
    // writing a French scale can and will publish `très-d'accord`. Its `è` is two bytes in
    // UTF-8 and one character in JavaScript, which is what makes this record able to tell the
    // two measurements apart. A test written only against ASCII identifiers asserts the
    // requirement and cannot fail it.
    const accented = encodeState("très-d'accord");
    expect(bytesOf(accented)).toBeGreaterThan(accented.length);
    // Named exactly rather than as an inequality, so a helper that silently switched to
    // `.length` fails here instead of passing a looser comparison.
    expect(bytesOf(accented)).toBe(accented.length + 1);
    // And the ASCII record is where the two agree — kept beside it, because the claim is that
    // the helper measures BYTES rather than that it always disagrees with the character count.
    const ascii = encodeState('agree');
    expect(bytesOf(ascii)).toBe(ascii.length);
  });

  it('stays far under the whole-attempt budget at every identifier a real scale carries', () => {
    // A bound rather than an equality here, because identifiers are the author's and their
    // length is not this widget's to fix. The number that matters is the DISTANCE from the
    // 4096-byte whole-attempt total: this record is a rounding error against a budget it is
    // forbidden to assume a share of (`STATE-012`, `STATE-013`).
    for (const point of LARGE_SCALE) {
      expect(bytesOf(encodeState(point.id))).toBeLessThan(30);
    }
  });
});
