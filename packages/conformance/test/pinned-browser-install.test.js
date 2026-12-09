// A stranger's first command installs the browsers. `npx playwright install` with no Playwright
// in their project fetches the LATEST Playwright, whose browser builds need not match the
// version this suite pins, and the suite then fails with "Executable doesn't exist". Every
// install instruction must run the Playwright the suite itself depends on.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = resolve(import.meta.dirname, '..', '..', '..');
const FILES = ['README.md', 'packages/conformance/README.md', 'packages/conformance/bin/cli.js'];

describe("browser install instructions use the suite's own Playwright", () => {
  for (const file of FILES) {
    it(`${file} never says a bare "npx playwright install"`, () => {
      const text = readFileSync(resolve(ROOT, file), 'utf8');
      expect(text).not.toMatch(/npx playwright install/);
    });
  }

  it('the root README gives the pinned form', () => {
    const text = readFileSync(resolve(ROOT, 'README.md'), 'utf8');
    expect(text).toContain('npx -p @webnubs/conformance playwright install');
  });
});
