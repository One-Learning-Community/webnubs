import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';
import { playwright } from '@vitest/browser-playwright';

// The browser-mode project, referenced by name from the root `vitest.config.ts`
// as `--project=browser`.
//
// It lives here rather than inline in the root config for one reason: Vitest 4.1
// takes `browser.provider` as a provider factory imported from
// `@vitest/browser-playwright`, so the config file has to be able to resolve
// that package. Under pnpm's strict layout only a package that declares the
// dependency can. Declaring it in this package rather than at the root keeps
// the root's dependency list — owned by another plan and shared with every
// concurrent worktree — untouched.
//
// Chromium only, deliberately. The repo's browser-support claim is Chromium,
// Firefox, and WebKit, and the conformance suite is what will assert it across
// all three. Neither property this project asserts is engine-specific. Paying a
// three-browser download for them would slow every developer's first test run to
// establish nothing.
//
// ── THE THREE FILES, AND WHY EACH ONE IS HERE ──
//
// `test/src-dist-stability.test.js` is here for `no-html.test.js`'s reason: it imports
// `dist/parse.js`, which cannot load without a `document`, and compares it with `src/parse.js`.
//
// `test/math.test.js` is here because the maths renderer returns a real DOM node,
// so approximating the DOM would remove the only thing under test. That is the
// general rule the root config states: a file earns the browser project when DOM
// FIDELITY is the property being asserted.
//
// `test/no-html.test.js` is here for an ADJACENT REASON THAT IS NOT THAT ONE, and
// the difference is written down so this is not read as the rule loosening. The
// DOM is not what that file asserts; the DOM is what the artefact it asserts
// about REQUIRES IN ORDER TO LOAD. `dist/parse.js` resolves
// `decode-named-character-reference`'s `browser` condition to a module that runs
// `document.createElement('i')` at module scope, so it throws
// `ReferenceError: document is not defined` in bare Node before any export is
// reached — see `vite.config.js` for why that variant was chosen and measured.
// And a stubbed `document` would not do: that file's character-reference case
// puts the decoder on the path being asserted, so a stub would prove that a
// lookup table in a test file decodes `lt` to `<`, which is not the claim.
// `test/registry-in-built-bytes.test.js` stubs `document` and stays in `node`
// precisely because nothing in it parses, so nothing in it decodes.
//
// ── `root` AND `dir`, AND WHY BOTH ARE STATED ──
//
// COPIED FROM `packages/widget-base/vitest.config.ts`, WHICH THIS PROJECT DID NOT
// FOLLOW UNTIL A SECOND FILE ARRIVED. The four other browser projects set `root`
// to the repository root and state `dir` alongside it, which is what lets the
// strings below be BYTE-IDENTICAL to the root config's `BROWSER_INCLUDE` entries
// with no prefix arithmetic for a mirror test to get right. This project used
// package-relative paths and had no mirror test, so nothing asserted that its one
// entry and the root's one entry agreed. One file made that survivable; two files
// double the drift surface, and `BROWSER_INCLUDE` is the NODE project's exclude
// list — a file here and missing there runs TWICE, once in `node` where
// `document` is undefined, and the failure looks like a bug in the code under
// test. `test/browser-include-mirror.test.js` now asserts the agreement.
//
// `dir` is NOT left to default to `root`. Vitest documents `test.dir` as
// defaulting to `config.root`, but a project config loaded BY PATH from the root
// config takes its own directory as the project root first, and the include globs
// then resolve against `packages/markdown/`, where they match nothing — SILENTLY.
// A project that matches nothing does not report an error; it reports a green run
// of zero tests, which is character-for-character the report of a passing suite.
// An earlier change measured that, and the consequence is written into
// `packages/viewer/vitest.config.ts` and repeated in every project copied from it.
const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');

export default defineConfig({
  root: REPO_ROOT,
  test: {
    name: 'browser',
    dir: REPO_ROOT,
    include: [
      'packages/markdown/test/math.test.js',
      'packages/markdown/test/no-html.test.js',
      'packages/markdown/test/src-dist-stability.test.js',
    ],
    browser: {
      enabled: true,
      headless: true,
      provider: playwright(),
      instances: [{ browser: 'chromium' }],
    },
  },
});
