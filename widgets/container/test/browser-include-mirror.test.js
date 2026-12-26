// The two include lists must mirror each other exactly, and this is what says so.
//
// THE FAILURE THIS PREVENTS IS SILENT AND IT GOES IN BOTH DIRECTIONS. The root config's
// `BROWSER_INCLUDE` is the `node` project's EXCLUDE list. A browser test file listed in a package's
// project but missing from the root array is therefore not skipped — it RUNS TWICE, once in the
// browser project where it belongs and once in the node project, where `document` is undefined and
// the failure looks like a bug in the element under test. And a file listed at the root but absent
// from the package's project is excluded from `node` and included in nothing, so it never runs at
// all while continuing to appear in the repository as a test somebody wrote.
//
// This is `widgets/ordering/test/browser-include-mirror.test.js` with the prefix changed and the
// count corrected, and the copy is deliberate: the convention it enforces is a convention precisely
// because more than one project follows it. The Container is the seventh project to decide
// membership by directory. It runs in the `node` project because it is a question about two files'
// text.
//
// ── "FIVE IS THE FINAL COUNT" IS NOW FALSE, AND THIS FILE IS THE SIXTH WIDGET ──
//
// Each of the five existing widget mirror files carries a paragraph headed "FIVE IS THE FINAL COUNT,
// AND THAT IS STATED HERE RATHER THAN LEFT TO BE INFERRED", written when the Ordering landed and
// true of the phase it was written in. It is not true of this repository. The container is the sixth
// widget, `WIDG-07` and `VIEW-06` admitted it to v1, and the root `vitest.config.ts` was corrected
// when this widget was added — its comment now says so in terms.
//
// THE FIVE SIBLING FILES WERE NOT CORRECTED, AND THAT IS RECORDED HERE RATHER THAN LEFT FOR A READER
// TO DISCOVER. All five still say five, and none of their neighbour lists names
// `widgets/container/test/browser/**/*.test.js`. They are not this plan's files: a partial edit
// across five files owned by five earlier plans would leave the thirty-six comparisons in a state no
// one file could describe, and the debt is recorded in this phase's deferred items and in this
// plan's summary. WHAT THAT COSTS TODAY IS EXACTLY ONE THING AND IT IS WORTH NAMING: this file
// compares its own prefix against all six of the others, so a prefix widened to swallow the widget
// tree fails HERE; but if somebody removed the CONTAINER entry from the root array, only this file
// would notice — the five siblings do not name it, so their "every neighbour is genuinely declared"
// case would stay green. The asymmetry is one-directional and it is this file's to carry until the
// five are updated.
//
// READ AS SOURCE RATHER THAN IMPORTED. Importing either config would execute it, and the package's
// config resolves a Playwright provider factory — a dependency this check has no business needing,
// in the project that is fast specifically because it needs none of them.
//
// WHAT THIS FILE DELIBERATELY DOES NOT CHECK, NAMED SO IT IS NOT MISTAKEN FOR AN OVERSIGHT: that the
// glob actually selects a file on disk. A glob with a typo is identical on both sides, mirrors
// perfectly, and selects nothing — the same silent pass in a new costume. That check belongs to
// `pnpm gate:test-selectors`, which fails on an empty result for every selector in
// `test-selectors.json`. Seventeen `container` selectors are declared there.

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
 * SPELLED OUT HERE RATHER THAN DERIVED FROM EITHER CONFIG. A test that read the value from one side
 * and compared it against the other would pass whatever the two of them became together — including
 * an explicit file list that reintroduced the drift, or a glob narrowed to one file. This literal is
 * the third party, and changing the convention now requires changing it here, which is where the
 * argument for changing it has to be written down.
 */
const CONVENTION = 'widgets/container/test/browser/**/*.test.js';

/** The viewer's entry, so a parse that matched the wrong array shows up. */
const VIEWER_CONVENTION = 'packages/viewer/test/browser/**/*.test.js';

/**
 * The other five widget-tier conventions, and the ones this file's prefix is a character-level
 * neighbour of.
 *
 * They are compared against below for a reason the viewer's entry cannot cover: all six widget
 * conventions live under `widgets/`, so a prefix widened by one path segment — `widgets/*` rather
 * than `widgets/container` — collides with all five of their trees specifically, and every file in
 * them would then be claimed by two projects and run twice.
 */
const MCQ_CONVENTION = 'widgets/mcq/test/browser/**/*.test.js';
const FLASHCARD_CONVENTION = 'widgets/flashcard/test/browser/**/*.test.js';
const RATING_CONVENTION = 'widgets/rating/test/browser/**/*.test.js';
const SHORT_ANSWER_CONVENTION = 'widgets/short-answer/test/browser/**/*.test.js';
const ORDERING_CONVENTION = 'widgets/ordering/test/browser/**/*.test.js';

/** Every browser convention currently declared, this one included. Seven, not six. */
const ALL_CONVENTIONS = [
  VIEWER_CONVENTION,
  MCQ_CONVENTION,
  FLASHCARD_CONVENTION,
  RATING_CONVENTION,
  SHORT_ANSWER_CONVENTION,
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

// The two openings, hoisted to constants so the divergence block below exercises the same value the
// real parse uses rather than a retyped copy that can drift away from it. A test proving a regular
// expression works is worth nothing if it is not the regular expression this file actually runs.
/** Matches the package config's `include:` opening, in either of its two literal shapes. */
const PACKAGE_OPENING = /include:\s*\[|include:\s*'/;
/** Matches the root config's `BROWSER_INCLUDE` opening. */
const ROOT_OPENING = /const BROWSER_INCLUDE = \[/;

const packageInclude = arrayEntries(readFileSync(PACKAGE_CONFIG, 'utf8'), PACKAGE_OPENING);
const rootBrowserInclude = arrayEntries(readFileSync(ROOT_CONFIG, 'utf8'), ROOT_OPENING);

describe('both include lists were actually parsed', () => {
  it('found the container project’s include list', () => {
    // Anti-vacuity, first. Two empty arrays mirror each other perfectly, and a regular expression
    // that stopped matching returns exactly that.
    expect(packageInclude.length).toBeGreaterThan(0);
  });

  it('found the root browser include list, covering more than one package', () => {
    expect(rootBrowserInclude.length).toBeGreaterThanOrEqual(10);
    // Two entries from packages this file has nothing to do with, so a parse that only matched
    // widget entries — or a regular expression that matched the wrong array — shows here rather than
    // passing as a mirror of one string against itself.
    expect(rootBrowserInclude).toContain('packages/markdown/test/math.test.js');
    expect(rootBrowserInclude).toContain(VIEWER_CONVENTION);
  });
});

describe('the container project and the root browser list carry one identical string', () => {
  it('includes exactly one entry, because membership is a directory and not a list', () => {
    // A second entry is not a smaller version of the same thing: it is the enumeration model coming
    // back, and with it the drift the convention exists to remove. The failure names every entry
    // rather than a count, so the diff reads as a diff.
    expect(packageInclude).toEqual([CONVENTION]);
  });

  it('excludes that same string from the node project', () => {
    // `BROWSER_INCLUDE` IS THE NODE PROJECT'S EXCLUDE. This is the assertion that keeps every file
    // under `test/browser/` from also running under `node`, where `document` is undefined and the
    // failure is attributed to the element rather than to the config. NINE such files exist in this
    // package today, which makes the consequence concrete rather than hypothetical.
    expect(rootBrowserInclude).toContain(CONVENTION);
  });

  it('states the convention as a glob under test/browser, not as a file', () => {
    // Guards the shape rather than the value: a change from `**/*.test.js` to a single named file
    // would satisfy both assertions above by editing this file's constant, and would silently return
    // the project to enumeration.
    expect(CONVENTION.endsWith('/test/browser/**/*.test.js')).toBe(true);
  });

  it('does not collide with any other declared browser convention', () => {
    // Seven projects now decide membership by directory. If any prefix were ever widened to cover
    // another's tree, both projects would claim the same files and each file would run twice — the
    // drift this convention removes, arriving through the convention itself.
    //
    // THE FIVE WIDGET COMPARISONS ARE THE ONES THAT EARN THEIR PLACE HERE. The viewer's tree is under
    // `packages/` and could only collide with this one by a change nobody would make by accident.
    // The other five are under `widgets/`, one path segment away, and
    // `widgets/*/test/browser/**/*.test.js` — which is what somebody writes when they notice they
    // have typed nearly the same string six times — swallows all of them.
    expect(new Set(ALL_CONVENTIONS).size).toBe(ALL_CONVENTIONS.length);
    for (const neighbour of [
      VIEWER_CONVENTION,
      MCQ_CONVENTION,
      FLASHCARD_CONVENTION,
      RATING_CONVENTION,
      SHORT_ANSWER_CONVENTION,
      ORDERING_CONVENTION,
    ]) {
      expect(CONVENTION).not.toEqual(neighbour);
    }

    // Every neighbour is genuinely declared at the root, so this file fails if one is ever removed
    // rather than quietly comparing against a string nothing uses.
    for (const neighbour of ALL_CONVENTIONS) {
      expect(rootBrowserInclude).toContain(neighbour);
    }

    expect(rootBrowserInclude.filter((entry) => entry === CONVENTION)).toHaveLength(1);
  });

  it('names the container project in the root config’s projects array', () => {
    // The include strings can agree perfectly while the project is not loaded at all, in which case
    // every file under `test/browser/` is excluded from `node` and included in nothing — the second
    // half of the silent failure, and the half the two arrays cannot see. Asserted as raw text for
    // the same reason the arrays are read as source.
    expect(readFileSync(ROOT_CONFIG, 'utf8')).toContain("'./widgets/container/vitest.config.ts'");
  });

  it('is the SIXTH widget entry, and the root config says so rather than still saying five', () => {
    // THE COUNT CORRECTION, ASSERTED RATHER THAN ONLY DESCRIBED IN THIS FILE'S HEADER. The root
    // config carried "five is the final count" until it was corrected when this widget was added; this case is what
    // stops the correction being reverted by somebody tidying a comment. The five sibling mirror
    // files still carry the old wording and are NOT asserted here, because they are not this plan's
    // files and a case asserting their wording would be a case that goes red on somebody else's
    // correct edit.
    const root = readFileSync(ROOT_CONFIG, 'utf8');
    expect(root).toContain('IS THE SIXTH');
    // The count is of the repository-rooted widget projects. The widgets generated by the nub
    // kit, and true-false's Solid build laid out as one, are rooted at themselves and named in
    // the root list under their own note.
    const kitWidgets = [
      'acme-word-pick',
      'fill-blanks',
      'matching',
      'true-false',
      'true-false-solid',
    ];
    const repoRooted = rootBrowserInclude.filter(
      (entry) =>
        entry.startsWith('widgets/') &&
        !kitWidgets.some((kit) => entry.startsWith(`widgets/${kit}/`)),
    );
    // Nine since the audio widget; eight since image hotspots; seven since the video widget. All
    // are rooted at the repository like this one.
    expect(repoRooted).toHaveLength(9);
  });
});

describe('the comparison fires against a manufactured divergence of the PARSED lists', () => {
  // Every case here feeds a literal source string through `arrayEntries`, because `arrayEntries` is
  // the only part of this file that can actually break. The mirror assertions above are `toEqual`
  // and `toContain`; if the parser returns the wrong entries they compare the wrong entries and
  // agree.

  it('reports a package list that names a file instead of the convention', () => {
    const parsed = arrayEntries(
      "include: ['widgets/container/test/browser/element.test.js']",
      PACKAGE_OPENING,
    );

    // The parse itself first: a case that went on to compare `[]` against `[CONVENTION]` would
    // report a divergence and pass for the wrong reason.
    expect(parsed).toEqual(['widgets/container/test/browser/element.test.js']);
    expect(parsed).not.toEqual([CONVENTION]);
  });

  it('reports a root list from which the convention is absent', () => {
    const parsed = arrayEntries(
      "const BROWSER_INCLUDE = [\n  'packages/markdown/test/math.test.js',\n  'widgets/container/test/browser/*.test.js',\n];",
      ROOT_OPENING,
    );

    // Two entries, one of them a NEAR miss — a single `*` where the convention has two. `toContain`
    // is a string equality over the array, so the near miss is a miss.
    expect(parsed).toHaveLength(2);
    expect(parsed).not.toContain(CONVENTION);
  });

  it('reports a widened prefix that swallows every widget tree at once', () => {
    // The collision case, manufactured. This is the edit somebody makes to remove what looks like
    // duplication, and the parsed result is a single entry that equals NONE of the six widget
    // conventions while matching every file under all of them.
    const parsed = arrayEntries(
      "const BROWSER_INCLUDE = [\n  'widgets/*/test/browser/**/*.test.js',\n];",
      ROOT_OPENING,
    );

    expect(parsed).toEqual(['widgets/*/test/browser/**/*.test.js']);
    for (const swallowed of [
      CONVENTION,
      MCQ_CONVENTION,
      FLASHCARD_CONVENTION,
      RATING_CONVENTION,
      SHORT_ANSWER_CONVENTION,
      ORDERING_CONVENTION,
    ]) {
      expect(parsed).not.toContain(swallowed);
    }
  });

  it('returns an empty parse when the opening does not match — the silent-failure path', () => {
    // `arrayEntries` returns `[]` rather than throwing when the opening is absent, and an empty array
    // satisfies nothing above except by way of the anti-vacuity block. This records the behaviour at
    // the unit level, so a future change that starts throwing, or starts returning a partial parse,
    // is visible here rather than as a mirror check that has quietly stopped comparing anything.
    expect(arrayEntries("const SOMETHING_ELSE = ['a.test.js'];", ROOT_OPENING)).toEqual([]);
    expect(arrayEntries("excludes: ['a.test.js']", PACKAGE_OPENING)).toEqual([]);
  });
});
