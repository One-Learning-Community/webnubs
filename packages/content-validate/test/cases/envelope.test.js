// Runs every case under `spec/cases/envelope/` against `validateEnvelopeStructure`, by
// the rule in `spec/cases/README.md`, and holds each case document to the content-envelope
// schema: the structure cases are about relations between entries, so a document that
// fails on shape is a broken case rather than a finding about the check.

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Validator } from '@cfworker/json-schema';
import { describe, expect, it } from 'vitest';
import { validateEnvelopeStructure } from '../../src/envelope-structure.js';
import { REPO_ROOT, agree, readCaseFiles, toExpectedMap } from './harness.js';

const ENVELOPE_SCHEMA = JSON.parse(
  readFileSync(
    join(REPO_ROOT, 'packages', 'protocol-types', 'schemas', 'content-envelope.schema.json'),
    'utf8',
  ),
);

/** @param {ReadonlyArray<{pointer: string, code: string}>} faults */
function actualMap(faults) {
  /** @type {Map<string, Set<string>>} */
  const out = new Map();
  for (const fault of faults) {
    out.set(fault.pointer, (out.get(fault.pointer) ?? new Set()).add(fault.code));
  }
  return out;
}

for (const { file, groups } of readCaseFiles('envelope')) {
  describe(file, () => {
    for (const group of groups) {
      describe(group.description, () => {
        for (const test of group.tests) {
          it(test.description, () => {
            const verdict = validateEnvelopeStructure(test.envelope);
            expect(verdict.valid, JSON.stringify(verdict.faults)).toBe(test.valid);
            if (!test.valid) {
              const result = agree(actualMap(verdict.faults), toExpectedMap(test.faults));
              expect(result.ok, result.detail).toBe(true);
            }
          });

          it(`${test.description} (the document is valid in shape)`, () => {
            const shape = new Validator(structuredClone(ENVELOPE_SCHEMA), '2020-12', false);
            const problems = shape
              .validate(test.envelope)
              .errors.map((e) => `${e.instanceLocation}: ${e.error}`);
            expect(problems).toEqual([]);
          });
        }
      });
    }
  });
}
