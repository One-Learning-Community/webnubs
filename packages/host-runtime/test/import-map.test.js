// importMapFrom: runtime.json to an import map, for a page served from any base URL.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

import { importMapFrom, substrateClaims } from '../src/index.js';

const manifest = JSON.parse(readFileSync(new URL('../dist/runtime.json', import.meta.url), 'utf8'));

describe('importMapFrom', () => {
  it('maps every specifier and the viewer under the base URL', () => {
    const map = importMapFrom(manifest, '/vendor/');
    expect(map).toEqual({
      imports: {
        ...Object.fromEntries(Object.entries(manifest.imports).map(([s, f]) => [s, `/vendor/${f}`])),
        '@webnubs/viewer': '/vendor/viewer.js',
      },
    });
  });

  it('adds an optional set only when asked for it by name', () => {
    expect(importMapFrom(manifest, './').imports['@webnubs/markdown/math']).toBeUndefined();
    expect(importMapFrom(manifest, './', { optional: ['math'] }).imports['@webnubs/markdown/math']).toBe(
      './markdown-math.js',
    );
  });

  it('refuses an optional set it does not know, naming it', () => {
    expect(() => importMapFrom(manifest, './', { optional: ['music'] })).toThrow(/music/);
  });

  it('carries integrity for every file, chunks included, and maths only when mapped', () => {
    const plain = importMapFrom(manifest, '/r/', { integrity: true });
    const files = Object.keys(manifest.files).filter((f) => f !== 'markdown-math.js');
    expect(plain.integrity).toEqual(Object.fromEntries(files.map((f) => [`/r/${f}`, manifest.files[f]])));
    const math = importMapFrom(manifest, '/r/', { integrity: true, optional: ['math'] });
    expect(math.integrity['/r/markdown-math.js']).toBe(manifest.files['markdown-math.js']);
  });
});

describe('substrateClaims', () => {
  it('reads the substrates runtime.json declares', () => {
    expect(substrateClaims(manifest)).toEqual(manifest.substrates);
    expect(substrateClaims(manifest).map((c) => c.specifier)).toEqual(['lit', 'solid-js']);
  });
});
