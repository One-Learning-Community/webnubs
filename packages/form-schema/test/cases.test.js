// Runs every case under `spec/cases/form-schema/` against the install gate, by the rule in
// `spec/cases/README.md`: the verdict matches, and the deepest locations the gate names
// equal the case's as a set. The harness is content-validate's, read by path, so both
// runners apply one rule.

import { describe, expect, it } from 'vitest';
import { agree, readCaseFiles, toExpectedMap } from '../../content-validate/test/cases/harness.js';
import { slotFieldsOf } from '../src/slot-fields.js';
import { verifyFormSchema } from '../src/verify.js';

/** @param {ReadonlyArray<{instancePath: string}>} problems */
function actualMap(problems) {
  return new Map(problems.map((problem) => [problem.instancePath, new Set()]));
}

for (const { file, groups } of readCaseFiles('form-schema')) {
  describe(file, () => {
    for (const group of groups) {
      describe(group.description, () => {
        for (const test of group.tests) {
          it(test.description, () => {
            const verdict = verifyFormSchema(test.schema);
            const problems = verdict.ok ? [] : verdict.problems;
            expect(verdict.ok, JSON.stringify(problems)).toBe(test.valid);
            if (test.valid && test.slotFields) expect(slotFieldsOf(test.schema)).toEqual(test.slotFields);
            if (!test.valid) {
              const result = agree(actualMap(problems), toExpectedMap(test.errors));
              expect(result.ok, `${result.detail} — ${JSON.stringify(problems)}`).toBe(true);
            }
          });
        }
      });
    }
  });
}
