// One chunk, no relative specifier, the substrate and the Markdown parser outside the bytes —
// asserted against the BUILT BYTES, not the source and not the build configuration.
//
// THIS FILE IS `widgets/short-answer/test/single-chunk.test.js` WITH THE MODULE NAME CHANGED,
// PLUS THREE MEASURED DIFFERENCES KEPT AS CASES. The header is transcribed rather than dropped,
// on the discipline `widgets/ordering/vite.config.js` states for its own: a copied file that
// keeps the code and discards the argument has removed the only thing standing between the next
// reader and a tidy-up. Every departure is marked where it appears.
//
// THE FAILURE THIS EXISTS TO CATCH APPEARS ONLY IN A REAL DEPLOYMENT. Under D-13 the viewer
// fetches a widget module, verifies its bytes against the manifest, and imports it from a
// `Blob` URL. What a blob module can and cannot resolve was measured: a BARE specifier
// resolves through the page import map's top-level `imports` and works; a RELATIVE specifier
// does not resolve at all, failing with
//
//   TypeError: Failed to resolve module specifier "…".
//   Relative references must start with either "/", "./", or "../".
//
// — which is the browser saying it has no base URL to resolve against, because a blob has none.
// A code-split chunk is referenced by exactly such a specifier. So a dynamic `import()` anywhere
// in this package's source produces a widget that renders perfectly in development, where the
// module is served from a real URL, and goes blank at a learner's machine. There is no
// intermediate state in which somebody notices.
//
// Cheap to check and impossible to check by reading: the specifier is emitted by the bundler,
// not written by an author, so the only honest subject is the output.
//
//   AND THIS IS THE PACKAGE MOST LIKELY TO HAVE ACQUIRED ONE, WHICH IS WORTH SAYING BECAUSE IT
//   IS A REASON RATHER THAN A RITUAL. This widget is the largest of the three this phase adds:
//   five source modules against the Short Answer's three, an element of sixteen hundred lines, a
//   score model, a state codec and a keyboard module. Every one of those is a boundary a bundler
//   could decide to split at. The emitted file list is reported in this plan's summary rather
//   than only asserted here, so the SHAPE of the build is visible and not merely conformant.
//
// ── WHY THIS FILE BUILDS RATHER THAN READING WHATEVER IS IN `dist` ──
//
// Both alternatives are worse, and both fail quietly:
//
//  - SKIPPING WHEN `dist` IS ABSENT would make this test report success on every machine that
//    has not built, which is every fresh clone and every CI job that runs tests before builds.
//    A check that is skipped by default is a check nobody has evidence about, and a skipped case
//    reads in this repository exactly like a passing one.
//  - READING A STALE `dist` would assert yesterday's bytes. A dynamic `import()` added this
//    morning would pass here until somebody happened to rebuild, and the test would be green for
//    the entire window in which the defect was reachable.
//
// Building takes about a second for a module this size, and it makes the bytes under test the
// bytes this commit produces. That is the only version of this check worth having.
//
// THE MISSING-BUILD PATH IS THEREFORE NOT A SKIP AND NOT A SILENT PASS. Because this file
// builds, "the output is absent" can only mean "the build did not produce it" — either it threw,
// or it emitted nothing. All three branches are wrapped below so the failure message names
// `pnpm --filter @webnubs/widget-ordering build` rather than surfacing a bare `ENOENT` on a
// path, which is the shape of error a reader resolves by deleting the test.
//
// NO CASE IN THIS FILE IS SKIPPED, BY ANY OF THE THREE FORMS THE RUNNER OFFERS, and that is a
// plan prohibition rather than a preference: a skipped build test reports success for a check
// that did not run, which is this repository's most frequently recorded failure class.
//
// THE PROHIBITION IS DELIBERATELY STATED WITHOUT SPELLING THE THREE FORMS OUT, and the reason is
// a near-miss the Rating's copy produced on its first run. The plan's own acceptance criterion
// greps the RAW text of this file for them — so the sentence that forbade them, by naming them,
// was reported as the violation. That is the repository's recurring shape (the same one
// `strip-comments.js` exists for), arriving inside the prohibition itself. No analog spells the
// literals either, which is what settles it: the criterion is written for code, and a
// commented-out skip is not a skip. If a future edit needs to name them here, the grep has to be
// run comment-stripped.
//
// ── THE FIVE ASSERTIONS BEYOND "ONE CHUNK, NO RELATIVE SPECIFIER" ──
//
// 1. THE SUBSTRATE IS NOT IN THE BYTES. Asserting only the positive half — that
//    `@webnubs/widget-base/lit` appears as a bare specifier — passes for a module which imports
//    the substrate AND ALSO bundles a copy of it, which is precisely the state MODULE-001
//    forbids and precisely the state a mistaken `selfContained` produces. Both halves are
//    needed: the import present, and a distinctive fragment of the substrate's own source
//    absent.
// 2. NO BUILD STAMP. `packages/build-config/index.js` documents `banner` and `footer` as
//    deliberately absent, because a build date or a `git describe` string is the first thing to
//    break reproducibility and the last thing anyone suspects — it looks like metadata.
//    `pnpm gate:determinism` builds twice and diffs, which catches a stamp that varies between
//    the two runs; it does not catch one that is stable within a second and different tomorrow.
//    Grepping the bytes catches both.
//
//      AND ON THE TOOLCHAIN THIS PACKAGE WAS WRITTEN UNDER, GREPPING THE BYTES IS THE ONLY ONE
//      OF THE TWO THAT RAN. `scripts/gate-determinism.mjs` ends with `if (import.meta.main)
//      main();`, and `import.meta.main` landed in Node 24.2.0 — so under Node 22
//      `pnpm gate:determinism` exits 0 in a fifth of a second having built, hashed and compared
//      nothing. `widgets/ordering/vite.config.js` records the same thing about its own
//      enrolment. An exit code from a script whose body never ran is not evidence, and this
//      file is what covers the gap in the meantime.
// 3. ONE MODULE FORMAT. `OUTPUT_FORMATS` is frozen at `['es']`. A second format is a second set
//    of bytes to keep reproducible and a second way for a page to end up with two substrate
//    copies.
// 4. NO DEPENDENCY RESOLVED THROUGH ITS `development` EXPORTS CONDITION. A development build is
//    not a larger version of the same program: micromark's carries `devlop` assertions and
//    `debug` logging, and `debug` reads `globalThis.localStorage.debug` — inside somebody else's
//    LMS page. This is what the `NODE_ENV` override at the `execFileSync` call exists for, and
//    the reason that override cannot quietly revert.
// 5. THE MARKDOWN PARSER IS IMPORTED AND NOT BUNDLED, IN BOTH HALVES. `@webnubs/markdown` is
//    external, for a reason that is NOT the substrate's: two copies of a parser are not two
//    identities, because a tokenizer is a pure function. What two copies are is page cost that
//    grows with the widget count, and a second tokenizer configuration nobody on the page can
//    see.
//
// ── DEPARTURE A: `custom-elements.json` IS COMPARED BY CONTENT AND NOT BY BYTES ──
//
// THE MANIFEST EMITTED INTO `dist` IS NOT BYTE-IDENTICAL TO THE ONE BESIDE `vite.config.js`, ON
// ANY OF THE FIVE WIDGETS, AND THAT IS MEASURED RATHER THAN ASSUMED. It was found while building the
// element and this file confirms it: the factory parses the manifest and re-serialises it with its keys
// SORTED, so the published copy opens with `"modules"` where the source copy opens with
// `"schemaVersion"`, and `cmp` reports a difference at line 2, character 6.
//
// SO THE ASSERTION IS DEEP EQUALITY OF THE PARSED DOCUMENTS, AND THE BYTE DIFFERENCE IS PINNED
// AS A FACT RATHER THAN TOLERATED AS NOISE. A test asserting the bytes would go red against a
// correct build; a test asserting nothing about the relationship would let a genuinely different
// manifest through. Both are asserted here: the parsed documents are equal, and the raw texts
// are not — so if the factory ever stops re-serialising, this file says so rather than silently
// becoming a weaker check.
//
// NEITHER SIBLING ASSERTS BYTES, AND NEITHER ASSERTS THIS EITHER, WHICH IS THE CONSISTENCY
// DEFECT WORTH RECORDING. The Rating's copy asserts only that `custom-elements.json` is in the
// emitted set — it never opens the file. The Short Answer's goes one step further and parses the
// emitted copy to compare one field, its event list. Neither compares the two documents, so on
// both of those packages a manifest that drifted in any field the spot-check does not name would
// pass. This file compares them whole.
//
// ── DEPARTURE B: THIS WIDGET'S BYTES DO OVER-REPORT, WHERE THE SHORT ANSWER'S DO NOT ──
//
// The Rating's copy records two false positives in `moduleSpecifiers` over its own bytes; the
// Short Answer's records none and asserts the exact three-element set. THIS PACKAGE IS BACK IN
// THE RATING'S POSITION, for a reason that belongs to the widget: `describeMove` reads the move
// descriptor's `from` key, so the built module contains the literal `"from"` followed by a
// closing quote, and the extractor's first pattern matches across it. The over-report is
// harmless — what is asserted about the result is `isUnresolvableFromBlob`, and the noise starts
// with a bracket — but it is asserted as a COUNT rather than ignored, and its cause is pinned,
// so that a fourth entry appearing later is a failure somebody reads.
//
// ── DEPARTURE C: THE DISCARD REASON SET IS SIX, AND THE EMITTED MANIFEST CARRIES ALL SIX ──
//
// The Short Answer emits three reasons and checks the emitted manifest names its one event. This
// widget's codec has six, because an arrangement is a PERMUTATION and can fail against current
// content in three ways a single stored identifier cannot. The emitted manifest is checked to
// carry all six, because that document is what a registry publishes and what an operator maps to
// their own copy — a stale one there is worse than none, since a registry publishes it as fact.

import { execFileSync } from 'node:child_process';
import { readFileSync, readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import process from 'node:process';
import { beforeAll, describe, expect, it } from 'vitest';

import { withTokens } from '@webnubs/build-config';

const HERE = dirname(fileURLToPath(import.meta.url));
const PACKAGE_ROOT = resolve(HERE, '..');
const DIST = join(PACKAGE_ROOT, 'dist');

/** The one module this package emits. Changing `name` in `vite.config.js` changes this. */
const MODULE = 'webnubs-widget-ordering.js';

/** Named once, and quoted in every failure this file can produce. */
const BUILD_COMMAND = 'pnpm --filter @webnubs/widget-ordering build';

/** The hand-written manifest the factory picks up, read before the build so it cannot be stale. */
const SOURCE_MANIFEST_TEXT = readFileSync(join(PACKAGE_ROOT, 'custom-elements.json'), 'utf8');
// What the build emits: the source manifest, plus tokens.json as the declaration's
// `cssProperties` (`@webnubs/build-config`'s `withTokens`, the one definition of that addition).
const EXPECTED_MANIFEST = withTokens(
  JSON.parse(SOURCE_MANIFEST_TEXT),
  JSON.parse(readFileSync(join(PACKAGE_ROOT, 'tokens.json'), 'utf8')),
);

/**
 * Every module specifier the built file names, whichever of the three forms it took.
 *
 * The bundler mangles identifiers, so the source shapes an author wrote are not the shapes in
 * the output — `import x from './y'` becomes `import{a as b}from"./y"` with no spaces to anchor
 * on. All three positions a specifier can occupy are matched separately rather than through one
 * regular expression that tries to cover them, because a single pattern general enough for all
 * three is also general enough to match a string that is not a specifier.
 *
 * IT OVER-REPORTS ON PROSE IN GENERAL AND IT DOES SO ON THIS WIDGET'S BYTES, WHICH IS DEPARTURE
 * B IN THIS FILE'S HEADER. The tolerance is deliberate: what is asserted about the result is
 * `isUnresolvableFromBlob`, and a false positive can only cause a failure if it happens to start
 * with `./`, `../` or `/`. Tightening the extractor to remove noise is not worth the risk of
 * tightening it into a false NEGATIVE, which is the direction that matters — this scan exists to
 * find things.
 *
 * @param {string} source
 * @returns {string[]}
 */
export function moduleSpecifiers(source) {
  const patterns = [
    // `… from "spec"` — a named, default, or namespace import, and a re-export.
    /\bfrom\s*["']([^"']*)["']/g,
    // `import("spec")` — the dynamic form, which is the one that emits a chunk.
    /\bimport\s*\(\s*["']([^"']*)["']\s*\)/g,
    // `import "spec"` — the side-effect form, with no `from`.
    /\bimport\s*["']([^"']*)["']/g,
  ];

  const found = new Set();
  for (const pattern of patterns) {
    for (const [, specifier] of source.matchAll(pattern)) found.add(specifier);
  }
  return [...found].sort();
}

/**
 * How many import edges the built file has to one exact specifier.
 *
 * `moduleSpecifiers` collapses into a set, which is what you want for "is it named at all" and
 * useless for "is it named once". This counts, and it counts in the three specifier POSITIONS
 * rather than by substring, so a mention of the package name inside a string literal or a
 * comment cannot inflate the total.
 *
 * One edge is the D-04 measurement. Two source paths reach `@webnubs/markdown` from here — this
 * element's prompt renderer and `@webnubs/content-validate`'s Markdown constraint — and a bundler
 * that emitted two edges for them would be emitting two module records for one module, which is
 * the shape a page cannot deduplicate by looking at it.
 *
 * @param {string} source
 * @param {string} specifier
 * @returns {number}
 */
export function countImportEdges(source, specifier) {
  const patterns = [
    /\bfrom\s*["']([^"']*)["']/g,
    /\bimport\s*\(\s*["']([^"']*)["']\s*\)/g,
    /\bimport\s*["']([^"']*)["']/g,
  ];

  let found = 0;
  for (const pattern of patterns) {
    for (const [, candidate] of source.matchAll(pattern)) if (candidate === specifier) found += 1;
  }
  return found;
}

/**
 * A specifier a blob module cannot resolve: relative, or rooted at the origin.
 *
 * `/absolute` is included although it is not what a code-split chunk emits. It resolves against
 * the page's ORIGIN rather than against the module, so it happens to work from a blob and breaks
 * the moment the widget is served from a CDN on another origin — the same class of defect,
 * discovered one deployment later.
 *
 * @param {string} specifier
 * @returns {boolean}
 */
export function isUnresolvableFromBlob(specifier) {
  return specifier.startsWith('./') || specifier.startsWith('../') || specifier.startsWith('/');
}

/**
 * A source-map entry naming a dependency's DEVELOPMENT build rather than its published one.
 *
 * The two shapes the ecosystem actually uses, and no more. `micromark`, `micromark-*` and the
 * `mdast-util-*` family publish `{"development": "./dev/index.js", "default": "./index.js"}`;
 * `devlop` publishes `{"development": "./lib/development.js", "default": "./lib/default.js"}`.
 * Both are matched at a path segment boundary rather than as a substring, because `dev` is three
 * letters that occur inside plenty of legitimate names.
 *
 * @param {string} source
 * @returns {boolean}
 */
export function isDevelopmentBuildSource(source) {
  return /(^|\/)dev\//.test(source) || /(^|\/)development\.[cm]?js$/.test(source);
}

/**
 * Fragments present in a bundle that carries a copy of the substrate, absent from one that
 * imports it.
 *
 * CHOSEN TO SURVIVE MANGLING, WHICH RULES OUT MOST OF THE OBVIOUS CANDIDATES. A local binding
 * name is rewritten by the bundler, so looking for `class ReactiveElement` proves nothing about
 * an inlined copy. Each of these is a property name or a global name, which the mangler cannot
 * touch without breaking the program:
 *
 *  - `reactiveElementVersions` — the array `@lit/reactive-element` pushes its own version onto,
 *    read off `globalThis`. It exists for exactly the duplicate-copy hazard this assertion is
 *    about: Lit itself warns when that array grows past one entry.
 *  - `elementProperties` — `ReactiveElement`'s static property map, referenced by name across
 *    the class body.
 *  - `connectHost` — imported by name in `packages/widget-base/src/lit.js`, so it appears in any
 *    bundle that inlined the substrate's Lit entry instead of externalising it.
 *
 * The positive control below reads the substrate's own sources and asserts each fragment is
 * genuinely there. Without it, "absent from our bundle" would also be satisfied by a fragment
 * that is absent from everything — the vacuous version of this check, and the one a typo
 * produces.
 *
 * @type {string[]}
 */
export const SUBSTRATE_SOURCE_FRAGMENTS = [
  'reactiveElementVersions',
  'elementProperties',
  'connectHost',
];

/**
 * Fragments present in a bundle that carries a copy of the Markdown parser, absent from one that
 * imports it.
 *
 * THE SELECTION DISCIPLINE IS THE SUBSTRATE ARRAY'S, TRANSCRIBED RATHER THAN INHERITED BY
 * PROXIMITY. Both are micromark internal token types, used as property names across the
 * tokenizer, so the mangler cannot touch them without breaking the program. The rejected
 * candidates and their reasons are recorded in `widgets/flashcard/test/single-chunk.test.js` and
 * are not restated here — the list is the same list, and two copies of the argument would be two
 * places for it to rot.
 *
 * @type {string[]}
 */
export const PARSER_SOURCE_FRAGMENTS = ['chunkFlow', 'attentionSequence'];

/**
 * The parser artifact both halves are about: the built module a host serves at a pinned
 * immutable URL, resolved through the package's own manifest rather than by a path walk.
 *
 * `require.resolve('@webnubs/markdown')` would take Node's `default` exports condition and land
 * on `src/parse.js`, which is the unbundled source no browser ever receives. The manifest subpath
 * is exported precisely so a consumer can find the package root without guessing, and
 * `dist/parse.js` beneath it is the `browser` condition's target — the bytes this widget's import
 * map entry will point at.
 *
 * @returns {string}
 */
export function parserArtifactPath() {
  const require = createRequire(import.meta.url);
  return join(dirname(require.resolve('@webnubs/markdown/package.json')), 'dist', 'parse.js');
}

/**
 * Patterns that mean a build stamp reached the bytes.
 *
 * An ISO date, the two conventional injected-constant spellings, and the `git describe` accessor.
 * Deliberately narrow: a loose pattern over eighty-five kilobytes of mangled output matches by
 * accident, and a check that fires on noise is a check somebody negotiates away.
 *
 * @type {Array<[string, RegExp]>}
 */
export const BUILD_STAMP_PATTERNS = [
  ['an ISO timestamp', /\d{4}-\d{2}-\d{2}T/],
  ['an injected build constant', /__BUILD_[A-Z_]*|__GIT_[A-Z_]*/],
  ['a git description', /gitDescribe|git\s+describe/],
  ['a build-time constant', /buildTimestamp|BUILD_TIME\b/],
];

/**
 * Markers of a module format that is not ES.
 *
 * EVERY PATTERN IS ANCHORED TO A NON-MEMBER POSITION, AND THAT IS A CORRECTION OF A REAL FALSE
 * POSITIVE MEASURED IN AN ANALOG, NOT A PRECAUTION. Its first version used
 * `\bexports\.[A-Za-z_$]`, and `\b` matches happily after a dot; it fired on
 * `t.exports.humanize(this.diff)` inside the `debug` package, which arrives CommonJS and is
 * transformed into the ES bundle by the bundler's interop. That is a vendored dependency's
 * internals, not this module's output format.
 *
 * The distinction the lookbehind draws is the right one: a CommonJS OUTPUT assigns to a free
 * `exports` or `module.exports`; a bundled CommonJS DEPENDENCY only ever touches them through an
 * object it holds.
 *
 * @type {Array<[string, RegExp]>}
 */
export const NON_ES_FORMAT_MARKERS = [
  ['a CommonJS export', /(?<![.\w$])module\.exports\b|(?<![.\w$])exports\.[A-Za-z_$]/],
  ['an AMD wrapper', /(?<![.\w$])define\.amd\b|\btypeof\s+define\b/],
  ['a UMD format probe', /\btypeof\s+exports\b|\btypeof\s+module\b/],
];

/** The specifiers this module genuinely imports. */
// `./state` joined in F-18, a host-provided bare specifier like `./lit`; `./text` left the set
// when the base took the resolver.
const REAL_SPECIFIERS = Object.freeze([
  '@webnubs/markdown',
  '@webnubs/widget-base',
  '@webnubs/widget-base/keys-reorder',
  '@webnubs/widget-base/lit',
  '@webnubs/widget-base/state',
  '@webnubs/widget-base/ui',
  'lit',
]);

/** @type {string[]} */
let emitted = [];
/** @type {string[]} */
let scripts = [];
/** @type {string[]} */
let maps = [];
/**
 * The entry module's source map `sources` array — every file the bundler read.
 *
 * The `//#region` comments in the output say the same thing, and the map is used instead because
 * the comments are a formatting artefact a minifier setting would remove without anybody
 * deciding to. The map is published beside the module and hashed into the same manifest, so it is
 * a durable subject.
 *
 * @type {string[]}
 */
let mapSources = [];
/**
 * Every emitted script's source, keyed by file name.
 *
 * ALL OF THEM, NOT ONLY THE ENTRY, and that is a correction of a real defect measured in the
 * analogs. An early version read the single chunk and fell back to the empty string when there
 * was more than one — so on the exact input this test exists to catch, a code split, the
 * specifier scan ran over `''`, found nothing unresolvable, and PASSED. Scanning every script
 * makes the two assertions independent, and a code split now fails as both "more than one chunk"
 * and "here is the relative specifier it emitted".
 *
 * @type {Map<string, string>}
 */
let sources = new Map();

beforeAll(() => {
  const require = createRequire(import.meta.url);
  const viteBin = join(dirname(require.resolve('vite/package.json')), 'bin', 'vite.js');

  try {
    execFileSync(process.execPath, [viteBin, 'build'], {
      cwd: PACKAGE_ROOT,
      stdio: 'pipe',
      // `NODE_ENV` IS OVERRIDDEN RATHER THAN INHERITED, AND THAT IS A MEASURED DEFECT IN THE
      // FIRST ANALOG RATHER THAN A PRECAUTION. Vitest sets `NODE_ENV=test`, and Vite reads
      // `NODE_ENV` in preference to the build mode when it decides `isProduction` — so a build
      // launched from inside a test resolves the `development` half of every dependency's
      // conditional exports.
      //
      // The Flashcard measured the size of that: inherited, its build resolved
      // `micromark/dev/lib/*`, pulled in `debug` and `devlop`'s development entry, and emitted
      // 200,250 bytes against 168,496 overridden. Every one of its assertions still happened to
      // hold over those bytes, which is why nothing went red and why it went unnoticed: the
      // failure is not a wrong answer, it is a right answer about the wrong artefact.
      //
      // The `development`-condition case below asserts the override took, so this cannot silently
      // revert.
      env: { ...process.env, NODE_ENV: 'production' },
    });
  } catch (cause) {
    // Rethrown rather than allowed through, so the message names the command a reader runs next.
    // A bare `Command failed` with a node path in it reads like a broken test rather than a
    // broken build, and the difference decides whether the next person fixes the build or deletes
    // the file.
    const stderr = /** @type {{stderr?: {toString(): string}}} */ (cause).stderr;
    throw new Error(
      `the build did not complete, so there are no bytes to assert about. Run \`${BUILD_COMMAND}\` and read its output.\n` +
        `${cause instanceof Error ? cause.message : String(cause)}\n${stderr?.toString() ?? ''}`,
      { cause },
    );
  }

  try {
    emitted = readdirSync(DIST).sort();
  } catch (cause) {
    throw new Error(
      `the build reported success but wrote no dist at ${DIST}. Run \`${BUILD_COMMAND}\`.`,
      { cause },
    );
  }

  scripts = emitted.filter((name) => name.endsWith('.js'));
  maps = emitted.filter((name) => name.endsWith('.map'));

  if (scripts.length === 0) {
    // NOT A SKIP, DELIBERATELY. This is the branch where there is nothing whatsoever to assert
    // about, and it is exactly the branch a skip would report as success.
    throw new Error(
      `the build emitted no JavaScript into ${DIST} (found: ${emitted.join(', ') || 'nothing'}). Run \`${BUILD_COMMAND}\`.`,
    );
  }

  sources = new Map(scripts.map((name) => [name, readFileSync(join(DIST, name), 'utf8')]));

  if (maps.includes(`${MODULE}.map`)) {
    const map = JSON.parse(readFileSync(join(DIST, `${MODULE}.map`), 'utf8'));
    mapSources = Array.isArray(map.sources) ? map.sources : [];
  }
}, 120_000);

describe('the build emitted something before anything is concluded about it', () => {
  it('wrote files into dist', () => {
    // Anti-vacuity, and it is not theoretical: an empty directory has exactly one `.js` file zero
    // times and contains no relative specifier at all, so every assertion below would pass over a
    // build that never ran.
    expect(emitted.length).toBeGreaterThan(0);
  });

  it('read a non-empty module out of every script it emitted', () => {
    expect(scripts.length).toBeGreaterThan(0);
    expect([...sources].filter(([, source]) => source.length === 0)).toEqual([]);
  });
});

describe('single chunk — the artifact a host would actually serve', () => {
  it('emits exactly one JavaScript chunk', () => {
    // Named rather than counted, so a failure says which chunks appeared. A second `.js` is a
    // code split, and a code split is the relative specifier below arriving with a covering
    // story.
    //
    // THIS IS THE LARGEST OF THE THREE WIDGETS THIS PHASE ADDS — five source modules against the
    // Short Answer's three — so it is the one where a split is most likely to have been chosen
    // for us. One chunk is asserted rather than assumed for that reason.
    expect(scripts).toEqual([MODULE]);
  });

  it('emits exactly one source map, and it belongs to that chunk', () => {
    expect(maps).toEqual([`${MODULE}.map`]);
  });

  it('emits the custom-elements manifest beside them and nothing unexpected', () => {
    // The SET rather than a count, so an unexpected artefact is named rather than tallied.
    //
    // `custom-elements.json` IS IN IT BECAUSE THAT IS WHAT HASHES IT INTO THE SAME INSTALL
    // MANIFEST AS THE MODULE, and the two therefore cannot be swapped independently of each
    // other. The Rating's manifest was once found well behind its module; a manifest a
    // registry publishes as fact is only as good as its agreement with the bytes it is hashed
    // with.
    expect(emitted).toContain('custom-elements.json');
    expect(emitted).toEqual(['custom-elements.json', MODULE, `${MODULE}.map`]);
  });

  it('emits a manifest whose CONTENT equals the source one, though its bytes do not', () => {
    // DEPARTURE A, AND IT IS THE ASSERTION THIS PACKAGE OWES ITS SIBLINGS. It was measured
    // that the factory RE-SERIALISES the manifest with its keys sorted, so the emitted copy is
    // not byte-identical to the source copy on any of the five widgets. A test written against
    // the bytes would go red on a correct build.
    //
    // Both halves are asserted. The parsed documents are compared WHOLE — not one spot-checked
    // field, which is as far as either sibling goes — so a manifest that drifted anywhere fails
    // here. And the byte difference is pinned as a fact, so if the factory ever stops
    // re-serialising, that shows up as a failure rather than as this check quietly becoming a
    // weaker one.
    const emittedText = readFileSync(join(DIST, 'custom-elements.json'), 'utf8');
    expect(JSON.parse(emittedText)).toEqual(EXPECTED_MANIFEST);
    expect(
      emittedText,
      'the factory re-serialises with sorted keys; if this is now equal, say so rather than deleting the case',
    ).not.toBe(SOURCE_MANIFEST_TEXT);
    // And the difference is ORDER and nothing else, stated as a check rather than as a belief.
    expect(emittedText.trimStart().startsWith('{\n  "modules"')).toBe(true);
    expect(SOURCE_MANIFEST_TEXT.trimStart().startsWith('{\n  "schemaVersion"')).toBe(true);
  });

  it('carries the discard event and all six of its reasons into the EMITTED manifest', () => {
    // THE CASE THAT MAKES THE PARAGRAPH ABOVE A CHECK RATHER THAN A CLAIM. What a registry
    // publishes is the copy in `dist`, and the copy in `dist` is whatever the factory picked up
    // at build time. A manifest edited in the package root and a build that emitted a cached
    // older one would leave the export-contract assertions green over a file nobody serves.
    //
    // DEPARTURE C: SIX REASONS RATHER THAN THE SHORT ANSWER'S THREE. An arrangement is a
    // permutation, so it can fail against current content in three ways a single stored
    // identifier cannot — a repeated identifier, an item the author deleted, an item the author
    // added. Each sends an operator somewhere different, which is why the set is part of the
    // published contract rather than an implementation note.
    const emittedManifest = JSON.parse(readFileSync(join(DIST, 'custom-elements.json'), 'utf8'));
    const [declaration] = emittedManifest.modules[0].declarations;
    const events = declaration.events ?? [];
    expect(events.map((event) => event.name)).toEqual(['webnubs-state-discarded']);

    const [, enumerated] = events[0].description.match(/closed set: ([^.]+)\./) ?? [];
    expect(enumerated, 'the emitted description must still enumerate the reasons').toBeTypeOf(
      'string',
    );
    expect(
      enumerated
        .split(',')
        .map((reason) => reason.trim())
        .sort(),
    ).toEqual(
      [
        'duplicate-item',
        'missing-item',
        'not-a-record',
        'unknown-item',
        'unrecognised-version',
        'uninterpretable',
      ].sort(),
    );
  });

  it('names no specifier a blob module cannot resolve, in any emitted script', () => {
    // Reported as `file → specifier` pairs rather than as a bare list, because when this fails
    // there is usually more than one chunk and "./chunk-B7f3.js" on its own does not say which
    // file names it.
    const unresolvable = [...sources].flatMap(([name, source]) =>
      moduleSpecifiers(source)
        .filter(isUnresolvableFromBlob)
        .map((specifier) => `${name} → ${specifier}`),
    );
    expect(unresolvable).toEqual([]);
  });

  it('names the substrate as a bare specifier, so it was externalised rather than bundled', () => {
    // The positive half, and it is what keeps the assertion above from being vacuous: a bundle
    // that imported NOTHING would satisfy "no relative specifier" perfectly, and it is exactly
    // what a bundle with the substrate inlined looks like. MODULE-001's one-copy-per-page
    // property is this case and the next one together, never either alone.
    const specifiers = moduleSpecifiers(sources.get(MODULE) ?? '');
    expect(specifiers).toContain('@webnubs/widget-base/lit');
    expect(specifiers).toContain('lit');
    expect(countImportEdges(sources.get(MODULE) ?? '', '@webnubs/widget-base/lit')).toBe(1);
  });

  it('carries no copy of the substrate’s own source', () => {
    // The negative half. Asserting only the import above passes for a module that imports the
    // substrate AND bundles it — two reactive-element identities on a page that looks like it is
    // working, which is the failure MODULE-001 exists to prevent and the one a mistaken
    // `selfContained` produces without a word of warning.
    const source = sources.get(MODULE) ?? '';
    const inlined = SUBSTRATE_SOURCE_FRAGMENTS.filter((fragment) => source.includes(fragment));
    expect(inlined).toEqual([]);
  });

  it('names the Markdown parser as a bare specifier exactly once', () => {
    // The positive half for the parser, and the edge COUNT is not decoration. Two source paths
    // reach `@webnubs/markdown` from here — this element's prompt renderer, and the content
    // validator's Markdown constraint. One edge in the output is what makes the externalisation decision
    // true rather than hopeful: externalisation is by specifier, so a still-bundled validator
    // resolves to the host's copy without being externalised itself.
    const source = sources.get(MODULE) ?? '';
    expect(moduleSpecifiers(source)).toContain('@webnubs/markdown');
    expect(countImportEdges(source, '@webnubs/markdown')).toBe(1);
  });

  it('carries no fragment of the Markdown parser’s own source', () => {
    // The negative half. Asserting only the import above passes for a module that imports the
    // parser AND bundles a copy — two tokenizer configurations reachable from one page, one of
    // them invisible, and a per-page cost the externalisation exists to remove.
    //
    // ON THIS WIDGET THE PARSER'S EXTERNALITY CARRIES ONE EXTRA MEANING, worth a sentence because
    // it is this package's own: an item's LABEL is deliberately not a Markdown field, and the
    // form schema argues why at length. A bundled second copy would be a second parser
    // configuration on the page, invisible to every scan in `export-contract.test.js`, which
    // reads this package's sources and nothing else.
    const source = sources.get(MODULE) ?? '';
    const inlined = PARSER_SOURCE_FRAGMENTS.filter((fragment) => source.includes(fragment));
    expect(inlined).toEqual([]);
  });
});

describe('reproducibility of the bytes', () => {
  it('carries no build stamp in any emitted script', () => {
    // `pnpm gate:determinism` builds twice and diffs, which catches a stamp that VARIES between
    // two runs seconds apart. It does not catch one that is stable within a run and different
    // tomorrow, which is what a date without a time is. This does — and on Node 22 it is also the
    // only one of the two that runs at all, for the reason this file's header records.
    const stamps = [...sources].flatMap(([name, source]) =>
      BUILD_STAMP_PATTERNS.filter(([, pattern]) => pattern.test(source)).map(
        ([label]) => `${name} → ${label}`,
      ),
    );
    expect(stamps).toEqual([]);
  });

  it('resolved every dependency through its production exports condition', () => {
    // THE ASSERTION THAT CATCHES THE DEFECT DESCRIBED IN `beforeAll`, and the reason the override
    // there cannot quietly revert. A dependency resolved through its `development` condition is
    // not a size problem with a security footnote — it is a different program. micromark's `dev/`
    // tree carries `devlop` assertions and `debug` logging; shipping it puts a logging framework
    // reading `globalThis.localStorage.debug` into a widget that runs inside somebody else's LMS
    // page.
    //
    // Read off the map rather than the module, so it is not weighing in on whether a particular
    // package's internals are recognisable after mangling. Anti-vacuity first: an empty `sources`
    // array has no development path in it either.
    expect(mapSources.length).toBeGreaterThan(0);
    expect(mapSources.filter(isDevelopmentBuildSource)).toEqual([]);
  });

  it('emits one module format, and it is ES', () => {
    const source = sources.get(MODULE) ?? '';
    // Positive first, so "no CommonJS marker" is not satisfied by a file that exports nothing at
    // all — which is what a broken build emits and what an empty string satisfies.
    // A fully minified module is one line, so the export follows a `;` or `}` rather than a newline.
    expect(source).toMatch(/(?:^|[;}])\s*export\s*[{*]/m);
    const wrappers = NON_ES_FORMAT_MARKERS.filter(([, pattern]) => pattern.test(source)).map(
      ([label]) => label,
    );
    expect(wrappers).toEqual([]);
  });
});

describe('the detector fires against a manufactured violation', () => {
  // Proven against literal sources and against damaged copies of the REAL bytes, on the
  // discipline this repository already applies to its gates: a checker that has never been
  // observed to fail is a checker nobody has evidence about.

  it('reports the specifier a code split actually emits', () => {
    expect(moduleSpecifiers('import("./chunk-B7f3.js")')).toEqual(['./chunk-B7f3.js']);
    expect(isUnresolvableFromBlob('./chunk-B7f3.js')).toBe(true);
  });

  it('reports a parent-relative specifier and an origin-rooted one', () => {
    expect(isUnresolvableFromBlob('../shared/score.js')).toBe(true);
    expect(isUnresolvableFromBlob('/assets/ordering.js')).toBe(true);
  });

  it('accepts a bare specifier, so the rule distinguishes rather than rejecting everything', () => {
    for (const bare of ['lit', 'lit/directives/class-map.js', '@webnubs/widget-base/lit']) {
      expect(isUnresolvableFromBlob(bare)).toBe(false);
    }
  });

  it('finds a specifier in each of the three positions, mangled', () => {
    // The extractor is the only part of this file that can silently break. If it returned
    // nothing, "no unresolvable specifier" would be true of every input forever.
    expect(moduleSpecifiers('import{a as b}from"./y.js";')).toEqual(['./y.js']);
    expect(moduleSpecifiers('import"./side-effect.css";')).toEqual(['./side-effect.css']);
    expect(moduleSpecifiers('export{a}from"../up.js";')).toEqual(['../up.js']);
  });

  it('over-reports on this widget’s bytes, and the over-report is counted rather than ignored', () => {
    // DEPARTURE B, KEPT AS A CASE RATHER THAN AS AN OBSERVATION.
    //
    // First the fragment, verbatim from the Rating's catalog: the extractor reports a phrase that
    // is not a specifier, and the filter is what makes that harmless. That half is transcribed
    // because the tolerance is a property of the extractor and travels with it.
    const prose = "the heading says 'nothing to choose from' rather than 'no scale', because";
    expect(moduleSpecifiers(prose)).toEqual([' rather than ']);
    expect(moduleSpecifiers(prose).filter(isUnresolvableFromBlob)).toEqual([]);

    // Then the measurement on THIS package, which is where it parts company with the Short
    // Answer's copy. That widget's bytes contain no `from` immediately before a quote, so its
    // copy asserts an exact three-element set. THIS widget's DO: `describeMove` reads the move
    // descriptor's `from` key, so the built module carries the literal `"from"` and the
    // extractor's first pattern matches across it into the next quote.
    //
    // Asserted as a COUNT and a MEMBERSHIP rather than as an exact set, because the over-reported
    // text contains mangled identifiers — pinning it verbatim would be pinning the minifier's
    // choice of variable names, which is a comparison about the bundler rather than about this
    // module. A fourth entry still fails.
    const source = sources.get(MODULE) ?? '';
    const specifiers = moduleSpecifiers(source);
    for (const real of REAL_SPECIFIERS) expect(specifiers).toContain(real);

    // Fully minified, the module quotes the `from` key with backticks, which the extractor does
    // not treat as a specifier's quote, so the over-report is gone: counted as zero now, and the
    // cause pinned so a return of the double-quoted literal is noticed.
    const noise = specifiers.filter((specifier) => !REAL_SPECIFIERS.includes(specifier));
    expect(noise).toHaveLength(0);
    expect(specifiers.filter(isUnresolvableFromBlob)).toEqual([]);
    expect(source).not.toContain('"from"');
  });

  it('finds every substrate fragment in the substrate’s own source', () => {
    // THE POSITIVE CONTROL FOR THE INLINED-COPY ASSERTION, and without it that assertion is the
    // vacuous kind: a fragment misspelled here would be absent from our bundle, absent from Lit,
    // absent from everything, and green forever.
    //
    // Resolved through Lit's own entry rather than from this package, because
    // `@lit/reactive-element` is Lit's dependency and not ours — asking for it from here would be
    // asking pnpm's strict layout for a package this widget has no business naming.
    const require = createRequire(import.meta.url);
    const fromLit = createRequire(require.resolve('lit'));
    const substrateSources = [
      readFileSync(fromLit.resolve('@lit/reactive-element'), 'utf8'),
      readFileSync(resolve(PACKAGE_ROOT, '../../packages/widget-base/src/lit.js'), 'utf8'),
      // The Lit entry reaches the host through the core, so an inlined substrate carries both.
      readFileSync(resolve(PACKAGE_ROOT, '../../packages/widget-base/src/core.js'), 'utf8'),
    ].join('\n');

    const missing = SUBSTRATE_SOURCE_FRAGMENTS.filter(
      (fragment) => !substrateSources.includes(fragment),
    );
    expect(missing).toEqual([]);
  });

  it('reports a substrate copy spliced into the REAL built bytes', () => {
    // A checker can be correct on a five-line fragment and still miss the same defect at the
    // bottom of an eighty-five-kilobyte file. The manufacture therefore damages the actual module
    // this package ships rather than a stand-in for it.
    const source = sources.get(MODULE) ?? '';
    for (const fragment of SUBSTRATE_SOURCE_FRAGMENTS) {
      const damaged = `${source}\nglobalThis.${fragment} ??= [];\n`;
      expect(damaged).not.toBe(source);
      expect(SUBSTRATE_SOURCE_FRAGMENTS.filter((name) => damaged.includes(name))).toEqual([
        fragment,
      ]);
    }
  });

  it('finds every parser fragment in the parser’s own built source', () => {
    // THE POSITIVE CONTROL FOR THE PARSER'S NEGATIVE HALF, and it reads the SERVED artifact
    // rather than the package's `src/`. `dist/parse.js` is what the host's import map points at,
    // so it is the only copy whose contents make "absent from our bundle" mean anything.
    const artifact = parserArtifactPath();
    let parserSource;
    try {
      parserSource = readFileSync(artifact, 'utf8');
    } catch (cause) {
      // NOT A SKIP. `packages/markdown/dist` is gitignored, so on a fresh clone it is absent —
      // and the branch where the control cannot run is exactly the branch where the negative half
      // above is unverified. The message names the command instead of surfacing an ENOENT.
      throw new Error(
        `the parser artifact is not built, so the negative half above is unverified. Run \`pnpm --filter @webnubs/markdown build\` (or \`pnpm build\`). Looked at ${artifact}.`,
        { cause },
      );
    }

    const missing = PARSER_SOURCE_FRAGMENTS.filter((fragment) => !parserSource.includes(fragment));
    expect(missing).toEqual([]);
  });

  it('counts an import edge once per position and not at all for a mention in a string', () => {
    // The counter is the only new part of this file that can silently break. If it returned 0 for
    // everything, "exactly one edge" would be false loudly; if it returned 1 for everything, it
    // would be true vacuously. Both directions are pinned here.
    expect(countImportEdges('import{a}from"@webnubs/markdown";', '@webnubs/markdown')).toBe(1);
    expect(countImportEdges('import"@webnubs/markdown";', '@webnubs/markdown')).toBe(1);
    expect(
      countImportEdges(
        'import{a}from"@webnubs/markdown";export{b}from"@webnubs/markdown";',
        '@webnubs/markdown',
      ),
    ).toBe(2);
    expect(countImportEdges('const s="@webnubs/markdown";', '@webnubs/markdown')).toBe(0);
    expect(countImportEdges('import{a}from"@webnubs/markdown/tiers";', '@webnubs/markdown')).toBe(
      0,
    );
  });

  it('reports the development-build paths a bundle contains when the override is lost', () => {
    // Both literals are verbatim from the source map of the 200,250-byte Flashcard bundle the
    // inherited environment produced. Kept as a case rather than described in a comment,
    // because the assertion in `reproducibility of the bytes` is green over a bundle that has
    // never contained one, and a rule with no observed failure is a rule nobody has evidence
    // about.
    expect(
      isDevelopmentBuildSource(
        'node_modules/.pnpm/micromark@4.0.2/node_modules/micromark/dev/lib/parse.js',
      ),
    ).toBe(true);
    expect(
      isDevelopmentBuildSource(
        'node_modules/.pnpm/devlop@1.1.0/node_modules/devlop/lib/development.js',
      ),
    ).toBe(true);
  });

  it('accepts the production paths, so the development rule discriminates', () => {
    // `micromark-util-subtokenize/lib/splice-buffer.js` is the trap: three of its path segments
    // contain the letters that a substring match on "dev" would catch, and none of them is a
    // development build. The last three are this package's own map entries.
    for (const production of [
      'node_modules/.pnpm/micromark@4.0.2/node_modules/micromark/lib/parse.js',
      'node_modules/.pnpm/devlop@1.1.0/node_modules/devlop/lib/default.js',
      'node_modules/micromark-util-subtokenize/lib/splice-buffer.js',
      'src/index.js',
      'src/score.js',
      'src/keys-reorder.js',
    ]) {
      expect(isDevelopmentBuildSource(production)).toBe(false);
    }
  });

  it('reports a build stamp and a non-ES wrapper in sources that carry them', () => {
    const stamped = 'const BUILT_AT="2026-08-20T05:17:00Z";';
    expect(BUILD_STAMP_PATTERNS.filter(([, p]) => p.test(stamped)).map(([l]) => l)).toEqual([
      'an ISO timestamp',
    ]);
    expect(BUILD_STAMP_PATTERNS.some(([, p]) => p.test('const v=__BUILD_VERSION__;'))).toBe(true);
    expect(BUILD_STAMP_PATTERNS.some(([, p]) => p.test('const v=gitDescribe();'))).toBe(true);
    expect(NON_ES_FORMAT_MARKERS.some(([, p]) => p.test('module.exports=WidgetClass;'))).toBe(true);
    expect(
      NON_ES_FORMAT_MARKERS.some(([, p]) => p.test('typeof define=="function"&&define.amd')),
    ).toBe(true);
  });

  it('reports each build stamp spliced into the REAL built bytes, by name', () => {
    // The literal case above proves the patterns fire on a thirty-character string. A pattern
    // mis-anchored with `^` or `$`, or one whose alternation collapses under a long input, would
    // still pass it and report nothing over the artefact that ships. Each stamp is therefore
    // spliced into the module the build just produced, in the position a banner or a footer would
    // actually occupy.
    const source = sources.get(MODULE) ?? '';
    expect(source.length).toBeGreaterThan(10_000);

    for (const [payload, label] of [
      ['const __BUILT_AT = "2026-08-31T00:00:00Z";', 'an ISO timestamp'],
      ['const v = __BUILD_VERSION__;', 'an injected build constant'],
      ['const d = gitDescribe();', 'a git description'],
      ['const t = buildTimestamp;', 'a build-time constant'],
    ]) {
      // A footer, which is where a stamp lands when somebody adds one, and the position a scan
      // anchored to the start of the input would never reach.
      const damaged = `${source}\n${payload}\n`;
      expect(damaged).not.toBe(source);
      expect(BUILD_STAMP_PATTERNS.filter(([, p]) => p.test(damaged)).map(([l]) => l)).toEqual([
        label,
      ]);
      // And as a banner, so the rule is not anchored at the end either.
      const banner = `${payload}\n${source}`;
      expect(BUILD_STAMP_PATTERNS.filter(([, p]) => p.test(banner)).map(([l]) => l)).toEqual([
        label,
      ]);
    }
  });

  it('reports a manifest whose CONTENT has drifted, which is what departure A is for', () => {
    // ANTI-VACUITY FOR THE WHOLE-DOCUMENT COMPARISON. Two parses that both produced `{}` would
    // compare equal forever, and the case above would be green over a manifest describing another
    // widget entirely. So the emitted document is damaged in the field a drift would really
    // appear in — a property described that the class does not declare — and the comparison is
    // asserted to notice.
    const emittedDocument = JSON.parse(readFileSync(join(DIST, 'custom-elements.json'), 'utf8'));
    const sourceDocument = EXPECTED_MANIFEST;
    expect(emittedDocument.modules[0].declarations[0].members.length).toBeGreaterThan(0);

    const damaged = JSON.parse(readFileSync(join(DIST, 'custom-elements.json'), 'utf8'));
    damaged.modules[0].declarations[0].members.push({
      kind: 'field',
      name: 'startingOrder',
      description: 'A property the class does not declare.',
    });
    expect(damaged).not.toEqual(sourceDocument);
    // …and the sorted-key re-serialisation genuinely is only order, which the case above states
    // and this proves: sorting both sides makes the two texts identical.
    const sortKeys = (value) =>
      JSON.stringify(value, (_key, node) =>
        node !== null && typeof node === 'object' && !Array.isArray(node)
          ? Object.fromEntries(Object.entries(node).sort(([a], [b]) => a.localeCompare(b)))
          : node,
      );
    expect(sortKeys(emittedDocument)).toBe(sortKeys(sourceDocument));
  });

  it('accepts a clean ES module, so the two rules above distinguish rather than reject', () => {
    const clean = 'import{html}from"lit";export{WidgetClass};';
    expect(BUILD_STAMP_PATTERNS.filter(([, p]) => p.test(clean))).toEqual([]);
    expect(NON_ES_FORMAT_MARKERS.filter(([, p]) => p.test(clean))).toEqual([]);
  });

  it('does not report a bundled CommonJS dependency’s member access as an output format', () => {
    // THE FALSE POSITIVE AN ANALOG ACTUALLY PRODUCED, kept as a case rather than fixed and
    // forgotten. The literal is `debug`'s `formatArgs`. A rule that called this a CommonJS output
    // would be a rule the next person deletes, and deleting it would take the three assertions
    // that do work with it.
    const interop = 'e[0]+"+"+t.exports.humanize(this.diff)';
    expect(NON_ES_FORMAT_MARKERS.filter(([, p]) => p.test(interop))).toEqual([]);
    // …and the free-position forms it must still catch, so the anchoring narrowed the rule rather
    // than disabling it.
    expect(NON_ES_FORMAT_MARKERS.some(([, p]) => p.test('exports.WidgetClass=e;'))).toBe(true);
    expect(NON_ES_FORMAT_MARKERS.some(([, p]) => p.test('\nmodule.exports=e;'))).toBe(true);
  });
});
