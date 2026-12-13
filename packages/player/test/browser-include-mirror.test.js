// The player project's include and the root config's BROWSER_INCLUDE entry must be one string.
// The root list is the `node` project's EXCLUDE, so an entry missing there makes a browser test run
// twice, once under `node` where `document` is undefined. Read as text, not imported: importing a
// config would execute it and resolve a Playwright provider this fast project has no need of.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const CONVENTION = 'packages/player/test/browser/**/*.test.js';
const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');

/** @param {string} source @param {RegExp} opening */
function arrayEntries(source, opening) {
  const start = opening.exec(source);
  if (start === null) return [];
  const body = source.slice(start.index + start[0].length);
  return [...body.slice(0, body.indexOf(']')).matchAll(/'([^']+)'/g)].map(([, entry]) => entry);
}

const packageInclude = arrayEntries(read('../vitest.config.ts'), /include:\s*\[/);
const rootInclude = arrayEntries(read('../../../vitest.config.ts'), /const BROWSER_INCLUDE = \[/);

describe('the player project and the root browser list carry one identical string', () => {
  it('parsed both lists', () => {
    expect(packageInclude.length).toBeGreaterThan(0);
    expect(rootInclude).toContain('packages/viewer/test/browser/**/*.test.js');
  });

  it('includes exactly the directory convention', () => {
    expect(packageInclude).toEqual([CONVENTION]);
  });

  it('excludes that same string from the node project', () => {
    expect(rootInclude).toContain(CONVENTION);
  });

  it('is registered as a project in the root config', () => {
    expect(read('../../../vitest.config.ts')).toContain("'./packages/player/vitest.config.ts'");
  });
});
