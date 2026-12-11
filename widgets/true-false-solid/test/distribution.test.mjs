// webnubs-true-false-solid's distribution suite: the kit's checks, three-engine conformance and the
// configured A11Y-020 grade. Every obligation lives in `@webnubs/nub-kit/checks`, so this file
// is one call. `demoConfig` is the config the configured grade mounts the nub with: keep it
// valid against `form-schema.json`, and make it exercise what the nub renders.
//
// Run after `vite build`, as the `test` script does. `NUB_ENGINES=chromium` narrows the
// engines while iterating; the full run is all three.
import { describeNubDistribution } from '@webnubs/nub-kit/checks';

describeNubDistribution({
  dir: new URL('..', import.meta.url),
  // The same config plan 04 seeds as grout-host's `true-false-demo`, byte for byte.
  demoConfig: {
    statement: 'Water boils at **100 °C** at sea level.',
    answer: true,
    trueFeedback:
      'Right. At sea level, air pressure sets the boiling point of pure water at 100 °C.',
    falseFeedback:
      'It is true. At sea level pure water boils at 100 °C; the boiling point falls as altitude rises.',
    maxAttempts: 2,
  },
});
