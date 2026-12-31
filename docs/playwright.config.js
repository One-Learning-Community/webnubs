import { fileURLToPath } from 'node:url';

import { defineConfig } from '@playwright/test';

// The ASSEMBLED site, served under `/webnubs/`: the docs' build with the gallery's inside it.
// The gallery's own server and certificate are used, over https for the gallery's reason (an
// image address in content must be https). Not the gallery's port or certificate folder, so the
// two suites can run at the same time.
const PORT = 4720;
const at = (path) => fileURLToPath(new URL(path, import.meta.url));
const TLS = at('./test-results/tls/');

export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  reporter: 'list',
  use: {
    baseURL: `https://localhost:${PORT}/webnubs/`,
    browserName: 'chromium',
    ignoreHTTPSErrors: true,
  },
  webServer: {
    command:
      `node ${at('../apps/gallery/e2e/certificate.mjs')} && ` +
      `node ${at('../apps/gallery/e2e/serve-subpath.mjs')} --https --port ${PORT} ` +
      `--root ${at('./.vitepress/dist')} --prefix /webnubs/`,
    env: {
      GALLERY_TLS_DIR: TLS,
      GALLERY_TLS_KEY: `${TLS}key.pem`,
      GALLERY_TLS_CERT: `${TLS}cert.pem`,
    },
    url: `https://localhost:${PORT}/webnubs/`,
    ignoreHTTPSErrors: true,
    reuseExistingServer: false,
  },
});
