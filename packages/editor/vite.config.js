import vue from '@vitejs/plugin-vue';
import { defineConfig } from 'vite';

// The editor's library build. Every @webnubs package it uses is bundled in, so the packed
// tarball needs nothing but the host's Vue. Vue stays external: the host app's own Vue renders
// the component, and a second copy would be a second set of reactive identities.
//
// What is copied from @webnubs/build-config's widget factory rather than inherited: ES-only
// output, the es2022 target, published source maps, a named minifier, and no banner or footer.
// The factory itself is not used, because it encodes widget semantics (Lit external, a
// custom-elements.json) the editor has none of.
//
// Each entry keeps its own name, and shared code goes into shared-*.js, so `open.js` stays a
// file grout-host's server runner can import with read access to this dist/ and nothing else.
//
// NO `browser` EXPORT CONDITION. `seam.js` and `open.js` are also imported under Node (the studio
// harness's tests, grout-host's server runner), and the Markdown parser's
// `decode-named-character-reference` has a `browser` variant that calls `document` at module
// scope. Its plain variant is a lookup table that works in both, so the build resolves the plain
// one everywhere. The editor is an authoring tool with no byte budget, so the bigger table costs
// nothing a learner pays.
export default defineConfig({
  plugins: [vue()],
  resolve: {
    conditions: ['module', 'development|production'],
  },
  build: {
    target: 'es2022',
    sourcemap: true,
    minify: 'oxc',
    // One stylesheet for the whole editor, the form's tokens included, which the host imports as
    // `@webnubs/editor/style.css`.
    cssCodeSplit: false,
    lib: {
      entry: {
        editor: 'src/index.js',
        open: 'src/open/index.js',
        seam: 'src/seam.js',
      },
      formats: ['es'],
    },
    rollupOptions: {
      external: ['vue'],
      output: {
        // Full minification, asked of the bundler: Vite leaves codegen minification off for library ES
        // output (see `MINIFIER` in @webnubs/build-config). The source map keeps it debuggable.
        minify: true,
        // Licence comments of bundled libraries (`@license`, `/*!`) travel with the code.
        comments: { legal: true, annotation: false, jsdoc: false },
        entryFileNames: '[name].js',
        chunkFileNames: 'shared-[name].js',
        assetFileNames: (asset) => (asset.names?.some((name) => name.endsWith('.css')) ? 'editor.css' : '[name][extname]'),
      },
    },
  },
});
