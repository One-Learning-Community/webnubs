// The Solid build shares true-false's form schema, editor catalog and migration records byte for byte, so an author
// edits one config for both builds and a host installs either against the same content.
// Run by the package's `test` script under `node --test`, as `distribution.test.mjs` is.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const here = new URL('..', import.meta.url);
const lit = new URL('../true-false/', here);

for (const file of ['form-schema.json', 'authoring/en.json', 'migrations.js']) {
  test(`${file} is byte-identical to true-false's`, () => {
    assert.ok(
      readFileSync(new URL(file, here)).equals(readFileSync(new URL(file, lit))),
      `${file} differs from widgets/true-false/${file}`,
    );
  });
}
