// The editor's browser project and the root config's BROWSER_INCLUDE must name the same files,
// or the editor's browser tests run under the node project too (and fail there), or not at all.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const PACKAGE_CONFIG = readFileSync(new URL('../vitest.config.ts', import.meta.url), 'utf8');
const ROOT_CONFIG = readFileSync(new URL('../../../vitest.config.ts', import.meta.url), 'utf8');

const includeOf = (source, opening) => {
  const start = opening.exec(source);
  if (start === null) return [];
  const body = source.slice(start.index + start[0].length);
  return [...body.slice(0, body.indexOf(']')).matchAll(/'([^']+)'/g)].map(([, entry]) => entry);
};

describe('the editor browser include', () => {
  const own = includeOf(PACKAGE_CONFIG, /name: 'editor',\s*include:\s*\[/);
  const root = includeOf(ROOT_CONFIG, /const BROWSER_INCLUDE = \[/);

  it('was parsed from both configs', () => {
    expect(own).toEqual(['test/browser/**/*.test.js']);
    expect(root.length).toBeGreaterThan(10);
  });

  it('is in the root BROWSER_INCLUDE with the package prefix', () => {
    for (const entry of own) expect(root).toContain(`packages/editor/${entry}`);
  });

  it('is a project of the root config', () => {
    expect(ROOT_CONFIG).toContain("'./packages/editor/vitest.config.ts'");
  });
});
