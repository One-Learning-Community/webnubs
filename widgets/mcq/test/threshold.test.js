// D-04: who owns the pass mark, and the empty-string trap that decides whether everybody
// passes or nobody does.
//
// The two failing directions are both here and they are not the same test. Coercing an empty
// platform value yields ZERO — a threshold every learner clears, so every attempt passes and
// nothing looks broken until somebody audits a cohort. Coercing it and comparing the `NaN`
// with `>=` yields FALSE for every score — so nobody passes, which at least gets reported.
// The first is the dangerous one and it is the one an implementation reaches by writing the
// obvious `Number(platformValue)` first and the emptiness test second.
//
// A genuine zero is asserted separately from an empty value, because the whole difficulty is
// that a correct implementation must tell them apart while `Number('')` insists they are the
// same number.

import { describe, expect, it } from 'vitest';
import { resolveThreshold } from '../src/score.js';

describe('resolveThreshold — content is authoritative where it speaks', () => {
  it('uses the configured value when both sources supply one', () => {
    expect(resolveThreshold(0.7, 0.5)).toBe(0.7);
    expect(resolveThreshold(0.7, '0.5')).toBe(0.7);
  });

  it('uses a configured zero rather than falling through to the platform', () => {
    // Zero is a real threshold — every attempt passes — and an author who set it meant it.
    // A truthiness test here would let the platform overrule content on exactly the
    // configuration where content was most explicit.
    expect(resolveThreshold(0, 0.5)).toBe(0);
  });

  it('uses a configured one', () => {
    expect(resolveThreshold(1, 0.5)).toBe(1);
  });

  it('makes identical content mean the same thing under two different platforms', () => {
    expect(resolveThreshold(0.7, 0.5)).toBe(resolveThreshold(0.7, 0.9));
  });
});

describe('resolveThreshold — the platform value is the fallback and only the fallback', () => {
  it('uses the platform value when content omits one', () => {
    expect(resolveThreshold(undefined, 0.5)).toBe(0.5);
    expect(resolveThreshold(null, 0.5)).toBe(0.5);
  });

  it('reads a platform value delivered as a string, which is how it arrives', () => {
    expect(resolveThreshold(undefined, '0.5')).toBe(0.5);
    expect(resolveThreshold(undefined, ' 0.5 ')).toBe(0.5);
  });

  it('honours a platform value of a genuine zero as zero', () => {
    expect(resolveThreshold(undefined, 0)).toBe(0);
    expect(resolveThreshold(undefined, '0')).toBe(0);
    expect(resolveThreshold(undefined, '0.0')).toBe(0);
  });

  it('passes a value outside the unit interval through rather than clamping it', () => {
    // Normalisation belongs to the adapter, which is the only participant that knows its
    // target's conventions. Clamping an un-normalised 80 to 1 here would fail every learner
    // while looking exactly like a threshold somebody chose.
    expect(resolveThreshold(undefined, 80)).toBe(80);
  });
});

describe('resolveThreshold — an empty platform value means absent, not zero', () => {
  it('treats the empty string as absent', () => {
    expect(resolveThreshold(undefined, '')).toBeUndefined();
  });

  it('does not return the zero that coercing the empty string would produce', () => {
    // The assertion that names the bug rather than merely avoiding it: `Number('')` is 0.
    expect(Number('')).toBe(0);
    expect(resolveThreshold(undefined, '')).not.toBe(0);
  });

  it('treats a whitespace-only string as absent', () => {
    expect(resolveThreshold(undefined, '   ')).toBeUndefined();
    expect(Number('   ')).toBe(0);
  });

  it('treats an unparseable string as absent rather than as NaN', () => {
    const resolved = resolveThreshold(undefined, 'not a number');
    expect(resolved).toBeUndefined();
    expect(Number.isNaN(resolved)).toBe(false);
  });

  it('treats a non-finite platform number as absent', () => {
    expect(resolveThreshold(undefined, Number.NaN)).toBeUndefined();
    expect(resolveThreshold(undefined, Number.POSITIVE_INFINITY)).toBeUndefined();
  });

  it('treats a value that is not a number or a string as absent', () => {
    // `Number(true)` is 1, `Number([])` is 0 and `Number(['0.5'])` is 0.5. Every one of
    // those is a threshold invented from a value that carries none.
    expect(resolveThreshold(undefined, true)).toBeUndefined();
    expect(resolveThreshold(undefined, [])).toBeUndefined();
    expect(resolveThreshold(undefined, ['0.5'])).toBeUndefined();
    expect(resolveThreshold(undefined, {})).toBeUndefined();
  });
});

describe('resolveThreshold — absent when neither source supplies one', () => {
  it('returns the absent result rather than a fabricated default', () => {
    expect(resolveThreshold(undefined, undefined)).toBeUndefined();
    expect(resolveThreshold(null, null)).toBeUndefined();
    expect(resolveThreshold(undefined, '')).toBeUndefined();
  });

  it('returns absent rather than zero, so the caller can tell them apart', () => {
    const absent = resolveThreshold(undefined, undefined);
    const zero = resolveThreshold(0, undefined);
    expect(absent).toBeUndefined();
    expect(zero).toBe(0);
    expect(absent).not.toBe(zero);
  });

  it('treats a non-finite configured value as no configured value at all', () => {
    expect(resolveThreshold(Number.NaN, 0.5)).toBe(0.5);
    expect(resolveThreshold(Number.NaN, undefined)).toBeUndefined();
  });
});
