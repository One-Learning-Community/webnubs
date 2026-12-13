import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { playwright } from '@vitest/browser-playwright';
import { defineConfig } from 'vitest/config';

// The player's browser-mode project, run as `--project=player`. Mounting a placement writes to a
// live document, listens for a composed event crossing a root, and reads `aria-live`, so the DOM
// is what is under test and an approximation of it would pass by construction.
//
// Membership is a DIRECTORY, on the viewer project's reasoning (see
// `packages/viewer/vitest.config.ts`): `include` is the same string as the root config's
// `BROWSER_INCLUDE` entry, `root` and `dir` are the repository root so no prefix arithmetic is
// needed, and `test/browser-include-mirror.test.js` asserts the two are equal. Chromium only,
// as the other browser projects: the cross-engine claim belongs to the conformance suite.
const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');

export default defineConfig({
  root: REPO_ROOT,
  test: {
    name: 'player',
    dir: REPO_ROOT,
    include: ['packages/player/test/browser/**/*.test.js'],
    browser: {
      enabled: true,
      headless: true,
      provider: playwright(),
      instances: [{ browser: 'chromium' }],
    },
  },
});
