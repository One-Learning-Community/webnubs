// scripts/check-fresh.mjs: the runtime build refuses a prebuilt dist older than its source.
//
// Run from apps/php-host: node --test tests/js/check-fresh.test.mjs

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { assertFresh } from '../../scripts/check-fresh.mjs';

function tree() {
  const root = mkdtempSync(join(tmpdir(), 'check-fresh-'));
  mkdirSync(join(root, 'src/deep'), { recursive: true });
  writeFileSync(join(root, 'src/deep/a.js'), '1');
  return root;
}
const at = (path, seconds) => utimesSync(path, seconds, seconds);
const COMMAND = 'pnpm --filter @webnubs/markdown build';

test('a missing dist is refused, naming the command', () => {
  const root = tree();
  try {
    assert.throws(() => assertFresh({ src: join(root, 'src'), dist: join(root, 'dist'), command: COMMAND }), /pnpm --filter @webnubs\/markdown build/);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('a dist older than any source file is refused; a newer one passes', () => {
  const root = tree();
  try {
    mkdirSync(join(root, 'dist'));
    writeFileSync(join(root, 'dist/parse.js'), '1');
    at(join(root, 'dist/parse.js'), 1000);
    at(join(root, 'src/deep/a.js'), 2000);
    assert.throws(() => assertFresh({ src: join(root, 'src'), dist: join(root, 'dist'), command: COMMAND }), /older than its source/);
    at(join(root, 'dist/parse.js'), 3000);
    assert.doesNotThrow(() => assertFresh({ src: join(root, 'src'), dist: join(root, 'dist'), command: COMMAND }));
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
