import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { playwright } from '@vitest/browser-playwright';
import Rozie from '@rozie/unplugin/vite';
import solid from 'vite-plugin-solid';
import { defineConfig } from 'vitest/config';
import { ROZIE, rozieAliases } from './vite.config.js';

// __NUB_NAME__'s browser-mode project.
//
// PACKAGE-ROOTED, UNLIKE `widgets/mcq/vitest.config.ts`. The MCQ roots its project at the
// repository so the root config's `BROWSER_INCLUDE` can mirror its include byte for byte. A
// nub runs its own tests from its own `test` script instead, so the same file works wherever
// the nub sits: in `widgets/`, in a temporary probe, or in somebody else's repository. `dir` is
// stated beside `root` for the reason the MCQ config gives: a project loaded by path takes its
// own directory as the root first, and a mismatched pair makes the include match nothing,
// silently.
//
// The behaviour tests import the widget as `widget-under-test`, so the same file runs against the
// Lit, Solid and Rozie builds of the kit's skeleton.
//
// `solid-js` is pre-bundled: a mid-run re-optimisation can load a second copy of Solid, and two
// copies are two reactive graphs. `environment: 'node'` stops `vite-plugin-solid` injecting
// `jsdom`, which these tests never use (they run in a real browser) and which is not installed.
//
// Chromium only. The three-engine claim is the conformance suite's, not this file's.
const ROOT = dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  root: ROOT,
  plugins: [rozieAliases, Rozie(ROZIE), solid()],
  resolve: { alias: { 'widget-under-test': resolve(ROOT, 'src/index.js') } },
  test: {
    name: '__NUB_NAME__',
    dir: ROOT,
    environment: 'node',
    include: ['test/browser/**/*.test.js'],
    browser: {
      enabled: true,
      headless: true,
      provider: playwright(),
      instances: [{ browser: 'chromium' }],
    },
  },
  // @rozie/runtime-solid too: found mid-run, it triggers a re-optimisation that loads a second
  // Solid, and the view's effects then never run.
  optimizeDeps: { include: ['solid-js', 'solid-js/web', '@rozie/runtime-solid'] },
});
