import { defaultClientConditions, defineConfig } from 'vite';

// The parser's library build: three ES files a host can serve from a pinned
// immutable URL, and the first artefact in this repository that is neither a
// widget nor an application.
//
// WHY THIS PACKAGE NEEDS A BUILD AT ALL, when `@webnubs/widget-base` does not.
// The substrate package has no runtime dependency, so a host can serve its `src`
// verbatim and the import map needs one entry. This package pulls 142 modules
// across nine direct dependencies — micromark, mdast-util-from-markdown, three
// GFM syntax extensions, their three tree-building counterparts, and the maths
// renderer. Serving raw source would need an import-map entry per transitive
// package, and it would break on the next transitive addition made by a
// dependency's patch release. That is not a host contract anybody can hold. So
// the artefact a host serves is a build, with nothing bare left in it.
//
// It deliberately does NOT call `createWidgetBuildConfig` from
// `@webnubs/build-config`, for the reason `packages/studio-editor/vite.config.js`
// gives about itself: that factory encodes *widget* semantics — it externalises
// the Lit substrate for MODULE-001's one-copy-per-page property and it emits a
// `custom-elements.json` to be hashed into a manifest. This package defines no
// custom element and has no element manifest to hash.
//
// ONE INVERSION OF THAT PRECEDENT, AND IT IS THE IMPORTANT ONE. The studio
// editor's header says it is not published to a pinned immutable URL and is not
// covered by the determinism gate. The first half is still true of the editor;
// the second half is not true of anything, because `scripts/gate-determinism.mjs`
// discovers build configurations by walking the tree for `vite.config.js` and
// therefore already builds the editor twice and diffs it. Whatever the intent
// was, the mechanism is a tree walk — verified by listing what the walk matches
// before this file was added. So this configuration is enrolled in the gate by
// existing, which is the correct outcome here and not merely an accepted one:
// these bytes ARE what a host serves and what a manifest hashes, so two builds
// of one commit disagreeing would falsify the manifest-pins-content-hashes
// claim directly rather than by analogy.
//
// WHY `math` IS ITS OWN ENTRY. `dist/math.js` is 359 kB raw against
// `dist/parse.js`'s 92 kB, and every byte of the difference is the maths
// renderer. Folding the three entry points into one artefact would put that on
// every page that renders any Markdown at all, including the pages — every page
// that exists today — where nothing imports `@webnubs/markdown/math`. A host
// that wants math opts into a second file. `dist/parse.js` is asserted to
// contain no occurrence of the string `katex`, so the separation is checked
// rather than intended.
//
// NO BANNER, NO FOOTER, NO TIMESTAMP, NO `git describe`. A build stamp is the
// first thing to break reproducibility and the last thing anyone suspects,
// because it reads as provenance rather than as a bug. This is a repository-wide
// prohibition; it is restated here because this is the first build config where
// breaking it would change a published hash.
//
// NO, THE NINE RUNTIME DEPENDENCIES CANNOT BECOME `devDependencies` NOW THAT
// THIS BUILD EXISTS. That is the obvious next thought on reading the above —
// `dist/` is pre-bundled, so surely nothing needs them at install time — and it
// is wrong for a reason the build cannot show you. It was measured rather than
// argued [2026-08-22]:
//
//   demoted all nine, packed, `npm install` into an empty directory
//     → 1 package installed instead of 51
//     → `import '@webnubs/markdown'` in Node throws
//        ERR_MODULE_NOT_FOUND: Cannot find package 'mdast-util-from-markdown'
//        imported from .../@webnubs/markdown/src/parse.js
//     → `import './node_modules/@webnubs/markdown/dist/parse.js'` still works
//
// The `exports` map below is why. `browser` resolves `dist/`, but `default`
// resolves `src/`, and `default` is the condition Node takes — which is the
// condition `packages/content-validate` and `packages/studio-editor` take, and
// the condition any published consumer doing server-side validation takes.
// Those bare imports in `src/parse.js` are real at install time for them.
// Pre-bundling `dist/` removes the install graph for browser consumers only,
// and this package serves both.
//
// Per dependency: seven are imported directly by `src/parse.js`, which is the
// `.` subpath's `default` target. `katex` is imported directly by `src/math.js`,
// which is the `./math` subpath's `default` target and which does import cleanly
// in bare Node — the renderer only reaches for a DOM when it is called, so
// reading `KATEX_OPTIONS` from Node is a legitimate thing a consumer can do, and
// it was verified to work from the packed tarball. `micromark` is imported by no
// source file here, and it still stays: it is an exact pin at 4.0.2, and
// `src/tiers.js`'s header cites that exact version's `lib/create-tokenizer.js`
// as the verified basis for the disable mechanism the whole subset rests on.
// Dropping it would hand the resolved version to `mdast-util-from-markdown`'s
// `^4.0.0` range and silently invalidate that verification — a supply-chain
// loosening dressed as a supply-chain improvement.
export default defineConfig({
  resolve: {
    // THE DEFAULT CLIENT CONDITIONS, STATED RATHER THAN INHERITED, BECAUSE THIS
    // LINE IS A DECISION AND NOT A DEFAULT. Whoever reads this next is very
    // likely reading it because they found what is described below and assumed
    // nobody had noticed.
    //
    // WHAT IS IN THE ARTEFACT. Under these conditions
    // `decode-named-character-reference@1.3.0` resolves its `browser` key to
    // `index.dom.js`, which decodes a named character reference by assigning the
    // markup string `'&' + name + ';'` to `innerHTML` on a detached `<i>` and
    // reading `textContent` back. So `dist/parse.js` contains one `innerHTML`
    // write and reads `document` at module scope. The same package ships a
    // `default` file that does the identical job from the `character-entities`
    // lookup table with no DOM and no markup string, reachable by adding
    // `worker` to the conditions here — that package declares `convex`, `deno`,
    // `edge-light`, `react-native`, `worker` and `workerd` ahead of `browser`,
    // so one added condition redirects it and nothing else. It was tried. It
    // works. It is not what this file does, and the rest of this comment is why.
    //
    // WHAT THE SINK IS AND IS NOT. It is not reachable by author content.
    // micromark hands that function the body of a character-reference construct,
    // which its tokenizer constrains to alphanumerics, so the string assigned can
    // never contain `<`, a quote, or anything that parses as a tag. Calling it an
    // injection vector would be alarmism. It is still a markup-string sink in
    // bytes this repository serves, and `src/math.js` argues at length that the
    // maths renderer contains none — with `test/katex-surface.test.js` re-running
    // that inspection every test run. A later audit applying the same standard
    // here will fire, and it should.
    //
    // WHY IT STAYS ANYWAY, MEASURED [2026-08-22, brotli, this commit]:
    //
    //   artefact                     browser/DOM   worker/table      delta
    //   dist/parse.js                   18,356 B       28,271 B    +9,915 B
    //   flashcard bundle                35,780 B       45,784 B   +10,004 B
    //   mcq bundle                      38,247 B       48,212 B    +9,965 B
    //
    // The budgets are 37,500 B and 40,000 B. The DOM column passes both and is
    // BELOW the pre-existing baselines of 36,522 and 38,958 — this build makes
    // both widgets slightly smaller. The table column exceeds both by ~8 kB and
    // would require raising two `.size-limit.json` budgets that this plan does
    // not own and whose own prose forbids raising without an attribution table.
    // 18,356 B is also, to within 64 bytes, the 18,292 B figure the phase's
    // research used to compute the whole per-page argument for externalising
    // this package; the table variant falsifies that arithmetic.
    //
    // AND THE SINK IS NOT NEW. Every widget bundle in this repository already
    // contains that exact `innerHTML` write and has since the parser was first
    // bundled — verified by inspecting the built widget modules before this
    // config existed. Taking the DOM variant here changes nothing about what a
    // page executes. Taking the table variant would be a genuine improvement
    // bought with ~10 kB on every page, two budget raises outside this plan's
    // scope, and a contradiction of the numbers the phase was planned against.
    // That is a trade for whoever owns the phase, not for this file.
    //
    // WHERE IT SHOULD BE DECIDED. The plan that externalises `@webnubs/markdown`
    // from widget bundles removes ~28 kB from each widget, at which point the
    // ~10 kB is affordable and the budgets are being rewritten anyway. That is
    // the cheap moment to switch, and switching is this one line.
    //
    // ONE CONSEQUENCE TO KNOW ABOUT NOW: `dist/parse.js` cannot be imported
    // where there is no DOM. `await import('./dist/parse.js')` in bare Node
    // throws `ReferenceError: document is not defined` at module scope, before
    // any export is reached. That is why the version registry below is verified
    // against the built bytes and under a DOM rather than by importing the file
    // in Node.
    //
    // Spread from `defaultClientConditions` rather than retyped: the default set
    // carries `development|production`, and a hand-written list that drops it is
    // how a build silently inherits every dependency's `development` exports —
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
      // The object form, not the array form, and not three configs. Rollup is
      // run ONCE over all three entry points, which is what lets it decide the
      // chunk graph across them; three separate passes could not, and would
      // duplicate any module two entries share. The keys are the output stems.
      entry: {
        parse: 'src/parse.js',
        tiers: 'src/tiers.js',
        math: 'src/math.js',
      },
      // One format, no exceptions. A second output format is a second set of
      // bytes to keep reproducible and a second way for a page to end up with
      // two copies of this module, and nothing in this protocol can load a
      // non-ES format from a pinned immutable URL anyway.
      formats: ['es'],
    },
    rollupOptions: {
      // NOTHING IS EXTERNAL, AND THAT IS THE ENTIRE POINT OF THIS BUILD. The
      // nine npm dependencies are bundled in. A host serves one file per entry
      // with no bare specifier left in it, which is the property that makes an
      // import map with three entries sufficient — and it is asserted, not
      // assumed: the acceptance check scans the emitted bytes for any `from`
      // clause whose target does not begin with a dot.
      //
      // This is the opposite of the widget build's `external`, and the two are
      // not in tension. A widget externalises what the host supplies; this IS
      // what the host supplies, so there is nobody above it to supply anything.
      external: [],
      output: {
        // Full minification, asked of the bundler: Vite leaves codegen minification off for library ES
        // output (see `MINIFIER` in @webnubs/build-config). The source map keeps it debuggable.
        minify: true,
        // Licence comments of bundled libraries (`@license`, `/*!`) travel with the code.
        comments: { legal: true, annotation: false, jsdoc: false },
        entryFileNames: '[name].js',
        // Deterministic, and named even though the build currently emits no
        // shared chunk — see the paragraph below. A hash-suffixed chunk name
        // would be a second thing that has to be stable across two builds, for
        // no benefit on an artefact that is already pinned by content hash.
        chunkFileNames: 'shared-[name].js',
      },
    },
  },
});

// THE FROZEN TIER ARRAYS EXIST EXACTLY ONCE, AND THIS PARAGRAPH IS WHY THAT IS
// TRUE RATHER THAN LUCKY.
//
// `src/parse.js` imports `BLOCK_TIER_DISABLE` and `INLINE_TIER_DISABLE` from
// `./tiers.js`, and `./tiers.js` is also a declared entry. The failure this
// invites is a build that inlines the tier module into `parse.js` and ALSO emits
// it as `tiers.js`: two frozen arrays with equal contents and unequal identity,
// so a caller holding one and a caller holding the other compare unequal for a
// reason nothing in either source file explains. The phase's research predicted
// exactly that from a two-entry probe, and named two ways out — let the module
// be inlined and have `dist/tiers.js` re-export from a shared chunk, or mark the
// relative import external so `dist/parse.js` reaches its sibling.
//
// NEITHER WAS NEEDED, and the decision is recorded here as a MEASUREMENT rather
// than as a preference. Rolldown does not inline a module that is itself an
// entry point: run against these three entries it emitted
// `import { ... } from "./tiers.js"` at the head of `dist/parse.js`, no shared
// chunk at all, and a 444-byte `dist/tiers.js` holding the only copy. So the
// served set has one tier module, reached by both importers as a relative
// sibling, and the identity property falls out of the entry declaration.
//
// What a future reader must not do is treat that as a guarantee of the option
// above rather than of the bundler. If `tiers` were ever dropped as an entry, or
// if a bundler change began inlining entry modules, `dist/parse.js` would grow
// its own frozen copy and NOTHING IN THIS CONFIGURATION WOULD SAY SO. The check
// that makes it loud is a built-bytes assertion, and it is owned by the plan
// that introduces `packages/markdown/test/registry-in-built-bytes.test.js`.
// Until then, the guard is this comment.
