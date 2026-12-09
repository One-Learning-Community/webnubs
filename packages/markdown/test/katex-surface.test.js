// A regression gate on the property the entire math design rests on.
//
// The claim "the math renderer forms no markup string" was established once, by
// reading the shipped bundle. A one-time source inspection is worth exactly
// nothing after the next version bump. This test re-runs the inspection against
// the RESOLVED package on every run, so the day the property stops holding is
// the day a test goes red — not the day someone re-reads the source.
//
// The bundle path is resolved rather than hardcoded. A hardcoded path silently
// stops pointing at anything under a different package manager or a different
// hoisting layout, and a file that cannot be read must fail loudly rather than
// count zero occurrences of everything.

import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { __renderToDomTree } from 'katex';

const require = createRequire(import.meta.url);
const katexRoot = dirname(require.resolve('katex/package.json'));
const bundlePath = join(katexRoot, 'dist', 'katex.mjs');
const bundle = readFileSync(bundlePath, 'utf8');

/**
 * Markup-string DOM sinks. If any of these appears in the renderer's bundle,
 * the renderer builds markup somewhere, and "no markup string is formed at any
 * point" is no longer true of the pipeline as a whole.
 */
const MARKUP_STRING_SINKS = [
  'innerHTML',
  'outerHTML',
  'insertAdjacentHTML',
  'setHTMLUnsafe',
  'document.write',
];

/** @returns {number} occurrences of `needle` in `haystack`. */
function countOccurrences(haystack, needle) {
  return haystack.split(needle).length - 1;
}

describe('the resolved renderer bundle', () => {
  it('is the pinned version', () => {
    // The pin is a security control, not a convenience: a bump is a deliberate
    // revocation event, reviewed, not absorbed by a lockfile refresh.
    expect(require('katex/package.json').version).toBe('0.18.4');
  });

  it('was actually read — a zero count on an empty file proves nothing', () => {
    expect(bundle.length).toBeGreaterThan(100_000);
  });

  it('exports the DOM-tree entry point this package uses', () => {
    expect(typeof __renderToDomTree).toBe('function');
  });

  for (const sink of MARKUP_STRING_SINKS) {
    it(`contains zero occurrences of ${sink}`, () => {
      expect(countOccurrences(bundle, sink)).toBe(0);
    });
  }

  it('builds its DOM with element-construction calls instead', () => {
    // The positive half of the same claim. Without it, a bundle that rendered
    // nothing at all would satisfy every assertion above.
    expect(countOccurrences(bundle, 'createElement')).toBeGreaterThan(0);
  });

  it('the counting method can find a string that is present', () => {
    // Guards the guard. A `countOccurrences` that always returned 0 — a typo, a
    // bad split — would make every assertion above pass vacuously.
    expect(countOccurrences(bundle, 'createElement')).toBe(10);
  });
});

/**
 * The renderer's own string-producing entry points — the two non-obvious
 * additions to the published ESLint ban list. This module is exactly where a
 * contributor would reach for one, so the ban is asserted here as well as
 * linted.
 */
// Checked against this package's source only, never against the bundle: the
// bundle exports both of them, which is precisely why the module must not.
const RENDERER_STRING_ENTRY_POINTS = ['renderToString', 'toMarkup'];

describe('this package does not reach for a markup-string path', () => {
  const source = readFileSync(new URL('../src/math.js', import.meta.url), 'utf8');

  for (const sink of [...MARKUP_STRING_SINKS, ...RENDERER_STRING_ENTRY_POINTS]) {
    it(`does not name ${sink}`, () => {
      expect(countOccurrences(source, sink)).toBe(0);
    });
  }

  it('calls the DOM-tree entry point', () => {
    expect(source).toContain('__renderToDomTree');
  });
});
