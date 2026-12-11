// The two include lists must mirror each other exactly, and this is what says so.
//
// THE FAILURE THIS PREVENTS IS SILENT AND IT IS THE WORST KIND. The root config's
// `BROWSER_INCLUDE` is the `node` project's EXCLUDE list. A browser test file listed in a
// package's project but missing from the root array is therefore not skipped — it RUNS TWICE,
// once in the browser project where it belongs and once in the node project, where `document`
// is undefined and the failure looks like a bug in the code under test. And a file listed at
// the root but absent from the package's project is excluded from `node` and included in
// nothing, so it never runs at all while continuing to appear in the repository as a test
// somebody wrote.
//
// WHY THIS PACKAGE HAD NO MIRROR TEST UNTIL NOW, AND WHY ONE FILE MADE THAT SURVIVABLE. Four
// other packages have carried one since the convention was established. This project did not,
// and it also did not follow the `root` + `dir` pattern that makes the comparison possible: its
// include read `test/math.test.js` while the root's read `packages/markdown/test/math.test.js`,
// so the two strings could not be compared without prefix arithmetic and nothing asserted they
// agreed. With one entry on each side the drift surface was one string. Adding
// `test/no-html.test.js` doubled it, and that file is the executed form of this project's
// central security claim — a file whose double-run failure would be read as a defect in the
// parser rather than in a config.
//
// THIS PROJECT NAMES FILES RATHER THAN GLOBBING A DIRECTORY, AND THAT IS DELIBERATE. The viewer
// and the two widget projects decide membership by directory because they expect browser tests
// to accumulate; this package expects not to. Both files here are exceptions that argued for
// themselves — one because the maths renderer returns a real DOM node, the other because the
// artefact it covers cannot be imported where there is no `document`. A third belongs in this
// list only with a third argument, written in `vitest.config.ts` where the other two are.
//
// READ AS SOURCE RATHER THAN IMPORTED. Importing either config would execute it, and the
// package's config resolves a Playwright provider factory — a dependency this check has no
// business needing, in the project that is fast specifically because it needs none of them.
//
// WHAT THIS FILE DELIBERATELY DOES NOT CHECK, NAMED SO IT IS NOT MISTAKEN FOR AN OVERSIGHT:
// nothing here asserts the ORDER of the two entries relative to the rest of `BROWSER_INCLUDE`.
// Order is meaningless in an include list, and pinning it would make an unrelated insertion
// somewhere else in that array fail here for no reason anybody could act on.

import { existsSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const HERE = dirname(fileURLToPath(import.meta.url));
const PACKAGE_CONFIG = resolve(HERE, '../vitest.config.ts');
const ROOT_CONFIG = resolve(HERE, '../../../vitest.config.ts');
const REPO_ROOT = resolve(HERE, '../../..');

/**
 * The two strings both configs must carry.
 *
 * SPELLED OUT HERE RATHER THAN DERIVED FROM EITHER CONFIG. A test that read the values from one
 * side and compared them against the other would pass whatever the two of them became together
 * — including a glob that swallowed the whole package. These literals are the third party.
 *
 * @type {string[]}
 */
const ENTRIES = [
  'packages/markdown/test/math.test.js',
  'packages/markdown/test/no-html.test.js',
  'packages/markdown/test/src-dist-stability.test.js',
];

/** Two entries from projects this file has nothing to do with, so a wrong parse shows. */
const VIEWER_CONVENTION = 'packages/viewer/test/browser/**/*.test.js';
const WIDGET_BASE_ENTRY = 'packages/widget-base/test/default-host-preferences.test.js';

/**
 * A file that must stay in the `node` project, so "excluded from node" is not asserted about
 * every test in the package.
 */
const NODE_PROJECT_FILE = 'packages/markdown/test/registry-in-built-bytes.test.js';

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

// Hoisted to constants so the divergence block below exercises the same values the real parse
// uses rather than retyped copies that can drift away from them.
/** Matches the package config's `include:` opening. */
const PACKAGE_OPENING = /include:\s*\[|include:\s*'/;
/** Matches the root config's `BROWSER_INCLUDE` opening. */
const ROOT_OPENING = /const BROWSER_INCLUDE = \[/;

const packageSource = readFileSync(PACKAGE_CONFIG, 'utf8');
const rootSource = readFileSync(ROOT_CONFIG, 'utf8');
const packageInclude = arrayEntries(packageSource, PACKAGE_OPENING);
const rootBrowserInclude = arrayEntries(rootSource, ROOT_OPENING);

describe('both include lists were actually parsed', () => {
  it('found the markdown project’s include list', () => {
    // Anti-vacuity, first. Two empty arrays mirror each other perfectly, and a regular
    // expression that stopped matching returns exactly that.
    expect(packageInclude.length).toBeGreaterThan(0);
  });

  it('found the root browser include list, covering more than one package', () => {
    expect(rootBrowserInclude.length).toBeGreaterThanOrEqual(8);
    expect(rootBrowserInclude).toContain(WIDGET_BASE_ENTRY);
    expect(rootBrowserInclude).toContain(VIEWER_CONVENTION);
  });
});

describe('the markdown project and the root browser list carry the same strings', () => {
  it('includes exactly the two files, and nothing else', () => {
    expect(packageInclude).toEqual(ENTRIES);
  });

  it('excludes both of those strings from the node project', () => {
    // `BROWSER_INCLUDE` IS THE NODE PROJECT'S EXCLUDE. Without this, each browser file also
    // matches `packages/*/test/**/*.test.{js,ts}` and runs a second time under `node`, where
    // `document` is undefined and both of these files throw on import — a failure attributed to
    // the parser rather than to the config.
    for (const entry of ENTRIES) {
      expect(rootBrowserInclude).toContain(entry);
      expect(rootBrowserInclude.filter((candidate) => candidate === entry)).toHaveLength(1);
    }
  });

  it('names files that exist, rather than paths that select nothing', () => {
    // The check a glob cannot have. A named path with a typo mirrors perfectly and selects the
    // empty set, and a green run of zero tests is character-for-character the report of a
    // passing suite.
    for (const entry of ENTRIES) {
      expect(existsSync(resolve(REPO_ROOT, entry)), entry).toBe(true);
    }
  });

  it('states files rather than globs, which is this project’s whole convention', () => {
    // Guards the SHAPE. A change to `packages/markdown/test/**/*.test.js` would satisfy every
    // assertion above by editing this file's constant, and would move the package to the
    // directory convention with no argument written down anywhere — taking every node test in
    // the package with it.
    for (const entry of ENTRIES) {
      expect(entry.endsWith('.test.js'), entry).toBe(true);
      expect(entry, entry).not.toContain('*');
    }
  });

  it('leaves the built-bytes test in the node project, where its stub is honest', () => {
    // The complement, and it is the case that keeps this file from drifting into "move markdown
    // tests to the browser when they touch dist". `registry-in-built-bytes.test.js` imports the
    // same DOM-requiring artefact under a stubbed `document` and belongs in `node`, because
    // nothing in it parses and so nothing in it consults the stub. If it ever appears here, the
    // reason has to be written down first.
    expect(existsSync(resolve(REPO_ROOT, NODE_PROJECT_FILE))).toBe(true);
    expect(packageInclude).not.toContain(NODE_PROJECT_FILE);
    expect(rootBrowserInclude).not.toContain(NODE_PROJECT_FILE);
  });

  it('roots the project at the repository, which is what makes the strings comparable', () => {
    // The `root` + `dir` pair is load-bearing rather than stylistic. Without it the include
    // globs resolve against `packages/markdown/`, match nothing, and the project reports a
    // green run of zero tests — while every assertion above still passes, because the two
    // literals would agree perfectly about a path that selects no file.
    expect(packageSource).toContain('root: REPO_ROOT');
    expect(packageSource).toContain('dir: REPO_ROOT');
  });

  it('names the markdown project in the root config’s projects array', () => {
    // The include strings can agree perfectly while the project is not loaded at all, in which
    // case both files are excluded from `node` and included in nothing — the second half of the
    // silent failure, and the half the two arrays cannot see.
    expect(rootSource).toContain("'./packages/markdown/vitest.config.ts'");
  });
});

describe('the comparison fires against a manufactured divergence of the PARSED lists', () => {
  // Every case here feeds a literal source string through `arrayEntries`, because
  // `arrayEntries` is the only part of this file that can actually break. The mirror assertions
  // above are `toEqual` and `toContain`; if the parser returns the wrong entries they compare
  // the wrong entries and agree.

  it('reports a package list that dropped the second file', () => {
    const parsed = arrayEntries(
      "include: ['packages/markdown/test/math.test.js']",
      PACKAGE_OPENING,
    );

    expect(parsed).toEqual(['packages/markdown/test/math.test.js']);
    expect(parsed).not.toEqual(ENTRIES);
  });

  it('reports a root list from which one entry is absent by a near miss', () => {
    const parsed = arrayEntries(
      "const BROWSER_INCLUDE = [\n  'packages/markdown/test/math.test.js',\n  'packages/markdown/test/no_html.test.js',\n];",
      ROOT_OPENING,
    );

    // An underscore where the file has a hyphen. `toContain` is string equality over the array,
    // so the near miss is a miss — and in production it is the shape that makes `no-html`
    // excluded from nothing and run twice.
    expect(parsed).toHaveLength(2);
    expect(parsed).not.toContain(ENTRIES[1]);
  });

  it('reports a package list that reverted to package-relative paths', () => {
    // The state this project was in before a second file arrived. Both configs can be
    // internally correct and still not be comparable, which is how the drift went unasserted.
    const parsed = arrayEntries(
      "include: ['test/math.test.js', 'test/no-html.test.js']",
      PACKAGE_OPENING,
    );

    expect(parsed).toEqual(['test/math.test.js', 'test/no-html.test.js']);
    expect(parsed).not.toEqual(ENTRIES);
  });

  it('reports a widened glob that swallows the whole package', () => {
    // The edit somebody makes when a third browser test arrives and the two-file edit looks
    // like duplication. The parsed result equals nothing this file asserts while matching every
    // test in the package — including `registry-in-built-bytes.test.js`, which must stay in
    // `node`, and which would then run in a browser that has no `child_process`.
    const parsed = arrayEntries(
      "const BROWSER_INCLUDE = [\n  'packages/markdown/test/**/*.test.js',\n];",
      ROOT_OPENING,
    );

    expect(parsed).toEqual(['packages/markdown/test/**/*.test.js']);
    expect(parsed).not.toContain(ENTRIES[0]);
  });

  it('returns an empty parse when the opening does not match — the silent-failure path', () => {
    // `arrayEntries` returns `[]` rather than throwing when the opening is absent, and an empty
    // array satisfies nothing above except by way of the anti-vacuity block. This records the
    // behaviour at the unit level, so a future change that starts throwing, or starts returning
    // a partial parse, is visible here rather than as a mirror check that has quietly stopped
    // comparing anything.
    expect(arrayEntries("const SOMETHING_ELSE = ['a.test.js'];", ROOT_OPENING)).toEqual([]);
    expect(arrayEntries("excludes: ['a.test.js']", PACKAGE_OPENING)).toEqual([]);
  });
});
