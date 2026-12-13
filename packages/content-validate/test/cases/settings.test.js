// Runs every case under `spec/cases/settings/` against `validate`, by the rule in
// `spec/cases/README.md`. One test per case, named by file, group and case, so a
// disagreement with the spec fails by name.

import { describe, expect, it } from 'vitest';
import { validate } from '../../src/index.js';
import { agree, readCaseFiles, toExpectedMap } from './harness.js';

/** The protocol's own field checks: the only `keyword` values a case names. */
const CHECKS = new Set(['url', 'asset-ref', 'markdown', 'markdown-inline']);

/**
 * `validate`'s errors as pointer → protocol check names. A JSON Schema keyword error
 * contributes its location and nothing else.
 *
 * @param {ReadonlyArray<{instancePath: string, keyword: string}>} errors
 */
function actualMap(errors) {
  /** @type {Map<string, Set<string>>} */
  const out = new Map();
  for (const error of errors) {
    const names = out.get(error.instancePath) ?? new Set();
    if (CHECKS.has(error.keyword)) names.add(error.keyword);
    out.set(error.instancePath, names);
  }
  return out;
}

for (const { file, groups } of readCaseFiles('settings')) {
  describe(file, () => {
    for (const group of groups) {
      describe(group.description, () => {
        for (const test of group.tests) {
          it(test.description, () => {
            const metadata = group.metadata ?? {};
            const verdict = validate(test.value, group.schema, { metadata });
            expect(verdict.valid, JSON.stringify(verdict.errors)).toBe(test.valid);
            if (!test.valid) {
              const result = agree(actualMap(verdict.errors), toExpectedMap(test.errors));
              expect(result.ok, result.detail).toBe(true);
            }
          });
        }
      });
    }
  });
}
