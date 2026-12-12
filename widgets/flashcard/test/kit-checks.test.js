// The kit's static checks, the ones every kit-made widget's distribution test runs, applied to
// this widget: its schema bounds required text, its catalogs are flat maps of strings, its
// examples are valid. Conformance is run for it by the repo's own suite, so only these, and not
// the one asking for examples/default.json: that file is what the kit's configured grade mounts,
// and this widget isn't graded that way.
import { describe, expect, it } from 'vitest';

import { staticChecks } from '@webnubs/nub-kit/checks';

describe("the kit's static checks", () => {
  const checks = staticChecks({ dir: new URL('..', import.meta.url) }).filter(
    (check) => !check.name.startsWith('examples/default.json exists'),
  );
  for (const check of checks) {
    it(check.name, () => {
      expect(check.run()).toEqual([]);
    });
  }
});
