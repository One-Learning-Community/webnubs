// The built bytes: one file per host-provided row, maths beside them but not in the table,
// one copy of Lit's ReactiveElement across every file, nothing a browser cannot load, and a
// source map beside every module.
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

import { HOST_PROVIDED_MODULES, OPTIONAL_MODULES } from '../src/modules.js';

const DIST = fileURLToPath(new URL('../dist/', import.meta.url));
const built = () => readdirSync(DIST).filter((name) => name.endsWith('.js'));

describe('the host runtime build', () => {
  it('emits one file per host-provided row', () => {
    for (const row of HOST_PROVIDED_MODULES) expect(existsSync(join(DIST, row.file)), row.file).toBe(true);
  });

  it('emits the opt-in maths entry, which the default table does not list', () => {
    expect(OPTIONAL_MODULES.math.map((row) => row.file)).toEqual(['markdown-math.js']);
    expect(existsSync(join(DIST, 'markdown-math.js'))).toBe(true);
    expect(HOST_PROVIDED_MODULES.map((row) => row.specifier)).not.toContain('@webnubs/markdown/math');
  });

  // Lit pushes its version onto `globalThis.reactiveElementVersions` once per copy of
  // ReactiveElement, and a global's property name survives minification: two occurrences are
  // two classes, and `instanceof` across them is false (MODULE-001, F-93).
  it('carries exactly one copy of ReactiveElement', () => {
    const count = built()
      .map((name) => readFileSync(join(DIST, name), 'utf8').split('reactiveElementVersions').length - 1)
      .reduce((a, b) => a + b, 0);
    expect(count).toBe(1);
  });

  it('carries nothing only Node can load, and no server-side DOM shim', () => {
    for (const name of built()) {
      const source = readFileSync(join(DIST, name), 'utf8');
      expect(source, name).not.toMatch(/from\s*["']node:/);
      expect(source, name).not.toContain('ssr-dom-shim');
    }
  });

  // A module that only re-exports a chunk has no code of its own, so the bundler writes it no
  // map. Every other module names its map, and the map is there.
  it('puts a source map beside every module that has code of its own', () => {
    for (const name of built()) {
      const source = readFileSync(join(DIST, name), 'utf8');
      const reference = source.match(/\/\/# sourceMappingURL=(\S+)\s*$/);
      if (reference === null) {
        // Minified, the import and export statements share one line and drop their spaces.
        const code = source
          .replaceAll(/(?:import|export)\s*\{[^}]*\}(?:\s*from\s*"[^"]+")?;?/g, '')
          .trim();
        expect(code, `${name} has code but no source map`).toBe('');
      } else {
        expect(existsSync(join(DIST, reference[1])), name).toBe(true);
      }
    }
  });
});
