import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { playwright } from '@vitest/browser-playwright';
import { defineConfig } from 'vitest/config';

// The Ordering's browser-mode project, referenced by name from the root `vitest.config.ts`
// as `--project=ordering`.
//
// It lives here rather than inline in the root config for the same reason
// `widgets/short-answer/vitest.config.ts` and `packages/viewer/vitest.config.ts` do:
// Vitest 4.1 takes `browser.provider` as a provider factory imported from
// `@vitest/browser-playwright`, so the config file has to be able to resolve that package,
// and under pnpm's strict layout only a package that declares the dependency can.
// `widgets/ordering/package.json` declares it for that reason and no other.
//
// ── COPIED FROM THE SHORT ANSWER PROJECT, INCLUDING THE `root` + `dir` PAIR ──
//
// All three properties below are load-bearing, and each of them is a MEASURED defect if
// dropped rather than a convention somebody preferred.
//
// FIRST, `include` IS A GLOB AND NOT AN EXPLICIT FILE LIST. Membership in the browser
// project is decided by DIRECTORY — a file under `test/browser/` is a browser test, a file
// directly under `test/` is a node test. Adding a file requires no edit here and no edit at
// the root, so there is no edit to forget. That property is doing more work on this package
// than on any of the four before it: THIS PROJECT MATCHES NO FILE AT ALL WHEN IT WAS WRITTEN. The
// package began as the two pure modules — the score model and the state codec —
// and neither of them has a DOM, so both of their tests are node tests. The five browser
// files this glob is for arrived afterwards, and not one of them touches
// this config or the root's.
//
// AN EMPTY PROJECT IS THEREFORE THE EXPECTED STATE HERE AT FIRST, AND IT IS WRITTEN
// DOWN BECAUSE IT IS OTHERWISE INDISTINGUISHABLE FROM THE FAILURE THE `dir` NOTE BELOW
// DESCRIBES. A project that matches nothing reports a green run of zero tests whether that is
// because no file has been written yet or because the glob resolves against the wrong root.
// What separates the two is `pnpm gate:test-selectors`, which holds ten repo-relative
// `ordering` selectors seeded before the files existed and reports them PENDING until the files that
// carry them exist. Read the roster, not this project's test count.
//
// The studio project's explicit list is what drifted (research Conflict C-7), and the drift
// is silent in both directions: a file in the package list and missing at the root RUNS
// TWICE, once in `node` where `document` is undefined; a file at the root and missing here is
// excluded from `node` and included in nothing, so it never runs while still looking like a
// test somebody wrote.
//
// SECOND, `root` IS THE REPOSITORY ROOT RATHER THAN THIS PACKAGE, AND `dir` IS STATED
// ALONGSIDE IT. That pair is what lets the string below be BYTE-IDENTICAL to the root
// config's `BROWSER_INCLUDE` entry, so `test/browser-include-mirror.test.js` compares one
// literal against another with no prefix arithmetic the test itself has to get right.
//
// `dir` is NOT left to default to `root`. Vitest documents `test.dir` as defaulting to
// `config.root`, but a project config loaded BY PATH from the root config takes its own
// directory as the project root first — the include glob then resolves against
// `widgets/ordering/`, where it matches nothing, SILENTLY. That was measured; the
// consequence is written into `packages/viewer/vitest.config.ts` and repeated in all four
// earlier widgets'. A project that matches nothing does not report an error — it reports a
// green run of zero tests, which is character-for-character the report of a passing suite.
//
// A package-rooted project would also fail `pnpm gate:test-selectors`. That gate attributes a
// selector to the file it lives in by comparing the path `vitest list` prints against
// `test-selectors.json`, and `vitest list` prints paths relative to the PROJECT. The ten
// `ordering` entries in that roster are written repo-relative, and they were seeded
// before this file existed — so a package-rooted project here would make those entries
// unresolvable rather than merely unconventional.
//
// THIRD, CHROMIUM ONLY, on the same terms as the other five browser projects. The
// repository's browser-support claim is Chromium, Firefox and WebKit, and
// `packages/conformance` is what asserts it across all three — a claim about what three
// engines do cannot be made by one.
const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');

export default defineConfig({
  root: REPO_ROOT,
  test: {
    name: 'ordering',
    dir: REPO_ROOT,
    include: ['widgets/ordering/test/browser/**/*.test.js'],
    browser: {
      enabled: true,
      headless: true,
      provider: playwright(),
      instances: [{ browser: 'chromium' }],
    },
  },
});
