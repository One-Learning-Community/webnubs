// Rebuild the widget when its source changes, and install each good build for the page.
//
// The widget's own `vite.config.js` drives the build, in watch mode, so the module the page
// runs is the one `pnpm build` would make. Each finished build is installed the way the gallery
// installs its widgets (`@webnubs/demo-host`): copied under the page's public folder, digested,
// and written into an install record, because the viewer loads nothing it cannot check. A
// build that fails is reported, and the last good module stays where it was.

import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { installWidget, writeInstallRecord } from '@webnubs/demo-host';
import { nubLayout } from '@webnubs/nub-kit/checks';
import { build } from 'vite';

/** Terminal colour codes, which a build's error text carries and a page cannot show. */
// eslint-disable-next-line no-control-regex
const COLOUR = /\u001b\[[0-9;]*m/g;

/** An error's text, plain. */
const plain = (error) =>
  (error instanceof Error ? error.message : String(error)).replace(COLOUR, '');

/** Where the install record goes, relative to the public folder. */
export const INSTALL_RECORD_PATH = 'install-record.json';

/**
 * @param {{
 *   root: string,
 *   publicRoot: string,
 *   onInstalled: (entry: {path: string, integrity: string, title: string}) => void,
 *   onError: (text: string) => void,
 * }} options
 * @returns {Promise<{close: () => Promise<void>}>}
 */
export async function startRebuild({ root, publicRoot, onInstalled, onError }) {
  const { name, module } = nubLayout(root);
  const file = module.split('/').at(-1);

  const watcher = /** @type {import('rolldown').RolldownWatcher} */ (
    await build({
      root,
      configFile: join(root, 'vite.config.js'),
      logLevel: 'silent',
      build: { watch: {} },
    })
  );

  watcher.on('event', async (event) => {
    if (event.code === 'BUNDLE_END') {
      await event.result?.close?.();
      try {
        // EACH BUILD AT ITS OWN ADDRESS, named by its digest. The viewer registers a widget
        // under a tag derived from its module's address, and a page cannot redefine a custom
        // element, so a rebuild served where the last one was would keep running the old
        // class until the page reloaded.
        const digest = createHash('sha256').update(readFileSync(module)).digest('hex');
        const entry = installWidget(
          {
            dist: module,
            path: `widgets/${digest.slice(0, 12)}/${file}`,
            title: name,
            packageName: name,
          },
          publicRoot,
        );
        writeInstallRecord(publicRoot, INSTALL_RECORD_PATH, [entry], 'the widget workbench');
        onInstalled(entry);
      } catch (error) {
        onError(plain(error));
      }
    } else if (event.code === 'ERROR') {
      await event.result?.close?.();
      onError(plain(event.error));
    }
  });

  return {
    close: async () => {
      await watcher.close();
    },
  };
}
