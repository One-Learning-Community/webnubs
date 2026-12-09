// scripts/resolve-browser.mjs: the runtime build resolves each host-provided module the way a
// BROWSER resolves it, never by Node's `node` export condition.
//
// Run from apps/php-host: node --test tests/js/runtime-resolve.test.mjs
//
// Found by the frame-mode end-to-end test (2026-09-30): createRequire().resolve applies the
// `node` condition, so every runtime build shipped @lit/reactive-element's node build, which
// carries @lit-labs/ssr-dom-shim. Its Window shim copies every global, localStorage included, and
// a sandboxed frame throws on that read, so `lit` never loaded there.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { join, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

import { resolveForBrowser } from '../../scripts/resolve-browser.mjs';

const WORKSPACE = fileURLToPath(new URL('../../../../', import.meta.url));
const FROM = join(WORKSPACE, 'apps/viewer-harness/package.json');
const LIT = createRequire(FROM).resolve('lit');

test('lit and its parts resolve to their browser production builds', () => {
  for (const specifier of ['lit-html', 'lit-element', '@lit/reactive-element']) {
    const resolved = resolveForBrowser(specifier, LIT);
    assert.doesNotMatch(resolved, new RegExp(`\\${sep}node\\${sep}`), `${specifier} resolved to its node build: ${resolved}`);
    assert.doesNotMatch(resolved, /development/, `${specifier} resolved to its development build: ${resolved}`);
  }
  assert.match(resolveForBrowser('@lit/reactive-element', LIT), /@lit\/reactive-element\/reactive-element\.js$/);
});

test('a subpath export resolves through the same conditions', () => {
  assert.match(resolveForBrowser('@webnubs/widget-base/state', FROM), /packages\/widget-base\/src\/state\.js$/);
  assert.match(resolveForBrowser('lit', FROM), /\/lit\/index\.js$/);
});

test('an unknown specifier throws, naming it', () => {
  assert.throws(() => resolveForBrowser('no-such-package-xyz', FROM), /no-such-package-xyz/);
});

// Package shapes the runtime's current modules do not use, but the next one may: written as
// fixture packages in a temp directory so each shape is exact.
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';

function fixtureRoot(packages) {
  const root = mkdtempSync(join(tmpdir(), 'resolve-browser-'));
  for (const [name, { manifest, files }] of Object.entries(packages)) {
    const dir = join(root, 'node_modules', name);
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, 'package.json'), JSON.stringify({ name, ...manifest }));
    for (const file of files) {
      mkdirSync(join(dir, file, '..'), { recursive: true });
      writeFileSync(join(dir, file), 'export {};\n');
    }
  }
  writeFileSync(join(root, 'package.json'), '{"name":"root"}');
  return root;
}

test('pattern exports, the legacy browser field and extensionless mains resolve', () => {
  const root = fixtureRoot({
    pat: { manifest: { exports: { './*': { browser: './b/*.js', default: './n/*.js' } } }, files: ['b/x.js', 'n/x.js'] },
    legacy: { manifest: { main: './main.js', browser: './browser.js' }, files: ['main.js', 'browser.js'] },
    bare: { manifest: { main: './lib' }, files: ['lib/index.js'] },
    bare2: { manifest: { main: './m' }, files: ['m.js'] },
  });
  const from = join(root, 'package.json');
  try {
    assert.match(resolveForBrowser('pat/x', from), /node_modules\/pat\/b\/x\.js$/);
    assert.match(resolveForBrowser('legacy', from), /node_modules\/legacy\/browser\.js$/);
    assert.match(resolveForBrowser('bare', from), /node_modules\/bare\/lib\/index\.js$/);
    assert.match(resolveForBrowser('bare2', from), /node_modules\/bare2\/m\.js$/);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('module wins over a legacy browser field, which may name a CommonJS bundle', () => {
  const root = fixtureRoot({
    both: { manifest: { main: './main.js', module: './esm.js', browser: './cjs.js' }, files: ['main.js', 'esm.js', 'cjs.js'] },
  });
  try {
    assert.match(resolveForBrowser('both', join(root, 'package.json')), /node_modules\/both\/esm\.js$/);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('the longest pattern prefix wins, whichever key is written first, and a tie goes to the longer key', () => {
  const root = fixtureRoot({
    order: { manifest: { exports: { './*': './a/*.js', './sub/*': './b/*.js' } }, files: ['a/sub/x.js', 'b/x.js'] },
    tie: { manifest: { exports: { './t/*': './short/*', './t/*.js': './long/*.js' } }, files: ['short/y.js', 'long/y.js'] },
  });
  const from = join(root, 'package.json');
  try {
    assert.match(resolveForBrowser('order/sub/x', from), /node_modules\/order\/b\/x\.js$/);
    assert.match(resolveForBrowser('tie/t/y.js', from), /node_modules\/tie\/long\/y\.js$/);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
