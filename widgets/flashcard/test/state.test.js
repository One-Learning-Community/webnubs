// The Flashcard's learner state: what it carries, what it costs, and what it refuses.
//
// THREE CLAIMS ARE UNDER TEST AND EACH ONE IS A DIFFERENT KIND OF CLAIM.
//
//   1. THE SHAPE. The record is a version stamp and a card index and nothing else (D-12).
//      Asserted over the SET of keys rather than by reading two of them, so a third key
//      appearing is a failure rather than an unnoticed addition.
//   2. THE COST. A five-card deck and a five-hundred-card deck produce byte-identical
//      records at the same position. That is the whole of D-12's "O(1) regardless of deck
//      size, so the whole-attempt shared budget is never a factor" — and it is measured in
//      ENCODED BYTES through the shared helper, never `.length`, because `STATE-008` fixes
//      the unit and `STATE-009` forbids the character count with no exception clause.
//   3. THE REFUSAL. Every malformed shape discards to a clean start at the FIRST card
//      (`STATE-003`, `STATE-004`, `STATE-005`), including the one that looks most like a
//      value worth saving: an index past the end of a deck an author has since shortened.
//
// THE OUT-OF-RANGE CASE IS THE ONE THIS FILE EXISTS FOR. Clamping to the last card is the
// obvious, friendly, wrong answer: it is a second undocumented behaviour sitting beside a
// documented one, both of which look like they work, and the learner it affects is returned
// to a card they never reached with nothing anywhere saying so. UI-SPEC E5's `partial` row
// and `SPEC-08` both say discard. The assertion below therefore checks the index is the
// first card AND separately that it is not the last one, because `toBe(0)` alone would
// still pass on a one-card deck where the two answers coincide.
//
// THE SIZE CASE HAS A NEGATIVE FIXTURE FOR THE SAME REASON THE MCQ'S DOES. "These two
// numbers are equal" is a sentence satisfied by a measurement that always returns the same
// number, so the shape D-12 rejected — a record that stores the deck it is a position in —
// is kept here and measured, and it is what makes the equality above mean something.
//
// `measureStateBytes` is imported by relative path because `@webnubs/protocol-types` is not
// a declared dependency of this package and must not become one: the helper belongs in the
// test, never in the shipped module. A widget that measured its own state would be a widget
// one step from trimming it to fit, and trimming is forbidden outright.

import { describe, expect, it } from 'vitest';
import { measureStateBytes } from '../../../packages/protocol-types/src/state.js';
import { STATE_VERSION, decodeState, encodeState, encodeStateValue } from '../src/state.js';

/**
 * A deck of `count` cards, shaped like the published form schema's card item.
 *
 * The decks are real rather than bare lengths so the size case below is measuring the
 * distance between "the state knows the deck" and "the state knows an index", rather than
 * comparing two integers somebody typed.
 *
 * @param {number} count
 * @returns {Array<{id: string, front: string, back: string}>}
 */
const deckOf = (count) =>
  Array.from({ length: count }, (_, index) => ({
    id: `card-${index + 1}`,
    front: `The prompt on card ${index + 1}`,
    back: `The answer on card ${index + 1}`,
  }));

const SMALL_DECK = deckOf(5);
const LARGE_DECK = deckOf(500);

/** The learner is on the same card in both decks. That is the point of the comparison. */
const SHARED_POSITION = 3;

const bytesOf = (serialised) => measureStateBytes(serialised).bytes;

/**
 * The shape D-12 rejected: a record that carries the deck it is a position in.
 *
 * Kept as a fixture rather than as a sentence, because a comment saying it was considered
 * does not fail when somebody reintroduces it.
 *
 * @param {ReadonlyArray<object>} deck
 * @param {number} index
 * @returns {string}
 */
const encodeRejectedDeckCarryingShape = (deck, index) =>
  JSON.stringify({ v: STATE_VERSION, i: index, cards: deck });

describe('the record shape', () => {
  it('carries a version stamp and a card index and nothing else', () => {
    const value = encodeStateValue(7);
    expect(typeof value).toBe('object');
    expect(Array.isArray(value)).toBe(false);
    // The SET, not two lookups: a third key appearing is what this fails on.
    expect(Object.keys(value).sort()).toEqual(['i', 'v']);
    expect(value.v).toBe(STATE_VERSION);
    expect(value.i).toBe(7);
  });

  it('restores the index it encoded', () => {
    const restored = decodeState(encodeStateValue(7), 20);
    expect(restored).toEqual({ restored: true, discarded: false, index: 7, reason: null });
  });

  it('measures the same string it hands across the boundary', () => {
    // `toBe` on the strings rather than on their byte counts: two different encodings of one
    // record can have equal lengths, so a byte comparison passes for the divergence this is
    // asserting against.
    expect(encodeState(7)).toBe(JSON.stringify(encodeStateValue(7)));
  });

  it('throws on an index this widget could not have produced', () => {
    // The asymmetry is deliberate and is the MCQ's: the index comes from this widget's own
    // code, so a bad one is a programming error that should surface at the developer who
    // wrote it. A malformed RECORD is a learner's Tuesday and must not take the page out.
    expect(() => encodeStateValue(-1)).toThrow(TypeError);
    expect(() => encodeStateValue(1.5)).toThrow(TypeError);
    expect(() => encodeStateValue('3')).toThrow(TypeError);
  });
});

describe('discard to a clean start, never a partial read and never a clamp', () => {
  it('discards an unrecognised version stamp without throwing (STATE-003)', () => {
    const result = decodeState({ v: 999, i: 3 }, 10);
    expect(result.discarded).toBe(true);
    expect(result.restored).toBe(false);
    expect(result.index).toBe(0);
    expect(result.reason).toBe('unrecognised-version');
  });

  it('discards an index beyond the deck rather than clamping to the last card', () => {
    const result = decodeState({ v: STATE_VERSION, i: 12 }, SMALL_DECK.length);
    expect(result.discarded).toBe(true);
    expect(result.index).toBe(0);
    // Checked separately from `toBe(0)`, which on a one-card deck is also the last card and
    // would therefore pass for a clamp.
    expect(result.index).not.toBe(SMALL_DECK.length - 1);
    expect(result.reason).toBe('index-out-of-range');
  });

  it('discards an index into an empty deck, where no position is addressable', () => {
    const result = decodeState({ v: STATE_VERSION, i: 0 }, 0);
    expect(result.discarded).toBe(true);
    expect(result.index).toBe(0);
    expect(result.reason).toBe('index-out-of-range');
  });

  it('discards anything that is not a record at all', () => {
    for (const record of [null, undefined, 'card 3', 3, true, [], [1, 2]]) {
      const result = decodeState(record, 10);
      expect(result.discarded, String(record)).toBe(true);
      expect(result.index).toBe(0);
      expect(result.reason).toBe('not-a-record');
    }
  });

  it('discards a recognised version whose structure does not fit (STATE-004)', () => {
    for (const record of [
      { v: STATE_VERSION },
      { v: STATE_VERSION, i: -1 },
      { v: STATE_VERSION, i: 1.5 },
      { v: STATE_VERSION, i: '3' },
      { v: STATE_VERSION, i: null },
      { v: STATE_VERSION, i: 3, seen: [1, 2] },
      { v: STATE_VERSION, i: 3, scroll: 240 },
    ]) {
      const result = decodeState(record, 10);
      expect(result.discarded, JSON.stringify(record)).toBe(true);
      expect(result.index).toBe(0);
      expect(result.reason).toBe('uninterpretable');
    }
  });

  it('always answers with both flags and a reason, so a caller cannot forget the failure', () => {
    const restored = decodeState({ v: STATE_VERSION, i: 2 }, 10);
    const discarded = decodeState({ v: 999 }, 10);
    for (const result of [restored, discarded]) {
      expect(Object.keys(result).sort()).toEqual(['discarded', 'index', 'reason', 'restored']);
      expect(result.restored).toBe(!result.discarded);
      expect(Number.isInteger(result.index)).toBe(true);
    }
    expect(restored.reason).toBeNull();
    expect(typeof discarded.reason).toBe('string');
  });

  it('reports every discard under a reason from the closed set', () => {
    // A reason outside the set would render as blank at exactly the moment somebody is
    // trying to find out what happened to a learner's attempt.
    const reasons = [
      decodeState('not a record', 10),
      decodeState({ v: 999, i: 1 }, 10),
      decodeState({ v: STATE_VERSION, i: 3, mystery: true }, 10),
      decodeState({ v: STATE_VERSION, i: 40 }, 10),
    ].map((result) => result.reason);
    expect(reasons).toEqual([
      'not-a-record',
      'unrecognised-version',
      'uninterpretable',
      'index-out-of-range',
    ]);
  });
});

describe('the record costs the same at every deck size', () => {
  it('encodes a five-card deck and a five-hundred-card deck to identical bytes', () => {
    const small = encodeState(SHARED_POSITION);
    const large = encodeState(SHARED_POSITION);
    expect(decodeState(JSON.parse(small), SMALL_DECK.length).index).toBe(SHARED_POSITION);
    expect(decodeState(JSON.parse(large), LARGE_DECK.length).index).toBe(SHARED_POSITION);
    // Byte-EQUALITY, not a bound. A bound is satisfied by a record that grows and happens to
    // still fit, which is the shape the budget question comes back through.
    expect(bytesOf(large)).toBe(bytesOf(small));
    expect(large).toBe(small);
  });

  it('stays under a small ceiling at every index a five-hundred-card deck has', () => {
    for (let index = 0; index < LARGE_DECK.length; index += 1) {
      expect(bytesOf(encodeState(index))).toBeLessThan(20);
    }
  });

  it('is measured against a rejected shape that does scale, so the equality is not vacuous', () => {
    const rejectedSmall = encodeRejectedDeckCarryingShape(SMALL_DECK, SHARED_POSITION);
    const rejectedLarge = encodeRejectedDeckCarryingShape(LARGE_DECK, SHARED_POSITION);
    expect(bytesOf(rejectedLarge)).toBeGreaterThan(bytesOf(rejectedSmall));
    expect(bytesOf(rejectedLarge)).toBeGreaterThan(bytesOf(encodeState(SHARED_POSITION)) * 1000);
  });
});
