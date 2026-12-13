// The build's last step, run by vite.config.js's closeBundle hook so every `vite build` ends
// with it (the determinism gate runs a bare `vite build`): copy the viewer in beside the runtime, then write dist/runtime.json
// from the bytes actually in dist/. A row whose file the build did not emit is refused here,
// naming it, so a stale table and a fresh dist cannot publish a manifest that points nowhere.
import { Buffer } from 'node:buffer';
import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, lstatSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { HOST_PROVIDED_MODULES, OPTIONAL_MODULES } from '../src/modules.js';

/**
 * The digest grout-host's RuntimeBuilds::treeDigest computes, so a PHP host and this package name
 * one set of bytes the same way: sha256 over every regular file under `dir`, sorted by the UTF-8
 * bytes of its `/`-separated relative path, each fed as `<path> NUL <decimal byte length> NUL <bytes>`, first
 * 16 hex characters. The length says where each file's bytes end and a path cannot contain NUL,
 * so no two different sets feed the same input. A symlink is refused.
 *
 * @param {string} dir
 * @param {string[]} exclude relative paths left out (runtime.json leaves itself out)
 * @returns {string}
 */
export function treeDigest(dir, exclude) {
  /** @param {string} prefix */
  const walk = (prefix) =>
    readdirSync(join(dir, prefix)).flatMap((name) => {
      const relative = prefix === '' ? name : `${prefix}/${name}`;
      const stat = lstatSync(join(dir, relative));
      if (stat.isDirectory()) return walk(relative);
      if (!stat.isFile()) throw new Error(`write-manifest: "${relative}" is not a regular file`);
      return [relative];
    });
  // UTF-8 byte order, as PHP's strcmp sorts: JavaScript's own string order is by UTF-16 unit.
  const files = walk('')
    .filter((relative) => !exclude.includes(relative))
    .sort((a, b) => Buffer.compare(Buffer.from(a), Buffer.from(b)));
  const hash = createHash('sha256');
  for (const relative of files) {
    const bytes = readFileSync(join(dir, relative));
    hash.update(`${relative}\0${bytes.length}\0`);
    hash.update(bytes);
  }
  return hash.digest('hex').slice(0, 16);
}

/**
 * The viewer bundle as it sits beside the runtime: its trailing source-map comment names
 * `viewer.js.map`, and every other byte is the published bundle's.
 *
 * @param {string} bundle
 * @returns {string}
 */
export function viewerBytes(bundle) {
  const renamed = bundle.replace(/\/\/# sourceMappingURL=index\.js\.map\s*$/, '//# sourceMappingURL=viewer.js.map');
  if (renamed === bundle) throw new Error('write-manifest: the viewer bundle no longer ends by naming index.js.map');
  return renamed;
}

/** @param {Buffer} bytes */
export const sri = (bytes) => `sha384-${createHash('sha384').update(bytes).digest('base64')}`;

/**
 * Copy the viewer in and write `runtime.json`.
 *
 * @param {string} dist the package's dist directory, freshly built
 * @returns {{build: string, files: number}}
 */
export function writeManifest(dist) {
  const root = join(dist, '..');

  const viewer = fileURLToPath(import.meta.resolve('@webnubs/viewer/bundled'));
  // The bundle names its map `index.js.map`. Beside the runtime it is `viewer.js`, so its map is
  // `viewer.js.map` and the one comment that names it is rewritten; nothing else changes.
  const bundle = readFileSync(viewer, 'utf8');
  writeFileSync(join(dist, 'viewer.js'), viewerBytes(bundle));
  if (existsSync(`${viewer}.map`)) copyFileSync(`${viewer}.map`, join(dist, 'viewer.js.map'));

  const rows = [...HOST_PROVIDED_MODULES, ...Object.values(OPTIONAL_MODULES).flat()];
  for (const row of rows) {
    if (!existsSync(join(dist, row.file))) {
      throw new Error(`write-manifest: the build emitted no ${row.file} for ${row.specifier}`);
    }
  }

  const { name, version } = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
  const files = Object.fromEntries(
    readdirSync(dist)
      .filter((file) => file.endsWith('.js'))
      .sort()
      .map((file) => [file, sri(readFileSync(join(dist, file)))]),
  );
  const manifest = {
    format: 1,
    package: name,
    version,
    build: treeDigest(dist, ['runtime.json']),
    imports: Object.fromEntries(HOST_PROVIDED_MODULES.map((row) => [row.specifier, row.file])),
    viewer: 'viewer.js',
    files,
    substrates: HOST_PROVIDED_MODULES.flatMap((row) =>
      row.substrate === undefined ? [] : [{ specifier: row.specifier, ...row.substrate }],
    ),
    optional: Object.fromEntries(
      Object.entries(OPTIONAL_MODULES).map(([set, setRows]) => [
        set,
        { imports: Object.fromEntries(setRows.map((row) => [row.specifier, row.file])) },
      ]),
    ),
  };
  writeFileSync(join(dist, 'runtime.json'), `${JSON.stringify(manifest, null, 2)}\n`);
  return { build: manifest.build, files: Object.keys(files).length };
}
