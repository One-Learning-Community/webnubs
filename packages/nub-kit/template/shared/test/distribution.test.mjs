// __NUB_NAME__'s distribution suite: the kit's checks, three-engine conformance and the
// configured A11Y-020 grade. Every obligation lives in `@webnubs/nub-kit/checks`, so this file
// is one call. `demoConfig` is the config the configured grade mounts the nub with: keep it
// valid against `form-schema.json`, and make it exercise what the nub renders.
//
// Run after `vite build`, as the `test` script does. `NUB_ENGINES=chromium` narrows the
// engines while iterating; the full run is all three.
import { describeNubDistribution } from '@webnubs/nub-kit/checks';

describeNubDistribution({
  dir: new URL('..', import.meta.url),
  demoConfig: { statement: 'Read the **safety notes** before you begin.' },
});
