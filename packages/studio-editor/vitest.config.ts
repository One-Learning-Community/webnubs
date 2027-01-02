import { defineConfig } from 'vitest/config';
import { playwright } from '@vitest/browser-playwright';
import vue from '@vitejs/plugin-vue';

// The studio's browser-mode project, referenced by name from the root
// `vitest.config.ts` as `--project=studio`.
//
// It lives here rather than inline in the root config for the same reason
// `packages/markdown/vitest.config.ts` does: Vitest 4.1 takes `browser.provider`
// as a provider factory imported from `@vitest/browser-playwright`, so the
// config file has to be able to resolve that package. Under pnpm's strict layout
// only a package that declares the dependency can. Declaring it here rather than
// at the root keeps the root's dependency list — shared with every concurrent
// worktree — untouched.
//
// `plugins: [vue()]` is the one addition over the markdown project. Without it a
// single-file component is transported to the browser as text and fails at
// import rather than at render, which is a confusing place to learn the plugin
// is missing.
//
// `include` lists files explicitly rather than globbing. The root config's
// `exclude` has to mirror this array exactly — a glob here and a list there
// drift the first time someone adds a file, and the drift is silent: the test
// runs twice, once in the wrong environment.
//
// Chromium only, deliberately. The repo's browser-support claim is Chromium,
// Firefox, and WebKit, and the conformance suite is what asserts it across all
// three. These tests exist to prove render, reactivity, and event behaviour that
// are not browser-specific; paying a three-browser download for them would slow
// every developer's first test run to establish nothing.
export default defineConfig({
  plugins: [vue()],
  test: {
    name: 'studio',
    include: [
      'test/browser-project.test.js',
      'test/formkit-layout-engine.test.js',
      'test/render-builtins.test.js',
      'test/chrome-builtin.test.js',
      'test/repeat-group.test.js',
      'test/live-region.test.js',
      'test/markdown-field.test.js',
      'test/custom-field.test.js',
      'test/chrome-custom.test.js',
      'test/migration-notice.test.js',
      'test/publish-gate.test.js',
      'test/preview.test.js',
      'test/theme-section.test.js',
      'test/exposed-check.test.js',
      'test/slot-field.test.js',
      'test/repeat-sort.test.js',
      'test/recommended.test.js',
      'test/fill-defaults-form.test.js',
    ],
    browser: {
      enabled: true,
      headless: true,
      provider: playwright(),
      instances: [{ browser: 'chromium' }],
    },
  },
});
