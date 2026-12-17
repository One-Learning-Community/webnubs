import { defaultClientConditions, defineConfig } from 'vite';

// The host tier's library build: one ES file a host fetches as a page entry
// point, and the second artefact in this repository that is neither a widget nor
// an application.
//
// WHY THIS PACKAGE NEEDS A BUILD, AND WHY THE REASON IS NOT THE PARSER'S. The
// model for this file is `packages/markdown/vite.config.js`, and its argument
// does NOT transfer. That package pulls 142 modules across nine direct
// dependencies, so serving raw source would need an import-map entry per
// transitive package and would break on the next transitive addition made by a
// dependency's patch release. This package names exactly one bare specifier
// across all fifteen of its source files —
// `@webnubs/protocol-types/state`, at `src/allocator.js:47` — and that module
// imports nothing of its own. On the parser's own criterion, one import-map
// entry would cover the viewer today. If the argument stopped there, this file
// would not exist.
//
// It does not stop there, and the reason is the SPECIFICATION rather than the
// module count. `spec/protocol/03-module-topology.md:38` defines a
// host-provided runtime module as "a module the host supplies to the page once,
// THAT A WIDGET IMPORTS BY BARE SPECIFIER, and that a widget does not include in
// its own bundle." No widget imports the viewer, and none ever could: the viewer
// is the party that verifies and mounts widgets, not a thing they call. So a
// host does not resolve this package through an import map at all — it loads it
// as an ENTRY POINT, by URL. A URL entry point needs no import map and no
// `exports` resolution. It needs one file that works when fetched.
//
// Serving raw `src/` instead would make three things a host's problem that
// nothing documents and nothing checks: copying sixteen files across two
// subdirectories with their relative layout intact; an import-map entry for
// `@webnubs/protocol-types/state`; and JSON MODULES —
// `import VIEWER_EN from './i18n/en.json' with { type: 'json' }` appears in
// three files, so the host would have to serve `Content-Type: application/json`
// correctly and sit above the JSON-modules browser floor, for a 1,355-byte
// catalogue. This build removes all three from the host contract permanently.
//
// WHY THERE IS NO IMPORT-MAP ENTRY, AND WHY THAT IS A CORRECTION RATHER THAN AN
// OMISSION. MODULE-023 obliges an import-map entry for members of the set
// defined above; MODULE-025 gates admission to that set on four conditions the
// viewer meets none of — "a plurality of widgets need it" is false at zero. So
// MODULE-023 does not reach `@webnubs/viewer`, and it does not reach
// `@webnubs/protocol-types/state` either. Publishing an entry for either would
// assert membership the specification withholds, and it would be counted by
// nothing: MODULE-028's copy count reads the version registries of actual
// members. That is exactly the "second unconsumed claim" failure
// that DIST-05 warns about. The entry is
// RETRACTED, not deferred.
//
// WHY `@webnubs/widget-base` STILL HAS NO BUILD, recorded here because this is
// the file a reader reaches when they ask why one half of the host tier got one.
// That package has zero runtime dependencies and names exactly one bare
// specifier in its whole reachable graph — `lit`, in `src/lit.js` alone — which
// MODULE-005 already obliges a host to supply and MODULE-023 already obliges an
// import-map entry for, so it costs a host ZERO additional entries. This is
// asserted rather than believed: `packages/widget-base/test/no-lit-in-main.test.js`
// walks the reachable graph from `src/index.js` and asserts the set of
// non-relative specifiers is `[]` — an enumerated empty set behind an
// anti-vacuity floor, on every `pnpm test`. And it is demonstrated rather than
// argued: `HOST_SUPPLIED_SPECIFIERS` in `packages/conformance/src/server.js:240`
// already serves that package and its `lit` subpath FROM SOURCE, so the suite a
// third party runs already proves the property. A build there would produce a
// second set of bytes to keep reproducible for no gain.
//
// THE TWO `/* @vite-ignore */` DYNAMIC IMPORTS MUST SURVIVE AS DYNAMIC IMPORTS
// OF A COMPUTED VALUE. `src/integrity.js:321` fetches widget bytes, digests
// them, builds a `Blob` from THE SAME buffer and imports the object URL;
// `src/blob-probe.js:68` imports a probe URL to name a CSP refusal once at boot.
// These are the project's central load-time guarantee. A build that statically
// resolved either — or a minifier that collapsed the indirection — would disable
// integrity verification WHILE EVERY OTHER TEST STAYED GREEN, which is the worst
// available failure shape and the reason this is stated in the configuration
// rather than left to the bundler's good behaviour.
// `packages/viewer/test/servable-artifact.test.js` is what makes their survival
// loud rather than assumed: it asserts over the emitted bytes that at least two
// `import(` call sites take a non-literal argument, with a planted-fixture case
// proving the scanner fires.
//
// WHY THIS DOES NOT CALL `createWidgetBuildConfig` from `@webnubs/build-config`,
// for the reason `packages/studio-editor/vite.config.js` and
// `packages/markdown/vite.config.js` both give about themselves: that factory
// encodes WIDGET semantics. It externalises the Lit substrate for MODULE-001's
// one-copy-per-page property, and it emits a `custom-elements.json` to be hashed
// into a manifest. The viewer defines no custom element at module scope —
// `src/register.js:260` defines inside a function — and has no element manifest
// to hash.
//
// UNLIKE `packages/studio-editor`, THIS ARTEFACT IS UNDER THE DETERMINISM GATE,
// and that is the correct outcome here rather than merely an accepted one.
// `scripts/gate-determinism.mjs` discovers build configurations by walking the
// tree for `vite.config.js`, so enrolment happens by this file existing — no
// registration step, nothing to forget. These bytes ARE what a host serves, so
// two builds of one commit disagreeing would falsify the
// manifest-pins-content-hashes claim directly rather than by analogy. The gate
// was run and its output READ on Node v24.19.0 rather than assumed: on Node 22
// it guards on `import.meta.main`, which is `undefined` there, so it exits 0
// having done nothing while looking green.
//
// NO BANNER, NO FOOTER, NO TIMESTAMP, NO `git describe`. A build stamp is the
// first thing to break reproducibility and the last thing anyone suspects,
// because it reads as provenance rather than as a bug. This is a repository-wide
// prohibition; it is restated here because these are bytes a host serves and a
// manifest hashes. The gate catches a stamp that VARIES between two runs within
// one second; it would pass a stamp that is stable today and different tomorrow.
// The built-bytes assertion is what catches that one.
export default defineConfig({
  resolve: {
    // Spread from `defaultClientConditions` rather than retyped, for the reason
    // `packages/markdown/vite.config.js` records at the same line: the default
    // set carries `development|production`, and a hand-written list that drops it
    // is how a build silently inherits every dependency's `development` exports —
    // the failure `widgets/flashcard/.size-limit.json` records as a ~50.7 kB
    // artefact that looks like the right one.
    conditions: [...defaultClientConditions],
  },
  build: {
    // The next three values are NAMED rather than inherited, for the reason
    // `@webnubs/build-config` gives where it names the same three: an inherited
    // default moves with the bundler version, and a moved default moves every
    // published hash with it — which is a change to content nobody edited.
    // es2022 also means no downlevel transformation, and a transform is a source
    // of output variation between toolchain versions.
    target: 'es2022',
    sourcemap: true,
    minify: 'oxc',
    lib: {
      // ONE ENTRY, because the package exports one root. There is no `math`-style
      // second entry here and there is no analogue for one: the parser split its
      // maths renderer out because that entry was 359 kB against 92 kB and every
      // byte of the difference was optional. Nothing in the viewer has that
      // shape — a host that loads the viewer loads all of it.
      entry: 'src/index.js',
      // One format, no exceptions. A second output format is a second set of
      // bytes to keep reproducible and a second way for a page to end up with two
      // copies of this module, and nothing in this protocol can load a non-ES
      // format from a pinned immutable URL anyway.
      formats: ['es'],
    },
    rollupOptions: {
      // NOTHING IS EXTERNAL, AND THAT IS THE ENTIRE POINT OF THIS BUILD.
      // `@webnubs/protocol-types/state` (1.3 kB of runtime) and
      // `src/i18n/en.json` (1,355 B) are bundled in. A host fetches one file with
      // no bare specifier left in it — which is the property that makes an import
      // map unnecessary rather than merely small, and it is asserted rather than
      // assumed: `test/servable-artifact.test.js` scans every emitted `.js` for
      // any specifier that does not begin with a dot and asserts the set is `[]`.
      //
      // This is the opposite of the widget build's `external`, and the two are not
      // in tension. A widget externalises what the host supplies; this IS the
      // host, so there is nobody above it to supply anything.
      external: [],
      output: {
        // Full minification, asked of the bundler: Vite leaves codegen minification off for library ES
        // output (see `MINIFIER` in @webnubs/build-config). The source map keeps it debuggable.
        minify: true,
        // Licence comments of bundled libraries (`@license`, `/*!`) travel with the code.
        comments: { legal: true, annotation: false, jsdoc: false },
        // Deterministic names, no content hashes, on an artefact that is already
        // pinned by content hash. A hash-suffixed name would be a second thing
        // that has to be stable across two builds, for no benefit — and it would
        // make the `./bundled` subpath in `package.json` unwritable, because the
        // manifest cannot name a file whose name is a build output.
        entryFileNames: 'index.js',
        // Named even though the build currently emits no shared chunk, on the
        // same reasoning: a name decided by a default is a name that moves with
        // the bundler version.
        chunkFileNames: 'shared-[name].js',
        assetFileNames: '[name][extname]',
      },
    },
  },
});
