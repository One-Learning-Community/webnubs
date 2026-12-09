// Build configuration for the Lit reference widget's main module, pinned build 1.0.0.
//
// This file carries an entry, a name, and a location, and nothing else. That emptiness is
// the design: the determinism gate builds this fixture twice and compares the bytes, and
// the thing being tested is `@webnubs/build-config`, not a setting written down here. A
// `sourcemap` or a `target` in this file would make a passing gate say only that two
// copies of a hand-written configuration agree with each other.
//
// No `selfContained`, deliberately. The main module externalises Lit and
// `@webnubs/widget-base`, which is what makes MODULE-001's one-copy-per-page property
// true: a host supplies both through an import map, and a page carrying ten widgets
// carries one copy of each rather than ten. The sibling `vite.config.register.js` is the
// other half of that story and explains the split in full.
//
// The factory is imported by relative path rather than by the `@webnubs/build-config`
// specifier. Resolving the bare specifier would mean adding a dependency to
// `packages/conformance/package.json`, and that manifest is owned by one plan precisely so
// same-wave plans cannot collide on it. The module is identical either way, and this file
// is build-time only — the conformance harness serves `index.js` directly and never loads
// this.
import { createWidgetBuildConfig } from '../../../../build-config/index.js';

export default createWidgetBuildConfig({
  entry: 'index.js',
  name: 'reference-lit-widget-1.0.0',
  root: import.meta.dirname,
});
