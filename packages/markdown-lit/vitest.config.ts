import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';
import { playwright } from '@vitest/browser-playwright';

// The browser-mode project for `@webnubs/markdown-lit`, referenced by name from the
// root `vitest.config.ts` as `--project=markdown-lit`.
//
// It lives here rather than inline in the root config for the reason
// `packages/markdown/vitest.config.ts` gives about itself: Vitest 4.1 takes
// `browser.provider` as a provider factory imported from `@vitest/browser-playwright`,
// and under pnpm's strict layout only a package that declares that dependency can
// resolve it. `@vitest/browser-playwright` is the ONE devDependency this project added
// — `playwright` and `vitest` resolve from the root, which is what
// `packages/widget-base` already relies on.
//
// ── THE ONE FILE, AND WHY IT NEEDED A BROWSER AT ALL ──
//
// `test/rendering-stability.test.js` parses one corpus twice — through
// `packages/markdown/src/parse.js` and through `packages/markdown/dist/parse.js` — and
// requires the rendered templates to be identical. The second of those two CANNOT BE
// IMPORTED WHERE THERE IS NO `document`: it resolves
// `decode-named-character-reference`'s `browser` condition to a module that runs
// `document.createElement('i')` at module scope, so it throws
// `ReferenceError: document is not defined` in bare Node before any export is reached.
// Measured on Node 24.19.0 before this project was written, not assumed — the plan that
// commissioned the fixture predicted it would need no browser, and it was wrong for a
// reason `packages/markdown/vitest.config.ts` had already written down.
//
// A STUBBED `document` WAS REJECTED, AND THE ARGUMENT IS `no-html.test.js`'S ONE,
// TRANSFERRED. The corpus carries a character-reference-encoded raw element on purpose,
// so the decoder is on the path being compared. Under a stub, the built parser's
// decoding would come from a fake in a test file while the source parser's came from
// the real lookup table — and "the two resolutions agree" would then be, in part, a
// statement about the stub. `packages/markdown/test/registry-in-built-bytes.test.js`
// stubs `document` and stays in `node` precisely because nothing in it parses.
//
// THE DOM IS NOT WHAT THIS FILE ASSERTS. It asserts on template statics and bound
// values, which is the same argument `test/render.test.js` makes for staying in the
// fast project, and `render.test.js` stays there. The DOM is what the artefact under
// comparison requires in order to LOAD. That distinction is why this project names one
// file rather than globbing the package's test directory: a second file belongs here
// only with a second argument, written down beside this one.
//
// Chromium only, for the reason `packages/markdown/vitest.config.ts` states: neither
// property asserted here is engine-specific, and the repository's three-engine support
// claim is the conformance suite's to make.
//
// ── `root` AND `dir`, AND WHY BOTH ARE STATED ──
//
// Copied from `packages/markdown/vitest.config.ts`. `root` at the repository root is
// what lets the include string below be BYTE-IDENTICAL to the root config's
// `BROWSER_INCLUDE` entry, with no prefix arithmetic for the mirror test to get right.
// `dir` is not left to default: a project config loaded BY PATH from the root config
// takes its own directory as the project root first, the include glob then resolves
// against `packages/markdown-lit/`, matches nothing, and the project reports a green
// run of zero tests — which is character-for-character the report of a passing suite.
const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');

export default defineConfig({
  root: REPO_ROOT,
  test: {
    name: 'markdown-lit',
    dir: REPO_ROOT,
    include: ['packages/markdown-lit/test/rendering-stability.test.js'],
    browser: {
      enabled: true,
      headless: true,
      provider: playwright(),
      instances: [{ browser: 'chromium' }],
    },
  },
});
