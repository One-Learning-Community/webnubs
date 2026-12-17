// pnpm hooks for this workspace. Only one: packing keeps the dependency order of the source.
//
// When pnpm packs or publishes, it rewrites `workspace:` and `catalog:` specifiers into real
// versions. It does them all at once and writes each into the manifest as it finishes
// (pnpm 11.21, `makePublishDependencies` through `p-map-values`). A workspace specifier
// waits on reading a file and a plain one doesn't, so the order of the dependency maps in
// the packed package.json changes from run to run, and so does the tarball's hash.
//
// This hook runs after that rewrite and puts every dependency map back in the order the
// source package.json lists it. The values are pnpm's; only the key order changes. Packing
// the same tree twice then gives the same bytes, so a recorded integrity stays good.

import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const FIELDS = ['dependencies', 'devDependencies', 'optionalDependencies', 'peerDependencies'];

function beforePacking(manifest, dir) {
  const source = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8'));
  for (const field of FIELDS) {
    const packed = manifest[field];
    if (packed == null) continue;
    const order = Object.keys(source[field] ?? {});
    const rest = Object.keys(packed).filter((name) => !order.includes(name));
    const sorted = {};
    for (const name of [...order, ...rest]) {
      if (name in packed) sorted[name] = packed[name];
    }
    manifest[field] = sorted;
  }
  return manifest;
}

export const hooks = { beforePacking };
