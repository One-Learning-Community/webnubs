// Build configuration for the trivial fixture, pinned build 1.0.0.
//
// This file carries an entry, a name, and a location, and nothing else. That
// emptiness is the design: the determinism gate builds this fixture twice and
// compares the bytes, and the thing being tested is `@webnubs/build-config`, not
// a setting written down here. A `sourcemap` or a `target` in this file would
// make a passing gate say only that two copies of a hand-written configuration
// agree with each other.
//
// The sibling directory holds build 1.1.0 with an all-but-identical file. Two
// nearly identical configurations is the correct shape here for the same reason.
//
// The factory is imported by relative path rather than by the
// `@webnubs/build-config` specifier. Resolving the bare specifier would mean
// adding a dependency to `packages/conformance/package.json`, and that manifest
// is owned by one plan precisely so same-wave plans cannot collide on it. The
// module is identical either way, and this file is build-time only — the
// conformance harness serves `index.js` directly and never loads this.
import { createWidgetBuildConfig } from '../../../../build-config/index.js';

export default createWidgetBuildConfig({
  entry: 'index.js',
  name: 'trivial-widget-1.0.0',
  root: import.meta.dirname,
});
