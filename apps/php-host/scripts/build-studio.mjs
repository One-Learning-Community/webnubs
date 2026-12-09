// Invoked by `php artisan grout:studio`, which supplies GROUT_WORKSPACE, GROUT_OUT (a staging
// directory outside the web root) and GROUT_STUDIO_ENTRY (resources/studio/main.js).
//
// THE AUTHOR PAGE IS AN APPLICATION, NOT A WIDGET. Vue, @webnubs/studio-editor, @webnubs/migrate
// and @webnubs/content-validate are bundled into the output, so MODULE-022's externalisation does
// not apply to them. ONE specifier is external: `@webnubs/viewer`. The preview must render
// through the very viewer.js the content page uses, so the bare specifier survives into the
// output and the page's import map (the render path's own, nonced) resolves it to
// runtime/<build>/viewer.js. A second, bundled copy of the viewer could drift from the one
// learners get.
//
// RESOLVED EXACTLY AS THE STUDIO HARNESS RESOLVES. grout-host is not a workspace package and has
// no node_modules. Vite and @vitejs/plugin-vue are loaded by path from apps/studio-harness, and
// every bare specifier imported by a module under resources/studio is resolved as though
// apps/studio-harness/src/main.js had imported it: one Vue, and each package's own export
// conditions. Modules outside resources/studio resolve from where they live.
//
// DETERMINISTIC BY CONSTRUCTION: app mode (lib mode leaves `process.env.NODE_ENV` in Vue's
// esm-bundler build), the workspace as root so no path depends on where this app sits, no
// source maps (their relative source paths depend on where the output sits, and the build is
// named by its bytes), no banner and no timestamp. The command names the whole output by its
// tree digest; building twice from the same sources gives the same id (StudioBuildTest).
//
// The output is studio.js, studio.css and studio-*.js chunks, and nothing else. Anything else
// fails the build, so the page never links a file the build did not mean to publish.

import { createRequire } from 'node:module';
import { readdirSync } from 'node:fs';
import { join, sep } from 'node:path';
import { pathToFileURL } from 'node:url';

const WORKSPACE = process.env.GROUT_WORKSPACE;
const OUT = process.env.GROUT_OUT;
const ENTRY = process.env.GROUT_STUDIO_ENTRY;

if (!WORKSPACE || !OUT || !ENTRY) {
  console.error('build-studio: run this through `php artisan grout:studio`.');
  process.exit(1);
}

const HARNESS = join(WORKSPACE, 'apps/studio-harness');
const harnessRequire = createRequire(join(HARNESS, 'package.json'));
const { build } = await import(pathToFileURL(harnessRequire.resolve('vite')).href);
const { default: vue } = await import(pathToFileURL(harnessRequire.resolve('@vitejs/plugin-vue')).href);

const STUDIO_DIR = join(ENTRY, '..') + sep;
const HARNESS_ENTRY = join(HARNESS, 'src/main.js');
const EXTERNAL = ['@webnubs/viewer'];

/** Bare specifiers from resources/studio resolve as the harness's own entry resolves them. */
const resolveLikeTheHarness = {
  name: 'grout-studio-resolve-like-the-harness',
  enforce: 'pre',
  async resolveId(source, importer, options) {
    if (!importer || !importer.startsWith(STUDIO_DIR)) return null;
    if (source.startsWith('\0') || source.startsWith('.') || source.startsWith('/')) return null;
    if (EXTERNAL.includes(source)) return null;
    return this.resolve(source, HARNESS_ENTRY, { ...options, skipSelf: true });
  },
};

await build({
  root: WORKSPACE,
  configFile: false,
  publicDir: false,
  logLevel: 'warn',
  base: './',
  plugins: [
    resolveLikeTheHarness,
    vue({
      template: {
        compilerOptions: {
          // The harness's predicate: a custom field renders a third-party element by tag name.
          isCustomElement: (tag) => tag.includes('-') && !tag.startsWith('Wn'),
        },
      },
    }),
  ],
  build: {
    target: 'es2022',
    outDir: OUT,
    emptyOutDir: true,
    minify: 'oxc',
    sourcemap: false,
    cssCodeSplit: false,
    modulePreload: false,
    rollupOptions: {
      input: ENTRY,
      external: EXTERNAL,
      output: {
        entryFileNames: 'studio.js',
        chunkFileNames: 'studio-[hash].js',
        assetFileNames: 'studio[extname]',
      },
    },
  },
});

const files = readdirSync(OUT, { recursive: true });
const unexpected = files.filter((f) => !/^(studio\.js|studio\.css|studio-[A-Za-z0-9_-]+\.js)$/.test(f));
if (unexpected.length > 0 || !files.includes('studio.js') || !files.includes('studio.css')) {
  console.error(
    `build-studio: the output must be studio.js, studio.css and studio-*.js only; got ${JSON.stringify(files)}.`,
  );
  process.exit(1);
}

console.log(`studio: wrote ${files.length} file(s)`);
