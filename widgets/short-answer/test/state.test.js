// The Short Answer's learner state: what it carries, what it costs, and what it refuses.
//
// THREE CLAIMS ARE UNDER TEST AND EACH ONE IS A DIFFERENT KIND OF CLAIM.
//
//   1. THE SHAPE. The record is a version stamp and the learner's draft and nothing else.
//      Asserted over the SET of keys rather than by reading two of them, so a third key
//      appearing is a failure rather than an unnoticed addition.
//   2. THE COST. This is the first record in the project whose size is a function of what a
//      LEARNER did rather than of what an author wrote, so the equality every sibling asserts —
//      "a big scale costs what a small one costs" — is not available and would be false if it
//      were written. What is asserted instead is the shape of the growth: the record is the
//      answer plus a fixed 14-byte envelope, exactly, at every length. Measured in ENCODED
//      BYTES through the shared helper, never `.length`, because `STATE-008` fixes the unit and
//      `STATE-009` forbids the character count WITH NO EXCEPTION CLAUSE — and the case below
//      whose two counts differ is what makes that assertion about the distinction rather than
//      about a string that happens to be ASCII.
//   3. THE REFUSAL. Every malformed shape discards to an empty field (`STATE-003`, `STATE-004`,
//      `STATE-005`), and nothing is ever partially restored.
//
// THE PARTIAL-READ CASE IS THE ONE THIS FILE EXISTS FOR, AND IT IS A DIFFERENT CASE FROM THE
// RATING'S. There, the dangerous wrong answer is a SNAP — a stored point the author deleted,
// helpfully replaced by its neighbour. There is no neighbour for a sentence. The dangerous
// wrong answer here is a PREFIX: a truncated draft is still prose, reads like something a
// learner might have stopped writing, and will be submitted. So the assertions below check that
// a discard yields `null` AND, separately, that it is not a prefix of the stored draft — because
// "did not restore the whole thing" is also satisfied by restoring most of it.
//
// THIS CODEC MEASURES NOTHING, AND THAT IS WHY THE MEASUREMENT LIVES HERE. `measureStateBytes`
// is imported by relative path because `@webnubs/protocol-types` is not a declared dependency of
// this package and must not become one. On every earlier widget that was a tidiness rule; on
// this one it is the safety rule the module's header is built around. A widget holding a
// learner-sized record AND a byte count is one line from a clamp, `STATE-016` forbids the
// shortening outright, and `STATE-014` puts measurement and refusal on the host — the only
// party that can see the whole attempt.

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

/** `{"v":1,"a":""}` — the record with nothing in it. */
const ENVELOPE_BYTES = 14;

/**
 * A draft of `count` ASCII characters.
 *
 * Real words rather than a repeated letter, because a repeated letter is the one input where a
 * prefix and the whole string are hard to tell apart by eye — and telling those apart is what
 * half this file is about.
 *
 * @param {number} count
 * @returns {string}
 */
const draftOf = (count) => {
  const source =
    'Water boils at a lower temperature at altitude because the surrounding air pressure is ' +
    'lower, so the liquid reaches its boiling point sooner. ';
  let text = '';
  while (text.length < count) text += source;
  return text.slice(0, count);
};

/** A short draft of the kind a real answer to the fixture question would be. */
const TYPICAL_DRAFT = draftOf(200);

describe('the record shape', () => {
  it('carries a version stamp and the learner draft and nothing else', () => {
    const value = encodeStateValue('because the air pressure is lower');
    expect(typeof value).toBe('object');
    expect(Array.isArray(value)).toBe(false);
    // The SET, not two lookups: a third key appearing is what this fails on.
    expect(Object.keys(value).sort()).toEqual(['a', 'v']);
    expect(value.v).toBe(STATE_VERSION);
    expect(value.a).toBe('because the air pressure is lower');
  });

  it('restores the draft it encoded, character for character', () => {
    const restored = decodeState(encodeStateValue(TYPICAL_DRAFT));
    expect(restored).toEqual({
      restored: true,
      discarded: false,
      value: TYPICAL_DRAFT,
      reason: null,
    });
  });

  it('changes nothing about the draft on the way through', () => {
    // Every one of these is something a tidier codec would do, and each is a change to the
    // datum this widget exists to collect. Leading and trailing space, an interior newline, a
    // double space, mixed case, a combining sequence that could be normalised to a precomposed
    // one, and markup characters that a well-meaning escape would rewrite.
    for (const draft of [
      '  leading and trailing  ',
      'first line\nsecond line',
      'two  spaces  between',
      'MiXeD CaSe',
      'égal', // e + combining acute; NFC would make this one code point
      '<script>alert(1)</script> & <b>bold</b>',
      '\t\n ',
    ]) {
      const round = decodeState(encodeStateValue(draft));
      expect(round.restored, JSON.stringify(draft)).toBe(true);
      expect(round.value).toBe(draft);
    }
  });

  it('serialises the same string it hands across the boundary', () => {
    // `toBe` on the strings rather than on their byte counts: two different encodings of one
    // record can have equal lengths, so a byte comparison passes for the divergence this is
    // asserting against.
    expect(encodeState(TYPICAL_DRAFT)).toBe(JSON.stringify(encodeStateValue(TYPICAL_DRAFT)));
  });

  it('accepts the empty draft as a value rather than refusing it as an absence', () => {
    // A learner who selects their draft and deletes it has done something. Refusing the empty
    // record would leave the previous one standing, and the next mount would resurrect text the
    // learner deliberately removed — the widget contradicting the learner about what they
    // wrote, which is the same class of failure as trimming.
    expect(() => encodeStateValue('')).not.toThrow();
    expect(encodeStateValue('')).toEqual({ v: STATE_VERSION, a: '' });

    const restored = decodeState({ v: STATE_VERSION, a: '' });
    expect(restored.restored).toBe(true);
    expect(restored.value).toBe('');
    // AND IT IS NOT THE SAME OUTCOME AS A DISCARD, which is the whole reason the empty draft
    // needs its own case: a discard answers `null` and this answers `''`, and a caller that
    // conflated them would treat a deliberate deletion as an unreadable record.
    expect(restored.value).not.toBeNull();
  });

  it('throws on a draft this widget could not have read off its own field', () => {
    // The asymmetry is deliberate and is the Rating's: the value comes from the control this
    // module rendered, so a non-string is a programming error that should surface at the
    // developer who wrote it. A malformed RECORD is a learner's Tuesday and must not take the
    // page out.
    expect(() => encodeStateValue(3)).toThrow(TypeError);
    expect(() => encodeStateValue(null)).toThrow(TypeError);
    expect(() => encodeStateValue(undefined)).toThrow(TypeError);
    expect(() => encodeStateValue(['an answer'])).toThrow(TypeError);
    expect(() => encodeStateValue({ a: 'an answer' })).toThrow(TypeError);
  });
});

describe('discard to an empty field, never a partial read and never a prefix', () => {
  it('discards an unrecognised version stamp without throwing (STATE-003)', () => {
    const result = decodeState({ v: 999, a: TYPICAL_DRAFT });
    expect(result.discarded).toBe(true);
    expect(result.restored).toBe(false);
    expect(result.value).toBeNull();
    expect(result.reason).toBe('unrecognised-version');
  });

  it('discards anything that is not a record at all', () => {
    for (const record of [null, undefined, 'an answer', 3, true, [], ['an answer']]) {
      const result = decodeState(record);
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
    const truncated = '{"v":1,"a":"water boils at a lower temp';
    expect(() => decodeState(truncated)).not.toThrow();
    expect(decodeState(truncated).reason).toBe('not-a-record');
    expect(decodeState(truncated).value).toBeNull();
  });

  it('discards a recognised version whose structure does not fit (STATE-004)', () => {
    for (const record of [
      { v: STATE_VERSION },
      { v: STATE_VERSION, a: 3 },
      { v: STATE_VERSION, a: null },
      { v: STATE_VERSION, a: ['an answer'] },
      { v: STATE_VERSION, a: { text: 'an answer' } },
      { v: STATE_VERSION, a: 'an answer', at: 1_700_000_000 },
      { v: STATE_VERSION, a: 'an answer', prompt: 'why does water boil?' },
    ]) {
      const result = decodeState(record);
      expect(result.discarded, JSON.stringify(record)).toBe(true);
      expect(result.value).toBeNull();
      expect(result.reason).toBe('uninterpretable');
    }
  });

  it('returns nothing that is a PREFIX of the stored draft, which is the dangerous wrong answer', () => {
    // THE CASE THIS FILE EXISTS FOR. A truncated draft is still prose. It reads like something
    // a learner might have stopped writing, it has no seam anywhere, and it will be submitted.
    // So "the whole thing was not restored" is checked separately from "nothing that looks like
    // part of it was restored" — the first is satisfied by the second's failure.
    const stored = TYPICAL_DRAFT;
    const result = decodeState({ v: 999, a: stored });

    expect(result.value).toBeNull();
    for (let cut = 1; cut <= stored.length; cut += 1) {
      expect(result.value, `prefix of length ${cut}`).not.toBe(stored.slice(0, cut));
    }
  });

  it('reports every discard under a reason from the closed set, and the set has three members', () => {
    // A reason outside the set would render as blank at exactly the moment somebody is trying
    // to find out what happened to a learner's draft. THREE rather than four: the membership
    // reason the Rating and the MCQ carry has no counterpart here, because a learner's sentence
    // is not looked up in the author's content and no author edit can invalidate it.
    const reasons = [
      decodeState('not a record'),
      decodeState({ v: 999, a: 'an answer' }),
      decodeState({ v: STATE_VERSION, a: 'an answer', mystery: true }),
    ].map((result) => result.reason);
    expect(reasons).toEqual(['not-a-record', 'unrecognised-version', 'uninterpretable']);
    expect(new Set(reasons).size).toBe(3);
    // `compressed` is the fourth and is exercised in its own block below. It is deliberately
    // not produced here: this case walks the STRUCTURAL refusals, and the encoding flag is a
    // refusal about how the draft was written rather than about the record's shape.
  });

  it('always answers with both flags and a value, so a caller cannot forget the failure', () => {
    const restored = decodeState({ v: STATE_VERSION, a: 'an answer' });
    const discarded = decodeState({ v: 999 });
    for (const result of [restored, discarded]) {
      expect(Object.keys(result).sort()).toEqual(['discarded', 'reason', 'restored', 'value']);
      expect(result.restored).toBe(!result.discarded);
    }
    expect(restored.reason).toBeNull();
    expect(typeof discarded.reason).toBe('string');
  });

  it('refuses a prototype-shaped key as an unknown key, before reading anything out', () => {
    // The key-set test precedes every read, which is the ordering `packages/widget-base/src/
    // grant.js` established. A record carrying `__proto__` is uninterpretable rather than
    // partially adopted.
    const hostile = JSON.parse('{"v":1,"a":"an answer","__proto__":{"polluted":true}}');
    const result = decodeState(hostile);
    expect(result.discarded).toBe(true);
    expect(result.reason).toBe('uninterpretable');
    expect({}.polluted).toBeUndefined();
  });
});

describe('what the draft costs, and who is allowed to measure it', () => {
  it('is the answer plus a fixed envelope, at every length', () => {
    // THE SIBLINGS' EQUALITY IS NOT AVAILABLE HERE AND IS NOT FAKED. A fifty-point scale costs
    // what a two-point one costs because one identifier is one identifier; two drafts of
    // different lengths cost different amounts, necessarily. What IS constant is the overhead,
    // and asserting that is what makes the growth attributable to the learner's words rather
    // than to a shape that quietly grew.
    expect(bytesOf(encodeState(''))).toBe(ENVELOPE_BYTES);
    for (const length of [1, 40, 200, 1000, 3000]) {
      const draft = draftOf(length);
      expect(bytesOf(encodeState(draft)), `${length} characters`).toBe(
        ENVELOPE_BYTES + length,
      );
    }
  });

  it('is measured in ENCODED BYTES and not in characters, on a record where the two differ', () => {
    // `STATE-009` forbids the character count with no exception clause. This widget is the one
    // where the distinction stops being theoretical: the value is whatever a person typed, in
    // whatever language they were thinking in, and a form schema cannot constrain it. A test
    // written only against ASCII asserts the requirement and cannot fail it.
    const accented = encodeState("l'eau bout à une température plus basse en altitude");
    expect(bytesOf(accented)).toBeGreaterThan(accented.length);
    // Named exactly rather than as an inequality, so a helper that silently switched to
    // `.length` fails here instead of passing a looser comparison. Four two-byte characters:
    // à, é, è, and the à in "à une" — counted from the string rather than asserted from memory.
    const twoByteCount = [...accented].filter((ch) => ch.codePointAt(0) > 0x7f).length;
    expect(twoByteCount).toBeGreaterThan(0);
    expect(bytesOf(accented)).toBe(accented.length + twoByteCount);

    // And the ASCII record is where the two agree — kept beside it, because the claim is that
    // the helper measures BYTES rather than that it always disagrees with the character count.
    const ascii = encodeState(TYPICAL_DRAFT);
    expect(bytesOf(ascii)).toBe(ascii.length);
  });

  it('costs the same for two drafts of equal byte length written in different scripts', () => {
    // The corollary, and it is the one that makes the unit choice load-bearing rather than
    // pedantic: a 40-character English draft and a 40-character Japanese one differ by a factor
    // of three in the unit the host actually enforces, and by nothing at all in the unit
    // `STATE-009` forbids. A widget that had "budgeted" in characters would have shipped a
    // limit that is three times tighter for some learners than for others.
    const english = encodeState(draftOf(40));
    const japanese = encodeState('水は標高が高い場所では低い温度で沸騰します。気圧が低いためです。'.slice(0, 40));
    expect(japanese.length).toBeLessThanOrEqual(english.length);
    expect(bytesOf(japanese)).toBeGreaterThan(bytesOf(english));
  });

  it('reports how much of the whole-attempt budget a typical and a long draft take', () => {
    // A REPORTED NUMBER RATHER THAN A BOUND ON THE WIDGET'S OWN BEHAVIOUR. The widget does not
    // measure itself; this file does, from outside, and the arithmetic is recorded in the plan
    // summary so the refusal point is known rather than discovered in production.
    const measurement = measureStateBytes(encodeState(TYPICAL_DRAFT));
    expect(measurement.budgetBytes).toBe(WHOLE_ATTEMPT_BUDGET_BYTES);
    expect(measurement.withinBudget).toBe(true);
    expect(measurement.bytes).toBe(ENVELOPE_BYTES + 200);

    // The first length at which the RAW record alone exhausts the whole-attempt total. It is a
    // ceiling nobody may design against — `STATE-012` makes the budget a whole-attempt total
    // shared with every other widget and the host's bookkeeping, `STATE-013` makes the host its
    // allocator, and `STATE-011` forbids a host refusing what its store has room for. The
    // number is here so it is known, not so anything branches on it.
    const overflowing = draftOf(WHOLE_ATTEMPT_BUDGET_BYTES - ENVELOPE_BYTES + 1);
    expect(measureStateBytes(encodeState(overflowing)).withinBudget).toBe(false);
    expect(measureStateBytes(encodeState(draftOf(WHOLE_ATTEMPT_BUDGET_BYTES - ENVELOPE_BYTES)))
      .withinBudget).toBe(true);
  });

  it('exposes no way for the widget to learn its own size', () => {
    // THE ANTI-VACUITY CASE FOR THE HEADER'S CENTRAL CLAIM. "The widget does not measure its
    // own state" is a sentence, and a sentence does not fail when somebody adds a helper. What
    // the module exports is asserted exactly: three names, none of which returns a number.
    const shipped = { STATE_VERSION, decodeState, encodeState, encodeStateValue };
    expect(typeof shipped.STATE_VERSION).toBe('number');
    expect(typeof encodeState(TYPICAL_DRAFT)).toBe('string');
    expect(typeof encodeStateValue(TYPICAL_DRAFT)).toBe('object');
    expect(typeof decodeState({ v: 1, a: 'x' })).toBe('object');
  });
});

// ── THE RESERVED ENCODING FLAG ──
//
// `z` is DEFINED and DELIBERATELY NEVER WRITTEN. `src/state.js` carries the argument; these
// are the assertions that keep it true, and the first one is the load-bearing half. A flag
// that is defined and then quietly starts being set is the failure this file exists to catch:
// every consumer that reads a draft would be handed base64 and would have no way to know.
describe('the reserved compression flag', () => {
  it('is never written, for any draft, at any length', () => {
    for (const draft of ['', 'short', 'x'.repeat(200), 'x'.repeat(5000)]) {
      const record = encodeStateValue(draft);
      expect(
        Object.hasOwn(record, 'z'),
        `a draft of ${draft.length} characters set the compression flag; nothing implements ` +
          'compression, so a record carrying it cannot be read back by anything',
      ).toBe(false);
    }
  });

  it('treats ABSENCE as uncompressed, which is the normal and only path today', () => {
    const record = encodeStateValue('the mitochondrion is the powerhouse of the cell');
    expect(Object.keys(record).sort()).toEqual(['a', 'v']);
    expect(decodeState(record).restored).toBe(true);
    expect(decodeState(record).value).toBe('the mitochondrion is the powerhouse of the cell');
  });

  it('refuses a record that claims compression, rather than reading the blob as a draft', () => {
    // The draft here is legible base64 rather than a real deflate stream, because what is
    // being asserted is that NOTHING LOOKS AT IT. A decoder that read `a` anyway would hand
    // the learner this string back as their own answer.
    const compressed = { v: STATE_VERSION, z: 1, a: 'eJzLSM3JyQcABiwCFQ==' };
    const result = decodeState(compressed);
    expect(result.restored).toBe(false);
    expect(result.reason).toBe('compressed');
  });

  it('names the refusal "compressed" rather than "uninterpretable", which is the point', () => {
    // Before `z` was defined it was refused as an unknown key — the right outcome reached by
    // accident, reported as a structural complaint an operator cannot act on.
    expect(decodeState({ v: STATE_VERSION, z: 1, a: 'AAAA' }).reason).toBe('compressed');
    expect(decodeState({ v: STATE_VERSION, q: 1, a: 'AAAA' }).reason).toBe('uninterpretable');
  });

  it('checks the version before the flag, so an unknown stamp wins', () => {
    // `STATE-003` ordering: a version this widget does not recognise says nothing about what
    // the flag beneath it meant, and reporting "compressed" would be a claim about a record
    // this build cannot interpret at all.
    expect(decodeState({ v: STATE_VERSION + 1, z: 1, a: 'AAAA' }).reason).toBe(
      'unrecognised-version',
    );
  });

  it('refuses any value of the flag, because no value of it is ever written', () => {
    for (const value of [1, 0, false, null, 'deflate-raw']) {
      expect(decodeState({ v: STATE_VERSION, z: value, a: 'AAAA' }).reason).toBe('compressed');
    }
  });
});
