import { defineConfig } from 'vite';
import vue from '@vitejs/plugin-vue';

// The studio's library build: the component entry, built by the bundler that
// actually ships, so what a studio page costs can be read off it when anyone asks.
// There is no byte budget on it; the studio is an authoring tool, and the budgets
// that protect learners are the widgets'.
//
// It deliberately does NOT call `createWidgetBuildConfig` from
// `@webnubs/build-config`, and the reason is worth stating because reusing it
// would look like the tidier choice. That factory encodes *widget* semantics: it
// externalises the Lit substrate for MODULE-001's one-copy-per-page property, it
// emits a `custom-elements.json` to be hashed into a manifest, and every setting
// in it is a determinism claim that `scripts/gate-determinism.mjs` makes true.
// The studio editor is none of those things — it defines no custom element, it is
// not published to a pinned immutable URL, and it is not covered by the
// determinism gate. Inheriting the factory would make it claim all three.
//
// What is copied from that factory rather than invented here: ES-only output, the
// es2022 target, published source maps, and no banner or footer. The first three
// are the plan's requirements; the fourth is a repository-wide prohibition,
// because a build stamp is the first thing to break reproducibility and the last
// thing anyone suspects.
export default defineConfig({
  plugins: [vue()],
  build: {
    target: 'es2022',
    sourcemap: true,
    // Named rather than inherited, for the reason `@webnubs/build-config` gives:
    // an inherited default moves with the bundler version, and the output with it.
    minify: 'oxc',
    lib: {
      // `src/components.js`, and this is the moment `size/entry.js` was deleted.
      //
      // That file existed because the size had to be measured against something
      // and the barrel did not yet reach the render library. An earlier change recorded its
      // deletion criterion as "when the barrel imports `FormKitSchema` transitively"
      // — which was UNREACHABLE AS WRITTEN, because the layout adapter must not
      // import the view framework and `test/no-plugin-nodes.test.js` now enforces
      // that. An earlier change spotted the contradiction and left it for whoever arrived with
      // the first component.
      //
      // The real criterion was the arrival of an entry that legitimately imports the
      // render library, and this plan is it: `src/components.js` pulls in the form
      // root, which pulls in `FormKitSchema`. So the measured entry is now a
      // published entry, the build measures what actually ships, and
      // there is no second answer to the same question.
      entry: 'src/components.js',
      formats: ['es'],
      fileName: () => 'studio-editor.js',
    },
    rollupOptions: {
      // Vue is externalised for exactly the reason Lit is in the widget build,
      // and it is the same failure with a different framework's name on it: the
      // editor is embedded by a host application that owns the Vue instance, so
      // a bundled copy would give the page two reactivity systems. A custom
      // element bound by one and observed by the other stops updating on a page
      // that otherwise looks like it is working.
      //
      // The sub-path pattern rather than an exhaustive list: `vue/dist/*`,
      // `vue/jsx-runtime` and whatever the next minor adds all have to be
      // covered, and a stale list fails open — it bundles a copy rather than
      // erroring.
      external: ['vue', /^vue\/.+/],
      output: {
        // Full minification, asked of the bundler: Vite leaves codegen minification off for library ES
        // output (see `MINIFIER` in @webnubs/build-config). The source map keeps it debuggable.
        minify: true,
        // Licence comments of bundled libraries (`@license`, `/*!`) travel with the code.
        comments: { legal: true, annotation: false, jsdoc: false },
        entryFileNames: 'studio-editor.js',
        chunkFileNames: '[name].js',
        assetFileNames: '[name][extname]',
      },
    },
  },
});
