import { defineConfig } from 'vite';

// An ordinary application build, and the emptiness is the design.
//
// IT EXTERNALISES NOTHING FROM ITS OWN GRAPH — the viewer and the adapter are bundled into
// the page, because this IS the host application and there is nobody above it to supply
// anything. What it does NOT bundle is the widget module and the substrate that module
// imports: those are artifacts under `public/`, produced by `scripts/prepare-artifacts.mjs`
// and reached over the network, because a viewer that imported a widget would not be
// verifying anything.
//
// `base: './'` FOR THE REASON `apps/studio-harness/vite.config.js` GIVES AT LENGTH: Vite's
// default emits absolute `/assets/…` references, which is a claim that this application owns
// the whole of an origin. It does not, and the import map in `index.html` is relative for
// the same reason — a build that only works at the root of a host is a build nobody can
// serve under a prefix.
export default defineConfig({
  base: './',
  build: {
    target: 'es2022',
    outDir: 'dist',
    rollupOptions: {
      // TWO PAGES, AND THE SECOND ONE IS NOT A DEMONSTRATION. `index.html` renders the deck;
      // `host-conformance.html` mounts the Grout host conformance probe so that
      // `packages/conformance`'s host tier can grade THIS APPLICATION rather than a fixture
      // the suite wrote for itself. Both are named explicitly because Vite's default input is
      // index.html alone, and a page absent from this list is a page that builds in dev and
      // is missing from `dist` — which would present as the tier finding nothing to grade.
      input: {
        index: 'index.html',
        'host-conformance': 'host-conformance.html',
      },
    },
    // Published alongside, on the widget build's own reasoning: an artifact you cannot
    // debug is a support burden, and this one exists to be looked at.
    sourcemap: true,
    // Named rather than inherited. An inherited default moves with the bundler version,
    // and a moved default moves the output with it.
    minify: 'oxc',
  },
});
