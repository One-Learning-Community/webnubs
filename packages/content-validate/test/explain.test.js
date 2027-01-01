// What an author is told about a value the validator refuses. `fixtures/explanations.json` holds
// values and the exact places and sentences expected, written by hand; the Laravel package's
// ExplainTest runs the same file, which is what keeps the editor and the server saying one thing.
//
// The other half is the promise the editor leans on: an accepted value has nothing said about it,
// and a refused one always has something. That runs over every settings case in the spec.

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { explain } from '../src/explain.js';
import { validate } from '../src/index.js';
import { readCaseFiles, REPO_ROOT } from './cases/harness.js';

const json = (path) => JSON.parse(readFileSync(path, 'utf8'));
const rows = json(join(import.meta.dirname, 'fixtures/explanations.json'));

/** The schema and catalog a row is about: its own, or a shipped widget's. */
function subject(row) {
  if (row.widget === undefined) return { schema: row.schema, catalog: row.catalog ?? {} };
  const at = join(REPO_ROOT, 'widgets', row.widget);
  return {
    schema: json(join(at, 'form-schema.json')),
    catalog: json(join(at, 'authoring/en.json')),
  };
}

function deepFreeze(value) {
  if (value !== null && typeof value === 'object')
    Object.values(Object.freeze(value)).forEach(deepFreeze);
  return value;
}

describe('the sentences', () => {
  it.each(rows)('$description', (row) => {
    const { schema, catalog } = subject(row);
    const resolve = (key) => catalog[key] ?? key;
    expect(explain(row.value, schema, { metadata: row.metadata, resolve })).toEqual(row.problems);
  });

  it('leaves a frozen schema and value alone', () => {
    const row = rows.find((candidate) => candidate.description === 'a rule reached through $ref');
    const frozen = deepFreeze(structuredClone(row));
    expect(explain(frozen.value, frozen.schema)).toEqual(row.problems);
    expect(frozen).toEqual(row);
  });

  it('shows the key when no resolver was given, or when it answers with nothing', () => {
    const schema = { type: 'string', maxLength: 1, 'x-grout': { messages: { maxLength: 'w.k' } } };
    expect(explain('ab', schema)).toEqual([{ pointer: '', message: 'w.k' }]);
    expect(explain('ab', schema, { resolve: () => '' })).toEqual([{ pointer: '', message: 'w.k' }]);
  });
});

describe('the promise: silent on what is valid, never silent on what is not', () => {
  for (const { file, groups } of readCaseFiles('settings')) {
    it(file, () => {
      for (const group of groups) {
        for (const test of group.tests) {
          const context = { metadata: group.metadata };
          const said = explain(test.value, group.schema, context);
          const { valid } = validate(test.value, group.schema, context);
          expect(said.length > 0, `${group.description}: ${test.description}`).toBe(!valid);
          for (const { message } of said) expect(message).not.toBe('');
        }
      }
    });
  }
});
