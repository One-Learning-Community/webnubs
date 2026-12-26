// The two include lists must mirror each other exactly, and this is what says so.
//
// THE FAILURE THIS PREVENTS IS SILENT AND IT IS THE WORST KIND. The root config's
// `BROWSER_INCLUDE` is the `node` project's EXCLUDE list. A browser test file listed in a
// package's project but missing from the root array is therefore not skipped — it RUNS
// TWICE, once in the browser project where it belongs and once in the node project, where
// `document` is undefined and the failure looks like a bug in the code under test. And a
// file listed at the root but absent from the package's project is excluded from `node`
// and included in nothing, so it never runs at all while continuing to appear in the
// repository as a test somebody wrote.
//
// This follows `widgets/flashcard/test/browser-include-mirror.test.js` and
// `widgets/mcq/test/browser-include-mirror.test.js`, WITH ONE DELIBERATE INVERSION. Those
// three projects decide membership by DIRECTORY, and their mirror tests assert the glob
// shape precisely so that nobody quietly returns them to enumeration. This project names
// ONE FILE, and the assertion below is the mirror image: exactly one entry, and it is a
// file rather than a glob.
//
// WHY THE INVERSION IS RIGHT HERE RATHER THAN AN INCONSISTENCY. A directory convention is
// what you want where browser tests are expected to accumulate — the viewer's and the two
// widgets' will. This package's position is the opposite one, argued at length in
// `test/connect-host.test.js`: an `EventTarget` is all `connectHost` needs, and the single
// exception is the default host's media-feature read, which has no meaning outside an
// engine that has one. Naming the file makes a second browser test an argument somebody
// has to make in two files, rather than a file dropped into a directory. If a second one
// is ever genuinely warranted, the argument for switching to the glob convention gets
// written here, which is where it belongs.
//
// READ AS SOURCE RATHER THAN IMPORTED. Importing either config would execute it, and the
// package's config resolves a Playwright provider factory — a dependency this check has no
// business needing, in the project that is fast specifically because it needs none of them.
//
// WHAT THIS FILE DELIBERATELY DOES NOT CHECK, NAMED SO IT IS NOT MISTAKEN FOR AN
// OVERSIGHT: that the entry actually selects a file on disk. A path with a typo is
// identical on both sides, mirrors perfectly, and selects nothing — the same silent pass
// in a new costume. What covers that here is the file's own existence check below, which
// a single named path makes possible and a glob would not.

import { existsSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const HERE = dirname(fileURLToPath(import.meta.url));
const PACKAGE_CONFIG = resolve(HERE, '../vitest.config.ts');
const ROOT_CONFIG = resolve(HERE, '../../../vitest.config.ts');
const REPO_ROOT = resolve(HERE, '../../..');

/**
 * The one string both configs must carry.
 *
 * SPELLED OUT HERE RATHER THAN DERIVED FROM EITHER CONFIG. A test that read the value
 * from one side and compared it against the other would pass whatever the two of them
 * became together — including a glob that swallowed the whole package. This literal is
 * the third party.
 */
const ENTRY = 'packages/widget-base/test/default-host-preferences.test.js';

/**
 * Every file the project names. The adapters' tests joined the media-feature test because an
 * adapter's rendering and focus are properties of a live document; each is still a named file.
 */
const ENTRIES = [
  ENTRY,
  'packages/widget-base/test/lit-adapter.test.js',
  'packages/widget-base/test/rozie-adapter.test.js',
  'packages/widget-base/test/solid-adapter.test.js',
  'packages/widget-base/test/ui-dom.test.js',
  'packages/widget-base/test/media-dom.test.js',
];

/** Two entries from projects this file has nothing to do with, so a wrong parse shows. */
const VIEWER_CONVENTION = 'packages/viewer/test/browser/**/*.test.js';
const MARKDOWN_ENTRY = 'packages/markdown/test/math.test.js';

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

// Hoisted to constants so the divergence block below exercises the same values the real
// parse uses rather than retyped copies that can drift away from them.
/** Matches the package config's `include:` opening. */
const PACKAGE_OPENING = /include:\s*\[|include:\s*'/;
/** Matches the root config's `BROWSER_INCLUDE` opening. */
const ROOT_OPENING = /const BROWSER_INCLUDE = \[/;

const packageSource = readFileSync(PACKAGE_CONFIG, 'utf8');
const rootSource = readFileSync(ROOT_CONFIG, 'utf8');
const packageInclude = arrayEntries(packageSource, PACKAGE_OPENING);
const rootBrowserInclude = arrayEntries(rootSource, ROOT_OPENING);

describe('both include lists were actually parsed', () => {
  it('found the widget-base project’s include list', () => {
    // Anti-vacuity, first. Two empty arrays mirror each other perfectly, and a regular
    // expression that stopped matching returns exactly that.
    expect(packageInclude.length).toBeGreaterThan(0);
  });

  it('found the root browser include list, covering more than one package', () => {
    expect(rootBrowserInclude.length).toBeGreaterThanOrEqual(8);
    expect(rootBrowserInclude).toContain(MARKDOWN_ENTRY);
    expect(rootBrowserInclude).toContain(VIEWER_CONVENTION);
  });
});

describe('the widget-base project and the root browser list carry one identical string', () => {
  it('includes exactly the named files', () => {
    expect(packageInclude).toEqual(ENTRIES);
  });

  it('excludes that same string from the node project', () => {
    // `BROWSER_INCLUDE` IS THE NODE PROJECT'S EXCLUDE. Without this the browser file also
    // matches `packages/*/test/**/*.test.{js,ts}` and runs a second time under `node`,
    // where `document` is undefined and `vitest/browser` throws on import — a failure
    // attributed to the test rather than to the config.
    for (const entry of ENTRIES) {
      expect(rootBrowserInclude).toContain(entry);
      expect(rootBrowserInclude.filter((listed) => listed === entry)).toHaveLength(1);
    }
  });

  it('names a file that exists, rather than a path that selects nothing', () => {
    // The check a glob cannot have. A named path with a typo mirrors perfectly and
    // selects the empty set, and a green run of zero tests is character-for-character the
    // report of a passing suite.
    for (const entry of ENTRIES) expect(existsSync(resolve(REPO_ROOT, entry))).toBe(true);
  });

  it('states a file rather than a glob, which is this project’s whole convention', () => {
    // Guards the SHAPE. A change to `packages/widget-base/test/browser/**/*.test.js`
    // would satisfy every assertion above by editing this file's constant, and would move
    // the package to the directory convention with no argument written down anywhere.
    for (const entry of ENTRIES) {
      expect(entry.endsWith('.test.js')).toBe(true);
      expect(entry).not.toContain('*');
    }
  });

  it('does not collide with any directory convention', () => {
    // Four projects decide membership by directory. None of their prefixes may ever be
    // widened to cover `packages/widget-base/test/`, or this file would be claimed twice.
    expect(ENTRY).not.toEqual(VIEWER_CONVENTION);
    expect(ENTRY.startsWith('packages/viewer/')).toBe(false);
  });

  it('names the widget-base project in the root config’s projects array', () => {
    // The include strings can agree perfectly while the project is not loaded at all, in
    // which case the file is excluded from `node` and included in nothing — the second
    // half of the silent failure, and the half the two arrays cannot see.
    expect(rootSource).toContain("'./packages/widget-base/vitest.config.ts'");
  });
});

describe('the comparison fires against a manufactured divergence of the PARSED lists', () => {
  // Every case here feeds a literal source string through `arrayEntries`, because
  // `arrayEntries` is the only part of this file that can actually break. The mirror
  // assertions above are `toEqual` and `toContain`; if the parser returns the wrong
  // entries they compare the wrong entries and agree.

  it('reports a package list that names a different file', () => {
    const parsed = arrayEntries(
      "include: ['packages/widget-base/test/connect-host.test.js']",
      PACKAGE_OPENING,
    );

    expect(parsed).toEqual(['packages/widget-base/test/connect-host.test.js']);
    expect(parsed).not.toEqual([ENTRY]);
  });

  it('reports a root list from which the entry is absent', () => {
    const parsed = arrayEntries(
      "const BROWSER_INCLUDE = [\n  'packages/markdown/test/math.test.js',\n  'packages/widget-base/test/default-host-preference.test.js',\n];",
      ROOT_OPENING,
    );

    // A NEAR miss — `preference` where the file says `preferences`. `toContain` is string
    // equality over the array, so the near miss is a miss.
    expect(parsed).toHaveLength(2);
    expect(parsed).not.toContain(ENTRY);
  });

  it('reports a widened glob that swallows the whole package', () => {
    // The edit somebody makes when a second browser test arrives and the two-file edit
    // looks like duplication. The parsed result equals nothing this file asserts while
    // matching every test in the package, including the fourteen that must stay in `node`.
    const parsed = arrayEntries(
      "const BROWSER_INCLUDE = [\n  'packages/widget-base/test/**/*.test.js',\n];",
      ROOT_OPENING,
    );

    expect(parsed).toEqual(['packages/widget-base/test/**/*.test.js']);
    expect(parsed).not.toContain(ENTRY);
  });

  it('returns an empty parse when the opening does not match — the silent-failure path', () => {
    // `arrayEntries` returns `[]` rather than throwing when the opening is absent, and an
    // empty array satisfies nothing above except by way of the anti-vacuity block. This
    // records the behaviour at the unit level, so a future change that starts throwing, or
    // starts returning a partial parse, is visible here rather than as a mirror check that
    // has quietly stopped comparing anything.
    expect(arrayEntries("const SOMETHING_ELSE = ['a.test.js'];", ROOT_OPENING)).toEqual([]);
    expect(arrayEntries("excludes: ['a.test.js']", PACKAGE_OPENING)).toEqual([]);
  });
});
