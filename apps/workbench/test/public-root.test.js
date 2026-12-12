// Each widget folder gets its own public folder, so two workbenches never clear each other's
// builds.
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { publicRootFor } from '../src/server/public-root.mjs';

const app = '/repo/apps/workbench';
const base = join(app, 'node_modules', '.workbench');

describe('publicRootFor', () => {
  it('names the folder after the package, under the app', () => {
    const root = publicRootFor(app, '@acme/fact-check', '/work/fact-check');
    expect(root.startsWith(join(base, 'acme-fact-check-'))).toBe(true);
    expect(root.endsWith('/public')).toBe(true);
  });

  it('gives two folders with one package name two public folders', () => {
    expect(publicRootFor(app, '@acme/w', '/a/w')).not.toBe(publicRootFor(app, '@acme/w', '/b/w'));
  });

  it('gives one folder the same public folder each run', () => {
    expect(publicRootFor(app, '@acme/w', '/a/w')).toBe(publicRootFor(app, '@acme/w', '/a/w'));
  });

  it('keeps an odd name inside the workbench folder', () => {
    const root = publicRootFor(app, '../../etc', '/a/w');
    expect(root.startsWith(`${base}/`)).toBe(true);
    expect(root.slice(base.length)).not.toContain('..');
  });
});
