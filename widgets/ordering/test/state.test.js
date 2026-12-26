// The Ordering's learner state: what it carries, what it costs, and every way it refuses.
//
// THREE CLAIMS ARE UNDER TEST AND EACH ONE IS A DIFFERENT KIND OF CLAIM.
//
//   1. THE SHAPE. The record is `{stateVersion, payload: {o}}`: a version stamp and an ordered
//      array of item identifiers and nothing else. Asserted over the SETS of keys rather than by
//      reading them, so another key appearing is a failure rather than an unnoticed addition.
//   2. THE COST. Measured in ENCODED BYTES through the shared helper, never `.length`, because
//      `STATE-008` fixes the unit and `STATE-009` forbids the character count with no exception
//      clause. The case below whose two counts differ is what makes that assertion about the
//      distinction rather than about a string that happens to be ASCII. The per-item cost and
//      the item count at which a host would begin refusing are computed here rather than
//      asserted, so the arithmetic is measured rather than believed.
//   3. THE REFUSAL. Every way a stored PERMUTATION can be wrong discards WHOLE, and nothing is
//      ever partially restored.
//
// THE PARTIAL-RESTORE CASE IS THE ONE THIS FILE EXISTS FOR, AND IT IS A DIFFERENT CASE FROM
// BOTH SIBLINGS'. On the Rating the dangerous wrong answer is a SNAP — a deleted point helpfully
// replaced by its neighbour. On the Short Answer it is a PREFIX — a truncated draft that still
// reads like prose. Here it is a SURVIVING SUBSEQUENCE: the stored order with the deleted item
// dropped out of it is a complete, plausible, renderable arrangement of every item that still
// exists, and there is nothing about it on screen that says a learner did not produce it. So the
// assertions below check the WHOLE discard result, `{discarded: true, reason}` and no model
// beside it — because "did not restore the record" is also satisfied by restoring most of it.
//
// THIS CODEC MEASURES NOTHING, AND THAT IS WHY THE MEASUREMENT LIVES HERE. `measureStateBytes`
// is imported by relative path because `@webnubs/protocol-types` is not a declared dependency of
// this package and must not become one. `STATE-016` forbids the shortening outright and
// `STATE-014` puts measurement and refusal on the host — the only party that can see the whole
// attempt — so a widget holding both an arrangement and a byte count is one line from a clamp.

import { describe, expect, it } from 'vitest';
import { measureStateBytes } from '../../../packages/protocol-types/src/state.js';
import { STATE_VERSION, decodeState, encodeState } from '../src/state.js';

const bytesOf = (serialised) => measureStateBytes(serialised).bytes;

/** The record as the host encodes it: the bytes that get stored. The codec itself never stringifies. */
const serialise = (arrangedIds) => JSON.stringify(encodeState(arrangedIds));

/**
 * The whole-attempt budget, transcribed from `spec/protocol/06-state.md` §5.
 *
 * WRITTEN OUT RATHER THAN IMPORTED FROM THE HELPER, so a case that compares against it is
 * comparing against the specification's number and not against whatever the helper's default
 * happens to be. The two agreeing is asserted once, below, which is the only place the
 * duplication is allowed to matter.
 */
const WHOLE_ATTEMPT_BUDGET_BYTES = 4096;

/** `{"stateVersion":1,"payload":{"o":[]}}`: the record with no arrangement in it. */
const ENVELOPE_BYTES = 37;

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
 * the envelope and the commas — instead of re-deriving a formula and checking it against itself.
 *
 * @param {number} length Identifier length in characters.
 * @param {number} budget Bytes.
 * @returns {number}
 */
function itemsThatFit(length, budget) {
  let count = 1;
  while (bytesOf(serialise(arrangementOf(count + 1, length))) <= budget) count += 1;
  return count;
}

describe('ordering state — the shape', () => {
  it('carries a version stamp and a payload of one ordered array, and nothing else', () => {
    const value = encodeState(['result', 'intro', 'method', 'conclusion']);

    // The KEY SETS, not reads. A key added later fails here rather than travelling to a host
    // that has no idea what it means.
    expect(Object.keys(value).sort()).toEqual(['payload', 'stateVersion']);
    expect(value.stateVersion).toBe(STATE_VERSION);
    expect(Object.keys(value.payload)).toEqual(['o']);
    expect(value.payload.o).toEqual(['result', 'intro', 'method', 'conclusion']);
    // The whole value, so the earlier flat `{v, o}` shape fails here.
    expect(value).toEqual({
      stateVersion: 1,
      payload: { o: ['result', 'intro', 'method', 'conclusion'] },
    });
  });

  it('returns a value rather than a string, so the host performs the only encoding', () => {
    // Review finding: three participants measured three different strings and none of them measured what
    // was stored. `writeState` takes a JSON value; a codec that stringified first would put a
    // second encoding on the write path.
    expect(typeof encodeState(ITEMS)).toBe('object');
  });

  it('copies the arrangement rather than holding the caller’s array', () => {
    const caller = ['intro', 'method'];
    const value = encodeState(caller);
    caller.push('result');
    expect(value.payload.o).toEqual(['intro', 'method']);
  });

  it('throws on an arrangement this widget could not have produced', () => {
    // The asymmetry with `decodeState` is deliberate: these identifiers came off items the
    // widget itself rendered, so a bad one is a programming error and should surface at the
    // developer. A bad stored record is a learner's Tuesday and must not take the page out.
    expect(() => encodeState([])).toThrow(TypeError);
    expect(() => encodeState('intro')).toThrow(TypeError);
    expect(() => encodeState(null)).toThrow(TypeError);
    expect(() => encodeState(['intro', ''])).toThrow(TypeError);
    expect(() => encodeState(['intro', 7])).toThrow(TypeError);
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
      const one = bytesOf(serialise(arrangementOf(1, length)));
      const two = bytesOf(serialise(arrangementOf(2, length)));
      const three = bytesOf(serialise(arrangementOf(3, length)));

      expect(two - one).toBe(length + 3);
      expect(three - two).toBe(length + 3);
      // And the first item costs the envelope plus the identifier and its quotes, with no comma
      // before it — which is what makes the envelope figure checkable.
      expect(one).toBe(ENVELOPE_BYTES + length + 2);
    }
  });

  it('counts BYTES and not characters, on a record where the two differ', () => {
    // Two `é` at two bytes each and four CJK characters at three: 67 characters, 77 bytes. An
    // assertion written against `.length` would report this record as ten bytes cheaper than it
    // is, and `STATE-009` forbids the character count with no exception clause.
    const serialised = serialise(['étape-un', 'étape-deux', '第三段階']);

    expect(serialised.length).toBe(67);
    expect(bytesOf(serialised)).toBe(77);
    expect(bytesOf(serialised)).toBeGreaterThan(serialised.length);

    // The ASCII record of the same item count, where the two counts agree — so the case above is
    // about the distinction rather than about one string that happens to be long.
    const ascii = serialise(['step-one', 'step-two', 'step-three']);
    expect(bytesOf(ascii)).toBe(ascii.length);
  });

  it('reaches the budget at an item count no reorder interaction survives', () => {
    // The numbers `form-schema.json`'s `maxItems` note states, recomputed from the real encoding.
    expect(itemsThatFit(12, WHOLE_ATTEMPT_BUDGET_BYTES)).toBe(270);
    expect(itemsThatFit(19, WHOLE_ATTEMPT_BUDGET_BYTES)).toBe(184);

    // A quarter of the budget, which is the honest figure for a page carrying several widgets
    // plus the host's own bookkeeping. Even here the count is far past what a learner could
    // reorder, which is the whole argument for imposing no cap.
    expect(itemsThatFit(12, 1024)).toBe(65);
    expect(itemsThatFit(19, 1024)).toBe(44);
  });

  it('costs well under §8’s estimate for a dozen items, because it stores one permutation', () => {
    // §8 puts a dozen items at roughly 500 bytes as identifier PAIRS. This record is a single
    // order rather than a mapping, so the specification's figure is a ceiling it sits under.
    expect(bytesOf(serialise(arrangementOf(12, 19)))).toBe(300);
    expect(bytesOf(serialise(arrangementOf(12, 19)))).toBeLessThan(500);
  });

  it('shows why a maxItems would cap the wrong variable', () => {
    // No schema in this repository puts a `maxLength` on an identifier, so the cost is per
    // CHARACTER. A `maxItems` of twenty would admit the first of these and refuse the second,
    // which is backwards by 1,436 bytes.
    const fewLongIds = bytesOf(serialise(arrangementOf(12, 300)));
    const manyShortIds = bytesOf(serialise(arrangementOf(200, 8)));

    expect(fewLongIds).toBe(3672);
    expect(manyShortIds).toBe(2236);
    expect(fewLongIds).toBeGreaterThan(manyShortIds);
  });
});

describe('ordering state — a well-formed arrangement survives a remount', () => {
  it('round-trips the learner’s order intact', () => {
    const learnerOrder = ['result', 'intro', 'conclusion', 'method'];
    const decoded = decodeState(encodeState(learnerOrder), ITEMS);

    // The whole result: `discarded` and `model`, and no other field.
    expect(decoded).toEqual({ discarded: false, model: learnerOrder });
  });

  it('round-trips the content’s own order too, which is a real answer', () => {
    // Worth its own case: leaving the items where they started IS an arrangement a learner can
    // choose and submit, and a codec that treated it as "nothing stored" would lose it.
    const decoded = decodeState(encodeState([...ITEMS]), ITEMS);
    expect(decoded).toEqual({ discarded: false, model: [...ITEMS] });
  });

  it('hands back a frozen copy, so a caller cannot mutate its way into the record', () => {
    const record = encodeState(['method', 'intro', 'result', 'conclusion']);
    const decoded = decodeState(record, ITEMS);

    expect(Object.isFrozen(decoded.model)).toBe(true);
    expect(decoded.model).not.toBe(record.payload.o);
  });

  it('reads a record that crossed JSON, and one on a null prototype', () => {
    const viaJson = JSON.parse(serialise([...ITEMS]));
    expect(decodeState(viaJson, ITEMS)).toEqual({ discarded: false, model: [...ITEMS] });

    const bare = Object.assign(Object.create(null), {
      stateVersion: STATE_VERSION,
      payload: Object.assign(Object.create(null), { o: [...ITEMS] }),
    });
    expect(decodeState(bare, ITEMS)).toEqual({ discarded: false, model: [...ITEMS] });
  });
});

describe('ordering state — every malformation discards WHOLE', () => {
  /** A record at this version with the given payload. */
  const recordOf = (payload) => ({ stateVersion: STATE_VERSION, payload });

  /**
   * The assertion every case below shares: the result is the discard and its reason and nothing
   * else. There is no model on it at all, so no salvaged subsequence of the stored order can
   * travel back beside the reason.
   *
   * @param {unknown} record
   * @param {string} reason
   */
  function expectWholeDiscard(record, reason) {
    const decoded = decodeState(record, ITEMS);

    expect(decoded).toEqual({ discarded: true, reason });
    expect(Object.keys(decoded).sort()).toEqual(['discarded', 'reason']);
  }

  it('discards a value that is not a record at all', () => {
    for (const bad of [null, undefined, 'intro,method', 42, true, ['intro', 'method']]) {
      expectWholeDiscard(bad, 'uninterpretable');
    }
  });

  it('discards the earlier flat shape, whatever it carries', () => {
    // `{v, o}` is what this widget stored before the shared envelope. It is not read: a good
    // arrangement in it is discarded like any other value that is not `{stateVersion, payload}`,
    // and its `v` is not taken for a version.
    expectWholeDiscard({ v: 1, o: [...ITEMS] }, 'uninterpretable');
    expectWholeDiscard({ v: 1, o: ['result', 'intro', 'conclusion', 'method'] }, 'uninterpretable');
    expectWholeDiscard({ v: 2, o: [...ITEMS] }, 'uninterpretable');
    expectWholeDiscard({ v: 1, o: [...ITEMS], stateVersion: 1 }, 'uninterpretable');
    // And the flat keys beside a payload, or inside one, are unknown keys.
    expectWholeDiscard({ stateVersion: 1, payload: { o: [...ITEMS] }, v: 1 }, 'uninterpretable');
    expectWholeDiscard(recordOf({ v: 1, o: [...ITEMS] }), 'uninterpretable');
  });

  it('discards an unknown version — STATE-003, before looking at the payload', () => {
    // The arrangement below is PERFECTLY GOOD. It is discarded anyway, because a version this
    // widget does not know says nothing about whether the payload beneath it means what this
    // widget would take it to mean.
    expectWholeDiscard(
      { stateVersion: STATE_VERSION + 1, payload: { o: [...ITEMS] } },
      'unknown-version',
    );
    expectWholeDiscard({ stateVersion: 0, payload: { o: [...ITEMS] } }, 'unknown-version');
    // An unknown version wins over a payload that would not have been readable either.
    expectWholeDiscard({ stateVersion: 99, payload: { nonsense: true } }, 'unknown-version');
    // A version that is not an integer is not a version.
    expectWholeDiscard({ stateVersion: '1', payload: { o: [...ITEMS] } }, 'uninterpretable');
    expectWholeDiscard({ stateVersion: 1.5, payload: { o: [...ITEMS] } }, 'uninterpretable');
  });

  it('discards an unknown key rather than ignoring it — STATE-005', () => {
    // Ignoring the extra key is how a record written by a newer shape gets half-adopted at the
    // old version. In the payload and beside it; `__proto__` is here because the key-set test
    // runs BEFORE any read.
    expectWholeDiscard(recordOf({ o: [...ITEMS], t: 1699 }), 'uninterpretable');
    expectWholeDiscard(recordOf({ o: [...ITEMS], score: 0.5 }), 'uninterpretable');
    expectWholeDiscard(
      { stateVersion: STATE_VERSION, payload: { o: [...ITEMS] }, t: 1699 },
      'uninterpretable',
    );
    expectWholeDiscard(
      JSON.parse(
        '{"stateVersion":1,"payload":{"o":["intro","method","result","conclusion"],"__proto__":{"x":1}}}',
      ),
      'uninterpretable',
    );
    expectWholeDiscard(
      JSON.parse(
        '{"stateVersion":1,"payload":{"o":["intro","method","result","conclusion"]},"__proto__":{"x":1}}',
      ),
      'uninterpretable',
    );
  });

  it('discards a structure that is not an arrangement — STATE-004', () => {
    expectWholeDiscard({ stateVersion: STATE_VERSION }, 'uninterpretable');
    expectWholeDiscard({ payload: { o: [...ITEMS] } }, 'uninterpretable');
    expectWholeDiscard(recordOf([...ITEMS]), 'uninterpretable');
    expectWholeDiscard(recordOf(null), 'uninterpretable');
    expectWholeDiscard(recordOf({}), 'uninterpretable');
    expectWholeDiscard(recordOf({ o: 'intro,method' }), 'uninterpretable');
    expectWholeDiscard(recordOf({ o: [] }), 'uninterpretable');
    expectWholeDiscard(recordOf({ o: ['intro', 7] }), 'uninterpretable');
    expectWholeDiscard(recordOf({ o: ['intro', ''] }), 'uninterpretable');
    expectWholeDiscard(recordOf({ o: ['intro', null] }), 'uninterpretable');
  });

  it('reads the arrangement as an own value, never through a prototype or a getter', () => {
    const inherited = recordOf(Object.create({ o: [...ITEMS] }));
    expectWholeDiscard(inherited, 'uninterpretable');

    let ran = false;
    const getter = recordOf(
      Object.defineProperty({}, 'o', {
        enumerable: true,
        get() {
          ran = true;
          return [...ITEMS];
        },
      }),
    );
    expectWholeDiscard(getter, 'uninterpretable');
    expect(ran).toBe(false);
  });

  it('discards a duplicated identifier, and says so rather than blaming the content', () => {
    // Reported as a duplicate rather than as a missing item, though it is also one item short of
    // the content's list. The repeat is a fact about the record alone; sending an operator to
    // look at the author's edits for a defect that is in storage would waste the one report
    // STATE-006 gives them.
    expectWholeDiscard(recordOf({ o: ['intro', 'method', 'method', 'conclusion'] }), 'duplicate-item');
  });

  it('discards an arrangement naming an item the content no longer has', () => {
    // The author deleted a step. The friendly wrong answer is to drop it and keep the rest,
    // which yields a complete three-item order the learner never chose. The discard carries no
    // model, so that subsequence has nowhere to be.
    expectWholeDiscard(recordOf({ o: ['intro', 'appendix', 'method', 'result'] }), 'unknown-item');
  });

  it('discards an arrangement omitting an item the content does have', () => {
    // The author added a step. The friendly wrong answer is to append it to one end, which is a
    // position the learner never chose presented as one they did.
    expectWholeDiscard(recordOf({ o: ['result', 'intro', 'method'] }), 'missing-item');
  });

  it('discards a wrong length as one of the three, never as a fourth reason', () => {
    // Wrong length is not its own case: with every member distinct and known it is `missing-item`
    // and can be nothing else, and any longer record must repeat or invent an identifier.
    expect(decodeState(recordOf({ o: ['intro'] }), ITEMS).reason).toBe('missing-item');
    expect(decodeState(recordOf({ o: [...ITEMS, 'intro'] }), ITEMS).reason).toBe('duplicate-item');
    expect(decodeState(recordOf({ o: [...ITEMS, 'extra'] }), ITEMS).reason).toBe('unknown-item');
  });

  it('treats an unusable item list as a question with no items, not as permission', () => {
    // An unconfigured or invalid question has no arrangement to restore to, and inventing one
    // would be the inference STATE-005 forbids.
    const stored = recordOf({ o: [...ITEMS] });
    for (const itemIds of [undefined, null, 'intro,method', []]) {
      expect(decodeState(stored, itemIds)).toEqual({ discarded: true, reason: 'unknown-item' });
    }
  });

  it('never throws, whatever arrives', () => {
    // Storage hands back whatever a parse produced. A throw here takes the page out on a
    // learner's return; a discard shows them an unarranged list, which is a thing they can act on.
    const hostile = [
      null,
      undefined,
      '',
      '{',
      42,
      '[]',
      '{"stateVersion":999}',
      Symbol.iterator,
      () => {},
      new Proxy(
        {},
        {
          ownKeys() {
            throw new Error('no');
          },
        },
      ),
    ];
    for (const bad of hostile) {
      expect(() => decodeState(bad)).not.toThrow();
      expect(decodeState(bad)).toEqual({ discarded: true, reason: 'uninterpretable' });
    }
  });

  it('reports a reason from the closed set on every discard', () => {
    const reasons = new Set([
      'unknown-version',
      'uninterpretable',
      'duplicate-item',
      'unknown-item',
      'missing-item',
    ]);

    const cases = [
      [null, 'uninterpretable'],
      ['nonsense', 'uninterpretable'],
      [{ v: 1, o: [...ITEMS] }, 'uninterpretable'],
      [{ stateVersion: 99, payload: { o: [...ITEMS] } }, 'unknown-version'],
      [recordOf({ o: 'x' }), 'uninterpretable'],
      [recordOf({ o: ['intro', 'intro', 'method', 'result'] }), 'duplicate-item'],
      [recordOf({ o: ['ghost', 'method', 'result', 'conclusion'] }), 'unknown-item'],
      [recordOf({ o: ['intro'] }), 'missing-item'],
    ];

    const reached = new Set();
    for (const [bad, expected] of cases) {
      const { reason } = decodeState(bad, ITEMS);
      expect(reason).toBe(expected);
      reached.add(reason);
    }
    // Every reason in the set is reachable, and nothing outside it was reported.
    expect(reached).toEqual(reasons);
  });
});
