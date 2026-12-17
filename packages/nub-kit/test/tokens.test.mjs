// tokens.json: a widget declares every custom property its CSS reads, each with a type, a
// description and the default its CSS falls back to. The kit checks the file, the CSS against
// it, and the examples' token values.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { checkExample } from '../src/examples.mjs';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { checkTokenUse, checkTokensFile, stylesheetsOf } from '../src/tokens.mjs';

test('a well-formed tokens.json passes', () => {
  assert.deepEqual(
    checkTokensFile({
      '--acme-x-gap': { type: 'length', description: 'Gap.', default: '8px' },
      '--acme-x-fg': { type: 'color', description: 'Text.', default: 'inherit', on: '--acme-x-bg' },
      '--acme-x-bg': { type: 'color', description: 'Surface.', default: 'Canvas' },
    }),
    [],
  );
});

test('an unknown type, a missing description, a default of the wrong type or a bad `on` fail', () => {
  const problems = checkTokensFile({
    '--a': { type: 'unit', description: 'A.', default: '8px' },
    '--b': { type: 'color', default: '#fff' },
    '--c': { type: 'time', description: 'C.', default: '8px' },
    '--d': { type: 'color', description: 'D.', default: '#000', on: '--missing' },
    'no-dashes': { type: 'number', description: 'E.', default: '1' },
  });
  assert.equal(problems.length, 5, problems.join('\n'));
  assert.ok(problems.every((problem) => problem.startsWith('tokens.json: ')));
});

test('a tokens.json that is not an object of entries fails', () => {
  assert.equal(checkTokensFile([]).length, 1);
  assert.equal(checkTokensFile({ '--a': 'red' }).length, 1);
});

test('the CSS reads only declared tokens, and every token is read', () => {
  const tokens = {
    '--a': { type: 'length', description: 'A.', default: '8px' },
    '--b': { type: 'number', description: 'B.', default: '1' },
  };
  assert.deepEqual(checkTokenUse('x { gap: var(--a, 8px); }', tokens, 'src/styles.css'), [
    'tokens.json declares --b, but src/styles.css never reads it.',
  ]);
  assert.deepEqual(
    checkTokenUse(
      'x { gap: var(--a, 4px); top: var(--z); line-height: var(--b, 1) }',
      tokens,
      'src/styles.css',
    ),
    [
      'src/styles.css reads --z, which tokens.json does not declare.',
      'src/styles.css falls back to 4px for --a; tokens.json says its default is 8px.',
    ],
  );
});

test('a fallback that is another token is compared by the value it ends in', () => {
  const tokens = {
    '--a': { type: 'color', description: 'A.', default: '#000' },
    '--b': { type: 'color', description: 'B.', default: '#000' },
  };
  assert.deepEqual(
    checkTokenUse('x { color: var(--a, var(--b, #000)); }', tokens, 'src/styles.css'),
    [],
  );
  assert.deepEqual(
    checkTokenUse('x { color: var(--a, var(--b, #fff)); }', tokens, 'src/styles.css'),
    [
      'src/styles.css falls back to #fff for --a; tokens.json says its default is #000.',
      'src/styles.css falls back to #fff for --b; tokens.json says its default is #000.',
    ],
  );
});

test('where the default defers to the page, the CSS may fall back to a system colour instead', () => {
  const tokens = {
    '--s': { type: 'color', description: 'S.', default: 'transparent' },
    '--f': { type: 'color', description: 'F.', default: 'inherit' },
    '--a': { type: 'color', description: 'A.', default: '#000' },
  };
  assert.deepEqual(
    checkTokenUse(
      'x { background: var(--s, Canvas); color: var(--f, CanvasText); border-color: var(--a, #000) }',
      tokens,
      'src/styles.css',
    ),
    [],
  );
  assert.deepEqual(
    checkTokenUse(
      'x { background: var(--s, #ffffff); color: var(--a, Canvas) } y { color: var(--f, inherit) }',
      tokens,
      'src/styles.css',
    ),
    [
      'src/styles.css falls back to #ffffff for --s; tokens.json says its default is transparent.',
      'src/styles.css falls back to Canvas for --a; tokens.json says its default is #000.',
    ],
  );
});

test('a private custom property (leading underscore) is the widget’s own and need not be declared', () => {
  assert.deepEqual(checkTokenUse('x { --_x: 1px; gap: var(--_x); }', {}, 'src/styles.css'), []);
});

test('an example whose tokens are undeclared or invalid fails', () => {
  const tokens = { '--a': { type: 'color', description: 'A.', default: '#000' } };
  const example = { label: 'Red', config: {}, tokens: { '--a': 'url(x)', '--z': '#fff' } };
  const problems = checkExample(example, { type: 'object' }, 'examples/red.json', tokens);
  assert.deepEqual(problems, [
    'examples/red.json: author token --a: "url(x)" is not a <color>; ignored.',
    'examples/red.json: author token --z is not declared by this widget; ignored.',
  ]);
  assert.deepEqual(
    checkExample(
      { label: 'Red', config: {}, tokens: { '--a': '#f00' } },
      { type: 'object' },
      'e',
      tokens,
    ),
    [],
  );
  assert.equal(
    checkExample({ label: 'R', config: {}, tokens: [] }, { type: 'object' }, 'e', tokens).length,
    1,
  );
});

test('the stylesheets are the ones under src/ and any the source imports with ?inline from elsewhere', () => {
  const root = mkdtempSync(join(tmpdir(), 'nub-'));
  mkdirSync(join(root, 'src', 'parts'), { recursive: true });
  mkdirSync(join(root, 'shared'));
  writeFileSync(join(root, 'src', 'parts', 'a.css'), 'x{}');
  writeFileSync(join(root, 'shared', 'b.css'), 'y{}');
  writeFileSync(join(root, 'src', 'index.jsx'), "import B from '../shared/b.css?inline';\n");
  assert.deepEqual(
    stylesheetsOf(root).map(({ label }) => label),
    ['shared/b.css', 'src/parts/a.css'],
  );
});

test('a widget that imports the shared UI sheet has it checked as one of its stylesheets', () => {
  const root = mkdtempSync(join(tmpdir(), 'nub-'));
  mkdirSync(join(root, 'src'));
  writeFileSync(join(root, 'src', 'styles.css'), '.a{}');
  writeFileSync(
    join(root, 'src', 'index.js'),
    "import { uiStyleSheet } from '@webnubs/widget-base/ui';\n",
  );
  const sheets = stylesheetsOf(root);
  assert.deepEqual(
    sheets.map(({ label }) => label),
    ['src/styles.css', 'widget-base: UI_CSS'],
  );
  assert.match(sheets[1].text, /\.wn-btn/);
  const problems = checkTokenUse(sheets, {});
  assert.ok(
    problems.some(
      (p) => p === 'widget-base: UI_CSS reads --wn-success, which tokens.json does not declare.',
    ),
    problems.join('\n'),
  );
});

test('a widget that does not import the shared UI sheet is not charged for its tokens', () => {
  const root = mkdtempSync(join(tmpdir(), 'nub-'));
  mkdirSync(join(root, 'src'));
  writeFileSync(join(root, 'src', 'styles.css'), '.a{}');
  writeFileSync(
    join(root, 'src', 'index.js'),
    "import { connectHost } from '@webnubs/widget-base';\n",
  );
  assert.deepEqual(
    stylesheetsOf(root).map(({ label }) => label),
    ['src/styles.css'],
  );
});

test("a Rozie view's <style> blocks are checked as one of the widget's stylesheets", () => {
  const root = mkdtempSync(join(tmpdir(), 'nub-'));
  mkdirSync(join(root, 'src'));
  writeFileSync(join(root, 'src', 'styles.css'), '.a{color:var(--wn-fg, inherit)}');
  writeFileSync(
    join(root, 'src', 'View.rozie'),
    '<rozie name="View">\n<template><p class="b"></p></template>\n' +
      '<style>\n.b { border-radius: var(--wn-radius, 4px); }\n</style>\n</rozie>\n',
  );
  const sheets = stylesheetsOf(root);
  assert.deepEqual(
    sheets.map(({ label }) => label),
    ['src/View.rozie', 'src/styles.css'],
  );
  assert.equal(sheets[0].text.trim(), '.b { border-radius: var(--wn-radius, 4px); }');
  assert.deepEqual(
    checkTokenUse(sheets, {
      '--wn-fg': { type: 'color', description: 'Text.', default: 'inherit' },
      '--wn-radius': { type: 'length', description: 'Corners.', default: '4px' },
    }),
    [],
  );
});
