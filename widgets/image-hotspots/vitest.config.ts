import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { playwright } from '@vitest/browser-playwright';
import { defineConfig } from 'vitest/config';

// The image-hotspots browser project, named from the root `vitest.config.ts`. `root` and `dir`
// are the repository root so the include string is byte-identical to the root config's entry;
// `widgets/rating/vitest.config.ts` carries the measured reasons for each property.
const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');

export default defineConfig({
  root: REPO_ROOT,
  test: {
    name: 'image-hotspots',
    dir: REPO_ROOT,
    include: ['widgets/image-hotspots/test/browser/**/*.test.js'],
    browser: {
      enabled: true,
      headless: true,
      provider: playwright(),
      instances: [{ browser: 'chromium' }],
    },
  },
});
