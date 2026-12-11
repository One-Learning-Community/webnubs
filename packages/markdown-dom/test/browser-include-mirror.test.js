// The browser glob must appear, character for character, in this package's project and in the
// root config's `BROWSER_INCLUDE`, or the node project also claims these files and runs them
// without a DOM. The literal is spelled out here as the third party.
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, it } from 'vitest';

const HERE = dirname(fileURLToPath(import.meta.url));
const ENTRY = 'packages/markdown-dom/test/browser/**/*.test.js';

it('the package project and the root BROWSER_INCLUDE carry the same glob', () => {
  const own = readFileSync(resolve(HERE, '../vitest.config.ts'), 'utf8');
  const root = readFileSync(resolve(HERE, '../../../vitest.config.ts'), 'utf8');
  expect(own).toContain(`'${ENTRY}'`);
  const browserInclude = root.slice(root.indexOf('const BROWSER_INCLUDE'));
  expect(browserInclude.slice(0, browserInclude.indexOf('];'))).toContain(`'${ENTRY}'`);
  expect(root).toContain("'./packages/markdown-dom/vitest.config.ts'");
});
