// Build configuration for the reference Container widget's module.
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
// ── AND ON THIS PACKAGE THE ENROLMENT IS VERIFIED, WHICH IS THE FOURTH OCCURRENCE OF THIS
// ── NOTE AND THE FIRST THAT CAN END IT ──
//
// `scripts/gate-determinism.mjs` ends with `if (import.meta.main) main();`, and
// `import.meta.main` landed in Node 24.2.0. On Node 22 that expression is `undefined`, so
// `pnpm gate:determinism` exits 0 in a fifth of a second having built, hashed and compared
// nothing — and an exit code of 0 from a script whose body never ran is not evidence of
// anything. `widgets/short-answer/vite.config.js` and `widgets/ordering/vite.config.js` both
// carry that note against a Node 22 shell and both are owed a re-run.
//
// THIS PACKAGE'S FIRST BUILD RAN ON NODE v24.19.0 AND THE GATE EXECUTED. The file count it
// reported rose from the count before this package existed, so
// the rise is a measurement rather than an assertion that the gate covered anything. A run
// finishing in under a second is still the Node 22 no-op and should be read as one.
//
// The factory is imported by its package specifier, not by a relative path. A workspace
// member declares `@webnubs/build-config` in its own devDependencies and resolves the bare
// specifier, which is also the shape a third party's project has.
//
// No `selfContained`, deliberately. This module externalises Lit and
// `@webnubs/widget-base`, which is what makes MODULE-001's one-copy-per-page property true:
// the host supplies both through an import map, so a page carrying a container and its
// children carries one copy of each rather than one per widget. Both are declared as PEER
// dependencies in this package's manifest for exactly that reason — a dependency is how a
// second copy of the substrate arrives, and two copies are two reactive-element identities
// on a page that looks like it is working. On this package that is not a general argument:
// a container and its children are on ONE page by construction, so a container that bundled
// the substrate would guarantee the duplication rather than merely risk it.
import { createWidgetBuildConfig } from '@webnubs/build-config';

export default createWidgetBuildConfig({
  entry: 'src/index.js',
  name: 'webnubs-widget-container',
  root: import.meta.dirname,
});
