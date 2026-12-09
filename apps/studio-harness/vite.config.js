import { defineConfig } from 'vite';
import vue from '@vitejs/plugin-vue';

// An ordinary application build. It EXTERNALISES NOTHING, and the difference from
// `packages/studio-editor/vite.config.js` is the difference between a library and an
// application: the editor externalises Vue because a host application owns the Vue
// instance and two resolved copies are two reactivity systems. This IS that host
// application. There is nobody above it to supply anything, so everything it needs is in
// the output.
//
// IT EMITS TO `dist` BECAUSE THE EARLIER CHANGE'S GATES SERVE THAT DIRECTORY BY PATH. Changing
// the output directory here breaks a gate somewhere else, silently, by serving an empty
// path — so it is named rather than defaulted.
//
// `isCustomElement` IS NOT OPTIONAL AND ITS ABSENCE FAILS QUIETLY. A `custom` field
// renders a third-party element by tag name, and without this the compiler treats an
// unrecognised hyphenated tag as a component it should resolve — which produces a
// console warning at build time and, at runtime, a component that resolves to nothing
// where the widget's own control should be. The predicate is a NAME SHAPE rather than a
// list: the studio's registry is what decides which tags may actually be mounted
// (AUTHORING-002), and duplicating that decision here would be a second answer to a
// security question that already has one.
export default defineConfig({
  // RELATIVE, SO THE BUILD IS RELOCATABLE, AND THAT IS A REQUIREMENT RATHER THAN A
  // preference. Vite's default emits `/assets/…` into index.html, which is an absolute
  // path and therefore a claim that this application is the whole of an origin. The
  // conformance suite serves it under a prefix — it has to, because the suite's own
  // harness document already owns `/` — and every asset reference would 404 with the
  // document loading fine, which is the worst shape of failure available here: a blank
  // page, no request for the bundle, and a policy-violation collector reporting an empty
  // array because nothing ever ran. `./` makes the emitted references resolve against
  // the document's own directory, so the same bytes serve from `/app/` here, from a
  // subdirectory on a static host, and from the filesystem.
  base: './',
  plugins: [
    vue({
      template: {
        compilerOptions: {
          isCustomElement: (tag) => tag.includes('-') && !tag.startsWith('Wn'),
        },
      },
    }),
  ],
  build: {
    target: 'es2022',
    outDir: 'dist',
    // Published alongside, for the reason the widget build gives: an artifact you
    // cannot debug is a support burden.
    sourcemap: true,
    // Named rather than inherited. An inherited default moves with the bundler version,
    // and a moved default moves the output with it.
    minify: 'oxc',
  },
});
