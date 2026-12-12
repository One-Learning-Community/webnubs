#!/usr/bin/env node
// `webnubs-workbench [dir]`: open the widget workbench on a widget folder.
//
// Run from a widget's folder as `pnpm workbench` (pnpm passes the folder as INIT_CWD). It
// builds the runtime every widget shares once, starts the page on 127.0.0.1 only, and prints
// its address. The page reads and writes the folder's form-schema.json, authoring/<locale>.json
// and examples/<id>.json, and rebuilds the widget when its source changes.

import { existsSync, mkdirSync, readFileSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

import vue from '@vitejs/plugin-vue';
import { VENDOR_DIR, buildHostProvidedModules } from '@webnubs/demo-host';
import { createServer } from 'vite';

import { workbenchPlugin } from '../src/server/plugin.mjs';
import { publicRootFor } from '../src/server/public-root.mjs';

const APP_ROOT = fileURLToPath(new URL('..', import.meta.url));

const args = process.argv.slice(2);
const portFlag = args.indexOf('--port');
const port = portFlag === -1 ? 0 : Number(args[portFlag + 1]);
const positional = args.filter(
  (arg, index) => !arg.startsWith('--') && args[index - 1] !== '--port',
);
const root = resolve(process.env.INIT_CWD ?? process.cwd(), positional[0] ?? '.');

if (!existsSync(join(root, 'form-schema.json')) || !existsSync(join(root, 'package.json'))) {
  process.stderr.write(
    `${root} is not a widget folder: the workbench needs a form-schema.json and a package.json there.\n`,
  );
  process.exit(1);
}

const { name = '' } = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
const PUBLIC_ROOT = publicRootFor(APP_ROOT, name, root);

// Builds from an earlier run are not this run's; each build is installed at its own address.
rmSync(join(PUBLIC_ROOT, 'widgets'), { recursive: true, force: true });
mkdirSync(PUBLIC_ROOT, { recursive: true });
process.stdout.write('workbench: building the shared widget runtime…\n');
await buildHostProvidedModules({ appRoot: APP_ROOT, outDir: join(PUBLIC_ROOT, VENDOR_DIR) });

const server = await createServer({
  configFile: false,
  root: APP_ROOT,
  publicDir: PUBLIC_ROOT,
  logLevel: 'warn',
  server: { host: '127.0.0.1', port, strictPort: port !== 0 },
  plugins: [
    vue({
      template: {
        compilerOptions: {
          // Widget elements are custom elements; the studio's own components are `Wn`-prefixed.
          isCustomElement: (tag) => tag.includes('-') && !tag.startsWith('Wn'),
        },
      },
    }),
    workbenchPlugin({ root, publicRoot: PUBLIC_ROOT }),
  ],
});
await server.listen();
const address = server.resolvedUrls?.local[0] ?? '';
process.stdout.write(`workbench: ${root}\nworkbench: open ${address}\n`);
