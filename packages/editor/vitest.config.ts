import { playwright } from '@vitest/browser-playwright';
import vue from '@vitejs/plugin-vue';
import { defineConfig } from 'vitest/config';

// The editor's browser project. The component is a whole editor in a live document (focus, the
// live region, the preview's shadow tree), so it runs in Chromium. `test/serve-remote.js` stands
// up a second origin for the runtime and widget modules, as a CDN would be.
//
// The include string is repeated in the root vitest.config.ts's BROWSER_INCLUDE as
// 'packages/editor/test/browser/**/*.test.js', and test/browser-include-mirror.test.js holds the
// two to agreeing.
export default defineConfig({
  plugins: [vue()],
  // Named up front, or Vite discovers them during the first test, reloads the page, and the
  // reloaded page holds a second Vue that the component and the test do not share.
  optimizeDeps: {
    include: ['vue', '@formkit/vue', '@cfworker/json-schema', 'vitest-browser-vue'],
  },
  test: {
    name: 'editor',
    include: ['test/browser/**/*.test.js'],
    globalSetup: ['test/serve-remote.js'],
    browser: {
      enabled: true,
      headless: true,
      provider: playwright(),
      instances: [{ browser: 'chromium' }],
    },
  },
});
