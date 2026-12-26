import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { playwright } from '@vitest/browser-playwright';
import { defineConfig } from 'vitest/config';

// The widget base's browser-mode project, referenced by name from the root
// `vitest.config.ts` as `--project=widget-base`.
//
// ── WHY THIS PACKAGE ACQUIRED A BROWSER PROJECT AT ALL ──
//
// Everything else `packages/widget-base` tests is a tree of objects and an `EventTarget`,
// and `test/connect-host.test.js` says so at length: an `EventTarget` is genuinely all
// `connectHost` needs, and using one proves that rather than claiming it. Exactly one
// behaviour in this package is not like that. The default host now READS THE LEARNER'S
// REDUCED-MOTION AND CONTRAST PREFERENCES FROM ITS OWN ENVIRONMENT, and a media feature
// has no meaning outside an engine that has one. A node test could only assert the shape
// of a call to a function it stubbed, which would prove the test's own stub answers the
// way the test wrote it and say nothing about a learner's browser.
//
// The file this project runs varies the media features through Playwright's
// `emulateMedia` — see `commands` below — so what is exercised is `matchMedia` in
// Chromium, answering a preference the operating system would otherwise have to be
// configured to report.
//
// ── THE THREE LOAD-BEARING PROPERTIES, COPIED FROM THE WIDGET PROJECTS ──
//
// FIRST, `include` LISTS ONE FILE RATHER THAN GLOBBING A DIRECTORY. The widget and viewer
// projects decide membership by directory because they expect to grow; this package
// expects not to. A browser test here is an exception that has to argue for itself, and
// an explicit list is what makes adding one a visible edit in two files rather than a
// file dropped in a directory. The cost of the explicit list is drift — the root config's
// `BROWSER_INCLUDE` must carry this string byte for byte, or the file runs twice, once in
// `node`, where there is no `document` — and `test/browser-include-mirror.test.js`
// asserts the two literals are equal rather than leaving this comment to be believed.
//
// SECOND, `root` IS THE REPOSITORY ROOT AND `dir` IS STATED ALONGSIDE IT. That pair is
// what lets the string below be byte-identical to the root config's entry, with no prefix
// arithmetic for the mirror test to get right. `dir` is NOT left to default: a project
// config loaded BY PATH from the root config takes its own directory as the project root
// first, and the include glob then resolves against `packages/widget-base/`, where it
// matches nothing, SILENTLY. A project that matches nothing does not report an error — it
// reports a green run of zero tests, which is character-for-character the report of a
// passing suite. An earlier change measured that; the consequence is written into
// `packages/viewer/vitest.config.ts` and repeated in every project copied from it.
//
// THIRD, CHROMIUM ONLY, on the same terms as the other browser projects. The repository's
// browser-support claim is Chromium, Firefox and WebKit, and `packages/conformance` is
// what asserts it across all three — a claim about what three engines do cannot be made
// by one. What this file asserts is that the default host reads the environment at all,
// which is not an engine-specific question.
//
// `@vitest/browser-playwright` is declared in this package's `devDependencies` for one
// reason only: Vitest 4.1 takes `browser.provider` as a provider factory imported from
// that package, and under pnpm's strict layout only a package that declares it can
// resolve it. It is a dev dependency and does not reach the published `files` list, so
// the package's zero-runtime-dependency claim — the one `test/no-lit-in-main.test.js`
// enumerates from source — is untouched.
const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');

export default defineConfig({
  root: REPO_ROOT,
  test: {
    name: 'widget-base',
    dir: REPO_ROOT,
    include: [
      'packages/widget-base/test/default-host-preferences.test.js',
      'packages/widget-base/test/lit-adapter.test.js',
      'packages/widget-base/test/rozie-adapter.test.js',
      'packages/widget-base/test/solid-adapter.test.js',
      'packages/widget-base/test/ui-dom.test.js',
      'packages/widget-base/test/media-dom.test.js',
    ],
    browser: {
      enabled: true,
      headless: true,
      provider: playwright(),
      instances: [{ browser: 'chromium' }],

      // THE MEDIA FEATURE IS VARIED HERE, IN NODE, AND NOT IN THE TEST'S OWN REALM.
      //
      // `page.emulateMedia` is a Playwright API and Playwright lives on the Node side of
      // Browser Mode, so a test cannot call it directly. A custom command is the seam
      // Vitest provides for exactly this: the function below runs in Node with the
      // provider's `page` in hand, and the test awaits it through `commands` as if it
      // were local.
      //
      // The alternative — assigning over `window.matchMedia` inside the test — was
      // rejected and the rejection is the point of this project existing. A stubbed
      // `matchMedia` answers whatever the test told it to, so the assertion would pass
      // against a default host that read the stub correctly and against one that read
      // nothing real at all. Emulation moves the engine's own answer, so the code under
      // test performs a genuine media query and the test observes what a learner's
      // browser would have said.
      commands: {
        emulateMedia: async (
          context,
          options: {
            reducedMotion?: 'reduce' | 'no-preference';
            contrast?: 'more' | 'no-preference';
          },
        ) => {
          await context.page.emulateMedia(options);
        },
      },
    },
  },
  // Solid is optimised up front. Discovered mid-run, Vite re-optimises and reloads, and a page
  // can briefly hold two copies of Solid: two reactive graphs, so a signal written in one is
  // never seen by a memo in the other. Observed on the first cold run of the adapter's tests.
  optimizeDeps: { include: ['solid-js', 'solid-js/web'] },
});
