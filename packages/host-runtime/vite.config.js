// The host runtime's one build: every row of `src/modules.js`, and the opt-in maths entry, as
// one ES file each, in ONE pass, so code two rows share is one shared chunk and exists once per
// page (MODULE-001). Minified, because learners pay for these bytes, with a source map beside
// every file so a stack trace still reads.
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

import { browserEntry } from './build/browser-entry.js';
import { writeManifest } from './build/write-manifest.js';
import { HOST_PROVIDED_MODULES, OPTIONAL_MODULES } from './src/modules.js';

// `@webnubs/markdown` resolves here under Node's `default` condition, to its source rather than
// its `dist/`. That is deliberate: bundling from source lets this one pass inline the parser's
// runtime dependencies and hoist what `parse` and `tiers` share, so every emitted file is
// self-contained, with no bare import left for a browser to fail on.
const litEntry = fileURLToPath(import.meta.resolve('lit'));
const rows = [...HOST_PROVIDED_MODULES, ...Object.values(OPTIONAL_MODULES).flat()];

/** @type {Record<string, string>} */
const entry = {};
/** @type {Array<{find: RegExp, replacement: string}>} */
const alias = [];
for (const row of rows) {
  // Lit's parts from Lit's own location, under BROWSER conditions: resolving them with Node's
  // require applied the `node` condition, which shipped @lit/reactive-element's node build and
  // its DOM shim (F-93).
  const resolved =
    row.resolvedFrom === 'lit'
      ? browserEntry(row.specifier, litEntry)
      : row.resolvedFrom === 'browser'
        ? browserEntry(row.specifier, fileURLToPath(import.meta.url))
        : fileURLToPath(import.meta.resolve(row.specifier));
  entry[row.file.replace(/\.js$/, () => '')] = resolved;
  // EVERY INTERNAL IMPORT IS PINNED TO THE SAME FILE THE ENTRY POINTS AT. Without it the
  // bundler resolved `@lit/reactive-element` twice, once from here and once from inside
  // `lit-element` through a different store path, and emitted TWO `ReactiveElement` classes.
  // Both satisfy every version range, and `instanceof` is false across them. Emitted for every
  // row, including the ones that do not need it, so the loop has no special case. Anchored on
  // both ends, so `lit` does not also match `lit-html`.
  alias.push({
    find: new RegExp(`^${row.specifier.replaceAll(/[.*+?^${}()|[\]\\]/g, String.raw`\$&`)}$`),
    replacement: resolved,
  });
}

export default defineConfig({
  logLevel: 'warn',
  publicDir: false,
  resolve: { alias },
  plugins: [
    {
      name: 'host-runtime-manifest',
      closeBundle() {
        const { build, files } = writeManifest(fileURLToPath(new URL('./dist', import.meta.url)));
        this.info(`runtime.json, build ${build}, ${files} files`);
      },
    },
  ],
  build: {
    target: 'es2022',
    outDir: 'dist',
    emptyOutDir: true,
    minify: true,
    sourcemap: true,
    lib: { entry, formats: ['es'] },
    rollupOptions: {
      // Nothing is external. This IS the layer that supplies the shared runtime.
      external: [],
      // Full minification, asked of the bundler: Vite leaves codegen minification off for library
      // ES output (see `MINIFIER` in @webnubs/build-config). The source map keeps it debuggable.
      output: { minify: true, comments: { legal: true, annotation: false, jsdoc: false }, entryFileNames: '[name].js', chunkFileNames: 'shared-[name].js' },
    },
  },
});
