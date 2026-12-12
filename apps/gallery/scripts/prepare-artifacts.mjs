// The gallery's install step: what an administrator does before the page is served.
//
// The shared runtime goes into `public/vendor/`, each of the ten built widget modules is
// copied into `public/widgets/` and digested, the digests are written to the install record
// the page hands its viewer, and the example images (from each widget's `examples/media/`) are copied into
// `public/media/`. The
// steps are `@webnubs/demo-host`'s; why each one exists is in the viewer harness's script,
// `apps/viewer-harness/scripts/prepare-artifacts.mjs`.

import { existsSync, mkdirSync, readdirSync, rmSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

import {
  HOST_PROVIDED_MODULES,
  VENDOR_DIR,
  buildHostProvidedModules,
  copyAsset,
  installWidget,
  writeInstallRecord,
} from '@webnubs/demo-host';

import { INSTALL_RECORD_PATH, MEDIA_DIR, WIDGET_MODULES } from '../src/modules.js';

const APP_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const PUBLIC_ROOT = join(APP_ROOT, 'public');
const WORKSPACE_ROOT = resolve(APP_ROOT, '../..');

// Rebuilt from scratch: a stale widget beside a fresh install record is a digest mismatch.
rmSync(PUBLIC_ROOT, { recursive: true, force: true });
mkdirSync(PUBLIC_ROOT, { recursive: true });

await buildHostProvidedModules({ appRoot: APP_ROOT, outDir: join(PUBLIC_ROOT, VENDOR_DIR) });

const modules = WIDGET_MODULES.map((module) =>
  installWidget({ ...module, dist: join(WORKSPACE_ROOT, module.dist) }, PUBLIC_ROOT),
);
writeInstallRecord(PUBLIC_ROOT, INSTALL_RECORD_PATH, modules, 'scripts/prepare-artifacts.mjs');

// Example images live beside the examples that use them, in `widgets/<name>/examples/media/`,
// and their configs name them as `media/<file>`, so they are served from one `media/`.
const media = readdirSync(join(WORKSPACE_ROOT, 'widgets'), { withFileTypes: true })
  .filter((entry) => entry.isDirectory())
  .map((entry) => join(WORKSPACE_ROOT, 'widgets', entry.name, 'examples', MEDIA_DIR))
  .filter((dir) => existsSync(dir))
  .flatMap((dir) =>
    readdirSync(dir)
      .filter((name) => !name.startsWith('.'))
      .map((name) => ({ dir, name })),
  );
for (const { dir, name } of media) {
  copyAsset(join(dir, name), PUBLIC_ROOT, `${MEDIA_DIR}/${name}`);
}

process.stdout.write(
  `gallery: installed ${modules.length} widget modules, ${HOST_PROVIDED_MODULES.length} ` +
    `host-provided modules and ${media.length} media files under public/\n`,
);
