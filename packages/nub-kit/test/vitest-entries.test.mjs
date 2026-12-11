// The generator names a new widget in the root vitest.config.ts itself: its browser glob in
// BROWSER_INCLUDE and its config in projects, beside the other kit widgets.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, test } from 'node:test';
import { registerWidget } from '../src/vitest-entries.mjs';

const ROOT_CONFIG = readFileSync(resolve(import.meta.dirname, '../../../vitest.config.ts'), 'utf8');
const GLOB = "'widgets/acme-x/test/browser/**/*.test.js',";
const PROJECT = "'./widgets/acme-x/vitest.config.ts',";

const count = (text, needle) => text.split(needle).length - 1;

describe('registerWidget', () => {
  test('adds the browser glob and the project after the last kit widget in each list', () => {
    const { text, added } = registerWidget(ROOT_CONFIG, 'acme-x');
    assert.equal(added, true);
    assert.equal(count(text, GLOB), 1);
    assert.equal(count(text, PROJECT), 1);
    const glob = text.indexOf(GLOB);
    assert.ok(glob > text.indexOf("'widgets/true-false-solid/test/browser/**/*.test.js',"));
    assert.ok(glob < text.indexOf("'packages/markdown/test/math.test.js',"));
    const project = text.indexOf(PROJECT);
    assert.ok(project > text.indexOf("'./widgets/true-false-solid/vitest.config.ts',"));
    assert.match(text.slice(project - 10, project), /\n {6}$/, 'indented like its neighbours');
  });

  test('a second run adds nothing', () => {
    const once = registerWidget(ROOT_CONFIG, 'acme-x').text;
    const twice = registerWidget(once, 'acme-x');
    assert.equal(twice.added, false);
    assert.equal(twice.text, once);
  });

  test('a second widget goes after the first', () => {
    const once = registerWidget(ROOT_CONFIG, 'acme-x').text;
    const { text } = registerWidget(once, 'acme-y');
    assert.ok(text.indexOf("'./widgets/acme-y/vitest.config.ts',") > text.indexOf(PROJECT));
    assert.ok(text.indexOf("'widgets/acme-y/test/browser/**/*.test.js',") > text.indexOf(GLOB));
  });

  test('a config without the kit anchors is left alone', () => {
    const { text, added } = registerWidget('export default {};\n', 'acme-x');
    assert.equal(added, null);
    assert.equal(text, 'export default {};\n');
  });
});
