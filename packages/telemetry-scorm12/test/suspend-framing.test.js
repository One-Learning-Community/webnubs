// What the adapter's own framing costs, and the property that keeps the figure honest.
//
// -- WHY THIS NUMBER HAS TO EXIST AT ALL --
//
// STATE-012 makes the learner-state budget a whole-attempt total shared by every widget
// TOGETHER WITH THE HOST'S OWN BOOKKEEPING. The viewer is the allocator: it decides whether
// the next write fits. But it measures widget payloads, and this adapter stores those
// payloads inside a JSON object whose braces, quoted keys, colons and commas are also in the
// budget. For every non-empty map the adapter's figure is the larger one, so at the capacity
// boundary the viewer admits and the store refuses — the admit-then-refuse window that
// `packages/viewer/test/host-state-bytes.test.js` asserts is open.
//
// The viewer cannot compute the difference. Doing so would mean modelling this adapter's
// encoding, which `packages/viewer/src/allocator.js`'s header refuses and which an existing
// source scan enforces. So the adapter declares it. This file is where the declaration is
// held to the encoding it claims to describe.
//
// -- THE PROPERTY, AND WHY IT IS AN EQUATION RATHER THAN A BOUND --
//
//     measureStateFraming(keys) + sum(bytes of each entry's own value) === bytes of
//                                                          serialiseState(the same map)
//
// EXACTLY, NOT APPROXIMATELY. An allowance that is merely close is worse than none: it
// converts an honest disagreement between two participants into a confident error in one of
// them, and the error is silent in the direction that loses a learner's work. The corpus
// below is chosen so that a plausible wrong implementation fails it — counting characters
// instead of bytes, forgetting the separating commas, or assuming a key needs no escaping.
//
// -- IT LIVES BESIDE `serialiseState`, IN THE SAME FILE, AND THAT IS THE POINT --
//
// Two implementations of one encoding, free to disagree, is the exact defect this measurement
// exists to remove. Putting the measurement in `index.js` would have created a second copy on
// a different edit schedule. `suspend.js`'s own header already argues that this module is the
// narrowest point in the state path and the natural place for a property to be established
// rather than hoped for; this is a third such property.

import { describe, expect, it } from 'vitest';

import { measureStateFraming, serialiseState } from '../src/suspend.js';

const encoder = new TextEncoder();

/** @param {string} value */
const bytes = (value) => encoder.encode(value).length;

/**
 * The corpus: key sets that differ in the ways the arithmetic could go wrong.
 *
 * NON-ASCII AND ESCAPE-BEARING KEYS ARE HERE ON PURPOSE. `ENVELOPE-007` puts no character
 * restriction and no length bound on a `widgetId`, so a key carrying a quote, a backslash or
 * a three-byte character is authorable content rather than a hypothetical. An implementation
 * that measured `key.length`, or that added a fixed two bytes for the quotes without asking
 * `JSON.stringify` what the quoting actually costs, passes on the ASCII rows alone.
 */
const CORPUS = Object.freeze([
  { name: 'no entries', keys: [] },
  { name: 'one plain entry', keys: ['16:course-7-page-3:q1'] },
  { name: 'two plain entries', keys: ['16:course-7-page-3:q1', '16:course-7-page-3:q2'] },
  {
    name: 'many entries',
    keys: Array.from({ length: 12 }, (_, index) => `16:course-7-page-3:q${index}`),
  },
  { name: 'a three-byte identifier', keys: ['16:course-7-page-3:€€€'] },
  { name: 'a two-byte identifier', keys: ['16:course-7-page-3:québec'] },
  {
    name: 'a key that JSON must escape',
    keys: ['16:course-7-page-3:a"b', '16:course-7-page-3:a\\b'],
  },
  {
    name: 'mixed encodings together',
    keys: ['16:course-7-page-3:q1', '16:course-7-page-3:€', '16:course-7-page-3:a"b'],
  },
  {
    name: 'a long identifier, which ENVELOPE-007 does not forbid',
    keys: [`16:course-7-page-3:${'w'.repeat(4096)}`],
  },
]);

/** Values of several shapes, so the property is not proved on one payload. */
const VALUES = Object.freeze([
  { v: 1, a: ['b'] },
  { v: 1, a: ['a', 'b', 'c', 'd', 'e'], s: true, r: 0.75 },
  { v: 2, note: 'a café in Zürich — naïve, résumé' },
  { v: 1, nested: { deep: { deeper: [1, 2, 3] } } },
]);

describe('the adapter declares what its own framing costs', () => {
  for (const { name, keys } of CORPUS) {
    it(`accounts for every byte serialiseState adds, for ${name}`, () => {
      const map = new Map(keys.map((key, index) => [key, VALUES[index % VALUES.length]]));

      // THE TWO SIDES ARE COMPUTED INDEPENDENTLY. The right side is the real serialiser over
      // the real map. The left is the declaration plus each value measured on its own. If the
      // left were derived by subtracting the parts from the whole, the equation would be a
      // tautology and would pass through every wrong implementation.
      const perValue = [...map.values()].reduce(
        (total, value) => total + bytes(JSON.stringify(value)),
        0,
      );

      expect(
        measureStateFraming(keys) + perValue,
        `the declared framing does not account for what serialiseState writes. The allocator ` +
          `admits against this number, so a figure that is merely close makes the viewer ` +
          `refuse writes that fit or admit writes the store will refuse.`,
      ).toBe(bytes(serialiseState(map)));
    });
  }

  it('measures the empty map at 2 bytes, which is what serialiseState produces for it', () => {
    // `{}`. Stated as its own case rather than left inside the corpus loop, because an
    // implementation that returned 0 for the empty set would look reasonable and would be
    // wrong by exactly the two braces that are always written.
    expect(measureStateFraming([])).toBe(2);
    expect(serialiseState(new Map())).toBe('{}');
    expect(bytes(serialiseState(new Map()))).toBe(2);
  });

  it('counts encoded bytes and not characters', () => {
    // STATE-008/009 at the declaration. A three-byte identifier costs three bytes per
    // character, and an implementation reading `.length` reports a third of the truth — which
    // would be invisible on every ASCII fixture.
    const ascii = measureStateFraming(['aaa']);
    const wide = measureStateFraming(['€€€']);
    expect(wide - ascii).toBe(6);
  });

  it('accepts a Map’s keys and a plain array alike, since the caller has either', () => {
    const keys = ['16:course-7-page-3:q1', '16:course-7-page-3:q2'];
    const map = new Map(keys.map((key) => [key, VALUES[0]]));
    expect(measureStateFraming(map.keys())).toBe(measureStateFraming(keys));
  });

  it('grows with each entry rather than being a constant', () => {
    // THE WHOLE REASON THE SEAM IS A CALLABLE AND NOT A NUMBER. The framing is a function of
    // which widgets are present and how long their identifiers are, and `ENVELOPE-007` bounds
    // neither. Any constant is wrong for some conformant attempt.
    const one = measureStateFraming(['16:course-7-page-3:q1']);
    const two = measureStateFraming(['16:course-7-page-3:q1', '16:course-7-page-3:q2']);
    const longer = measureStateFraming([`16:course-7-page-3:${'w'.repeat(100)}`]);

    expect(two).toBeGreaterThan(one);
    expect(longer).toBeGreaterThan(one);
    expect(longer - one).toBe(98);
  });

  it('returns a whole number of bytes, never a fraction or a negative', () => {
    for (const { keys } of CORPUS) {
      const measured = measureStateFraming(keys);
      expect(Number.isInteger(measured)).toBe(true);
      expect(measured).toBeGreaterThanOrEqual(2);
    }
  });
});
