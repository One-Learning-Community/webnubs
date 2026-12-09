// Build configuration for the reference Rating widget's module.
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
// to list it. The enrolment is verified in `test/browser-include-mirror.test.js`'s sibling
// task rather than assumed, because a gate that silently skips a package reports the same
// green as a gate that checked it.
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
// cannot be swapped independently of it.
import { createWidgetBuildConfig } from '@webnubs/build-config';

export default createWidgetBuildConfig({
  entry: 'src/index.js',
  name: 'webnubs-widget-rating',
  root: import.meta.dirname,
});
