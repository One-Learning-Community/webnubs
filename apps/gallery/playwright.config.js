import { defineConfig } from '@playwright/test';

import { CERT, KEY } from './e2e/certificate.mjs';

// Chromium only: the gallery is a page that runs the widgets, and the widgets' cross-engine
// behaviour is the conformance suite's job. The suite runs against the BUILT gallery served
// under a sub-path, which is what GitHub Pages serves.
const PORT = 4719;

export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  reporter: 'list',
  // Over https, with a certificate made fresh for the run: see `e2e/certificate.mjs`.
  use: {
    baseURL: `https://localhost:${PORT}/webnubs/gallery/`,
    browserName: 'chromium',
    ignoreHTTPSErrors: true,
  },
  webServer: {
    command: `node e2e/certificate.mjs && node e2e/serve-subpath.mjs --https --port ${PORT}`,
    env: { GALLERY_TLS_KEY: KEY, GALLERY_TLS_CERT: CERT },
    url: `https://localhost:${PORT}/webnubs/gallery/`,
    ignoreHTTPSErrors: true,
    reuseExistingServer: false,
  },
});
