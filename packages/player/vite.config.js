// The player's build. Four entries (boot, frame-boot, adapter, port-adapter) as ES files with the
// viewer, widget-base and the player's own bare specifiers left external: the page's import map
// supplies them, with integrity. grout-embed.js is a SEPARATE self-contained bundle, because a
// third party loads it with a plain <script type="module"> and no import map.
//
// Fully minified, with a source map beside every file. This glue was once left unminified so a
// host operator could read it in a stack trace, but it is mostly comments and minifying it halves
// what every page downloads; the source map published beside each file gives the stack trace its
// readable lines back. The minifier is the pinned one (`MINIFIER` in @webnubs/build-config).
import { fileURLToPath } from 'node:url';
import { build as viteBuild, defineConfig } from 'vite';

import { writeManifest } from './build/write-manifest.js';

const root = fileURLToPath(new URL('.', import.meta.url));
const dist = fileURLToPath(new URL('./dist', import.meta.url));
const common = { target: 'es2022', outDir: dist, minify: 'oxc', sourcemap: true };

export default defineConfig({
  logLevel: 'warn',
  publicDir: false,
  plugins: [
    {
      name: 'player-embed-and-manifest',
      async closeBundle() {
        await viteBuild({
          root,
          configFile: false,
          logLevel: 'warn',
          publicDir: false,
          build: {
            ...common,
            emptyOutDir: false,
            lib: { entry: { 'grout-embed': fileURLToPath(new URL('./src/embed/grout-embed.js', import.meta.url)) }, formats: ['es'] },
            rollupOptions: { external: [], output: { minify: true, comments: { legal: true, annotation: false, jsdoc: false }, entryFileNames: '[name].js', codeSplitting: false } },
          },
        });
        const { build, files } = writeManifest(dist);
        this.info(`player.json, build ${build}, ${files} files`);
      },
    },
  ],
  build: {
    ...common,
    emptyOutDir: true,
    lib: {
      entry: Object.fromEntries(
        ['boot', 'frame-boot', 'adapter', 'port-adapter'].map((name) => [name, fileURLToPath(new URL(`./src/${name}.js`, import.meta.url))]),
      ),
      formats: ['es'],
    },
    rollupOptions: {
      external: [/^@webnubs\/(viewer|widget-base)(\/|$)/, /^@webnubs\/player\//],
      output: { minify: true, comments: { legal: true, annotation: false, jsdoc: false }, entryFileNames: '[name].js', chunkFileNames: 'shared-[name].js' },
    },
  },
});
