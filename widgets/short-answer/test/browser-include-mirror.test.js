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
// This is `widgets/rating/test/browser-include-mirror.test.js` with the prefix changed, and
// the copy is deliberate: the convention it enforces is a convention precisely because more
// than one project follows it. The Short Answer is the fifth project to decide membership by
// directory. It runs in the `node` project because it is a question about two files' text.
//
// READ AS SOURCE RATHER THAN IMPORTED. Importing either config would execute it, and the
// package's config resolves a Playwright provider factory — a dependency this check has no
// business needing, in the project that is fast specifically because it needs none of them.
//
// ── THE NEIGHBOUR LIST IS NOW COMPLETE IN EVERY DIRECTION, WHICH IT WAS NOT BEFORE ──
//
// The Rating's copy of this file predicted the list would grow twice more and told the next
// author to extend rather than replace it. Extending it in the NEWEST file alone is what the
// three older files had each done, and it produces a comparison set that is complete only
// when read from the most recent widget: the MCQ's copy compared against the viewer and
// nothing else, and the Flashcard's added the MCQ but could not know about the two that came
// after it. So a prefix removed from, say, `widgets/mcq/vitest.config.ts` was visible from
// the Rating's file and from this one and from neither of the other two.
//
// All five files now name all five widget conventions. That is five comparisons per file
// rather than a growing tail on the newest one, and the property it buys is that ANY of them
// going red is enough — which is what makes this check survive somebody deleting the file
// they think is the redundant copy.
//
// FIVE IS THE FINAL COUNT FOR THIS PHASE. The Rating's prediction of two further growths has
// now resolved — short-answer and ordering — and every one of the five
// files says so in place of the prediction, so nobody arrives here looking for a sixth that
// never comes. A sixth widget, whenever one arrives, extends all five of these lists and adds
// a sixth file; it does not append to whichever happens to be newest.
//
// WHAT THIS FILE DELIBERATELY DOES NOT CHECK, NAMED SO IT IS NOT MISTAKEN FOR AN OVERSIGHT:
// that the glob actually selects a file on disk. A glob with a typo is identical on both
// sides, mirrors perfectly, and selects nothing — the same silent pass in a new costume.
// That check belongs to `pnpm gate:test-selectors`, which fails on an empty result for every
// selector in `test-selectors.json`. Seven `short-answer` selectors were seeded there,
// before any of these files existed; four of them — `short-answer-field`,
// `short-answer-response-event`, `short-answer-unconfigured` and
// `short-answer-live-region-absent` — are resolved by this package's two browser spec files
// as of this plan, and the remaining three stay PENDING until the files they name
// are written.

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
const CONVENTION = 'widgets/short-answer/test/browser/**/*.test.js';

/** The viewer's entry, so a parse that matched the wrong array shows up. */
const VIEWER_CONVENTION = 'packages/viewer/test/browser/**/*.test.js';

/**
 * The other widget-tier conventions, and the ones this file's prefix is a character-level
 * neighbour of.
 *
 * They are compared against below for a reason the viewer's entry cannot cover: all five
 * widget conventions live under `widgets/`, so a prefix widened by one path segment —
 * `widgets/*` rather than `widgets/short-answer` — collides with all four of their trees
 * specifically, and every file in them would then be claimed by two projects and run twice.
 */
const MCQ_CONVENTION = 'widgets/mcq/test/browser/**/*.test.js';
const FLASHCARD_CONVENTION = 'widgets/flashcard/test/browser/**/*.test.js';
const RATING_CONVENTION = 'widgets/rating/test/browser/**/*.test.js';

/**
 * The Ordering's entry, added with the Ordering and the last this phase produces.
 *
 * Its glob matches no file on disk as of that point: the Ordering's two pure
 * modules are built first and the browser files arrive after them. That is not a reason to
 * leave it out of this list. What is compared here is two PREFIXES, and a prefix can be
 * widened into a tree before there is anything in it.
 */
const ORDERING_CONVENTION = 'widgets/ordering/test/browser/**/*.test.js';

/** Every browser convention currently declared, this one included. */
const ALL_CONVENTIONS = [
  VIEWER_CONVENTION,
  MCQ_CONVENTION,
  FLASHCARD_CONVENTION,
  RATING_CONVENTION,
  ORDERING_CONVENTION,
  CONVENTION,
];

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
  it('found the short-answer project’s include list', () => {
    // Anti-vacuity, first. Two empty arrays mirror each other perfectly, and a regular
    // expression that stopped matching returns exactly that.
    expect(packageInclude.length).toBeGreaterThan(0);
  });

  it('found the root browser include list, covering more than one package', () => {
    expect(rootBrowserInclude.length).toBeGreaterThanOrEqual(9);
    // Two entries from packages this file has nothing to do with, so a parse that only
    // matched widget entries — or a regular expression that matched the wrong array — shows
    // here rather than passing as a mirror of one string against itself.
    expect(rootBrowserInclude).toContain('packages/markdown/test/math.test.js');
    expect(rootBrowserInclude).toContain(VIEWER_CONVENTION);
  });
});

describe('the short-answer project and the root browser list carry one identical string', () => {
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

  it('does not collide with any other declared browser convention', () => {
    // Six projects now decide membership by directory. If any prefix were ever widened to
    // cover another's tree, both projects would claim the same files and each file would run
    // twice — the drift this convention removes, arriving through the convention itself.
    //
    // THE FOUR WIDGET COMPARISONS ARE THE ONES THAT EARN THEIR PLACE HERE. The viewer's tree
    // is under `packages/` and could only collide with this one by a change nobody would
    // make by accident. The other four are under `widgets/`, one path segment away, and
    // `widgets/*/test/browser/**/*.test.js` — which is what somebody writes when they notice
    // they have typed nearly the same string five times — swallows all of them.
    expect(new Set(ALL_CONVENTIONS).size).toBe(ALL_CONVENTIONS.length);
    for (const neighbour of [
      VIEWER_CONVENTION,
      MCQ_CONVENTION,
      FLASHCARD_CONVENTION,
      RATING_CONVENTION,
      ORDERING_CONVENTION,
    ]) {
      expect(CONVENTION).not.toEqual(neighbour);
    }

    // Every neighbour is genuinely declared at the root, so this file fails if one is ever
    // removed rather than quietly comparing against a string nothing uses.
    for (const neighbour of ALL_CONVENTIONS) {
      expect(rootBrowserInclude).toContain(neighbour);
    }

    expect(rootBrowserInclude.filter((entry) => entry === CONVENTION)).toHaveLength(1);
  });

  it('names the short-answer project in the root config’s projects array', () => {
    // The include strings can agree perfectly while the project is not loaded at all, in
    // which case every file under `test/browser/` is excluded from `node` and included in
    // nothing — the second half of the silent failure, and the half the two arrays cannot
    // see. Asserted as raw text for the same reason the arrays are read as source.
    expect(readFileSync(ROOT_CONFIG, 'utf8')).toContain(
      "'./widgets/short-answer/vitest.config.ts'",
    );
  });
});

describe('the comparison fires against a manufactured divergence of the PARSED lists', () => {
  // Every case here feeds a literal source string through `arrayEntries`, because
  // `arrayEntries` is the only part of this file that can actually break. The mirror
  // assertions above are `toEqual` and `toContain`; if the parser returns the wrong entries
  // they compare the wrong entries and agree.

  it('reports a package list that names a file instead of the convention', () => {
    const parsed = arrayEntries(
      "include: ['widgets/short-answer/test/browser/element.test.js']",
      PACKAGE_OPENING,
    );

    // The parse itself first: a case that went on to compare `[]` against `[CONVENTION]`
    // would report a divergence and pass for the wrong reason.
    expect(parsed).toEqual(['widgets/short-answer/test/browser/element.test.js']);
    expect(parsed).not.toEqual([CONVENTION]);
  });

  it('reports a root list from which the convention is absent', () => {
    const parsed = arrayEntries(
      "const BROWSER_INCLUDE = [\n  'packages/markdown/test/math.test.js',\n  'widgets/short-answer/test/browser/*.test.js',\n];",
      ROOT_OPENING,
    );

    // Two entries, one of them a NEAR miss — a single `*` where the convention has two.
    // `toContain` is a string equality over the array, so the near miss is a miss.
    expect(parsed).toHaveLength(2);
    expect(parsed).not.toContain(CONVENTION);
  });

  it('reports a widened prefix that swallows every widget tree at once', () => {
    // The collision case, manufactured. This is the edit somebody makes to remove what looks
    // like duplication, and the parsed result is a single entry that equals NONE of the five
    // widget conventions while matching every file under all of them.
    const parsed = arrayEntries(
      "const BROWSER_INCLUDE = [\n  'widgets/*/test/browser/**/*.test.js',\n];",
      ROOT_OPENING,
    );

    expect(parsed).toEqual(['widgets/*/test/browser/**/*.test.js']);
    expect(parsed).not.toContain(CONVENTION);
    expect(parsed).not.toContain(MCQ_CONVENTION);
    expect(parsed).not.toContain(FLASHCARD_CONVENTION);
    expect(parsed).not.toContain(RATING_CONVENTION);
    expect(parsed).not.toContain(ORDERING_CONVENTION);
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
