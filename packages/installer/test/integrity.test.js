// The hash half of tier 1. `verifyBytes` returns a REASON rather than a boolean because
// INTEGRITY-002 (a digest that does not match) and INTEGRITY-003 (an algorithm this host
// does not implement) are different refusals with different administrator reports, and a
// boolean cannot carry the difference — which is precisely the collapse INTEGRITY-003
// exists to prevent, where an unrecognised algorithm is quietly treated as "not verified
// but fine".
import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { SUPPORTED_ALGORITHMS, parseIntegrity, verifyBytes } from '../src/integrity.js';

const bytes = new TextEncoder().encode('export const widget = 1;\n');
const digestOf = (algorithm) => createHash(algorithm).update(bytes).digest('base64');

describe('parseIntegrity', () => {
  it('splits an algorithm-prefixed digest', () => {
    expect(parseIntegrity('sha384-abc123')).toEqual({ algorithm: 'sha384', digest: 'abc123' });
  });

  it('returns null for a bare digest with no algorithm prefix', () => {
    expect(parseIntegrity('abc123')).toBeNull();
  });

  it('returns null for an empty digest', () => {
    expect(parseIntegrity('sha384-')).toBeNull();
  });

  it('returns null for a non-string', () => {
    expect(parseIntegrity(undefined)).toBeNull();
  });
});

describe('verifyBytes', () => {
  it.each(SUPPORTED_ALGORITHMS)('verifies matching bytes under %s', (algorithm) => {
    const result = verifyBytes(bytes, `${algorithm}-${digestOf(algorithm)}`);
    expect(result.verified).toBe(true);
    expect(result.reason).toBe('match');
  });

  it('reports a mismatch as a mismatch, and carries the computed digest for the report', () => {
    const result = verifyBytes(bytes, 'sha384-bm90LXRoZS1yaWdodC1kaWdlc3Q=');
    expect(result.verified).toBe(false);
    expect(result.reason).toBe('mismatch');
    expect(result.computed).toBe(digestOf('sha384'));
  });

  it('reports an algorithm it does not implement DISTINCTLY from a mismatch', () => {
    const result = verifyBytes(bytes, 'sha1-YWJj');
    expect(result.verified).toBe(false);
    expect(result.reason).toBe('unsupported-algorithm');
    expect(result.algorithm).toBe('sha1');
  });

  it('reports a malformed integrity string distinctly from both', () => {
    expect(verifyBytes(bytes, 'nonsense').reason).toBe('malformed');
  });

  it('never reports verified for anything but an exact match', () => {
    const almost = `${digestOf('sha384').slice(0, -1)}A`;
    expect(verifyBytes(bytes, `sha384-${almost}`).verified).toBe(false);
  });
});
