// Runs the shared distribution cases (`spec/cases/distribution/`) against the reference
// check. The rule is the one `spec/cases/README.md` states: `valid` matches, and the
// faults reported, reduced to the deepest pointers, equal the case's `{pointer, code}`
// pairs as a set.

import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { checkDescriptor, checkListedManifest } from '../src/index.js';

const FOLDER = resolve(dirname(fileURLToPath(import.meta.url)), '../../../spec/cases/distribution');

/** @param {string} a @param {string} b */
const isAncestor = (a, b) => a !== b && (a === '' || b.startsWith(`${a}/`));

/**
 * @param {Array<{pointer: string, code: string}>} faults
 * @returns {string[]}
 */
function deepestPairs(faults) {
  const pointers = faults.map((f) => f.pointer);
  return faults
    .filter((f) => !pointers.some((p) => isAncestor(f.pointer, p)))
    .map((f) => `${f.pointer} ${f.code}`)
    .sort();
}

const files = readdirSync(FOLDER)
  .filter((name) => name.endsWith('.json'))
  .sort();

describe('spec/cases/distribution', () => {
  it('has both case files', () => {
    expect(files).toEqual(['descriptor.json', 'manifest.json']);
  });

  for (const file of files) {
    const groups = JSON.parse(readFileSync(join(FOLDER, file), 'utf8'));
    describe(file, () => {
      for (const group of groups) {
        for (const test of group.tests) {
          it(`${group.description}: ${test.description}`, () => {
            const result =
              'descriptor' in test
                ? checkDescriptor(test.descriptor)
                : checkListedManifest(test.manifest);
            expect(result.valid).toBe(test.valid);
            expect(deepestPairs(result.faults)).toEqual(deepestPairs(test.faults ?? []));
            // Every fault carries the requirement it enforces.
            for (const fault of result.faults) {
              expect(fault.requirement).toMatch(/^[A-Z]+-\d{3}$/);
            }
          });
        }
      }
    });
  }
});
