// The inequality the whole byte-versus-character decision rests on, executed rather than
// asserted in a document.
//
// The theorem, for every string: encoded UTF-8 byte length >= UTF-16 code-unit length >=
// code-point count. The middle term is `String.prototype.length`, which is what a widget
// author reaches for when they "check the size"; the right-hand term is what `[...s].length`
// and `Intl.Segmenter` approximate; the left-hand term is what the platform store actually
// charges. STATE-008 requires the measurement in encoded bytes and STATE-009 forbids it in
// characters, in unencoded string length, or in the size of the value before serialisation.
// This file is why those two requirements are safe to write that way rather than a matter of
// taste.
//
// THE CONSEQUENCE IS THE POINT AND IT IS ASSERTED DIRECTLY, because it is the sentence the
// adapter README and the deployment note will quote: a payload measured within the budget in
// encoded bytes is within that same number of characters under every available reading of
// "character". So the conservative byte floor can OVER-REFUSE — it will decline some payloads
// a character count would have allowed — and it can NEVER UNDER-DETECT. Under-detection is
// the failure that matters: STATE-011's rationale records silent truncation as the
// field-observed behaviour when a platform's real limit is exceeded, where the store accepts
// the write, keeps a prefix, and returns success. A measurement that can under-detect is a
// measurement that walks a learner into that.
//
// The over-refusal is bounded rather than unbounded, and the bound is asserted rather than
// described: the worst case in the BMP is 3 bytes per code unit, so a payload of CJK
// characters equal in count to the budget measures three times the budget. That is the price
// of the floor, written down as a number so nobody has to guess whether it is 3x or 300x.
//
// The measurement under test is the package's own `measureStateBytes`, not a local
// reimplementation of UTF-8. A theorem proved about a private helper in a test file would be
// a theorem about the test file. `Buffer.byteLength` is used as an independent oracle in one
// block so that "the shipped encoder computes real UTF-8 lengths" is checked rather than
// assumed — if the hand-rolled encoder in `src/state.ts` were wrong, every other assertion
// here would still pass while measuring the wrong thing.

import { describe, expect, it } from 'vitest';

import { STATE_BUDGET_BYTES, measureStateBytes } from '../src/state.js';

/**
 * A budget large enough that nothing in this file is accidentally clipped by it.
 *
 * `measureStateBytes` reports `bytes` regardless of the verdict, but passing a budget the
 * samples cannot reach keeps `withinBudget` out of the blocks that are only about length.
 */
const UNREACHABLE_BUDGET = Number.MAX_SAFE_INTEGER;

/** The encoded byte length the package itself computes. */
const bytesOf = (value) => measureStateBytes(value, UNREACHABLE_BUDGET).bytes;

/** UTF-16 code units — what `String.prototype.length` counts. */
const codeUnitsOf = (value) => value.length;

/** Code points — what iterating a string visits. */
const codePointsOf = (value) => [...value].length;

/**
 * The five classes the research measured, each with the reason it is in the table.
 *
 * ASCII is the only case where the inequality is an equality, and it is first because it is
 * the case every intuition is built on: a developer who has only ever measured ASCII has
 * never seen the three counts disagree and has no reason to suspect they can.
 */
const SAMPLES = [
  ['pure ASCII — the only class where all three counts are equal', '{"answer":"a","score":1}'],
  ['accented Latin-1 — two bytes per character, one code unit', 'crème brûlée, naïveté, Ångström'],
  ['CJK — three bytes per character, one code unit', '日本語のテキストと中文文本'],
  ['astral pairs — four bytes per character, TWO code units', '𝄞𝄢🎼🎵🎶😀🚀'],
  ['mixed — the shape a real payload has', '{"note":"café ☕ 日本 🚀","ok":true}'],
];

/**
 * A deterministic 32-bit PRNG (mulberry32).
 *
 * Seeded rather than `Math.random`, because a property test that fails once every few hundred
 * CI runs and cannot be reproduced locally is worse than no property test — it teaches people
 * to re-run the job. The seed is fixed, so a failure here is a failure everywhere.
 */
function mulberry32(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * A random well-formed string spanning the whole assigned range, astral planes included.
 *
 * Surrogates (U+D800–U+DFFF) are skipped when drawing a scalar value, so every string here is
 * well-formed; the lone-surrogate case is asserted separately and on purpose, because it is
 * the one input where "byte length" needs a stated convention rather than a derivation.
 */
function randomString(random, length) {
  let out = '';
  for (let index = 0; index < length; index += 1) {
    let codePoint = Math.floor(random() * 0x110000);
    if (codePoint >= 0xd800 && codePoint <= 0xdfff) codePoint = 0x41;
    out += String.fromCodePoint(codePoint);
  }
  return out;
}

describe('the byte floor holds for the five measured classes', () => {
  for (const [why, sample] of SAMPLES) {
    it(`bytes >= code units >= code points: ${why}`, () => {
      const bytes = bytesOf(sample);
      const codeUnits = codeUnitsOf(sample);
      const codePoints = codePointsOf(sample);

      expect(bytes).toBeGreaterThanOrEqual(codeUnits);
      expect(codeUnits).toBeGreaterThanOrEqual(codePoints);
    });
  }

  it('is an equality for ASCII and a strict inequality for everything else', () => {
    // Anti-vacuity for the block above. `>=` is satisfied by three equal numbers, so a
    // measurement that returned the code-unit count for everything would pass every
    // assertion above while measuring precisely the thing STATE-009 forbids.
    const [, ascii] = SAMPLES[0];
    expect(bytesOf(ascii)).toBe(codeUnitsOf(ascii));

    for (const [why, sample] of SAMPLES.slice(1)) {
      expect(bytesOf(sample), why).toBeGreaterThan(codeUnitsOf(sample));
    }
  });

  it('counts an astral character as four bytes and two code units', () => {
    // The class most likely to be got wrong, pinned to exact numbers. A `for…of` loop
    // visits an astral character once; a `for (let i = 0; i < s.length; i++)` loop visits
    // it twice and reads half a character each time.
    expect(bytesOf('𝄞')).toBe(4);
    expect(codeUnitsOf('𝄞')).toBe(2);
    expect(codePointsOf('𝄞')).toBe(1);
  });
});

describe('the shipped encoder computes real UTF-8 lengths', () => {
  // The independent oracle. `src/state.ts` hand-rolls its byte count rather than reaching for
  // `TextEncoder`, because the package targets `lib: ["es2022"]` with no platform library and
  // a global there would make the answer depend on where the code runs. That is the right
  // trade, and it is also a hand-rolled encoder — so it is checked against one that is not.
  it('agrees with Buffer.byteLength on every sample', () => {
    for (const [why, sample] of SAMPLES) {
      expect(bytesOf(sample), why).toBe(Buffer.byteLength(sample, 'utf8'));
    }
  });

  it('agrees with Buffer.byteLength across a generated sweep', () => {
    const random = mulberry32(0x5ce7f100);
    for (let run = 0; run < 400; run += 1) {
      const sample = randomString(random, 1 + Math.floor(random() * 48));
      expect(bytesOf(sample)).toBe(Buffer.byteLength(sample, 'utf8'));
    }
  });

  it('counts a lone surrogate as three bytes, matching the replacement character', () => {
    // Not a derivation but a stated convention, and it is stated in both places. An encoder
    // substitutes U+FFFD for an unpaired surrogate and U+FFFD is three bytes, so a lone
    // surrogate costs three. Asserted here so the convention is a decision on the record
    // rather than a property of whichever branch the loop happened to take.
    expect(bytesOf('\uD800')).toBe(3);
    expect(bytesOf('\uD800')).toBe(Buffer.byteLength('\uD800', 'utf8'));
  });
});

describe('the theorem holds over a generated sweep, not merely a sample', () => {
  it('bytes >= code units >= code points for 2000 generated strings', () => {
    const random = mulberry32(0x1f2e3d4c);
    for (let run = 0; run < 2000; run += 1) {
      const sample = randomString(random, Math.floor(random() * 64));
      const bytes = bytesOf(sample);
      const codeUnits = codeUnitsOf(sample);
      const codePoints = codePointsOf(sample);

      // The sample is named in the failure message. A property test that reports only
      // "expected 7 to be >= 8" makes the reader regenerate the input to see it.
      expect(bytes, JSON.stringify(sample)).toBeGreaterThanOrEqual(codeUnits);
      expect(codeUnits, JSON.stringify(sample)).toBeGreaterThanOrEqual(codePoints);
    }
  });

  it('draws astral characters in the sweep, so the hard case is actually covered', () => {
    // Anti-vacuity for the sweep. A generator that only ever produced ASCII would satisfy
    // every assertion above while never testing the case the theorem exists for. Roughly
    // 15/17 of the assigned range is astral, so this is not a marginal expectation.
    const random = mulberry32(0x1f2e3d4c);
    let astral = 0;
    for (let run = 0; run < 2000; run += 1) {
      const sample = randomString(random, Math.floor(random() * 64));
      if ([...sample].some((character) => character.codePointAt(0) > 0xffff)) astral += 1;
    }
    expect(astral).toBeGreaterThan(1000);
  });
});

describe('the byte floor over-refuses and never under-detects', () => {
  // This block is the operational consequence, which is the reason the theorem is worth
  // executing at all. STATE-008 and STATE-009 fix the unit; these assertions are what make
  // that choice safe rather than merely stricter.

  it('a payload within the byte budget is within that many characters, every reading', () => {
    const random = mulberry32(0x0badc0de);
    for (let run = 0; run < 500; run += 1) {
      const sample = randomString(random, Math.floor(random() * 6000));
      const measurement = measureStateBytes(sample);
      if (!measurement.withinBudget) continue;

      // The whole promise, in two lines: pass the byte check and you have passed the
      // code-unit check and the code-point check too. A widget author who measured
      // `s.length` and got a number under the budget has learned nothing; an author who
      // passed this check needs no second measurement.
      expect(codeUnitsOf(sample)).toBeLessThanOrEqual(STATE_BUDGET_BYTES);
      expect(codePointsOf(sample)).toBeLessThanOrEqual(STATE_BUDGET_BYTES);
    }
  });

  it('never accepts a payload that any character reading would have refused', () => {
    // The contrapositive, stated as its own case because it is the direction that matters.
    // Under-detection is the failure mode STATE-011's rationale names as field-observed
    // silent truncation: the store takes the write, keeps a prefix, and reports success.
    const random = mulberry32(0x0badc0de);
    for (let run = 0; run < 500; run += 1) {
      const sample = randomString(random, Math.floor(random() * 6000));
      if (codeUnitsOf(sample) <= STATE_BUDGET_BYTES) continue;
      expect(measureStateBytes(sample).withinBudget).toBe(false);
    }
  });

  it('over-refuses by at most 3x in the BMP, and exactly 3x for CJK', () => {
    // The bounded false positive, as an asserted fact rather than a comment. A CJK payload
    // of budget-many characters is three times the budget in bytes — so an author counting
    // characters would believe they fit exactly, and they are over by 8192 bytes.
    const cjk = '日'.repeat(STATE_BUDGET_BYTES);
    const measurement = measureStateBytes(cjk);

    expect(codeUnitsOf(cjk)).toBe(STATE_BUDGET_BYTES);
    expect(measurement.bytes).toBe(STATE_BUDGET_BYTES * 3);
    expect(measurement.withinBudget).toBe(false);
    expect(measurement.overageBytes).toBe(STATE_BUDGET_BYTES * 2);
  });

  it('over-refuses by at most 2x for astral text, because pairs cost two code units', () => {
    // The intuition-breaker. Astral characters are the most expensive in bytes (four) and
    // are therefore assumed to be the worst case for the floor — but they also cost two
    // UTF-16 code units, so measured against `String.prototype.length` the ratio is 2x and
    // CJK is worse. The bound above is a bound over the whole range, not just the top of it.
    const astral = '𝄞'.repeat(STATE_BUDGET_BYTES / 2);
    const measurement = measureStateBytes(astral);

    expect(codeUnitsOf(astral)).toBe(STATE_BUDGET_BYTES);
    expect(measurement.bytes).toBe(STATE_BUDGET_BYTES * 2);
    expect(measurement.withinBudget).toBe(false);
  });
});

describe('the measurement surface offers no way to make a payload fit', () => {
  it('exposes no string-valued field', () => {
    // STATE-016 and STATE-017 forbid trimming and partial writes outright, and the absence
    // of a string field is what enforces that rather than a paragraph asking implementers
    // not to. An adapter author looking for the "make it fit" helper must find that this
    // package does not have one — and the way they look for it is by reading the result
    // object, so the result object is where the answer has to be.
    const measurement = measureStateBytes('日'.repeat(4000));

    for (const [field, value] of Object.entries(measurement)) {
      expect(typeof value, `${field} must not be a string`).not.toBe('string');
    }
  });

  it('reports what the write was short by, not an instruction for how much to cut', () => {
    // `overageBytes` is the one field that could be mistaken for a trimming instruction, so
    // its meaning is pinned: it is the distance over the line, reported for STATE-014, and
    // it is 0 when the payload fits rather than a negative headroom figure a caller could
    // use to size a top-up.
    const over = measureStateBytes('a'.repeat(STATE_BUDGET_BYTES + 10));
    expect(over.overageBytes).toBe(10);

    const under = measureStateBytes('a'.repeat(10));
    expect(under.overageBytes).toBe(0);
  });

  it('carries exactly the four documented fields and no fifth', () => {
    // A guard on the surface as a whole rather than on the fields individually. The
    // constraint above is about types; this one is about additions. A `truncated` or
    // `suggestedLength` field would be a string-free way to reintroduce exactly the
    // affordance STATE-016 forbids.
    expect(Object.keys(measureStateBytes('x')).sort()).toEqual([
      'budgetBytes',
      'bytes',
      'overageBytes',
      'withinBudget',
    ]);
  });
});

describe("STATE-011's escape valve is honoured", () => {
  // STATE-011: a host must not reject a payload solely because it exceeds 4096 encoded bytes
  // where the store it writes to accepts more. 4096 is a smallest permitted maximum, not a
  // cap, and a host clamping to it would throw away capacity for nothing. The second
  // parameter is the mechanism, and an earlier change declares `suspendDataCapacityBytes` through it.

  it('changes the verdict for an identical payload when the budget is larger', () => {
    const payload = 'a'.repeat(STATE_BUDGET_BYTES + 1);

    const atDefault = measureStateBytes(payload);
    expect(atDefault.withinBudget).toBe(false);
    expect(atDefault.budgetBytes).toBe(STATE_BUDGET_BYTES);
    expect(atDefault.overageBytes).toBe(1);

    // The same string. Only the declared capacity of the store differs.
    const atLarger = measureStateBytes(payload, 65536);
    expect(atLarger.withinBudget).toBe(true);
    expect(atLarger.budgetBytes).toBe(65536);
    expect(atLarger.overageBytes).toBe(0);

    // And the measured size is unchanged, which is what makes this an allocation decision
    // rather than a different measurement. A helper that reported fewer bytes against a
    // bigger budget would be measuring the budget, not the payload.
    expect(atLarger.bytes).toBe(atDefault.bytes);
  });

  it('reports a smaller budget honestly rather than clamping up to the floor', () => {
    // The other direction, which STATE-011 does not license but the helper must not lie
    // about. A store with less room than the floor is a non-conformant deployment
    // (STATE-010), and the measurement's job is to say so, not to round the number up to
    // the one the specification wishes were true.
    const measurement = measureStateBytes('a'.repeat(100), 64);
    expect(measurement.budgetBytes).toBe(64);
    expect(measurement.withinBudget).toBe(false);
    expect(measurement.overageBytes).toBe(36);
  });

  it('defaults to the published floor when no budget is passed', () => {
    // Anti-vacuity for the two cases above: they compare against the default, so the
    // default has to be the number the specification publishes and not whatever the last
    // call happened to set.
    expect(measureStateBytes('x').budgetBytes).toBe(STATE_BUDGET_BYTES);
    expect(STATE_BUDGET_BYTES).toBe(4096);
  });
});
