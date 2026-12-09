// The two include lists must mirror each other exactly, and this is what says so.
//
// THE FAILURE THIS PREVENTS IS SILENT AND IT IS THE WORST KIND. The root config's
// `BROWSER_INCLUDE` is the `node` project's EXCLUDE list. A browser test file listed
// in a package's project but missing from the root array is therefore not skipped —
// it RUNS TWICE, once in the browser project where it belongs and once in the node
// project, where `document` is undefined and the failure looks like a bug in the
// component under test. And a file listed at the root but absent from the package's
// project is excluded from `node` and included in nothing, so it never runs at all
// while continuing to appear in the repository as a test somebody wrote.
//
// Both root configs already carry a comment saying the lists must be kept in step.
// A comment is not an enforcement, and this file is the enforcement. It runs in the
// `node` project because it is a question about two files' text.
//
// READ AS SOURCE RATHER THAN IMPORTED. Importing either config would execute it, and
// the package's config resolves a Playwright provider factory and the Vue plugin —
// dependencies this check has no business needing, in the project that is fast
// specifically because it needs none of them.

import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const HERE = dirname(fileURLToPath(import.meta.url));
const PACKAGE_CONFIG = resolve(HERE, '../vitest.config.ts');
const ROOT_CONFIG = resolve(HERE, '../../../vitest.config.ts');
/** The prefix the root list carries and the package list does not. */
const PREFIX = 'packages/studio-editor/';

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

// The two openings, hoisted to constants so the divergence block below exercises the
// same value the real parse uses rather than a retyped copy that can drift away from
// it. A test proving a regular expression works is worth nothing if it is not the
// regular expression this file actually runs.
/** Matches the package config's `include:` opening, in either of its two literal shapes. */
const PACKAGE_OPENING = /include:\s*\[|include:\s*'/;
/** Matches the root config's `BROWSER_INCLUDE` opening. */
const ROOT_OPENING = /const BROWSER_INCLUDE = \[/;

const packageInclude = arrayEntries(readFileSync(PACKAGE_CONFIG, 'utf8'), PACKAGE_OPENING);
const rootBrowserInclude = arrayEntries(readFileSync(ROOT_CONFIG, 'utf8'), ROOT_OPENING);

describe('both include lists were actually parsed', () => {
  it('found the studio project’s include list', () => {
    // Anti-vacuity, first. Two empty arrays mirror each other perfectly.
    expect(packageInclude.length).toBeGreaterThanOrEqual(4);
    expect(packageInclude).toContain('test/browser-project.test.js');
  });

  it('found the root browser include list, covering more than one package', () => {
    expect(rootBrowserInclude.length).toBeGreaterThanOrEqual(5);
    // The markdown project's file, so a parse that only matched studio entries —
    // or a regular expression that matched the wrong array — shows here.
    expect(rootBrowserInclude).toContain('packages/markdown/test/math.test.js');
  });
});

describe('the studio project and the root browser list mirror each other', () => {
  const studioAtRoot = rootBrowserInclude
    .filter((entry) => entry.startsWith(PREFIX))
    .map((entry) => entry.slice(PREFIX.length));

  it('lists at the root every file the studio project includes', () => {
    // A list rather than a count: this names the line to add.
    expect(packageInclude.filter((entry) => !studioAtRoot.includes(entry))).toEqual([]);
  });

  it('includes in the studio project every studio file the root excludes from node', () => {
    expect(studioAtRoot.filter((entry) => !packageInclude.includes(entry))).toEqual([]);
  });

  it('lists them in the same order, so a diff of the two reads as a diff', () => {
    expect(studioAtRoot).toEqual(packageInclude);
  });
});

describe('the comparison fires against a manufactured divergence of the PARSED lists', () => {
  // Every case here feeds a literal source string through `arrayEntries`, because
  // `arrayEntries` is the only part of this file that can actually break. The mirror
  // assertions above are `filter` and `toEqual`; if the parser returns the wrong
  // entries they compare the wrong entries and agree.
  //
  // What this block used to do was compare two hand-written arrays to each other,
  // which asserted `Array.prototype.filter` and Vitest's deep equality. Neither reads
  // a config, neither touches the parser, and neither could fail for the reason the
  // block is named after. Manufacturing the divergence in the SOURCE rather than in
  // the parsed output is the whole point — it keeps the discipline of proving things
  // without editing either config, while putting the parser back under test.

  it('names the file present in one parsed list and absent from the other', () => {
    const parsed = arrayEntries(
      "const BROWSER_INCLUDE = [\n  'test/a.test.js',\n  'test/b.test.js',\n];",
      ROOT_OPENING,
    );

    // The parse itself, first: a case that went on to compare `[]` against `[]` would
    // report no divergence and pass for the wrong reason.
    expect(parsed).toEqual(['test/a.test.js', 'test/b.test.js']);
    expect(parsed.filter((entry) => !['test/a.test.js'].includes(entry))).toEqual([
      'test/b.test.js',
    ]);
  });

  it('reports a reordering between two parsed lists', () => {
    // Both sides parsed, and through the package opening, so the second of the two
    // real regular expressions is exercised too.
    const left = arrayEntries("include: ['a.test.js', 'b.test.js']", PACKAGE_OPENING);
    const right = arrayEntries("include: ['b.test.js', 'a.test.js']", PACKAGE_OPENING);

    // Same set, different order. Only the third mirror assertion can see this, and
    // parsing both sides is what makes the case about the parser's output rather than
    // about two inline arrays.
    expect([...left].sort()).toEqual([...right].sort());
    expect(left).not.toEqual(right);
  });

  it('returns an empty parse when the opening does not match — the silent-failure path', () => {
    // `arrayEntries` returns `[]` rather than throwing when the opening is absent, and
    // two empty arrays mirror each other perfectly. The anti-vacuity block above is
    // what catches that for the real configs; this records the behaviour at the unit
    // level, so a future change to `arrayEntries` that starts throwing, or starts
    // returning a partial parse, is visible here rather than as a mirror check that
    // has quietly stopped comparing anything.
    expect(arrayEntries("const SOMETHING_ELSE = ['a.test.js'];", ROOT_OPENING)).toEqual([]);
    expect(arrayEntries("excludes: ['a.test.js']", PACKAGE_OPENING)).toEqual([]);
  });
});
