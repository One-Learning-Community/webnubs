// The matcher the case runners share. If it is wrong, every case "agrees" or none does,
// so it gets its own tests before any case file is written.

import { describe, expect, it } from 'vitest';
import { agree, deepest, toExpectedMap } from './harness.js';

/** @param {Record<string, string[]>} entries */
const map = (entries) => new Map(Object.entries(entries).map(([k, v]) => [k, new Set(v)]));

describe('deepest', () => {
  it('drops every pointer that is an ancestor of another, and only those', () => {
    expect(deepest(['', '/a', '/a/b', '/ab'])).toEqual(new Set(['/a/b', '/ab']));
  });

  it('treats an escaped slash as part of one token, not a separator', () => {
    expect(deepest(['/a~1b', '/a'])).toEqual(new Set(['/a~1b', '/a']));
  });

  it('keeps the root when it is the only pointer', () => {
    expect(deepest([''])).toEqual(new Set(['']));
  });
});

describe('toExpectedMap', () => {
  it('groups checks by pointer, and a bare pointer maps to an empty set', () => {
    const expected = toExpectedMap([
      { pointer: '/a', check: 'url' },
      { pointer: '/a', check: 'asset-ref' },
      { pointer: '/b' },
      { pointer: '/c', code: 'dangling-slot' },
    ]);
    expect(expected).toEqual(
      map({ '/a': ['url', 'asset-ref'], '/b': [], '/c': ['dangling-slot'] }),
    );
  });
});

describe('agree', () => {
  it('passes when the actual errors also carry ancestors the case leaves out', () => {
    const actual = map({ '': [], '/a': [], '/a/b': ['url'] });
    expect(agree(actual, map({ '/a/b': ['url'] })).ok).toBe(true);
  });

  it('fails on an extra deepest pointer, and says which', () => {
    const result = agree(map({ '/a': [], '/b': [] }), map({ '/a': [] }));
    expect(result.ok).toBe(false);
    expect(result.detail).toContain('/b');
  });

  it('fails on a missing pointer, and says which', () => {
    const result = agree(map({ '/a': [] }), map({ '/a': [], '/c': [] }));
    expect(result.ok).toBe(false);
    expect(result.detail).toContain('/c');
  });

  it('fails when a check is missing at a pointer', () => {
    expect(agree(map({ '/a': [] }), map({ '/a': ['url'] })).ok).toBe(false);
  });

  it('fails when a pointer carries two checks and the case expects one', () => {
    expect(agree(map({ '/a': ['url', 'format'] }), map({ '/a': ['url'] })).ok).toBe(false);
  });

  it('merges the checks of a pointer that is dropped as an ancestor into nothing', () => {
    // An ancestor's own checks vanish with it: the rule is about locations, and a
    // check reported only on a wrapper is the wrapper error libraries disagree on.
    const actual = map({ '/a': ['url'], '/a/b': [] });
    expect(agree(actual, map({ '/a/b': [] })).ok).toBe(true);
  });
});
