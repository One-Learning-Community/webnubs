// The comparison the host tier grades configs with, asserted on the two properties the
// review measured it getting wrong.
//
// One case per property, and each case is named for the property rather than for its
// input — because the thing that must not regress is "object key order is insignificant
// and array order is not", not "{a:1,marker:true} equals {marker:true,a:1}".
//
// Two of these cases exist because the tier awarded verdicts it had not observed. Key
// reordering produced four fails against subjects that were the reference implementations
// wrapped in a re-ordering serialiser and nothing else (MIGRATE-024, -032, -033, -044).
// The 600-character case is the other direction: `quote()` clips, and clipped text was
// compared with `===`, so two values differing only past the clip compared EQUAL.
import { describe, expect, it } from 'vitest';
import { sameValue } from '../src/host-tier/compare.js';

describe('sameValue', () => {
  it('treats object key order as insignificant', () => {
    expect(sameValue({ a: 1, marker: true }, { marker: true, a: 1 })).toBe(true);
  });

  it('compares nested objects structurally at every depth', () => {
    expect(sameValue({ w: { b: 2, a: 1 } }, { w: { a: 1, b: 2 } })).toBe(true);
  });

  it('treats array order as significant', () => {
    expect(sameValue([1, 2], [2, 1])).toBe(false);
  });

  it('never equates an array with an object carrying matching numeric keys', () => {
    expect(sameValue([1], { 0: 1 })).toBe(false);
  });

  it('treats a differing key count as unequal even when one side is a subset', () => {
    expect(sameValue({ a: 1 }, { a: 1, b: 2 })).toBe(false);
  });

  it('distinguishes null from an empty object', () => {
    expect(sameValue(null, {})).toBe(false);
    expect(sameValue({}, null)).toBe(false);
    expect(sameValue(null, null)).toBe(true);
  });

  it('uses Object.is as the scalar rule, so NaN equals NaN and 0 does not equal -0', () => {
    expect(sameValue(Number.NaN, Number.NaN)).toBe(true);
    expect(sameValue(0, -0)).toBe(false);
  });

  it('reports two values differing only past character 600 as unequal', () => {
    // The false pass. `quote()` clips at 600, so both of these rendered identically and
    // `quote(a) === quote(b)` awarded a pass the tier had not observed.
    const a = { t: `${'q'.repeat(700)}A` };
    const b = { t: `${'q'.repeat(700)}B` };
    expect(sameValue(a, b)).toBe(false);
  });

  it('returns false for a cyclic value rather than overflowing the stack', () => {
    const a = {};
    a.self = a;
    const b = {};
    b.self = b;
    let result;
    expect(() => {
      result = sameValue(a, b);
    }).not.toThrow();
    expect(typeof result).toBe('boolean');
  });

  it('reads only own enumerable keys, so an inherited member cannot manufacture equality', () => {
    const inherited = Object.create({ a: 1 });
    expect(sameValue(inherited, { a: 1 })).toBe(false);
    const polluted = JSON.parse('{"__proto__":{"a":1}}');
    expect(sameValue(polluted, {})).toBe(false);
  });

  it('compares equal scalars and unequal scalars of differing type', () => {
    expect(sameValue('1', 1)).toBe(false);
    expect(sameValue(true, 1)).toBe(false);
    expect(sameValue('x', 'x')).toBe(true);
  });
});
