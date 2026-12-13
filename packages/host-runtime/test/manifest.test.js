// dist/runtime.json: the one file a host in any language reads to write its import map. Every
// value in it is checked against the bytes it describes, never against a second table.
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

import { treeDigest, viewerBytes, writeManifest } from '../build/write-manifest.js';
import { HOST_PROVIDED_MODULES } from '../src/modules.js';

const DIST = fileURLToPath(new URL('../dist/', import.meta.url));
const manifest = JSON.parse(readFileSync(join(DIST, 'runtime.json'), 'utf8'));
const sri = (name) => `sha384-${createHash('sha384').update(readFileSync(join(DIST, name))).digest('base64')}`;

describe('runtime.json', () => {
  it('declares its format, so a host can refuse a shape it does not know', () => {
    expect(Object.keys(manifest)[0]).toBe('format');
    expect(manifest.format).toBe(1);
  });

  it('names itself', () => {
    expect(manifest.package).toBe('@webnubs/host-runtime');
    expect(manifest.version).toBe(JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')).version);
  });

  it('lists every .js file in dist, sorted, and nothing else', () => {
    const js = readdirSync(DIST).filter((name) => name.endsWith('.js')).sort();
    expect(Object.keys(manifest.files)).toEqual(js);
  });

  it('gives each file the sha384 of its bytes', () => {
    for (const [name, integrity] of Object.entries(manifest.files)) expect(integrity, name).toBe(sri(name));
  });

  it('maps every host-provided specifier, in table order, and not maths', () => {
    expect(manifest.imports).toEqual(
      Object.fromEntries(HOST_PROVIDED_MODULES.map((row) => [row.specifier, row.file])),
    );
    expect(Object.keys(manifest.imports)).not.toContain('@webnubs/markdown/math');
  });

  it('lists maths as optional', () => {
    expect(manifest.optional).toEqual({ math: { imports: { '@webnubs/markdown/math': 'markdown-math.js' } } });
  });

  it('carries the viewer: the published bundle, its map comment renamed to viewer.js.map', () => {
    expect(manifest.viewer).toBe('viewer.js');
    const bundled = readFileSync(createRequire(import.meta.url).resolve('@webnubs/viewer/bundled'), 'utf8');
    const copy = readFileSync(join(DIST, 'viewer.js'), 'utf8');
    expect(copy).toBe(viewerBytes(bundled));
    expect(copy.replace('viewer.js.map', 'index.js.map')).toBe(bundled);
  });

  it('declares each substrate at the version the workspace pins', () => {
    const catalog = readFileSync(new URL('../../../pnpm-workspace.yaml', import.meta.url), 'utf8');
    expect(manifest.substrates.map((s) => s.specifier)).toEqual(['lit', 'solid-js']);
    for (const claim of manifest.substrates) {
      const pinned = new RegExp(`^  ${claim.specifier}: (\\S+)$`, 'm').exec(catalog)?.[1];
      expect(pinned, claim.specifier).toBeDefined();
      // Every range is one exact version today, so containment is equality. A wider range needs
      // a real check in the same commit.
      expect(claim, claim.specifier).toEqual({ specifier: claim.specifier, range: pinned, lowest: pinned, highest: pinned });
    }
  });

  it('names the build by the digest of everything in dist but itself', () => {
    expect(manifest.build).toBe(treeDigest(DIST, ['runtime.json']));
  });
});

describe('writeManifest', () => {
  it('refuses a dist that is missing a table row, naming the file, and writes no runtime.json', () => {
    const dist = join(mkdtempSync(join(tmpdir(), 'host-runtime-stale-')), 'dist');
    mkdirSync(dist);
    expect(() => writeManifest(dist)).toThrow(/lit\.js/);
    expect(readdirSync(dist)).not.toContain('runtime.json');
  });
});

describe('viewerBytes', () => {
  it('refuses a bundle that no longer names index.js.map, rather than shipping a broken map link', () => {
    expect(() => viewerBytes('export {};\n')).toThrow(/index\.js\.map/);
  });
});

describe('treeDigest', () => {
  // The same two files grout-host's RuntimeBuilds::treeDigest was run over: PHP gave this value,
  // so a PHP host and this package name one set of bytes the same way.
  it('agrees with grout-host over the same files', () => {
    const dir = mkdtempSync(join(tmpdir(), 'host-runtime-digest-'));
    writeFileSync(join(dir, 'a.js'), 'alpha');
    writeFileSync(join(dir, 'b.js.map'), 'beta\n');
    expect(treeDigest(dir, [])).toBe('984a8a32be5e5be5');
  });

  // grout-host's RuntimeManifestTest digests these same files and pins the same value.
  it('agrees with grout-host over nested, mixed-case files', () => {
    const dir = mkdtempSync(join(tmpdir(), 'host-runtime-digest-'));
    mkdirSync(join(dir, 'sub'));
    for (const [name, bytes] of [['a.js', 'alpha'], ['b.js.map', 'beta\n'], ['sub/c.js', 'gamma'], ['Z.js', 'zeta']]) {
      writeFileSync(join(dir, name), bytes);
    }
    expect(treeDigest(dir, [])).toBe('46e245a25a2cbb1e');
  });

  // Paths sort by their UTF-8 bytes, as PHP's strcmp does. JavaScript's own string order is by
  // UTF-16 unit, and the two disagree for a name above U+FFFF against one in U+E000..U+FFFF.
  it('sorts paths by UTF-8 byte order, not by JavaScript string order', () => {
    const dir = mkdtempSync(join(tmpdir(), 'host-runtime-order-'));
    const names = ['\u{1F600}.js', '\uE000.js'];
    for (const name of names) writeFileSync(join(dir, name), name);
    const byBytes = [...names].sort((a, b) => Buffer.compare(Buffer.from(a), Buffer.from(b)));
    expect(byBytes).toEqual(['\uE000.js', '\u{1F600}.js']);
    const hash = createHash('sha256');
    for (const name of byBytes) hash.update(`${name}\0${Buffer.byteLength(name)}\0${name}`);
    expect(treeDigest(dir, [])).toBe(hash.digest('hex').slice(0, 16));
  });
});
