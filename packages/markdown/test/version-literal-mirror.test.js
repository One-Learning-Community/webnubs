// `src/version.js` states this package's version a second time, and this file is
// what stops the second statement drifting from the first.
//
// The duplication is not avoidable. A browser cannot read a `package.json`, and
// the version has to reach the built bytes because `dist/parse.js` announces it
// into `globalThis.groutMarkdownVersions` for the conformance copy count. The
// two shapes that would avoid a literal both fail on the source path: a Vite
// `define` constant throws `ReferenceError` in Node, where
// `packages/content-validate` and `packages/studio-editor` resolve `src/` through
// the `default` export condition, and a generator's output is a file that can be
// stale at the moment a build reads it without the build knowing.
//
// So the literal stays and the drift is made loud. The failure this prevents is
// specifically quiet: a version bump in `package.json` alone leaves the parser
// announcing the OLD version from the NEW bytes, and every downstream reading —
// the copy count, a host debugging which pinned URL a page actually fetched —
// is then confidently wrong rather than absent. Nothing else in the repository
// would notice, because both files are individually well-formed.
//
// This is the same instrument the four `browser-include-mirror.test.js` files
// use for the same reason. When one string has to appear in two places, a test
// asserting they are equal is the mechanism; a comment asking for care is not.

import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

import { MARKDOWN_VERSION } from '../src/version.js';

const manifest = JSON.parse(
  readFileSync(fileURLToPath(new URL('../package.json', import.meta.url)), 'utf8'),
);

describe('the version literal mirrors the manifest', () => {
  it('exports exactly the version the manifest declares', () => {
    expect(MARKDOWN_VERSION).toBe(manifest.version);
  });

  it('is a non-empty string, because it is pushed onto a registry of them', () => {
    expect(typeof MARKDOWN_VERSION).toBe('string');
    expect(MARKDOWN_VERSION.length).toBeGreaterThan(0);
  });

  // The targeted `sideEffects` array is the only thing standing between the
  // registration in `src/parse.js` and a bundler entitled to delete it. Asserted
  // here rather than left to review: collapsing it back to `false` is a one-word
  // edit that looks like tidying and reads as correct, and its consequence — a
  // copy count of zero on a page that loaded the parser — surfaces nowhere near
  // the file that caused it.
  it('names both paths of the registering module as side-effectful', () => {
    expect(Array.isArray(manifest.sideEffects)).toBe(true);
    expect(manifest.sideEffects).toContain('./src/parse.js');
    expect(manifest.sideEffects).toContain('./dist/parse.js');
  });
});
