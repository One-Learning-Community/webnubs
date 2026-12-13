// Which export of a migrations entry holds its records, and that loadInputs reads it through
// recordsFrom rather than reading the binding itself again.

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'vitest';

import { recordsFrom } from '../src/open/records.js';

test('recordsFrom returns a migrations entry\'s `migrations` export exactly as exported', () => {
  const records = [{ version: 2, changelog: 'c', migrate: (c) => c }];
  assert.equal(recordsFrom({ migrations: records }), records);
  // The binding is only read here. A missing or non-array `migrations` is refused one step
  // later, by the reference studio's resolveBundle, on the page and in the server-side runner
  // alike (next test), so the author sees the could-not-be-built state naming the artifact.
  assert.equal(recordsFrom({ records }), undefined);
  assert.equal(recordsFrom({ migrations: 'x' }), 'x');
});

test('loadInputs takes records through recordsFrom', () => {
  const open = readFileSync(new URL('../src/open/open.js', import.meta.url), 'utf8');
  assert.match(open, /import \{ recordsFrom \} from '\.\/records\.js';/);
  assert.match(open, /migrations = recordsFrom\(await import\(/);
  assert.doesNotMatch(open, /\)\)\.migrations/, 'loadInputs reads the binding itself again');
});
