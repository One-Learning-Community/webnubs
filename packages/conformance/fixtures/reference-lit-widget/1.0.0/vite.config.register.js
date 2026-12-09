// Build configuration for the Lit reference widget's registration sidecar, pinned build
// 1.0.0.
//
// TWO CONFIGURATIONS IN ONE DIRECTORY IS DELIBERATE, AND A READER WHO FINDS THEM WILL
// OTHERWISE ASSUME ONE IS A MISTAKE. They are D-13's two deployment stories, and each is
// wrong for the other's job.
//
// `vite.config.js` builds the main module and externalises Lit and the substrate. That is
// what content references, it is loaded by a host, and one copy of each per page is what
// MODULE-001 and MODULE-006 ask for — a page carrying ten widgets carries one Lit, not
// ten, and one set of the substrate's frozen constants rather than ten sets that compare
// unequal to each other.
//
// This one builds the sidecar and bundles everything. That is what an author drops on a
// bare HTML page, and it has to work with no import map and no build step, which is what
// keeps STANDALONE-001's "no configuration" promise literally true rather than nearly
// true. An author who had to hand-write an import map with integrity hashes before a
// widget would render has been given a build step by another name.
//
// WHY BUNDLING THE SUBSTRATE HERE DOES NOT VIOLATE THE ONE-COPY PROPERTY, since the
// tension is real: STANDALONE-010 already requires content to reference the main module
// and never the sidecar, so no page ever loads both. The resolution lives in the
// specification rather than in this file's discretion — this file is allowed to bundle
// because a normative requirement elsewhere guarantees the artefact it produces is never
// on a page beside the one that externalises. Change that requirement and this
// configuration becomes wrong; nothing here is a local judgement call.
//
// The self-contained switch below is a named boolean rather than an empty external array,
// because an empty array in a caller reads like an oversight and would be "fixed" by the
// next reader — who would be restoring the defaults a deployment story depends on being
// absent.
//
// `emptyOutDir: false` is not tidiness and is not optional. The determinism gate builds
// every discovered configuration in sorted order, and `vite.config.js` sorts before
// `vite.config.register.js`, so a sidecar left on the factory's default would delete the
// main artefact it was built beside — and the gate's comparison would then succeed over
// half the output while reporting green. The other obligation the gate's own comment
// records is that the output directory stays `dist`, which it does: only that name is
// snapshotted and hashed.

import path from 'node:path';

// The factory is imported by relative path for the reason its sibling configuration gives:
// resolving the bare specifier would mean adding a dependency to
// `packages/conformance/package.json`, and that manifest is owned by one plan precisely so
// same-wave plans cannot collide on it.
import { createWidgetBuildConfig } from '../../../../build-config/index.js';

// The substrate, located rather than resolved.
//
// A self-contained build has to actually resolve what it bundles, and `@webnubs/widget-base`
// is not resolvable from this directory: these fixtures are not workspace members, so pnpm
// links nothing into them, and the package is reachable only through the workspace. The
// main module never hits this because it externalises the specifier and a bundler never
// resolves an external one.
//
// Aliasing to the source path is the same trade the factory import above makes, and for the
// same reason — the module reached is byte-identical either way, and the alternative is an
// entry in a manifest another plan owns plus a lockfile change to go with it. The two
// entries are ordered most-specific-first, because a string alias also matches the
// sub-paths beneath it.
const WIDGET_BASE_SRC = path.resolve(import.meta.dirname, '../../../../widget-base/src');

const config = createWidgetBuildConfig({
  entry: 'register.js',
  name: 'reference-lit-widget-register-1.0.0',
  root: import.meta.dirname,
  selfContained: true,
  overrides: { emptyOutDir: false },
});

export default {
  ...config,
  resolve: {
    alias: [
      { find: '@webnubs/widget-base/lit', replacement: path.join(WIDGET_BASE_SRC, 'lit.js') },
      { find: '@webnubs/widget-base', replacement: path.join(WIDGET_BASE_SRC, 'index.js') },
    ],
  },
};
