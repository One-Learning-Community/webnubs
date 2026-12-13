// The build's last step, run by vite.config.js's closeBundle hook so every `vite build` ends with
// it (the determinism gate runs a bare `vite build`): write dist/player.json from the bytes
// actually in dist/. A file the manifest names that the build did not emit is refused, naming it.
import { readFileSync, readdirSync, existsSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

// The digest and the integrity string are host-runtime's, imported rather than copied, so a PHP
// host computes one `build` the same way for both packages.
import { sri, treeDigest } from '../../host-runtime/build/write-manifest.js';

export const DATA_FORMAT = 1;
export const BOOT = 'boot.js';
export const FRAME_BOOT = 'frame-boot.js';
export const IMPORTS = {
  '@webnubs/player/adapter': 'adapter.js',
  '@webnubs/player/port-adapter': 'port-adapter.js',
  '@webnubs/player/embed': 'grout-embed.js',
};
/** What the page must supply by import map: the player bundles bare imports of these and no more. */
export const EXTERNALS = ['@webnubs/viewer', '@webnubs/widget-base'];

/**
 * @param {string} dist the package's dist directory, freshly built
 * @returns {{build: string, files: number}}
 */
export function writeManifest(dist) {
  for (const file of [BOOT, FRAME_BOOT, ...Object.values(IMPORTS)]) {
    if (!existsSync(join(dist, file))) throw new Error(`write-manifest: the build emitted no ${file}`);
  }
  const files = Object.fromEntries(
    readdirSync(dist)
      .filter((file) => file.endsWith('.js'))
      .sort()
      .map((file) => [file, sri(readFileSync(join(dist, file)))]),
  );
  const manifest = {
    format: 1,
    dataFormat: DATA_FORMAT,
    boot: BOOT,
    frameBoot: FRAME_BOOT,
    imports: IMPORTS,
    externals: EXTERNALS,
    files,
    build: treeDigest(dist, ['player.json']),
  };
  writeFileSync(join(dist, 'player.json'), `${JSON.stringify(manifest, null, 2)}\n`);
  return { build: manifest.build, files: Object.keys(files).length };
}
