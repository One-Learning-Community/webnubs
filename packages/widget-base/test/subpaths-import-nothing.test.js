// Every subpath this package exports, except `./lit`, pulls in no framework and no package.
//
// `no-lit-in-main.test.js` makes this claim for the main entry. The runtime subpaths a nub
// takes its protocol plumbing from (`./state` and its siblings) make the same claim, for the
// same two reasons: a plain `HTMLElement` nub uses them without inheriting Lit, and a host
// with no bundler serves `src/` verbatim, because the reachable graph names nothing it does
// not resolve itself. Admitting one bare specifier would silently make a build necessary for
// this package and give every host an import-map entry it was never told about.
//
// The list of subpaths is DERIVED from `package.json`'s `exports`, so a new subpath is under
// this check the moment it is exported, with no edit here. The walk is the one
// `no-lit-in-main.test.js` uses, over source text against an enumerated set, for the reasons
// that file gives. The anti-vacuity assertions come first: the derived list must carry the
// subpaths built so far, and every walk must reach at least its own entry.

import { existsSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '..');
const LIT_ENTRY = resolve(ROOT, 'src/lit.js');

const manifest = JSON.parse(readFileSync(resolve(ROOT, 'package.json'), 'utf8'));
const EXPORTS = Object.entries(manifest.exports);

/** The subpaths under the Lit-free rule: every export but the Lit entry and the manifest. */
const LIT_FREE = EXPORTS.filter(
  ([key]) => key !== './lit' && key !== './solid' && key !== './rozie' && key !== './package.json',
);

describe('the ./rozie bridge', () => {
  it('names no bare specifier but solid-js anywhere in its reachable graph', () => {
    const { bare } = walkGraph(resolve(ROOT, 'src/rozie.js'));
    expect([...bare.keys()].sort()).toEqual(['solid-js', 'solid-js/web']);
  });
});

describe('the ./solid adapter', () => {
  it('names no bare specifier but solid-js and solid-js/web anywhere in its reachable graph', () => {
    const { bare } = walkGraph(resolve(ROOT, 'src/solid.js'));
    expect([...bare.keys()].sort()).toEqual(['solid-js', 'solid-js/web']);
  });
});

/** The literal names built so far, extended as each subpath lands. */
const BUILT_SO_FAR = [
  '.',
  './state',
  './keys-single',
  './keys-multiple',
  './keys-reorder',
  './media',
  './text',
  './core',
  './icons',
  './ui',
];

const SPECIFIER_PATTERNS = [/\bfrom\s*['"]([^'"]+)['"]/g, /\bimport\s*\(\s*['"]([^'"]+)['"]\s*\)/g];

const isRelative = (specifier) => specifier.startsWith('./') || specifier.startsWith('../');

/**
 * @param {string} entry
 * @returns {{visited: Set<string>, bare: Map<string, string[]>}}
 */
function walkGraph(entry) {
  const visited = new Set();
  /** @type {Map<string, string[]>} */
  const bare = new Map();
  const queue = [entry];

  while (queue.length > 0) {
    const file = queue.pop();
    if (visited.has(file)) continue;
    visited.add(file);

    const source = readFileSync(file, 'utf8');
    for (const pattern of SPECIFIER_PATTERNS) {
      // A fresh lastIndex per file: a `g`-flagged expression is stateful.
      pattern.lastIndex = 0;
      for (const [, specifier] of source.matchAll(pattern)) {
        if (!isRelative(specifier)) {
          bare.set(specifier, [...(bare.get(specifier) ?? []), file]);
          continue;
        }
        queue.push(resolve(dirname(file), specifier));
      }
    }
  }

  return { visited, bare };
}

describe('the exports map', () => {
  it('carries every subpath built so far under the Lit-free rule', () => {
    expect(LIT_FREE.map(([key]) => key)).toEqual(expect.arrayContaining(BUILT_SO_FAR));
  });

  it('points every export at a file that exists', () => {
    expect(EXPORTS.length).toBeGreaterThanOrEqual(BUILT_SO_FAR.length + 2);
    for (const [key, target] of EXPORTS) {
      expect(typeof target, key).toBe('string');
      expect(existsSync(resolve(ROOT, target)), `${key} -> ${target}`).toBe(true);
    }
  });
});

describe.each(LIT_FREE)('the %s export', (key, target) => {
  const entry = resolve(ROOT, target);
  const { visited, bare } = walkGraph(entry);

  it('reaches at least its own entry', () => {
    expect(visited.has(entry)).toBe(true);
    expect(visited.size).toBeGreaterThanOrEqual(1);
  });

  it('names no bare specifier anywhere in its reachable graph', () => {
    expect(Object.fromEntries(bare)).toEqual({});
  });

  it('never reaches the Lit entry', () => {
    expect(visited.has(LIT_ENTRY), `${key} reaches src/lit.js`).toBe(false);
  });
});
