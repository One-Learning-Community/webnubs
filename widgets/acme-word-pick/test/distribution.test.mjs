// acme-word-pick's distribution suite: the kit's checks, three-engine conformance and the
// configured A11Y-020 grade. Every obligation lives in `@webnubs/nub-kit/checks`, so this file
// is one call. The configured grade mounts the nub with `examples/default.json`'s config: keep
// it valid against `form-schema.json`, and make it exercise what the nub renders. Every other
// file in `examples/` is checked against the schema too.
//
// Run after `vite build`, as the `test` script does. `NUB_ENGINES=chromium` narrows the
// engines while iterating; the full run is all three.
import { describeNubDistribution } from '@webnubs/nub-kit/checks';

describeNubDistribution({ dir: new URL('..', import.meta.url) });
