import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

import { HOST_PROVIDED_MODULES, VENDOR_DIR, importMapFor, substrateClaims } from '../src/index.js';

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

  it('takes another prefix', () => {
    expect(importMapFor('/v/').imports.lit).toBe('/v/lit.js');
  });
});

describe('substrateClaims', () => {
  it('records lit and solid-js, each with a range and both tested ends', () => {
    const claims = substrateClaims();
    expect(claims.map((c) => c.specifier)).toEqual(['lit', 'solid-js']);
    for (const claim of claims) {
      expect(claim.range).not.toBe('');
      expect(claim.lowest).not.toBe('');
      expect(claim.highest).not.toBe('');
    }
  });

  it('reads the table the import map is built from', () => {
    const rows = HOST_PROVIDED_MODULES.filter((m) => m.substrate !== undefined);
    expect(substrateClaims().map((c) => c.specifier)).toEqual(rows.map((m) => m.specifier));
    // A substrate row is a row of the import map: a claim for an unmapped specifier is not possible.
    expect(Object.keys(importMapFor().imports)).toEqual(
      expect.arrayContaining(substrateClaims().map((c) => c.specifier)),
    );
    expect(substrateClaims(rows.slice(0, 1))[0].specifier).toBe('lit');
  });

  it('agrees with the versions the workspace pins', () => {
    const catalog = readFileSync(new URL('../../../pnpm-workspace.yaml', import.meta.url), 'utf8');
    for (const claim of substrateClaims()) {
      const pinned = new RegExp(`^  ${claim.specifier}: (\\S+)$`, 'm').exec(catalog)?.[1];
      expect(pinned, claim.specifier).toBeDefined();
      expect(claim.highest, `${claim.specifier}: the highest end is the version supplied`).toBe(
        pinned,
      );
      expect(claim.lowest, `${claim.specifier}: the lowest end is the version supplied`).toBe(
        pinned,
      );
    }
  });
});

describe('substrateClaims ranges', () => {
  it('contain both tested ends', () => {
    for (const claim of substrateClaims()) {
      // No semver library is a dependency here, and today every range is one exact version, so
      // containment is equality. A wider range needs a real check in the same commit.
      expect(claim.range, claim.specifier).toMatch(/^\d+\.\d+\.\d+$/);
      expect(claim.lowest, claim.specifier).toBe(claim.range);
      expect(claim.highest, claim.specifier).toBe(claim.range);
    }
  });
});
