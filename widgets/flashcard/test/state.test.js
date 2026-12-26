// The Flashcard's learner state: what it carries, what it costs, and what it refuses.
//
// THREE CLAIMS ARE UNDER TEST AND EACH ONE IS A DIFFERENT KIND OF CLAIM.
//
//   1. THE SHAPE. The record is `{stateVersion, payload: {i}}`: a version stamp and a card
//      index and nothing else (D-12). Asserted over the SET of keys rather than by reading two
//      of them, so a third key appearing is a failure rather than an unnoticed addition.
//   2. THE COST. A five-card deck and a five-hundred-card deck produce byte-identical
//      records at the same position. That is the whole of D-12's "O(1) regardless of deck
//      size, so the whole-attempt shared budget is never a factor" — and it is measured in
//      ENCODED BYTES through the shared helper, never `.length`, because `STATE-008` fixes
//      the unit and `STATE-009` forbids the character count with no exception clause.
//   3. THE REFUSAL. Every malformed shape is discarded with a reason and no model
//      (`STATE-003`, `STATE-004`, `STATE-005`), including the one that looks most like a
//      value worth saving: an index past the end of a deck an author has since shortened.
//      The earlier flat shape `{v: 1, i}` is one of the refused shapes.
//
// THE OUT-OF-RANGE CASE IS THE ONE THIS FILE EXISTS FOR. Clamping to the last card is the
// obvious, friendly, wrong answer: it is a second undocumented behaviour sitting beside a
// documented one, both of which look like they work, and the learner it affects is returned
// to a card they never reached with nothing anywhere saying so. UI-SPEC E5's `partial` row
// and `SPEC-08` both say discard. The assertion below therefore checks that the discard
// carries NO model at all: there is no index on it for a caller to land the learner on, so a
// clamp has nowhere to come from. The browser cases assert the first card is what is shown.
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
import { STATE_VERSION, decodeState, encodeState } from '../src/state.js';

/**
 * A deck of `count` cards, shaped like the published form schema's card item.
 *
 * The decks are real rather than bare lengths so the size case below is measuring the
 * distance between "the state knows the deck" and "the state knows an index", rather than
 * comparing two integers somebody typed.
 *
 * @param {number} count
 * @returns {Array<{front: string, back: string}>}
 */
const deckOf = (count) =>
  Array.from({ length: count }, (_, index) => ({
    front: `The prompt on card ${index + 1}`,
    back: `The answer on card ${index + 1}`,
  }));

const SMALL_DECK = deckOf(5);
const LARGE_DECK = deckOf(500);

/** The learner is on the same card in both decks. That is the point of the comparison. */
const SHARED_POSITION = 3;

const bytesOf = (serialised) => measureStateBytes(serialised).bytes;

/** The record as the host will encode it: the bytes that get stored. */
const stored = (index) => JSON.stringify(encodeState(index));

/** A record of this version around a payload. */
const record = (payload) => ({ stateVersion: STATE_VERSION, payload });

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
  JSON.stringify({ stateVersion: STATE_VERSION, payload: { i: index, cards: deck } });

describe('the record shape', () => {
  it('is the shared envelope around a card index and nothing else', () => {
    const value = encodeState(7);
    expect(typeof value).toBe('object');
    expect(Array.isArray(value)).toBe(false);
    // The SET, not two lookups: a third key appearing is what this fails on.
    expect(Object.keys(value).sort()).toEqual(['payload', 'stateVersion']);
    expect(value.stateVersion).toBe(STATE_VERSION);
    expect(Object.keys(value.payload)).toEqual(['i']);
    expect(value.payload.i).toBe(7);
  });

  it('restores the index it encoded', () => {
    expect(decodeState(encodeState(7), 20)).toEqual({ discarded: false, model: 7 });
  });

  it('restores the first and the last card of a deck', () => {
    expect(decodeState(record({ i: 0 }), 5)).toEqual({ discarded: false, model: 0 });
    expect(decodeState(record({ i: 4 }), 5)).toEqual({ discarded: false, model: 4 });
  });

  it('throws on an index this widget could not have produced', () => {
    // The asymmetry is deliberate: the index comes from this widget's own code, so a bad one
    // is a programming error that should surface at the developer who wrote it. A malformed
    // RECORD is a learner's Tuesday and must not take the page out.
    expect(() => encodeState(-1)).toThrow(TypeError);
    expect(() => encodeState(1.5)).toThrow(TypeError);
    expect(() => encodeState('3')).toThrow(TypeError);
  });
});

describe('discard whole, never a partial read and never a clamp', () => {
  it('discards an unknown version stamp without throwing (STATE-003)', () => {
    const result = decodeState({ stateVersion: 999, payload: { i: 3 } }, 10);
    expect(result).toEqual({ discarded: true, reason: 'unknown-version' });
  });

  it('discards an index beyond the deck rather than clamping to the last card', () => {
    const result = decodeState(record({ i: 12 }), SMALL_DECK.length);
    // The whole result: a discard carries no model, so there is no index to clamp to.
    expect(result).toEqual({ discarded: true, reason: 'index-out-of-range' });
    expect(Object.hasOwn(result, 'model')).toBe(false);
    // One past the last card is out of range too.
    expect(decodeState(record({ i: SMALL_DECK.length }), SMALL_DECK.length)).toEqual({
      discarded: true,
      reason: 'index-out-of-range',
    });
  });

  it('discards an index into an empty deck, where no position is addressable', () => {
    for (const cardCount of [0, -1, 2.5, Number.NaN, undefined, '5']) {
      expect(decodeState(record({ i: 0 }), cardCount), String(cardCount)).toEqual({
        discarded: true,
        reason: 'index-out-of-range',
      });
    }
  });

  it('discards anything that is not a record at all', () => {
    for (const value of [null, undefined, 'card 3', 3, true, [], [1, 2]]) {
      expect(decodeState(value, 10), String(value)).toEqual({
        discarded: true,
        reason: 'uninterpretable',
      });
    }
  });

  it('discards a known version whose structure does not fit (STATE-004)', () => {
    for (const value of [
      { stateVersion: STATE_VERSION },
      { stateVersion: STATE_VERSION, payload: null },
      { stateVersion: STATE_VERSION, payload: [3] },
      { stateVersion: STATE_VERSION, payload: 3 },
      { stateVersion: '1', payload: { i: 3 } },
      { stateVersion: STATE_VERSION, payload: { i: 3 }, i: 3 },
      record({}),
      record({ i: -1 }),
      record({ i: 1.5 }),
      record({ i: '3' }),
      record({ i: null }),
      record({ i: 3, seen: [1, 2] }),
      record({ i: 3, scroll: 240 }),
    ]) {
      expect(decodeState(value, 10), JSON.stringify(value)).toEqual({
        discarded: true,
        reason: 'uninterpretable',
      });
    }
  });

  it('does not read an index the payload only inherits', () => {
    const inherited = Object.create({ i: 3 });
    expect(decodeState(record(inherited), 10)).toEqual({
      discarded: true,
      reason: 'uninterpretable',
    });
  });

  it('discards the earlier flat record, which nothing reads any more', () => {
    // `{v: 1, i: 2}` restored card 3 in earlier versions.
    for (const value of [
      { v: 1, i: 2 },
      { v: 1, i: 0 },
      { v: 999, i: 1 },
      { v: 1, i: 2, stateVersion: 1, payload: { i: 2 } },
    ]) {
      expect(decodeState(value, 10), JSON.stringify(value)).toEqual({
        discarded: true,
        reason: 'uninterpretable',
      });
    }
  });

  it('answers with exactly a model or exactly a reason', () => {
    const restored = decodeState(record({ i: 2 }), 10);
    expect(Object.keys(restored).sort()).toEqual(['discarded', 'model']);
    for (const discarded of [
      decodeState('not a record', 10),
      decodeState({ stateVersion: 999, payload: { i: 1 } }, 10),
      decodeState(record({ i: 40 }), 10),
    ]) {
      expect(Object.keys(discarded).sort()).toEqual(['discarded', 'reason']);
      expect(discarded.discarded).toBe(true);
    }
  });

  it('reports every discard under one of three reasons', () => {
    const reasons = [
      decodeState('not a record', 10),
      decodeState({ stateVersion: 999, payload: { i: 1 } }, 10),
      decodeState(record({ i: 3, mystery: true }), 10),
      decodeState(record({ i: 40 }), 10),
    ].map((result) => result.reason);
    expect(reasons).toEqual([
      'uninterpretable',
      'unknown-version',
      'uninterpretable',
      'index-out-of-range',
    ]);
  });
});

describe('the record costs the same at every deck size', () => {
  it('encodes a five-card deck and a five-hundred-card deck to identical bytes', () => {
    const small = stored(SHARED_POSITION);
    const large = stored(SHARED_POSITION);
    expect(decodeState(JSON.parse(small), SMALL_DECK.length).model).toBe(SHARED_POSITION);
    expect(decodeState(JSON.parse(large), LARGE_DECK.length).model).toBe(SHARED_POSITION);
    // Byte-EQUALITY, not a bound. A bound is satisfied by a record that grows and happens to
    // still fit, which is the shape the budget question comes back through.
    expect(bytesOf(large)).toBe(bytesOf(small));
    expect(large).toBe(small);
  });

  it('stays under a small ceiling at every index a five-hundred-card deck has', () => {
    // The envelope's two key names cost 26 bytes over the earlier flat record: index 499 is
    // 38 bytes where it was 15, so the ceiling moved from 20 to 40.
    expect(bytesOf(stored(499))).toBe(38);
    for (let index = 0; index < LARGE_DECK.length; index += 1) {
      expect(bytesOf(stored(index))).toBeLessThan(40);
    }
  });

  it('is measured against a rejected shape that does scale, so the equality is not vacuous', () => {
    const rejectedSmall = encodeRejectedDeckCarryingShape(SMALL_DECK, SHARED_POSITION);
    const rejectedLarge = encodeRejectedDeckCarryingShape(LARGE_DECK, SHARED_POSITION);
    expect(bytesOf(rejectedLarge)).toBeGreaterThan(bytesOf(rejectedSmall));
    // 33,330 bytes against 36: the factor was 1000 when the record was 13 bytes.
    expect(bytesOf(rejectedLarge)).toBeGreaterThan(bytesOf(stored(SHARED_POSITION)) * 900);
  });
});
