// The workbench's end-to-end spec. Each run starts the real CLI on a scratch copy of a repo
// widget (see e2e/workbench.spec.js), so nothing in the repository is written to.
import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: 'e2e',
  timeout: 120_000,
  workers: 1,
  use: { browserName: 'chromium' },
});
