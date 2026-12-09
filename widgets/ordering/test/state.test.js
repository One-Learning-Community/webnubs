// The Ordering's learner state: what it carries, what it costs, and every way it refuses.
//
// THREE CLAIMS ARE UNDER TEST AND EACH ONE IS A DIFFERENT KIND OF CLAIM.
//
//   1. THE SHAPE. The record is a version stamp and an ordered array of item identifiers and
//      nothing else. Asserted over the SET of keys rather than by reading two of them, so a
//      third key appearing is a failure rather than an unnoticed addition.
//   2. THE COST. Measured in ENCODED BYTES through the shared helper, never `.length`, because
//      `STATE-008` fixes the unit and `STATE-009` forbids the character count with no exception
//      clause. The case below whose two counts differ is what makes that assertion about the
//      distinction rather than about a string that happens to be ASCII. The per-item cost and
//      the item count at which a host would begin refusing are computed here rather than
//      asserted from the module's header, so the header's arithmetic is checked rather than
//      believed.
//   3. THE REFUSAL. Every way a stored PERMUTATION can be wrong discards WHOLE, and nothing is
//      ever partially restored.
//
// THE PARTIAL-RESTORE CASE IS THE ONE THIS FILE EXISTS FOR, AND IT IS A DIFFERENT CASE FROM
// BOTH SIBLINGS'. On the Rating the dangerous wrong answer is a SNAP — a deleted point helpfully
// replaced by its neighbour. On the Short Answer it is a PREFIX — a truncated draft that still
// reads like prose. Here it is a SURVIVING SUBSEQUENCE: the stored order with the deleted item
// dropped out of it is a complete, plausible, renderable arrangement of every item that still
// exists, and there is nothing about it on screen that says a learner did not produce it. So the
// assertions below check that a discard yields `null` AND, separately, that what comes back is
// not the stored order with the bad member removed — because "did not restore the record" is
// also satisfied by restoring most of it.
//
// THIS CODEC MEASURES NOTHING, AND THAT IS WHY THE MEASUREMENT LIVES HERE. `measureStateBytes`
// is imported by relative path because `@webnubs/protocol-types` is not a declared dependency of
// this package and must not become one. `STATE-016` forbids the shortening outright and
// `STATE-014` puts measurement and refusal on the host — the only party that can see the whole
// attempt — so a widget holding both an arrangement and a byte count is one line from a clamp.

import { describe, expect, it } from 'vitest';
import { measureStateBytes } from '../../../packages/protocol-types/src/state.js';
import { STATE_VERSION, decodeState, encodeState, encodeStateValue } from '../src/state.js';

const bytesOf = (serialised) => measureStateBytes(serialised).bytes;

/**
 * The whole-attempt budget, transcribed from `spec/protocol/06-state.md` §5.
 *
 * WRITTEN OUT RATHER THAN IMPORTED FROM THE HELPER, so a case that compares against it is
 * comparing against the specification's number and not against whatever the helper's default
 * happens to be. The two agreeing is asserted once, below, which is the only place the
 * duplication is allowed to matter.
 */
const WHOLE_ATTEMPT_BUDGET_BYTES = 4096;

/** `{"v":1,"o":[]}` — the record with no arrangement in it. */
const ENVELOPE_BYTES = 14;

/** A four-item question, and the order its author intends. */
const ITEMS = Object.freeze(['intro', 'method', 'result', 'conclusion']);

/**
 * An arrangement of `count` items with identifiers `length` characters long.
 *
 * @param {number} count
 * @param {number} length
 * @returns {string[]}
 */
function arrangementOf(count, length) {
  return Array.from({ length: count }, (_, i) => `item-${String(i)}`.padEnd(length, 'x').slice(0, length));
}

/**
 * The largest item count whose encoded record still fits inside `budget`.
 *
 * Found by counting up rather than by dividing, so it measures the real encoding — including
 * the envelope and the commas — instead of re-deriving the formula the header states and then
 * checking the header against itself.
 *
 * @param {number} length Identifier length in characters.
 * @param {number} budget Bytes.
 * @returns {number}
 */
function itemsThatFit(length, budget) {
  let count = 1;
  while (bytesOf(encodeState(arrangementOf(count + 1, length))) <= budget) count += 1;
  return count;
}

describe('ordering state — the shape', () => {
  it('carries a version stamp and an ordered array, and nothing else', () => {
    const value = encodeStateValue(['result', 'intro', 'method', 'conclusion']);

    // The KEY SET, not two reads. A third key added later fails here rather than travelling to
    // a host that has no idea what it means.
    expect(Object.keys(value).sort()).toEqual(['o', 'v']);
    expect(value.v).toBe(STATE_VERSION);
    expect(value.o).toEqual(['result', 'intro', 'method', 'conclusion']);
  });

  it('returns a value rather than a string, so the host performs the only encoding', () => {
    // Review finding: three participants measured three different strings and none of them measured what
    // was stored. `writeState` takes a JSON value; a codec that stringified first would put a
    // second encoding on the write path.
    expect(typeof encodeStateValue(ITEMS)).toBe('object');
    expect(typeof encodeState(ITEMS)).toBe('string');
  });

  it('copies the arrangement rather than holding the caller’s array', () => {
    const caller = ['intro', 'method'];
    const value = encodeStateValue(caller);
    caller.push('result');
    expect(value.o).toEqual(['intro', 'method']);
  });

  it('throws on an arrangement this widget could not have produced', () => {
    // The asymmetry with `decodeState` is deliberate: these identifiers came off items the
    // widget itself rendered, so a bad one is a programming error and should surface at the
    // developer. A bad stored record is a learner's Tuesday and must not take the page out.
    expect(() => encodeStateValue([])).toThrow(TypeError);
    expect(() => encodeStateValue('intro')).toThrow(TypeError);
    expect(() => encodeStateValue(null)).toThrow(TypeError);
    expect(() => encodeStateValue(['intro', ''])).toThrow(TypeError);
    expect(() => encodeStateValue(['intro', 7])).toThrow(TypeError);
  });
});

describe('ordering state — the cost, in encoded bytes', () => {
  it('agrees with the specification’s whole-attempt budget', () => {
    expect(measureStateBytes('').budgetBytes).toBe(WHOLE_ATTEMPT_BUDGET_BYTES);
  });

  it('costs a fixed envelope plus identifier length plus three, per item', () => {
    // The 3 is two quotes and a comma. Measured at two lengths so a formula that happened to
    // work at one is not mistaken for the shape of the growth.
    for (const length of [8, 12, 19]) {
      const one = bytesOf(encodeState(arrangementOf(1, length)));
      const two = bytesOf(encodeState(arrangementOf(2, length)));
      const three = bytesOf(encodeState(arrangementOf(3, length)));

      expect(two - one).toBe(length + 3);
      expect(three - two).toBe(length + 3);
      // And the first item costs the envelope plus the identifier and its quotes, with no comma
      // before it — which is what makes the envelope figure in the header checkable.
      expect(one).toBe(ENVELOPE_BYTES + length + 2);
    }
  });

  it('counts BYTES and not characters, on a record where the two differ', () => {
    // Two `é` at two bytes each and four CJK characters at three: 44 characters, 54 bytes. An
    // assertion written against `.length` would report this record as ten bytes cheaper than it
    // is, and `STATE-009` forbids the character count with no exception clause.
    const serialised = encodeState(['étape-un', 'étape-deux', '第三段階']);

    expect(serialised.length).toBe(44);
    expect(bytesOf(serialised)).toBe(54);
    expect(bytesOf(serialised)).toBeGreaterThan(serialised.length);

    // The ASCII record of the same item count, where the two counts agree — so the case above is
    // about the distinction rather than about one string that happens to be long.
    const ascii = encodeState(['step-one', 'step-two', 'step-three']);
    expect(bytesOf(ascii)).toBe(ascii.length);
  });

  it('reaches the budget at an item count no reorder interaction survives', () => {
    // The header's numbers, recomputed from the real encoding. These are what the `maxItems`
    // decision rests on, so they are measured here rather than transcribed and trusted.
    expect(itemsThatFit(12, WHOLE_ATTEMPT_BUDGET_BYTES)).toBe(272);
    expect(itemsThatFit(19, WHOLE_ATTEMPT_BUDGET_BYTES)).toBe(185);

    // A quarter of the budget, which is the honest figure for a page carrying several widgets
    // plus the host's own bookkeeping. Even here the count is far past what a learner could
    // reorder, which is the whole argument for imposing no cap.
    expect(itemsThatFit(12, 1024)).toBe(67);
    expect(itemsThatFit(19, 1024)).toBe(45);
  });

  it('costs well under §8’s estimate for a dozen items, because it stores one permutation', () => {
    // §8 puts a dozen items at roughly 500 bytes as identifier PAIRS. This record is a single
    // order rather than a mapping, so the specification's figure is a ceiling it sits under.
    expect(bytesOf(encodeState(arrangementOf(12, 19)))).toBe(277);
    expect(bytesOf(encodeState(arrangementOf(12, 19)))).toBeLessThan(500);
  });

  it('shows why a maxItems would cap the wrong variable', () => {
    // No schema in this repository puts a `maxLength` on an identifier, so the cost is per
    // CHARACTER. A `maxItems` of twenty would admit the first of these and refuse the second,
    // which is backwards by 1,436 bytes.
    const fewLongIds = bytesOf(encodeState(arrangementOf(12, 300)));
    const manyShortIds = bytesOf(encodeState(arrangementOf(200, 8)));

    expect(fewLongIds).toBe(3649);
    expect(manyShortIds).toBe(2213);
    expect(fewLongIds).toBeGreaterThan(manyShortIds);
  });
});

describe('ordering state — a well-formed arrangement survives a remount', () => {
  it('round-trips the learner’s order intact', () => {
    const learnerOrder = ['result', 'intro', 'conclusion', 'method'];
    const decoded = decodeState(encodeStateValue(learnerOrder), ITEMS);

    expect(decoded.restored).toBe(true);
    expect(decoded.discarded).toBe(false);
    expect(decoded.reason).toBeNull();
    expect(decoded.value).toEqual(learnerOrder);
  });

  it('round-trips the content’s own order too, which is a real answer', () => {
    // Worth its own case: leaving the items where they started IS an arrangement a learner can
    // choose and submit, and a codec that treated it as "nothing stored" would lose it.
    const decoded = decodeState(encodeStateValue([...ITEMS]), ITEMS);
    expect(decoded.restored).toBe(true);
    expect(decoded.value).toEqual([...ITEMS]);
  });

  it('hands back a frozen copy, so a caller cannot mutate its way into the record', () => {
    const record = encodeStateValue(['method', 'intro', 'result', 'conclusion']);
    const decoded = decodeState(record, ITEMS);

    expect(Object.isFrozen(decoded.value)).toBe(true);
    expect(decoded.value).not.toBe(record.o);
  });
});

describe('ordering state — every malformation discards WHOLE', () => {
  /**
   * The assertion every case below shares: nothing restored, an unarranged list, a named reason,
   * and — the clause that matters — what came back is not the stored order with the bad part
   * taken out.
   *
   * @param {unknown} record
   * @param {string} reason
   */
  function expectWholeDiscard(record, reason) {
    const decoded = decodeState(record, ITEMS);

    expect(decoded.restored).toBe(false);
    expect(decoded.discarded).toBe(true);
    expect(decoded.reason).toBe(reason);

    // NULL, NOT A SALVAGED SUBSEQUENCE. This is the assertion the whole file is built around: a
    // surviving subsequence of the stored order is a complete, plausible, renderable arrangement
    // and is indistinguishable on screen from one the learner chose.
    expect(decoded.value).toBeNull();
    expect(Array.isArray(decoded.value)).toBe(false);
  }

  it('discards a record that is not a record at all', () => {
    for (const bad of [null, undefined, 'intro,method', 42, true, ['intro', 'method']]) {
      expectWholeDiscard(bad, 'not-a-record');
    }
  });

  it('discards an unrecognised version — STATE-003, before looking at the payload', () => {
    // The arrangement below is PERFECTLY GOOD. It is discarded anyway, because a version this
    // widget does not recognise says nothing about whether the payload beneath it means what
    // this widget would take it to mean, and reading it would be the first step of the guessing.
    expectWholeDiscard({ v: STATE_VERSION + 1, o: [...ITEMS] }, 'unrecognised-version');
    expectWholeDiscard({ v: 0, o: [...ITEMS] }, 'unrecognised-version');
    expectWholeDiscard({ v: '1', o: [...ITEMS] }, 'unrecognised-version');
  });

  it('discards an unknown key rather than ignoring it — STATE-005', () => {
    // Ignoring the extra key is how a record written by a newer shape gets half-adopted at the
    // old version. `__proto__` is in the list because the key-set test runs BEFORE any read.
    expectWholeDiscard({ v: STATE_VERSION, o: [...ITEMS], t: 1699 }, 'uninterpretable');
    expectWholeDiscard({ v: STATE_VERSION, o: [...ITEMS], score: 0.5 }, 'uninterpretable');
    expectWholeDiscard(
      JSON.parse('{"v":1,"o":["intro","method","result","conclusion"],"__proto__":{"x":1}}'),
      'uninterpretable',
    );
  });

  it('discards a structure that is not an arrangement — STATE-004', () => {
    expectWholeDiscard({ v: STATE_VERSION }, 'uninterpretable');
    expectWholeDiscard({ v: STATE_VERSION, o: 'intro,method' }, 'uninterpretable');
    expectWholeDiscard({ v: STATE_VERSION, o: [] }, 'uninterpretable');
    expectWholeDiscard({ v: STATE_VERSION, o: ['intro', 7] }, 'uninterpretable');
    expectWholeDiscard({ v: STATE_VERSION, o: ['intro', ''] }, 'uninterpretable');
    expectWholeDiscard({ v: STATE_VERSION, o: ['intro', null] }, 'uninterpretable');
  });

  it('discards a duplicated identifier, and says so rather than blaming the content', () => {
    // Reported as a duplicate rather than as a missing item, though it is also one item short of
    // the content's list. The repeat is a fact about the record alone; sending an operator to
    // look at the author's edits for a defect that is in storage would waste the one report
    // STATE-006 gives them.
    expectWholeDiscard(
      { v: STATE_VERSION, o: ['intro', 'method', 'method', 'conclusion'] },
      'duplicate-item',
    );
  });

  it('discards an arrangement naming an item the content no longer has', () => {
    // The author deleted a step. The friendly wrong answer is to drop it and keep the rest,
    // which yields a complete three-item order the learner never chose.
    const stored = { v: STATE_VERSION, o: ['intro', 'appendix', 'method', 'result'] };
    expectWholeDiscard(stored, 'unknown-item');

    // And explicitly: the surviving subsequence is NOT what comes back.
    expect(decodeState(stored, ITEMS).value).not.toEqual(['intro', 'method', 'result']);
  });

  it('discards an arrangement omitting an item the content does have', () => {
    // The author added a step. The friendly wrong answer is to append it to one end, which is a
    // position the learner never chose presented as one they did.
    const stored = { v: STATE_VERSION, o: ['result', 'intro', 'method'] };
    expectWholeDiscard(stored, 'missing-item');

    expect(decodeState(stored, ITEMS).value).not.toEqual(['result', 'intro', 'method', 'conclusion']);
  });

  it('discards a wrong length as one of the three, never as a fourth reason', () => {
    // Wrong length is not its own case: with every member distinct and known it is `missing-item`
    // and can be nothing else, and any longer record must repeat or invent an identifier. This
    // asserts the derivation the module's header states, so `wrong-length` is not reintroduced as
    // a reason nobody can reach.
    expect(decodeState({ v: STATE_VERSION, o: ['intro'] }, ITEMS).reason).toBe('missing-item');
    expect(decodeState({ v: STATE_VERSION, o: [...ITEMS, 'intro'] }, ITEMS).reason).toBe(
      'duplicate-item',
    );
    expect(decodeState({ v: STATE_VERSION, o: [...ITEMS, 'extra'] }, ITEMS).reason).toBe(
      'unknown-item',
    );
  });

  it('treats an unusable item list as a question with no items, not as permission', () => {
    // An unconfigured or invalid question has no arrangement to restore to, and inventing one
    // would be the inference STATE-005 forbids. Called with one argument, which is also how the
    // plan's own criterion calls it.
    const stored = { v: STATE_VERSION, o: [...ITEMS] };
    expect(decodeState(stored).discarded).toBe(true);
    expect(decodeState(stored, null).discarded).toBe(true);
    expect(decodeState(stored, 'intro,method').discarded).toBe(true);
    expect(decodeState(stored, []).discarded).toBe(true);
  });

  it('never throws, whatever arrives', () => {
    // Storage hands back whatever a parse produced. A throw here takes the page out on a
    // learner's return; a discard shows them an unarranged list, which is a thing they can act on.
    for (const bad of [null, undefined, '', '{', 42, '[]', '{"v":999}', Symbol.iterator, () => {}]) {
      expect(() => decodeState(bad)).not.toThrow();
      const result = decodeState(bad);
      expect(result).toBeDefined();
      expect(result.discarded).toBe(true);
      expect(result.value).toBeNull();
    }
  });

  it('reports a reason from the closed set on every discard', () => {
    const reasons = new Set([
      'not-a-record',
      'unrecognised-version',
      'uninterpretable',
      'duplicate-item',
      'unknown-item',
      'missing-item',
    ]);

    const cases = [
      null,
      'nonsense',
      { v: 99, o: [...ITEMS] },
      { v: STATE_VERSION, o: 'x' },
      { v: STATE_VERSION, o: ['intro', 'intro', 'method', 'result'] },
      { v: STATE_VERSION, o: ['ghost', 'method', 'result', 'conclusion'] },
      { v: STATE_VERSION, o: ['intro'] },
    ];

    for (const bad of cases) {
      const { reason } = decodeState(bad, ITEMS);
      expect(reasons.has(reason)).toBe(true);
    }
  });
});
