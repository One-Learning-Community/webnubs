// Build configuration for the reference Ordering widget's module.
//
// This file carries an entry, a name, and a location, and nothing else. That emptiness is
// the design rather than an omission: `scripts/gate-determinism.mjs` builds this package
// twice and compares a hash per emitted file, and the thing under test is
// `@webnubs/build-config`, not a setting written down here. A `sourcemap`, a `target`, or a
// `minify` in this file would make a passing gate say only that two copies of a
// hand-written configuration agree with each other — which is true of any two copies and
// tells nobody anything about the factory a third party will actually install.
//
// THIS PACKAGE ENROLLED ITSELF IN THAT GATE BY THIS FILE EXISTING, and no gate edit was
// made. `findBuildConfigs()` walks the tree for `vite.config.js`, so a widget added to
// `widgets/` is covered from its first commit rather than from whenever somebody remembers
// to list it.
//
// ── AND ON THIS PACKAGE THAT ENROLMENT IS NOT YET VERIFIED, WHICH IS WRITTEN HERE RATHER
// THAN ONLY IN A SUMMARY NOBODY OPENS FROM AN EDITOR ──
//
// `scripts/gate-determinism.mjs` ends with `if (import.meta.main) main();`, and
// `import.meta.main` landed in Node 24.2.0. On the Node 22 this package was written under,
// that expression is `undefined`, so `pnpm gate:determinism` exits 0 in a fifth of a second
// having built, hashed and compared nothing. The coverage this file adds is therefore
// exactly the coverage that has not been checked, and this is the THIRD widget in this phase
// to carry that note — `widgets/short-answer/vite.config.js` carries the same one. A Node 24
// re-run is owed for all of them. An exit code of 0 from a script whose body never ran is not
// evidence of anything, and recording it as a pass would put a green tick against the one
// property a toolchain change invalidates.
//
// The factory is imported by its package specifier, not by a relative path. The relative
// import in `packages/conformance/fixtures/reference-lit-widget/1.0.0/vite.config.js` is a
// manifest-ownership workaround specific to that package (see its header); a workspace
// member declares `@webnubs/build-config` in its own devDependencies and resolves the bare
// specifier, which is also the shape a third party's project has.
//
// No `selfContained`, deliberately. This module externalises Lit and
// `@webnubs/widget-base`, which is what makes MODULE-001's one-copy-per-page property true:
// the host supplies both through an import map, so a page carrying ten widgets carries one
// copy of each rather than ten. Both are declared as PEER dependencies in this package's
// manifest for exactly that reason — a dependency is how a second copy of the substrate
// arrives, and two copies are two reactive-element identities on a page that looks like it
// is working.
//
// `custom-elements.json` beside this file is picked up by the factory's default and emitted
// into `dist` as a build output, so it is hashed into the same manifest as the module and
// cannot be swapped independently of it. It arrives with the element; the first build had only the two pure modules, which have no
// element and declare nothing.
import { createWidgetBuildConfig } from '@webnubs/build-config';

export default createWidgetBuildConfig({
  entry: 'src/index.js',
  name: 'webnubs-widget-ordering',
  root: import.meta.dirname,
});
