import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

import { HOST_PROVIDED_MODULES, VENDOR_DIR, importMapFor } from '../src/index.js';

describe('importMapFor', () => {
  it('maps every host-provided specifier onto its vendor file, in list order', () => {
    const map = importMapFor();
    expect(Object.keys(map.imports)).toEqual(HOST_PROVIDED_MODULES.map((m) => m.specifier));
    for (const m of HOST_PROVIDED_MODULES) {
      expect(map.imports[m.specifier]).toBe(`./${VENDOR_DIR}/${m.file}`);
    }
  });

  it('is the map the viewer harness page carries', () => {
    const html = readFileSync(
      new URL('../../../apps/viewer-harness/index.html', import.meta.url),
      'utf8',
    );
    const json = /<script type="importmap">([\s\S]*?)<\/script>/.exec(html)?.[1];
    expect(json).toBeDefined();
    expect(JSON.parse(/** @type {string} */ (json))).toEqual(importMapFor());
  });

  // These pages bundle the viewer into their own script, so the map they carry is the runtime's
  // specifiers alone; a host that loads the viewer by specifier uses importMapFrom directly.
  it('leaves the viewer out', () => {
    expect(importMapFor().imports).not.toHaveProperty('@webnubs/viewer');
  });

  it('takes another prefix', () => {
    expect(importMapFor('/v/').imports.lit).toBe('/v/lit.js');
  });
});
