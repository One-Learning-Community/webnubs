import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { playwright } from '@vitest/browser-playwright';
import { defineConfig } from 'vitest/config';

// The viewer's browser-mode project, referenced by name from the root
// `vitest.config.ts` as `--project=viewer`.
//
// It lives here rather than inline in the root config for the same reason
// `packages/markdown/vitest.config.ts` and `packages/studio-editor/vitest.config.ts`
// do: Vitest 4.1 takes `browser.provider` as a provider factory imported from
// `@vitest/browser-playwright`, so the config file has to be able to resolve that
// package, and under pnpm's strict layout only a package that declares the
// dependency can. `packages/viewer/package.json` declares it for that reason and
// for no other.
//
// The studio project's Vue plugin entry is studio-specific and does NOT carry over,
// and this file declares no `plugins` at all. There is no framework anywhere in this
// project's test path — the widgets it loads arrive as module bytes over the network
// and bring their own, which is the whole subject.
//
// ── TWO DELIBERATE DIVERGENCES FROM THE STUDIO PROJECT, AND BOTH ARE THE POINT ──
//
// FIRST, `include` IS A GLOB AND NOT AN EXPLICIT FILE LIST. The studio project
// lists its files one by one and its own header explains why: the root config's
// `exclude` has to mirror the list exactly, and "a glob here and a list there drift
// the first time someone adds a file". That reasoning is correct about a glob on one
// side and a list on the other. It is the wrong conclusion, because the explicit list
// is the thing that drifted — research Conflict C-7 recorded the root array and the
// package array disagreeing, and the disagreement is silent in both directions: a
// file in the package list and missing at the root RUNS TWICE, once in `node` where
// `document` is undefined; a file at the root and missing from the package list is
// excluded from `node` and included in nothing, so it never runs while still looking
// like a test somebody wrote.
//
// A directory convention removes the drift surface instead of re-policing it. A
// browser test is a file under `test/browser/`. A node test is a file directly under
// `test/`. Adding a file requires no edit here and no edit at the root, so there is
// no edit to forget. A file in the wrong directory now fails loudly in the wrong
// environment rather than running in both.
//
// SECOND, `root` IS THE REPOSITORY ROOT RATHER THAN THIS PACKAGE. That is what lets
// the string below be BYTE-IDENTICAL to the root config's `BROWSER_INCLUDE` entry.
// The studio's mirror test has to strip a `packages/studio-editor/` prefix before it
// can compare, which means the two sides are related by an arithmetic step that the
// test itself has to get right. Here they are the same string, `===` is the whole
// comparison, and `packages/viewer/test/browser-include-mirror.test.js` asserts it.
// Include and exclude being one literal is a stronger guarantee than two literals a
// test agrees are equivalent.
//
// Chromium only, deliberately, on the same terms as the other two browser projects.
// The repo's browser-support claim is Chromium, Firefox, and WebKit, and the
// conformance suite is what asserts it across all three — including the authoritative
// half of this plan's CSP assertion, which lives in
// `packages/conformance/tests/blob-csp.spec.js` precisely because a claim about what
// three engines refuse cannot be made by one.
const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');

export default defineConfig({
  root: REPO_ROOT,
  test: {
    name: 'viewer',
    // `dir` is stated as well as `root` rather than left to default to it. Vitest
    // documents `test.dir` as defaulting to `config.root`, but a project config loaded by
    // path from the root config takes its own directory as the project root first, and
    // the include glob is then resolved against `packages/viewer/` — where it matches
    // nothing, silently, which is this plan's own subject arriving in its own plumbing.
    dir: REPO_ROOT,
    include: ['packages/viewer/test/browser/**/*.test.js'],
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
});
