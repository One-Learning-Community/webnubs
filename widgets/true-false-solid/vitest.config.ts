import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { playwright } from '@vitest/browser-playwright';
import solid from 'vite-plugin-solid';
import { defineConfig } from 'vitest/config';

// webnubs-true-false-solid's browser-mode project, package-rooted like true-false's.
//
// TRUE-FALSE'S BEHAVIOUR TESTS RUN HERE UNCHANGED. They import the widget as
// `widget-under-test`, which this file aliases to the Solid build, so one set of tests holds
// both builds to the same behaviour. This package's own browser tests (interchange between the
// two builds) sit in `test/browser/`.
//
// `solid-js` is pre-bundled: a mid-run re-optimisation can load a second copy of Solid, and
// two copies are two reactive graphs (see `packages/widget-base/vitest.config.ts`).
//
// Chromium only. The three-engine claim is the conformance suite's, not this file's.
const ROOT = dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  root: ROOT,
  plugins: [solid()],
  resolve: { alias: { 'widget-under-test': resolve(ROOT, 'src/index.jsx') } },
  server: { fs: { allow: [resolve(ROOT, '..')] } },
  test: {
    name: 'webnubs-true-false-solid',
    dir: ROOT,
    // Stated so `vite-plugin-solid` does not inject `jsdom`, which this project never uses (the
    // tests run in a real browser) and which is not installed, so Vitest would exit 1.
    environment: 'node',
    include: ['test/browser/**/*.test.js', '../true-false/test/browser/**/*.test.js'],
    browser: {
      enabled: true,
      headless: true,
      provider: playwright(),
      instances: [{ browser: 'chromium' }],
    },
  },
  optimizeDeps: { include: ['solid-js', 'solid-js/web'] },
});
