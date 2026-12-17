import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { playwright } from '@vitest/browser-playwright';
import Rozie from '@rozie/unplugin/vite';
import solid from 'vite-plugin-solid';
import { defineConfig } from 'vitest/config';

// markdown-dom's browser project. Every test here builds real DOM nodes, so the whole
// `test/browser/` directory is the project and membership is decided by directory. The root
// config's `BROWSER_INCLUDE` carries the same string character for character, and
// `test/browser-include-mirror.test.js` asserts it.
const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');

export default defineConfig({
  root: REPO_ROOT,
  // Markdown.rozie is compiled the way a Rozie nub compiles it. Rozie's runtime and Solid are
  // pre-bundled so a mid-run re-optimisation can't load a second Solid.
  plugins: [Rozie({ target: 'solid', sidecar: false, solid: { styleTarget: 'root' } }), solid()],
  optimizeDeps: { include: ['solid-js', 'solid-js/web', '@rozie/runtime-solid'] },
  test: {
    name: 'markdown-dom',
    dir: REPO_ROOT,
    environment: 'node',
    include: ['packages/markdown-dom/test/browser/**/*.test.js'],
    browser: {
      enabled: true,
      headless: true,
      provider: playwright(),
      instances: [{ browser: 'chromium' }],
    },
  },
});
