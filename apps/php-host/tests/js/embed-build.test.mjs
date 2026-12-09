// tests/js/embed-build.test.mjs — node --test tests/js/embed-build.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildEmbed } from '../../scripts/build-embed.mjs';

const WORKSPACE = fileURLToPath(new URL('../../../../', import.meta.url));

test('grout-embed.js is one self-contained module a page loads with no import map', async () => {
  const out = mkdtempSync(join(tmpdir(), 'grout-embed-'));
  try {
    await buildEmbed({ workspace: WORKSPACE, outDir: out });
    const source = readFileSync(join(out, 'grout-embed.js'), 'utf8');
    assert.doesNotMatch(source, /^\s*import[\s{*'"]/m);
    assert.doesNotMatch(source, /\bimport\s*\(/);
    assert.match(source, /export\s*\{[^}]*\bmountGroutFrame\b/);
  } finally {
    rmSync(out, { recursive: true, force: true });
  }
});
