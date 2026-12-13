// dist/player.json: the one file a host in any language reads to write its import map. Every value
// is checked against the bytes it describes, never against a second table. Needs a built dist/.
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

import { treeDigest } from '../../host-runtime/build/write-manifest.js';

const DIST = fileURLToPath(new URL('../dist/', import.meta.url));
const manifest = JSON.parse(readFileSync(join(DIST, 'player.json'), 'utf8'));

describe('player.json', () => {
  it('declares its format and the data format it reads', () => {
    expect(manifest.format).toBe(1);
    expect(manifest.dataFormat).toBe(1);
  });

  it('names the two boots and the three player specifiers', () => {
    expect(manifest.boot).toBe('boot.js');
    expect(manifest.frameBoot).toBe('frame-boot.js');
    expect(manifest.imports).toEqual({
      '@webnubs/player/adapter': 'adapter.js',
      '@webnubs/player/port-adapter': 'port-adapter.js',
      '@webnubs/player/embed': 'grout-embed.js',
    });
  });

  it('lists every .js file in dist, sorted, with the sha384 of its bytes', () => {
    const js = readdirSync(DIST).filter((name) => name.endsWith('.js')).sort();
    expect(Object.keys(manifest.files)).toEqual(js);
    for (const [name, integrity] of Object.entries(manifest.files)) {
      expect(integrity, name).toBe(`sha384-${createHash('sha384').update(readFileSync(join(DIST, name))).digest('base64')}`);
    }
  });

  it('names the build by the digest of everything in dist but itself', () => {
    expect(manifest.build).toMatch(/^[0-9a-f]{16}$/);
    expect(manifest.build).toBe(treeDigest(DIST, ['player.json']));
  });

  it('declares exactly the two externals the page must supply', () => {
    expect(manifest.externals).toEqual(['@webnubs/viewer', '@webnubs/widget-base']);
  });

  it('bare-imports nothing but the externals and its own specifiers', () => {
    const allowed = [...manifest.externals, ...Object.keys(manifest.imports)];
    for (const name of Object.keys(manifest.files).filter((file) => file !== 'grout-embed.js')) {
      const source = readFileSync(join(DIST, name), 'utf8');
      const specifiers = [...source.matchAll(/(?:\bfrom\s*|\bimport\s*\(\s*|^\s*import\s*)["']([^"']+)["']/gm)].map(([, s]) => s);
      for (const specifier of specifiers) expect(allowed, `${name} imports ${specifier}`).toContain(specifier);
    }
  });

  it('ships grout-embed.js with no import statement, so a third party loads it with no import map', () => {
    const source = readFileSync(join(DIST, 'grout-embed.js'), 'utf8');
    expect(source).not.toMatch(/^\s*import\s*[\w{*"']/m);
    expect(source).not.toMatch(/\bimport\s*\(/);
    expect(source).not.toMatch(/\bfrom\s*["']/);
  });

  it('keeps the adapter DOM-free at module scope', () => {
    expect(readFileSync(join(DIST, 'adapter.js'), 'utf8')).not.toMatch(/^(?:const|let|var|import)[^\n]*\b(?:document|window)\b/m);
  });
});
