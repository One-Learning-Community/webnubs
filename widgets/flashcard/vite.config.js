// Build configuration for the reference Flashcard widget's module.
//
// This file carries an entry, a name, and a location, and nothing else. That emptiness is
// the design rather than an omission: `scripts/gate-determinism.mjs` builds this package
// twice and compares a hash per emitted file, and the thing under test is
// `@webnubs/build-config`, not a setting written down here. A sourcemap flag, a build
// target, or a minifier choice in this file would make a passing gate say only that two
// copies of a hand-written configuration agree with each other — which is true of any two
// copies and tells nobody anything about the factory a third party will actually install.
//
// THIS FILE IS `widgets/mcq/vite.config.js` WITH THE NOUN CHANGED, AND THE HEADER IS
// TRANSCRIBED RATHER THAN DROPPED. A copied configuration that keeps the seven lines and
// discards the twenty-seven has removed the only thing standing between the next reader and
// "this file is basically empty, let me tidy it up by adding the settings the other widgets
// obviously need". The emptiness has to keep arguing for itself in every copy of it.
//
// The factory is imported by its package specifier, not by a relative path. The relative
// import in `packages/conformance/fixtures/reference-lit-widget/1.0.0/vite.config.js` is a
// manifest-ownership workaround specific to that package (see its header); a workspace
// member declares `@webnubs/build-config` in its own devDependencies and resolves the bare
// specifier, which is also the shape a third party's project has.
//
// Nothing here asks for a self-contained build, deliberately. This module externalises Lit
// and `@webnubs/widget-base`, which is what makes MODULE-001's one-copy-per-page property
// true: the host supplies both through an import map, so a page carrying ten widgets carries
// one copy of each rather than ten. Both are declared as PEER dependencies in this package's
// manifest for exactly that reason — a dependency is how a second copy of the substrate
// arrives, and two copies are two reactive-element identities on a page that looks like it
// is working.
//
// `custom-elements.json` beside this file is picked up by the factory's default and emitted
// into `dist` as a build output, so it is hashed into the same manifest as the module and
// cannot be swapped independently of it. It does not exist yet; the factory treats an absent
// one as nothing to emit rather than as an error, so this package builds before its manifest
// is written and gains the emitted asset the moment it is.
//
// The output module path is `dist/webnubs-widget-flashcard.js`, derived from `name` below.
// That exact string is referenced by the size budget, the single-chunk test and the
// conformance specification, so it is fixed here and changing `name` changes all four.
import { createWidgetBuildConfig } from '@webnubs/build-config';

export default createWidgetBuildConfig({
  entry: 'src/index.js',
  name: 'webnubs-widget-flashcard',
  root: import.meta.dirname,
});
