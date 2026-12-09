// The two include lists must mirror each other exactly, and this is what says so.
//
// THE FAILURE THIS PREVENTS IS SILENT AND IT IS THE WORST KIND. The root config's
// `BROWSER_INCLUDE` is the `node` project's EXCLUDE list. A browser test file listed in a
// package's project but missing from the root array is therefore not skipped — it RUNS
// TWICE, once in the browser project where it belongs and once in the node project, where
// `document` is undefined and the failure looks like a bug in the element under test. And a
// file listed at the root but absent from the package's project is excluded from `node` and
// included in nothing, so it never runs at all while continuing to appear in the repository
// as a test somebody wrote.
//
// This is `packages/viewer/test/browser-include-mirror.test.js` with the prefix changed, and
// the copy is deliberate: the convention it enforces is a convention precisely because more
// than one project follows it. It runs in the `node` project because it is a question about
// two files' text.
//
// READ AS SOURCE RATHER THAN IMPORTED. Importing either config would execute it, and the
// package's config resolves a Playwright provider factory — a dependency this check has no
// business needing, in the project that is fast specifically because it needs none of them.
//
// THE WIDGET TIER IS NOT UNDER `packages/`, which is why this file could not have been
// written before `widgets/*/test/**/*.test.{js,ts}` was added to the root `NODE_INCLUDE`.
// Until then neither `packages/*` nor `apps/*` matched anything under `widgets/`, so a node
// test placed here ran nowhere at all and looked in the repository exactly like a test that
// passes.
//
// WHAT THIS FILE DELIBERATELY DOES NOT CHECK, NAMED SO IT IS NOT MISTAKEN FOR AN OVERSIGHT:
// that the glob actually selects a file on disk. A glob with a typo is identical on both
// sides, mirrors perfectly, and selects nothing — the same silent pass in a new costume.
// That check belongs to `pnpm gate:test-selectors`, which fails on an empty result for every
// selector in `test-selectors.json`. Five `mcq` selectors are already seeded there and all
// five are PENDING until the files they name are written. Putting the check here
// as well would mean this file could not be committed before the first browser test existed,
// which is precisely backwards: the plumbing has to land before the tests that use it.

import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const HERE = dirname(fileURLToPath(import.meta.url));
const PACKAGE_CONFIG = resolve(HERE, '../vitest.config.ts');
const ROOT_CONFIG = resolve(HERE, '../../../vitest.config.ts');

/**
 * The one string both configs must carry.
 *
 * SPELLED OUT HERE RATHER THAN DERIVED FROM EITHER CONFIG. A test that read the value from
 * one side and compared it against the other would pass whatever the two of them became
 * together — including an explicit file list that reintroduced the drift, or a glob narrowed
 * to one file. This literal is the third party, and changing the convention now requires
 * changing it here, which is where the argument for changing it has to be written down.
 */
const CONVENTION = 'widgets/mcq/test/browser/**/*.test.js';

/** The viewer's entry, so a parse that matched the wrong array shows up. */
const VIEWER_CONVENTION = 'packages/viewer/test/browser/**/*.test.js';

/**
 * The four widget conventions that arrived after this file did.
 *
 * ADDED LATER, AND THE REASON IS THAT UNTIL THEN THIS FILE COMPARED AGAINST THE
 * VIEWER AND NOTHING ELSE. The MCQ was the first widget to decide browser membership by
 * directory, so when this file was written there was no widget neighbour to name; each
 * widget that followed named the ones that already existed, and none of them could name the
 * ones that came later. The result was a comparison set that was complete only when read
 * from the newest file — a prefix widened here was invisible from here, which is the one
 * place it most needs to be visible.
 *
 * These four earn their place for a reason the viewer's entry cannot cover: all five widget
 * conventions live under `widgets/`, so `widgets/*` in place of `widgets/mcq` collides with
 * all four of their trees at once, and every file in them would then be claimed by two
 * projects and run twice.
 *
 * FIVE IS THE FINAL COUNT FOR PHASE 05.3. The Ordering's entry, is the last
 * of the three the phase produces, and its glob matches no file on disk as of that change —
 * that package's two pure modules come first and the browser files follow. An empty tree is still a prefix, and a prefix is what collides.
 */
const FLASHCARD_CONVENTION = 'widgets/flashcard/test/browser/**/*.test.js';
const RATING_CONVENTION = 'widgets/rating/test/browser/**/*.test.js';
const SHORT_ANSWER_CONVENTION = 'widgets/short-answer/test/browser/**/*.test.js';
const ORDERING_CONVENTION = 'widgets/ordering/test/browser/**/*.test.js';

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

// The two openings, hoisted to constants so the divergence block below exercises the same
// value the real parse uses rather than a retyped copy that can drift away from it. A test
// proving a regular expression works is worth nothing if it is not the regular expression
// this file actually runs.
/** Matches the package config's `include:` opening, in either of its two literal shapes. */
const PACKAGE_OPENING = /include:\s*\[|include:\s*'/;
/** Matches the root config's `BROWSER_INCLUDE` opening. */
const ROOT_OPENING = /const BROWSER_INCLUDE = \[/;

const packageInclude = arrayEntries(readFileSync(PACKAGE_CONFIG, 'utf8'), PACKAGE_OPENING);
const rootBrowserInclude = arrayEntries(readFileSync(ROOT_CONFIG, 'utf8'), ROOT_OPENING);

describe('both include lists were actually parsed', () => {
  it('found the mcq project’s include list', () => {
    // Anti-vacuity, first. Two empty arrays mirror each other perfectly, and a regular
    // expression that stopped matching returns exactly that.
    expect(packageInclude.length).toBeGreaterThan(0);
  });

  it('found the root browser include list, covering more than one package', () => {
    expect(rootBrowserInclude.length).toBeGreaterThanOrEqual(6);
    // Two entries from packages this file has nothing to do with, so a parse that only
    // matched widget entries — or a regular expression that matched the wrong array — shows
    // here rather than passing as a mirror of one string against itself.
    expect(rootBrowserInclude).toContain('packages/markdown/test/math.test.js');
    expect(rootBrowserInclude).toContain(VIEWER_CONVENTION);
  });
});

describe('the mcq project and the root browser list carry one identical string', () => {
  it('includes exactly one entry, because membership is a directory and not a list', () => {
    // A second entry is not a smaller version of the same thing: it is the enumeration model
    // coming back, and with it the drift the convention exists to remove. The failure names
    // every entry rather than a count, so the diff reads as a diff.
    expect(packageInclude).toEqual([CONVENTION]);
  });

  it('excludes that same string from the node project', () => {
    // `BROWSER_INCLUDE` IS THE NODE PROJECT'S EXCLUDE. This is the assertion that keeps every
    // file under `test/browser/` from also running under `node`, where `document` is
    // undefined and the failure is attributed to the element rather than to the config.
    expect(rootBrowserInclude).toContain(CONVENTION);
  });

  it('states the convention as a glob under test/browser, not as a file', () => {
    // Guards the shape rather than the value: a change from `**/*.test.js` to a single named
    // file would satisfy both assertions above by editing this file's constant, and would
    // silently return the project to enumeration.
    expect(CONVENTION.endsWith('/test/browser/**/*.test.js')).toBe(true);
  });

  it('does not collide with the viewer’s entry or with any other widget’s', () => {
    // Six projects now decide membership by directory. If any prefix were ever widened to
    // cover another's tree, both projects would claim the same files and each file would
    // run twice — the drift this convention removes, arriving through the convention itself.
    const neighbours = [
      VIEWER_CONVENTION,
      FLASHCARD_CONVENTION,
      RATING_CONVENTION,
      SHORT_ANSWER_CONVENTION,
      ORDERING_CONVENTION,
    ];

    for (const neighbour of neighbours) {
      expect(CONVENTION).not.toEqual(neighbour);
      // Genuinely declared at the root, so this fails if one is ever removed rather than
      // quietly comparing against a string nothing uses.
      expect(rootBrowserInclude).toContain(neighbour);
    }

    expect(rootBrowserInclude.filter((entry) => entry === CONVENTION)).toHaveLength(1);
  });
});

describe('the comparison fires against a manufactured divergence of the PARSED lists', () => {
  // Every case here feeds a literal source string through `arrayEntries`, because
  // `arrayEntries` is the only part of this file that can actually break. The mirror
  // assertions above are `toEqual` and `toContain`; if the parser returns the wrong entries
  // they compare the wrong entries and agree.

  it('reports a package list that names a file instead of the convention', () => {
    const parsed = arrayEntries(
      "include: ['widgets/mcq/test/browser/element.test.js']",
      PACKAGE_OPENING,
    );

    // The parse itself first: a case that went on to compare `[]` against `[CONVENTION]`
    // would report a divergence and pass for the wrong reason.
    expect(parsed).toEqual(['widgets/mcq/test/browser/element.test.js']);
    expect(parsed).not.toEqual([CONVENTION]);
  });

  it('reports a root list from which the convention is absent', () => {
    const parsed = arrayEntries(
      "const BROWSER_INCLUDE = [\n  'packages/markdown/test/math.test.js',\n  'widgets/mcq/test/browser/*.test.js',\n];",
      ROOT_OPENING,
    );

    // Two entries, one of them a NEAR miss — a single `*` where the convention has two.
    // `toContain` is a string equality over the array, so the near miss is a miss.
    expect(parsed).toHaveLength(2);
    expect(parsed).not.toContain(CONVENTION);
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
