// Build configuration for the vanilla reference widget, pinned build 1.0.0.
//
// An entry, a name, and a location. Nothing else, for the reason its Lit twin's
// configuration gives: the determinism gate builds this fixture twice and compares the
// bytes, and the thing under test is `@webnubs/build-config` rather than a setting written
// down here.
//
// No `selfContained`, and no externals actually apply to this module, because it imports
// nothing at all. The configuration exists anyway so that the determinism gate discovers,
// builds and hashes this artefact exactly like every other one — an artefact the gate does
// not build is an artefact whose reproducibility nobody has checked, and it is worse than
// an unchecked artefact because the gate goes green over it.
//
// The factory is imported by relative path rather than by the `@webnubs/build-config`
// specifier. Resolving the bare specifier would mean adding a dependency to
// `packages/conformance/package.json`, and that manifest is owned by one plan precisely so
// same-wave plans cannot collide on it. The module is identical either way, and this file
// is build-time only — the conformance harness serves `index.js` directly and never loads
// this.
//
// This file is a build configuration and not part of the widget. The widget's zero-import
// property is a property of `index.js`, which is where the assertion looks and where it
// belongs: what a stranger copies is the module, and a stranger copying the module inherits
// nothing from this directory.
import { createWidgetBuildConfig } from '../../../../build-config/index.js';

export default createWidgetBuildConfig({
  entry: 'index.js',
  name: 'reference-vanilla-widget-1.0.0',
  root: import.meta.dirname,
});
