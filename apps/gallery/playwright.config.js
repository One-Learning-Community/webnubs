import { defineConfig } from '@playwright/test';

// Chromium only: the gallery is a page that runs the widgets, and the widgets' cross-engine
// behaviour is the conformance suite's job. The suite runs against the BUILT gallery served
// under a sub-path, which is what GitHub Pages serves.
const PORT = 4719;

export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  reporter: 'list',
  use: { baseURL: `http://localhost:${PORT}/webnubs/`, browserName: 'chromium' },
  webServer: {
    command: `node e2e/serve-subpath.mjs --port ${PORT}`,
    url: `http://localhost:${PORT}/webnubs/`,
    reuseExistingServer: false,
  },
});
