// The Solid build shares true-false's form schema, editor catalog and migration records byte for byte, so an author
// edits one config for both builds and a host installs either against the same content.
// Run by the package's `test` script under `node --test`, as `distribution.test.mjs` is.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const here = new URL('..', import.meta.url);
const lit = new URL('../true-false/', here);

for (const file of ['form-schema.json', 'migrations.js']) {
  test(`${file} is byte-identical to true-false's`, () => {
    assert.ok(
      readFileSync(new URL(file, here)).equals(readFileSync(new URL(file, lit))),
      `${file} differs from widgets/true-false/${file}`,
    );
  });
}

// The catalog is shared except for the one key that names the build: the Solid build keeps its
// own display name ("True or false (Solid)", commit 30688b4), so a host's widget picker can tell
// the two apart when both are installed.
const NAME = 'webnubs-true-false.name';
const catalog = (root) => JSON.parse(readFileSync(new URL('authoring/en.json', root), 'utf8'));

test("authoring/en.json is true-false's apart from the build's own name", () => {
  const { [NAME]: solidName, ...solid } = catalog(here);
  const { [NAME]: litName, ...rest } = catalog(lit);
  assert.deepEqual(solid, rest);
  assert.equal(litName, 'True or false');
  assert.equal(solidName, 'True or false (Solid)');
});
