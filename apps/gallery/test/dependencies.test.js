// Every widget the gallery installs is a declared dependency of the gallery. The install script
// reads each widget's `dist/`, and the build graph only builds what a package depends on, so a
// widget missing here installs fine on a warm tree and fails on a clean one.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

import { WIDGET_MODULES } from '../src/modules.js';

const manifest = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));

describe('the gallery package manifest', () => {
  it('depends on every widget it installs', () => {
    const declared = Object.keys({ ...manifest.dependencies, ...manifest.devDependencies });
    expect(WIDGET_MODULES.map((module) => module.packageName)).toEqual(expect.arrayContaining([]));
    for (const module of WIDGET_MODULES) expect(declared).toContain(module.packageName);
  });
});
