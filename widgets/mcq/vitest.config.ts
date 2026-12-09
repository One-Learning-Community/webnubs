import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { playwright } from '@vitest/browser-playwright';
import { defineConfig } from 'vitest/config';

// The MCQ's browser-mode project, referenced by name from the root `vitest.config.ts` as
// `--project=mcq`.
//
// It lives here rather than inline in the root config for the same reason
// `packages/viewer/vitest.config.ts` does: Vitest 4.1 takes `browser.provider` as a
// provider factory imported from `@vitest/browser-playwright`, so the config file has to be
// able to resolve that package, and under pnpm's strict layout only a package that declares
// the dependency can. `widgets/mcq/package.json` declares it for that reason and no other.
//
// ── COPIED FROM THE VIEWER PROJECT, INCLUDING THE `root` + `dir` PAIR ──
//
// Both divergences the viewer project made from the studio's carry over unchanged, and the
// second one is the one that is easy to drop:
//
// FIRST, `include` IS A GLOB AND NOT AN EXPLICIT FILE LIST. Membership in the browser
// project is decided by DIRECTORY — a file under `test/browser/` is a browser test, a file
// directly under `test/` is a node test. Adding a file requires no edit here and no edit at
// the root, so there is no edit to forget. The studio project's explicit list is what
// drifted, and the drift is silent in both directions: a file in the
// package list and missing at the root RUNS TWICE, once in `node` where `document` is
// undefined; a file at the root and missing here is excluded from `node` and included in
// nothing, so it never runs while still looking like a test somebody wrote.
//
// SECOND, `root` IS THE REPOSITORY ROOT RATHER THAN THIS PACKAGE, and `dir` IS STATED
// ALONGSIDE IT. That pair is what lets the string below be BYTE-IDENTICAL to the root
// config's `BROWSER_INCLUDE` entry, so `test/browser-include-mirror.test.js` compares one
// literal against another with no prefix arithmetic the test itself has to get right.
//
// `dir` is not left to default to `root`. Vitest documents `test.dir` as defaulting to
// `config.root`, but a project config loaded BY PATH from the root config takes its own
// directory as the project root first — the include glob then resolves against
// `widgets/mcq/`, where it matches nothing, silently. That was measured and the
// consequence is written into `packages/viewer/vitest.config.ts`; it is repeated here
// because this is the file somebody will copy next.
//
// A package-rooted project would also fail `pnpm gate:test-selectors`. That gate attributes
// a selector to the file it lives in by comparing the path `vitest list` prints against
// `test-selectors.json`, and `vitest list` prints paths relative to the PROJECT. The five
// `mcq` entries in that roster are written repo-relative.
//
// Chromium only, on the same terms as the other three browser projects. The repository's
// browser-support claim is Chromium, Firefox and WebKit, and `packages/conformance` is what
// asserts it across all three — a claim about what three engines do cannot be made by one.
const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');

export default defineConfig({
  root: REPO_ROOT,
  test: {
    name: 'mcq',
    dir: REPO_ROOT,
    include: ['widgets/mcq/test/browser/**/*.test.js'],
    browser: {
      enabled: true,
      headless: true,
      provider: playwright(),
      instances: [{ browser: 'chromium' }],
    },
  },
});
