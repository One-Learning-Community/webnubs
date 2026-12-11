import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { playwright } from '@vitest/browser-playwright';
import { defineConfig } from 'vitest/config';

// webnubs-true-false's browser-mode project.
//
// PACKAGE-ROOTED, UNLIKE `widgets/mcq/vitest.config.ts`. The MCQ roots its project at the
// repository so the root config's `BROWSER_INCLUDE` can mirror its include byte for byte. A
// nub runs its own tests from its own `test` script instead, so the same file works wherever
// the nub sits: in `widgets/`, in a temporary probe, or in somebody else's repository. `dir` is
// stated beside `root` for the reason the MCQ config gives: a project loaded by path takes its
// own directory as the root first, and a mismatched pair makes the include match nothing,
// silently.
//
// Chromium only. The three-engine claim is the conformance suite's, not this file's.
const ROOT = dirname(fileURLToPath(import.meta.url));

// The behaviour tests import the widget as `widget-under-test`, so the same files run against
// another build of it: `widgets/true-false-solid` aliases the id to its own module.
export default defineConfig({
  root: ROOT,
  resolve: { alias: { 'widget-under-test': resolve(ROOT, 'src/index.js') } },
  test: {
    name: 'webnubs-true-false',
    dir: ROOT,
    include: ['test/browser/**/*.test.js'],
    browser: {
      enabled: true,
      headless: true,
      provider: playwright(),
      instances: [{ browser: 'chromium' }],
    },
  },
});
