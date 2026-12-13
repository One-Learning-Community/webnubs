// Housekeeping for `spec/cases/`: the files are well formed, every requirement they cite
// exists, and none of them has drifted to all-valid or all-invalid. The runners prove the
// JS agrees with the cases; this file proves there is something real to agree with.

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Validator } from '@cfworker/json-schema';
import { describe, expect, it } from 'vitest';
import { CASES_ROOT, REPO_ROOT, readCaseFiles } from './harness.js';

const SCHEMA = JSON.parse(readFileSync(join(CASES_ROOT, 'cases.schema.json'), 'utf8'));
const REQUIREMENT_IDS = new Set(
  JSON.parse(readFileSync(join(REPO_ROOT, 'spec', 'requirements.json'), 'utf8')).map(
    (/** @type {{id: string}} */ entry) => entry.id,
  ),
);

/** Which `$defs` shape each folder's files take. */
const SHAPES = /** @type {const} */ ({
  settings: 'settingsFile',
  envelope: 'envelopeFile',
  'form-schema': 'formSchemaFile',
  distribution: 'distributionFile',
});

/**
 * The fewest tests each kind may hold. A folder that empties out, or a glob that stops
 * matching, goes red here rather than passing with nothing to check.
 */
const FLOORS = /** @type {const} */ ({
  settings: 100,
  envelope: 20,
  'form-schema': 70,
  distribution: 30,
});

for (const [kind, shape] of Object.entries(SHAPES)) {
  const files = readCaseFiles(/** @type {keyof typeof SHAPES} */ (kind));
  const validator = new Validator(
    { ...structuredClone(SCHEMA), $ref: `#/$defs/${shape}` },
    '2020-12',
    false,
  );

  describe(`spec/cases/${kind}`, () => {
    it(`holds at least ${FLOORS[kind]} tests`, () => {
      const count = files.flatMap((f) => f.groups.flatMap((g) => g.tests ?? [])).length;
      expect(count).toBeGreaterThanOrEqual(FLOORS[kind]);
    });

    for (const { file, groups } of files) {
      it(`${file} matches the case format`, () => {
        const result = validator.validate(groups);
        const problems = result.errors.map((e) => `${e.instanceLocation}: ${e.error}`);
        expect(problems).toEqual([]);
      });

      it(`${file} cites only requirements that exist`, () => {
        const unknown = groups
          .flatMap((g) => g.tests.flatMap((t) => t.requirement))
          .filter((id) => !REQUIREMENT_IDS.has(id));
        expect(unknown).toEqual([]);
      });

      it(`${file} holds both a valid and an invalid test`, () => {
        const verdicts = new Set(groups.flatMap((g) => g.tests.map((t) => t.valid)));
        expect([...verdicts].sort()).toEqual([false, true]);
      });
    }
  });
}
