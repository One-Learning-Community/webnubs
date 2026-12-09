// Invoked by `php artisan grout:runtime`, which supplies the module table from
// config/grout.php so the import map and this build cannot drift.
//
// GROUT_OUT is a staging directory outside the web root. Everything is written flat into it: the entry modules,
// their shared chunks and viewer.js. The command then names the whole directory by its content
// digest and publishes it as runtime/<build>/, so the chunks' relative imports keep working
// and no published file is ever rewritten.
//
// ONE ROLLUP PASS, NOT EIGHT. Code shared between entries is hoisted into a shared chunk and
// exists once, so the page has one `ReactiveElement` identity. Eight independent builds would
// each carry a copy, all satisfying every version range, and `instanceof` would break.
//
// Specifiers marked `resolve_via: 'lit'` are resolved from inside `lit` itself, which guarantees
// the exact module graph lit loads rather than a second copy of the substrate.

import { createRequire } from 'node:module';
import { copyFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

import { resolveForBrowser } from './resolve-browser.mjs';
import { assertFresh } from './check-fresh.mjs';

const WORKSPACE = process.env.GROUT_WORKSPACE;
const OUT = process.env.GROUT_OUT;
const MODULES = JSON.parse(process.env.GROUT_RUNTIME_MODULES ?? 'null');

if (!WORKSPACE || !OUT || !MODULES) {
  console.error('build-runtime: run this through `php artisan grout:runtime`.');
  process.exit(1);
}

// Resolve from a workspace member that actually depends on these.
const FROM = join(WORKSPACE, 'apps/viewer-harness/package.json');
const req = createRequire(FROM);
const LIT = req.resolve('lit');
const { build } = await import(pathToFileURL(req.resolve('vite')).href);

// @webnubs/markdown ships its prebuilt dist/ as its browser export; refuse a stale one.
assertFresh({
  src: join(WORKSPACE, 'packages/markdown/src'),
  dist: join(WORKSPACE, 'packages/markdown/dist'),
  command: 'pnpm --filter @webnubs/markdown build',
});

const escape = (s) => s.replaceAll(/[.*+?^${}()|[\]\\]/g, String.raw`\$&`);
const entry = {};
const alias = [];
for (const [specifier, { file, resolve_via: via }] of Object.entries(MODULES)) {
  // As a browser resolves it, never by Node's `node` condition (scripts/resolve-browser.mjs).
  const resolved = resolveForBrowser(specifier, via === 'lit' ? LIT : FROM);
  entry[file] = resolved;
  alias.push({ find: new RegExp(`^${escape(specifier)}$`), replacement: resolved });
}

await build({
  root: WORKSPACE,
  configFile: false,
  logLevel: 'warn',
  publicDir: false,
  resolve: { alias },
  build: {
    target: 'es2022',
    outDir: OUT,
    emptyOutDir: true,
    minify: false,
    sourcemap: false,
    lib: { entry, formats: ['es'] },
    rollupOptions: {
      external: [],
      output: { entryFileNames: '[name].js', chunkFileNames: 'shared-[name].js' },
    },
  },
});

// The viewer itself ships prebuilt as @webnubs/viewer/bundled.
copyFileSync(req.resolve('@webnubs/viewer/bundled'), join(OUT, 'viewer.js'));

// grout-embed.js, the wrapper a framed page's outer document loads (scripts/build-embed.mjs). In the
// same build directory, so it is content-addressed with everything else.
const { buildEmbed } = await import(new URL('./build-embed.mjs', import.meta.url).href);
await buildEmbed({ workspace: WORKSPACE, outDir: OUT });

console.log(`runtime: wrote ${Object.keys(MODULES).length} host-provided modules, viewer.js and grout-embed.js`);
