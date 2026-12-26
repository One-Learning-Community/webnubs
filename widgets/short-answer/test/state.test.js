// The Short Answer's learner state: what it carries, what it costs, and what it refuses.
//
// THREE CLAIMS ARE UNDER TEST AND EACH ONE IS A DIFFERENT KIND OF CLAIM.
//
//   1. THE SHAPE. The record is the shared envelope `{stateVersion, payload}` and the payload
//      is the learner's draft under `a` and nothing else. Asserted over the SET of keys at
//      both levels, so an extra key appearing is a failure rather than an unnoticed addition.
//   2. THE COST. This is the first record in the project whose size is a function of what a
//      LEARNER did rather than of what an author wrote, so the equality every sibling asserts —
//      "a big scale costs what a small one costs" — is not available and would be false if it
//      were written. What is asserted instead is the shape of the growth: the record is the
//      answer plus a fixed 37-byte envelope, exactly, at every length. Measured in ENCODED
//      BYTES through the shared helper, never `.length`, because `STATE-008` fixes the unit and
//      `STATE-009` forbids the character count WITH NO EXCEPTION CLAUSE — and the case below
//      whose two counts differ is what makes that assertion about the distinction rather than
//      about a string that happens to be ASCII.
//   3. THE REFUSAL. Every malformed shape is discarded whole (`STATE-003`, `STATE-004`,
//      `STATE-005`), and nothing is ever partially restored. That includes the flat
//      `{v: 1, a}` record earlier versions wrote, which is no longer read.
//
// THE PARTIAL-READ CASE IS THE ONE THIS FILE EXISTS FOR, AND IT IS A DIFFERENT CASE FROM THE
// RATING'S. There, the dangerous wrong answer is a SNAP — a stored point the author deleted,
// helpfully replaced by its neighbour. There is no neighbour for a sentence. The dangerous
// wrong answer here is a PREFIX: a truncated draft is still prose, reads like something a
// learner might have stopped writing, and will be submitted. So the assertions below check that
// a discard carries NO MODEL AT ALL and, separately, that nothing in the result is a prefix of
// the stored draft — because "did not restore the whole thing" is also satisfied by restoring
// most of it.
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
import * as codec from '../src/state.js';
import { STATE_VERSION, decodeState, encodeState } from '../src/state.js';

const bytesOf = (serialised) => measureStateBytes(serialised).bytes;

/**
 * The record as the host will encode it: the bytes that get stored. The module no longer
 * exports a stringifying twin, so the one encoding is written here, on the record the one
 * encoder returns.
 *
 * @param {string} draft
 * @returns {string}
 */
const serialise = (draft) => JSON.stringify(encodeState(draft));

/** A record of the current version around a payload, written out rather than encoded. */
const recordOf = (payload) => ({ stateVersion: STATE_VERSION, payload });

/**
 * The whole-attempt budget, transcribed from `spec/protocol/06-state.md` §5.
 *
 * WRITTEN OUT RATHER THAN IMPORTED FROM THE HELPER, so a case that compares against it is
 * comparing against the specification's number and not against whatever the helper's default
 * happens to be. The two agreeing is asserted once, below, which is the only place the
 * duplication is allowed to matter.
 */
const WHOLE_ATTEMPT_BUDGET_BYTES = 4096;

/**
 * `{"stateVersion":1,"payload":{"a":""}}` — the record with nothing in it. Re-measured when the
 * record moved onto the shared envelope: it was 14 bytes as `{"v":1,"a":""}`, so the shared
 * shape costs every draft 23 bytes more.
 */
const ENVELOPE_BYTES = 37;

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
  it('is the shared envelope around the learner draft and nothing else', () => {
    const value = encodeState('because the air pressure is lower');
    expect(typeof value).toBe('object');
    expect(Array.isArray(value)).toBe(false);
    // The SET, not lookups, at both levels: an extra key appearing is what this fails on.
    expect(Object.keys(value).sort()).toEqual(['payload', 'stateVersion']);
    expect(value.stateVersion).toBe(STATE_VERSION);
    expect(Object.keys(value.payload)).toEqual(['a']);
    expect(value.payload.a).toBe('because the air pressure is lower');
    // And written out whole, so the old flat `{v, a}` shape fails here.
    expect(value).toEqual({ stateVersion: 1, payload: { a: 'because the air pressure is lower' } });
  });

  it('restores the draft it encoded, character for character', () => {
    expect(decodeState(encodeState(TYPICAL_DRAFT))).toEqual({
      discarded: false,
      model: TYPICAL_DRAFT,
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
      const round = decodeState(encodeState(draft));
      expect(round.discarded, JSON.stringify(draft)).toBe(false);
      expect(round.model).toBe(draft);
    }
  });

  it('hands a record across the boundary, never a string, and it survives the host encoding', () => {
    // The host does the one encoding on the write path. A widget that stringified first would
    // be stored double-encoded, and three participants would measure three different strings.
    const record = encodeState(TYPICAL_DRAFT);
    expect(typeof record).toBe('object');
    expect(decodeState(JSON.parse(JSON.stringify(record)))).toEqual({
      discarded: false,
      model: TYPICAL_DRAFT,
    });
  });

  it('accepts the empty draft as a value rather than refusing it as an absence', () => {
    // A learner who selects their draft and deletes it has done something. Refusing the empty
    // record would leave the previous one standing, and the next mount would resurrect text the
    // learner deliberately removed — the widget contradicting the learner about what they
    // wrote, which is the same class of failure as trimming.
    expect(() => encodeState('')).not.toThrow();
    expect(encodeState('')).toEqual({ stateVersion: STATE_VERSION, payload: { a: '' } });

    const restored = decodeState(recordOf({ a: '' }));
    // AND IT IS NOT THE SAME OUTCOME AS A DISCARD, which is the whole reason the empty draft
    // needs its own case: a discard carries no model and this carries `''`, and a caller that
    // conflated them would treat a deliberate deletion as an unreadable record.
    expect(restored).toEqual({ discarded: false, model: '' });
  });

  it('throws on a draft this widget could not have read off its own field', () => {
    // The asymmetry is deliberate and is the Rating's: the value comes from the control this
    // module rendered, so a non-string is a programming error that should surface at the
    // developer who wrote it. A malformed RECORD is a learner's Tuesday and must not take the
    // page out.
    expect(() => encodeState(3)).toThrow(TypeError);
    expect(() => encodeState(null)).toThrow(TypeError);
    expect(() => encodeState(undefined)).toThrow(TypeError);
    expect(() => encodeState(['an answer'])).toThrow(TypeError);
    expect(() => encodeState({ a: 'an answer' })).toThrow(TypeError);
  });
});

/** A discard, and nothing a caller could mistake for a draft. */
const expectDiscard = (result, reason, label) => {
  expect(result, label).toEqual({ discarded: true, reason });
  expect(Object.hasOwn(result, 'model'), label).toBe(false);
};

describe('discard whole, never a partial read and never a prefix', () => {
  it('discards an unrecognised version stamp without throwing (STATE-003)', () => {
    expectDiscard(
      decodeState({ stateVersion: 999, payload: { a: TYPICAL_DRAFT } }),
      'unknown-version',
    );
  });

  it('discards anything that is not a record at all', () => {
    for (const record of [null, undefined, 'an answer', 3, true, [], ['an answer']]) {
      expectDiscard(decodeState(record), 'uninterpretable', String(record));
    }
  });

  it('discards a truncated string without throwing, because it is not a record either', () => {
    // A record arrives here PARSED, so a truncated JSON string never reaches this module as an
    // object — the host's parse fails first and hands over whatever it hands over. The case is
    // kept because the string is what somebody testing by hand will pass, and the answer must
    // be a verdict rather than an exception however it arrives.
    const truncated = '{"stateVersion":1,"payload":{"a":"water boils at a lower temp';
    expect(() => decodeState(truncated)).not.toThrow();
    expectDiscard(decodeState(truncated), 'uninterpretable');
  });

  it('discards the flat record earlier versions wrote, which is no longer read', () => {
    // No compatibility: `{v: 1, a}` is not this envelope, so it is not a record of anything
    // this build wrote. Whatever its old version stamp or flag said, the reason is the
    // envelope's, because nothing inside an unrecognised shape is looked at.
    for (const record of [
      { v: 1, a: TYPICAL_DRAFT },
      { v: 1, a: '' },
      { v: 999, a: TYPICAL_DRAFT },
      { v: 1, z: 1, a: 'eJzLSM3JyQcABiwCFQ==' },
      // Half of each shape: neither the old record with a new stamp nor the reverse.
      { stateVersion: 1, a: TYPICAL_DRAFT },
      { v: 1, payload: { a: TYPICAL_DRAFT } },
      { stateVersion: 1, payload: { a: TYPICAL_DRAFT }, v: 1 },
    ]) {
      expectDiscard(decodeState(record), 'uninterpretable', JSON.stringify(record));
    }
  });

  it('discards a damaged envelope (STATE-004)', () => {
    for (const record of [
      {},
      { stateVersion: STATE_VERSION },
      { payload: { a: 'an answer' } },
      { stateVersion: STATE_VERSION, payload: null },
      { stateVersion: STATE_VERSION, payload: 'an answer' },
      { stateVersion: STATE_VERSION, payload: ['an answer'] },
      { stateVersion: '1', payload: { a: 'an answer' } },
      { stateVersion: 1.5, payload: { a: 'an answer' } },
      { stateVersion: STATE_VERSION, payload: { a: 'an answer' }, at: 1_700_000_000 },
    ]) {
      expectDiscard(decodeState(record), 'uninterpretable', JSON.stringify(record));
    }
  });

  it('discards a recognised version whose payload does not fit (STATE-004)', () => {
    for (const payload of [
      {},
      { a: 3 },
      { a: null },
      { a: ['an answer'] },
      { a: { text: 'an answer' } },
      { a: 'an answer', at: 1_700_000_000 },
      { a: 'an answer', prompt: 'why does water boil?' },
      // The old stamp inside the new payload is an unknown key like any other.
      { a: 'an answer', v: 1 },
    ]) {
      expectDiscard(decodeState(recordOf(payload)), 'uninterpretable', JSON.stringify(payload));
    }
  });

  it('reads the draft as an own data property, never through a prototype or a getter', () => {
    const inherited = Object.create({ a: 'from a prototype' });
    expectDiscard(decodeState(recordOf(inherited)), 'uninterpretable');

    let ran = false;
    const getter = Object.defineProperty({}, 'a', {
      enumerable: true,
      get() {
        ran = true;
        return 'from a getter';
      },
    });
    expectDiscard(decodeState(recordOf(getter)), 'uninterpretable');
    expect(ran).toBe(false);
  });

  it('returns nothing that is a PREFIX of the stored draft, which is the dangerous wrong answer', () => {
    // THE CASE THIS FILE EXISTS FOR. A truncated draft is still prose. It reads like something
    // a learner might have stopped writing, it has no seam anywhere, and it will be submitted.
    // So "the whole thing was not restored" is checked separately from "nothing that looks like
    // part of it was restored" — the first is satisfied by the second's failure.
    const stored = TYPICAL_DRAFT;
    for (const result of [
      decodeState({ stateVersion: 999, payload: { a: stored } }),
      decodeState({ v: 1, a: stored }),
      decodeState(recordOf({ a: stored, z: 1 })),
      decodeState(recordOf({ a: stored, extra: true })),
    ]) {
      expect(result.discarded).toBe(true);
      expect(Object.hasOwn(result, 'model')).toBe(false);
      const carried = Object.values(result);
      for (let cut = 1; cut <= stored.length; cut += 1) {
        expect(carried, `prefix of length ${cut}`).not.toContain(stored.slice(0, cut));
      }
    }
  });

  it('reports every structural discard under one of the two shared reasons', () => {
    // The envelope's two reasons are `@webnubs/widget-base/state`'s. There is no membership
    // reason, as the Rating and the MCQ carry: a learner's sentence is not looked up in the
    // author's content and no author edit can invalidate it.
    const reasons = [
      decodeState('not a record'),
      decodeState({ stateVersion: 999, payload: { a: 'an answer' } }),
      decodeState(recordOf({ a: 'an answer', mystery: true })),
    ].map((result) => result.reason);
    expect(reasons).toEqual(['uninterpretable', 'unknown-version', 'uninterpretable']);
    // `compressed` is this widget's own third reason and is exercised in its own block below:
    // it is a refusal about how the draft was written rather than about the record's shape.
  });

  it('answers with exactly the two result shapes the widget core takes', () => {
    const restored = decodeState(recordOf({ a: 'an answer' }));
    const discarded = decodeState({ stateVersion: 999, payload: { a: 'an answer' } });
    expect(Object.keys(restored).sort()).toEqual(['discarded', 'model']);
    expect(restored.discarded).toBe(false);
    expect(Object.keys(discarded).sort()).toEqual(['discarded', 'reason']);
    expect(discarded.discarded).toBe(true);
    expect(typeof discarded.reason).toBe('string');
  });

  it('refuses a prototype-shaped key as an unknown key, before reading anything out', () => {
    // A payload carrying an own `__proto__` key is uninterpretable rather than partially
    // adopted, and so is an envelope carrying one.
    const hostile = JSON.parse(
      '{"stateVersion":1,"payload":{"a":"an answer","__proto__":{"polluted":true}}}',
    );
    expectDiscard(decodeState(hostile), 'uninterpretable');
    const hostileEnvelope = JSON.parse(
      '{"stateVersion":1,"payload":{"a":"an answer"},"__proto__":{"polluted":true}}',
    );
    expectDiscard(decodeState(hostileEnvelope), 'uninterpretable');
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
    expect(serialise('')).toBe('{"stateVersion":1,"payload":{"a":""}}');
    expect(bytesOf(serialise(''))).toBe(ENVELOPE_BYTES);
    for (const length of [1, 40, 200, 1000, 3000]) {
      const draft = draftOf(length);
      expect(bytesOf(serialise(draft)), `${length} characters`).toBe(
        ENVELOPE_BYTES + length,
      );
    }
  });

  it('is measured in ENCODED BYTES and not in characters, on a record where the two differ', () => {
    // `STATE-009` forbids the character count with no exception clause. This widget is the one
    // where the distinction stops being theoretical: the value is whatever a person typed, in
    // whatever language they were thinking in, and a form schema cannot constrain it. A test
    // written only against ASCII asserts the requirement and cannot fail it.
    const accented = serialise("l'eau bout à une température plus basse en altitude");
    expect(bytesOf(accented)).toBeGreaterThan(accented.length);
    // Named exactly rather than as an inequality, so a helper that silently switched to
    // `.length` fails here instead of passing a looser comparison. Four two-byte characters:
    // à, é, è, and the à in "à une" — counted from the string rather than asserted from memory.
    const twoByteCount = [...accented].filter((ch) => ch.codePointAt(0) > 0x7f).length;
    expect(twoByteCount).toBeGreaterThan(0);
    expect(bytesOf(accented)).toBe(accented.length + twoByteCount);

    // And the ASCII record is where the two agree — kept beside it, because the claim is that
    // the helper measures BYTES rather than that it always disagrees with the character count.
    const ascii = serialise(TYPICAL_DRAFT);
    expect(bytesOf(ascii)).toBe(ascii.length);
  });

  it('costs the same for two drafts of equal byte length written in different scripts', () => {
    // The corollary, and it is the one that makes the unit choice load-bearing rather than
    // pedantic: a 40-character English draft and a 40-character Japanese one differ by a factor
    // of three in the unit the host actually enforces, and by nothing at all in the unit
    // `STATE-009` forbids. A widget that had "budgeted" in characters would have shipped a
    // limit that is three times tighter for some learners than for others.
    const english = serialise(draftOf(40));
    const japanese = serialise('水は標高が高い場所では低い温度で沸騰します。気圧が低いためです。'.slice(0, 40));
    expect(japanese.length).toBeLessThanOrEqual(english.length);
    expect(bytesOf(japanese)).toBeGreaterThan(bytesOf(english));
  });

  it('reports how much of the whole-attempt budget a typical and a long draft take', () => {
    // A REPORTED NUMBER RATHER THAN A BOUND ON THE WIDGET'S OWN BEHAVIOUR. The widget does not
    // measure itself; this file does, from outside, and the arithmetic is recorded in the plan
    // summary so the refusal point is known rather than discovered in production.
    const measurement = measureStateBytes(serialise(TYPICAL_DRAFT));
    expect(measurement.budgetBytes).toBe(WHOLE_ATTEMPT_BUDGET_BYTES);
    expect(measurement.withinBudget).toBe(true);
    expect(measurement.bytes).toBe(ENVELOPE_BYTES + 200);

    // The first length at which the RAW record alone exhausts the whole-attempt total. It is a
    // ceiling nobody may design against — `STATE-012` makes the budget a whole-attempt total
    // shared with every other widget and the host's bookkeeping, `STATE-013` makes the host its
    // allocator, and `STATE-011` forbids a host refusing what its store has room for. The
    // number is here so it is known, not so anything branches on it.
    const overflowing = draftOf(WHOLE_ATTEMPT_BUDGET_BYTES - ENVELOPE_BYTES + 1);
    expect(measureStateBytes(serialise(overflowing)).withinBudget).toBe(false);
    expect(measureStateBytes(serialise(draftOf(WHOLE_ATTEMPT_BUDGET_BYTES - ENVELOPE_BYTES)))
      .withinBudget).toBe(true);
  });

  it('exposes no way for the widget to learn its own size', () => {
    // THE ANTI-VACUITY CASE FOR THE HEADER'S CENTRAL CLAIM. "The widget does not measure its
    // own state" is a sentence, and a sentence does not fail when somebody adds a helper. What
    // the module exports is asserted exactly: three names, none of which returns a number or a
    // string a caller could take the length of.
    expect(Object.keys(codec).sort()).toEqual(['STATE_VERSION', 'decodeState', 'encodeState']);
    expect(typeof codec.STATE_VERSION).toBe('number');
    expect(typeof codec.encodeState(TYPICAL_DRAFT)).toBe('object');
    expect(typeof codec.decodeState(recordOf({ a: 'x' }))).toBe('object');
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
      const record = encodeState(draft);
      expect(
        Object.hasOwn(record.payload, 'z') || Object.hasOwn(record, 'z'),
        `a draft of ${draft.length} characters set the compression flag; nothing implements ` +
          'compression, so a record carrying it cannot be read back by anything',
      ).toBe(false);
    }
  });

  it('treats ABSENCE as uncompressed, which is the normal and only path today', () => {
    const record = encodeState('the mitochondrion is the powerhouse of the cell');
    expect(Object.keys(record.payload)).toEqual(['a']);
    expect(decodeState(record)).toEqual({
      discarded: false,
      model: 'the mitochondrion is the powerhouse of the cell',
    });
  });

  it('refuses a record that claims compression, rather than reading the blob as a draft', () => {
    // The draft here is legible base64 rather than a real deflate stream, because what is
    // being asserted is that NOTHING LOOKS AT IT. A decoder that read `a` anyway would hand
    // the learner this string back as their own answer.
    const result = decodeState(recordOf({ z: 1, a: 'eJzLSM3JyQcABiwCFQ==' }));
    expectDiscard(result, 'compressed');
  });

  it('names the refusal "compressed" rather than "uninterpretable", which is the point', () => {
    // An unknown key is a structural complaint an operator cannot act on; this one says the
    // draft was written by something that compresses and this build cannot read it.
    expect(decodeState(recordOf({ z: 1, a: 'AAAA' })).reason).toBe('compressed');
    expect(decodeState(recordOf({ q: 1, a: 'AAAA' })).reason).toBe('uninterpretable');
    // An unknown key beside the flag is still an unknown key: the key set is checked first.
    expect(decodeState(recordOf({ z: 1, q: 1, a: 'AAAA' })).reason).toBe('uninterpretable');
  });

  it('refuses the flag with no draft beside it, without looking for one', () => {
    expect(decodeState(recordOf({ z: 1 })).reason).toBe('compressed');
  });

  it('checks the version before the flag, so an unknown stamp wins', () => {
    // `STATE-003` ordering: a version this widget does not recognise says nothing about what
    // the flag beneath it meant, and reporting "compressed" would be a claim about a record
    // this build cannot interpret at all.
    expect(
      decodeState({ stateVersion: STATE_VERSION + 1, payload: { z: 1, a: 'AAAA' } }).reason,
    ).toBe('unknown-version');
  });

  it('reads the flag in the payload only, so one beside the envelope is a damaged envelope', () => {
    expect(
      decodeState({ stateVersion: STATE_VERSION, payload: { a: 'AAAA' }, z: 1 }).reason,
    ).toBe('uninterpretable');
  });

  it('refuses any value of the flag, because no value of it is ever written', () => {
    for (const value of [1, 0, false, null, 'deflate-raw']) {
      expect(decodeState(recordOf({ z: value, a: 'AAAA' })).reason).toBe('compressed');
    }
  });
});
