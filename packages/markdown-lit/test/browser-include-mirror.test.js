// The two include lists must mirror each other exactly, and this is what says so.
//
// THE FAILURE THIS PREVENTS IS SILENT AND IT IS THE WORST KIND, and it is stated in full in
// `packages/markdown/test/browser-include-mirror.test.js`, which this file is a transcription
// of. The root config's `BROWSER_INCLUDE` is the `node` project's EXCLUDE list. A browser test
// listed in a package's project but missing from the root array is not skipped — it RUNS TWICE,
// once where it belongs and once in `node`, where `document` is undefined and the failure looks
// like a bug in the code under test. A file listed at the root and absent from the package's
// project is excluded from `node` and included in nothing, so it never runs at all while
// continuing to appear in the repository as a test somebody wrote.
//
// THAT SECOND SHAPE IS THE ONE THIS PACKAGE IS MOST EXPOSED TO, because this project is NEW.
// Six browser projects existed before it; the seventh has to be named in the root config's
// `projects` array as well as in `BROWSER_INCLUDE`, and forgetting either half produces a green
// run that has not executed the phase's rendering-stability fixture at all — which is
// character-for-character the report of a passing suite.
//
// THIS PROJECT NAMES ONE FILE RATHER THAN GLOBBING THE TEST DIRECTORY, AND THAT IS THE POINT OF
// THE `NODE_PROJECT_FILE` CASE BELOW. `test/render.test.js` asserts on template statics exactly
// as the browser file does and belongs in `node`; what put the other one in a browser is the
// artefact it imports, not the property it asserts. A widened glob here would drag every node
// test in the package into a browser project for no argument anybody wrote down.
//
// READ AS SOURCE RATHER THAN IMPORTED. Importing either config would execute it, and the
// package's config resolves a Playwright provider factory — a dependency this check has no
// business needing, in the project that is fast specifically because it needs none of them.

import { existsSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const HERE = dirname(fileURLToPath(import.meta.url));
const PACKAGE_CONFIG = resolve(HERE, '../vitest.config.ts');
const ROOT_CONFIG = resolve(HERE, '../../../vitest.config.ts');
const REPO_ROOT = resolve(HERE, '../../..');

/**
 * The string both configs must carry.
 *
 * SPELLED OUT HERE RATHER THAN DERIVED FROM EITHER CONFIG. A test that read the value from one
 * side and compared it against the other would pass whatever the two of them became together.
 * This literal is the third party.
 *
 * @type {string[]}
 */
const ENTRIES = ['packages/markdown-lit/test/rendering-stability.test.js'];

/** Two entries from projects this file has nothing to do with, so a wrong parse shows. */
const VIEWER_CONVENTION = 'packages/viewer/test/browser/**/*.test.js';
const MARKDOWN_ENTRY = 'packages/markdown/test/no-html.test.js';

/**
 * A file in this package that must stay in the `node` project, so "excluded from node" is not
 * asserted about every test here.
 */
const NODE_PROJECT_FILE = 'packages/markdown-lit/test/render.test.js';

/**
 * The string entries of one named array literal.
 *
 * @param {string} source
 * @param {RegExp} opening Matches the array's opening, up to and including `[`.
 * @returns {string[]}
 */
function arrayEntries(source, opening) {
  const start = opening.exec(source);
  if (start === null) return [];
  const body = source.slice(start.index + start[0].length);
  const end = body.indexOf(']');
  return [...body.slice(0, end).matchAll(/'([^']+)'/g)].map(([, entry]) => entry);
}

/** Matches the package config's `include:` opening. */
const PACKAGE_OPENING = /include:\s*\[|include:\s*'/;
/** Matches the root config's `BROWSER_INCLUDE` opening. */
const ROOT_OPENING = /const BROWSER_INCLUDE = \[/;

const packageSource = readFileSync(PACKAGE_CONFIG, 'utf8');
const rootSource = readFileSync(ROOT_CONFIG, 'utf8');
const packageInclude = arrayEntries(packageSource, PACKAGE_OPENING);
const rootBrowserInclude = arrayEntries(rootSource, ROOT_OPENING);

describe('both include lists were actually parsed', () => {
  it('found the markdown-lit project’s include list', () => {
    // Anti-vacuity, first. Two empty arrays mirror each other perfectly, and a regular
    // expression that stopped matching returns exactly that.
    expect(packageInclude.length).toBeGreaterThan(0);
  });

  it('found the root browser include list, covering more than one package', () => {
    expect(rootBrowserInclude.length).toBeGreaterThanOrEqual(9);
    expect(rootBrowserInclude).toContain(VIEWER_CONVENTION);
    expect(rootBrowserInclude).toContain(MARKDOWN_ENTRY);
  });
});

describe('the markdown-lit project and the root browser list carry the same string', () => {
  it('includes exactly the one file, and nothing else', () => {
    expect(packageInclude).toEqual(ENTRIES);
  });

  it('excludes that string from the node project, exactly once', () => {
    for (const entry of ENTRIES) {
      expect(rootBrowserInclude).toContain(entry);
      expect(rootBrowserInclude.filter((candidate) => candidate === entry)).toHaveLength(1);
    }
  });

  it('names a file that exists, rather than a path that selects nothing', () => {
    for (const entry of ENTRIES) {
      expect(existsSync(resolve(REPO_ROOT, entry)), entry).toBe(true);
    }
  });

  it('states a file rather than a glob, which is this project’s whole convention', () => {
    for (const entry of ENTRIES) {
      expect(entry.endsWith('.test.js'), entry).toBe(true);
      expect(entry, entry).not.toContain('*');
    }
  });

  it('leaves render.test.js in the node project, where its argument still holds', () => {
    // The complement, and it is what stops this file drifting into "move markdown-lit tests to
    // the browser when they touch templates". `render.test.js` asserts on the same template
    // split and needs no DOM, because it imports no built artefact.
    expect(existsSync(resolve(REPO_ROOT, NODE_PROJECT_FILE))).toBe(true);
    expect(packageInclude).not.toContain(NODE_PROJECT_FILE);
    expect(rootBrowserInclude).not.toContain(NODE_PROJECT_FILE);
  });

  it('roots the project at the repository, which is what makes the strings comparable', () => {
    // The `root` + `dir` pair is load-bearing rather than stylistic. Without it the include
    // glob resolves against `packages/markdown-lit/`, matches nothing, and the project reports
    // a green run of zero tests — while every assertion above still passes, because the two
    // literals would agree perfectly about a path that selects no file.
    expect(packageSource).toContain('root: REPO_ROOT');
    expect(packageSource).toContain('dir: REPO_ROOT');
  });

  it('names the markdown-lit project in the root config’s projects array', () => {
    // The half the two arrays cannot see: the strings can agree perfectly while the project is
    // never loaded, in which case the file is excluded from `node` and included in nothing.
    expect(rootSource).toContain("'./packages/markdown-lit/vitest.config.ts'");
  });
});

describe('the comparison fires against a manufactured divergence of the PARSED lists', () => {
  // Every case feeds a literal source string through `arrayEntries`, because `arrayEntries` is
  // the only part of this file that can actually break. The mirror assertions above are
  // `toEqual` and `toContain`; if the parser returns the wrong entries they compare the wrong
  // entries and agree.

  it('reports a root list from which the entry is absent by a near miss', () => {
    const parsed = arrayEntries(
      "const BROWSER_INCLUDE = [\n  'packages/markdown/test/no-html.test.js',\n  'packages/markdown-lit/test/rendering_stability.test.js',\n];",
      ROOT_OPENING,
    );

    // An underscore where the file has a hyphen. In production that is the shape that makes the
    // fixture excluded from nothing and run twice, once where `document` does not exist.
    expect(parsed).toHaveLength(2);
    expect(parsed).not.toContain(ENTRIES[0]);
  });

  it('reports a package list that reverted to a package-relative path', () => {
    const parsed = arrayEntries("include: ['test/rendering-stability.test.js']", PACKAGE_OPENING);

    expect(parsed).toEqual(['test/rendering-stability.test.js']);
    expect(parsed).not.toEqual(ENTRIES);
  });

  it('reports a widened glob that swallows the whole package', () => {
    const parsed = arrayEntries(
      "const BROWSER_INCLUDE = [\n  'packages/markdown-lit/test/**/*.test.js',\n];",
      ROOT_OPENING,
    );

    expect(parsed).toEqual(['packages/markdown-lit/test/**/*.test.js']);
    expect(parsed).not.toContain(ENTRIES[0]);
  });

  it('returns an empty parse when the opening does not match — the silent-failure path', () => {
    expect(arrayEntries("const SOMETHING_ELSE = ['a.test.js'];", ROOT_OPENING)).toEqual([]);
    expect(arrayEntries("excludes: ['a.test.js']", PACKAGE_OPENING)).toEqual([]);
  });
});
