// The shape of the artifact a host actually serves: ONE ES chunk, one map, one manifest, and
// nothing a blob module cannot resolve.
//
// ── WHAT A SECOND CHUNK WOULD COST, STATED FIRST BECAUSE IT IS THE WHOLE ARGUMENT ──
//
// A widget is served from a PINNED IMMUTABLE URL and hashed into an install manifest. A second
// chunk is therefore three separate costs, and only the first is the obvious one.
//
//   AN EXTRA NETWORK ROUND TRIP, serialised behind the first: the browser cannot know the second
//   chunk exists until it has parsed the first, so the two do not overlap. On a page carrying a
//   container AND its children that cost is paid per widget rather than once.
//
//   A SECOND FILE TO HASH INTO THE MANIFEST, which is the expensive one. "The manifest pins
//   content hashes, not origins" is only true of files the manifest names. A chunk that appeared
//   because a bundler decided to split is a file nobody added to the manifest, fetched from a URL
//   nobody pinned, and verified by nothing.
//
//   AND A SPECIFIER A BLOB MODULE CANNOT RESOLVE. A code-split chunk is referenced by a RELATIVE
//   specifier — `./chunk-abc.js` — which resolves against the importing module's URL. A widget
//   loaded from a `blob:` URL, which is one of the shapes a host may use, has no such base, so the
//   import fails at run time and only in that deployment. An origin-rooted `/chunk.js` is the same
//   defect one deployment later: it happens to work from a blob and breaks the moment the widget is
//   served from a CDN on another origin.
//
// ── THE ONE ASSERTION HERE THAT IS THIS PACKAGE'S OWN: THE PARSER IS ABSENT ──
//
// Every earlier widget in this line asserts the Markdown parser is IMPORTED rather than contained,
// and counts the import edges to exactly one. THAT ASSERTION WOULD BE FALSE HERE AND CARRYING IT
// WOULD BE ASSERTING A DEFECT. UI-SPEC LY-6 keeps the container renderless of prose: it has no
// `markdown` field and no `markdown-inline` field, because a slot label travels into an
// announcement and Markdown in an announcement is a string with syntax read aloud. So the parser is
// on this package's dependency path NOT AT ALL, and what is asserted is the stronger claim — the
// specifier is never named AND no fragment of the parser's own source is present.
//
// THE ABSENCE IS ALSO A BUDGET FACT AND THE TWO ARE THE SAME FACT. `.size-limit.json`'s attribution
// table has FOUR rows where every sibling has nine, and the mdast-to-Lit renderer's row is one of
// the five that are missing. If the parser ever arrives, this file goes red on the same commit the
// budget does, from two different directions.
//
// ── ANTI-VACUITY ──
//
// Almost every assertion here has the form "the scan found nothing", which is the sentence a
// scanner that never finds anything satisfies forever. Each scan is therefore run against a
// manufactured violation — several of them built by damaging the REAL built bytes, because a
// checker can be correct on a five-line fragment and still miss the same defect in the middle of a
// twenty-four-kilobyte file.
//
// THE BUILD IS RUN HERE RATHER THAN ASSUMED, AND `NODE_ENV` IS OVERRIDDEN RATHER THAN INHERITED.
// Vitest sets `NODE_ENV=test`, and Vite reads `NODE_ENV` in preference to the build mode when it
// decides `isProduction` — so a build launched from inside a test resolves the `development` half
// of every dependency's conditional exports. The Flashcard measured that: inherited, its
// build emitted 200,250 bytes against 168,496 overridden, and every one of its assertions still
// held over those bytes. The failure is not a wrong answer, it is a right answer about the wrong
// artefact. The `development`-condition case below asserts the override took, so this cannot
// silently revert.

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
const MODULE = 'webnubs-widget-container.js';

/** Named once, and quoted in every failure this file can produce. */
const BUILD_COMMAND = 'pnpm --filter @webnubs/widget-container build';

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
 * The bundler mangles identifiers, so the source shapes an author wrote are not the shapes in the
 * output — `import x from './y'` becomes `import{a as b}from"./y"` with no spaces to anchor on. All
 * three positions a specifier can occupy are matched separately rather than through one regular
 * expression that tries to cover them, because a single pattern general enough for all three is
 * also general enough to match a string that is not a specifier.
 *
 * IT OVER-REPORTS ON PROSE IN GENERAL, and the tolerance is deliberate: what is asserted about the
 * result is `isUnresolvableFromBlob`, and a false positive can only cause a failure if it happens
 * to start with `./`, `../` or `/`. Tightening the extractor to remove noise is not worth the risk
 * of tightening it into a false NEGATIVE, which is the direction that matters — this scan exists to
 * find things.
 *
 * @param {string} source
 * @returns {string[]}
 */
export function moduleSpecifiers(source) {
  const patterns = [
    /\bfrom\s*["']([^"']*)["']/g,
    /\bimport\s*\(\s*["']([^"']*)["']\s*\)/g,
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
 * rather than by substring, so a mention of the package name inside a string literal cannot inflate
 * the total.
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
 * `devlop` publishes `{"development": "./lib/development.js", "default": "./lib/default.js"}`. Both
 * are matched at a path segment boundary rather than as a substring, because `dev` is three letters
 * that occur inside plenty of legitimate names.
 *
 * ITS REACH ON THIS PACKAGE IS SMALLER THAN ON ANY SIBLING AND THAT IS SAID RATHER THAN LEFT TO BE
 * ASSUMED. This bundle contains no third-party module at all — the only two it imports are
 * external — so there is no conditional-exports resolution here for the override to get wrong. The
 * check is kept because the day a dependency arrives is the day it starts mattering, and a check
 * added then is a check added after the defect. What carries the `NODE_ENV` claim on THIS package
 * is the byte count instead: a development resolution of Lit would be visible as a bundle several
 * times this size, and `.size-limit.json` is the gate that would see it.
 *
 * @param {string} source
 * @returns {boolean}
 */
export function isDevelopmentBuildSource(source) {
  return /(^|\/)dev\//.test(source) || /(^|\/)development\.[cm]?js$/.test(source);
}

/**
 * Fragments present in a bundle that CONTAINS a copy of the substrate, absent from one that imports
 * it.
 *
 * CHOSEN TO SURVIVE MANGLING. A local binding name is rewritten by the bundler, so looking for
 * `class ReactiveElement` proves nothing about an inlined copy. Each of these is a property name or
 * a global name the mangler cannot touch without breaking the program.
 *
 * @type {ReadonlyArray<string>}
 */
export const SUBSTRATE_SOURCE_FRAGMENTS = Object.freeze([
  'reactiveElementVersions',
  'elementProperties',
  'connectHost',
]);

/**
 * Fragments present in a bundle that contains a copy of the Markdown parser.
 *
 * THE SELECTION DISCIPLINE IS THE SUBSTRATE ARRAY'S. Both are micromark internal token types, used
 * as property names across the tokenizer, so the mangler cannot touch them without breaking the
 * program. The rejected candidates and their reasons are recorded in
 * `widgets/flashcard/test/single-chunk.test.js` and are not restated here — the list is the same
 * list, and two copies of the argument would be two places for it to rot.
 *
 * ON THIS PACKAGE THE LIST IS USED FOR THE OPPOSITE PURPOSE. The siblings assert these are absent
 * from a bundle that IMPORTS the parser; this widget does not import it at all, so the same absence
 * is asserted beside a specifier that is never named.
 *
 * @type {ReadonlyArray<string>}
 */
export const PARSER_SOURCE_FRAGMENTS = Object.freeze(['chunkFlow', 'attentionSequence']);

/**
 * The parser artifact the absence is about: the built module a host would serve at a pinned
 * immutable URL.
 *
 * REACHED BY REPO-RELATIVE PATH RATHER THAN BY `require.resolve`, WHICH IS A DEPARTURE FROM EVERY
 * SIBLING'S COPY AND IS THE POINT RATHER THAN A SHORTCUT. Each of them resolves the specifier
 * through its own manifest, and each of them CAN, because each declares `@webnubs/markdown`. THIS
 * PACKAGE DELIBERATELY DOES NOT — that is the very fact under test three cases down. Resolving a
 * bare specifier here would work only because the test run is rooted at the repository and pnpm's
 * hoisted store happens to answer, which is a resolution this package has no right to and which
 * would quietly become the first step towards declaring the dependency "since the test needs it".
 * The path says plainly that this file is reaching OUTSIDE the package for a positive control.
 *
 * @returns {string}
 */
export function parserArtifactPath() {
  return resolve(PACKAGE_ROOT, '../../packages/markdown/dist/parse.js');
}

/**
 * Patterns that mean a build stamp reached the bytes.
 *
 * An ISO date, the two conventional injected-constant spellings, and the `git describe` accessor.
 * Deliberately narrow: a loose pattern over mangled output matches by accident, and a check that
 * fires on noise is a check somebody negotiates away.
 *
 * @type {ReadonlyArray<[string, RegExp]>}
 */
export const BUILD_STAMP_PATTERNS = Object.freeze([
  ['an ISO timestamp', /\d{4}-\d{2}-\d{2}T/],
  ['an injected build constant', /__BUILD_[A-Z_]*|__GIT_[A-Z_]*/],
  ['a git description', /gitDescribe|git\s+describe/],
  ['a build-time constant', /buildTimestamp|BUILD_TIME\b/],
]);

/**
 * Markers of a module format that is not ES.
 *
 * EVERY PATTERN IS ANCHORED TO A NON-MEMBER POSITION, AND THAT IS A CORRECTION OF A REAL FALSE
 * POSITIVE MEASURED IN AN ANALOG. Its first version used `\bexports\.[A-Za-z_$]`, and `\b` matches
 * happily after a dot; it fired on `t.exports.humanize(this.diff)` inside the `debug` package,
 * which arrives CommonJS and is transformed into the ES bundle by the bundler's interop. The
 * distinction the lookbehind draws is the right one: a CommonJS OUTPUT assigns to a free `exports`
 * or `module.exports`; a bundled CommonJS DEPENDENCY only ever touches them through an object it
 * holds.
 *
 * @type {ReadonlyArray<[string, RegExp]>}
 */
export const NON_ES_FORMAT_MARKERS = Object.freeze([
  ['a CommonJS export', /(?<![.\w$])module\.exports\b|(?<![.\w$])exports\.[A-Za-z_$]/],
  ['an AMD wrapper', /(?<![.\w$])define\.amd\b|\btypeof\s+define\b/],
  ['a UMD format probe', /\btypeof\s+exports\b|\btypeof\s+module\b/],
]);

/** The two specifiers this module genuinely imports, and the whole of its import surface. */
const REAL_SPECIFIERS = Object.freeze([
  '@webnubs/widget-base',
  '@webnubs/widget-base/lit',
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
 * The `//#region` comments in the output say something close to the same thing and are NOT used,
 * for two reasons. They are a formatting artefact a minifier setting would remove without anybody
 * deciding to; and on this bundle they are WRONG — `.size-limit.json` records the measurement, and
 * both of the two regions Rolldown emitted contain a module other than the one they name.
 *
 * @type {string[]}
 */
let mapSources = [];
/**
 * Every emitted script's source, keyed by file name.
 *
 * ALL OF THEM, NOT ONLY THE ENTRY, and that is a correction of a real defect measured in the
 * analogs. An early version read the single chunk and fell back to the empty string when there was
 * more than one — so on the exact input this test exists to catch, a code split, the specifier scan
 * ran over `''`, found nothing unresolvable, and PASSED.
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
      env: { ...process.env, NODE_ENV: 'production' },
    });
  } catch (cause) {
    // Rethrown rather than allowed through, so the message names the command a reader runs next. A
    // bare `Command failed` with a node path in it reads like a broken test rather than a broken
    // build, and the difference decides whether the next person fixes the build or deletes the file.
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
    expect(scripts).toEqual([MODULE]);
  });

  it('emits exactly one source map, and it belongs to that chunk', () => {
    expect(maps).toEqual([`${MODULE}.map`]);
  });

  it('emits the custom-elements manifest beside them and nothing unexpected', () => {
    // THREE FILES AND EXACTLY THREE. The manifest is a build OUTPUT rather than a file published
    // beside one, so it is hashed into the same install manifest as the module and cannot be
    // swapped independently of it. A fourth file here is something the build started emitting that
    // nobody added to a manifest.
    expect(emitted).toEqual(['custom-elements.json', MODULE, `${MODULE}.map`]);
  });

  it('emits a manifest whose CONTENT equals the source one, though its bytes do not', () => {
    // `stableJson` sorts keys at every depth before emitting, because object key order is insertion
    // order and a generator that walks a directory can emit one artefact in two orders on two
    // machines. So the two files are NOT byte-identical by design, and comparing text would fail on
    // a correct build. What must hold is that they describe the same element.
    const emittedManifest = JSON.parse(readFileSync(join(DIST, 'custom-elements.json'), 'utf8'));
    expect(emittedManifest).toEqual(EXPECTED_MANIFEST);
  });

  it('carries the ZERO-event declaration into the EMITTED manifest', () => {
    // The copy a registry publishes is the emitted one, so the both-directions event assertion in
    // `export-contract.test.js` is repeated here against `dist` rather than against the source
    // manifest. The Rating's earlier defect was a manifest describing a different module than
    // the one it shipped beside; this is the assertion that would have named it.
    const emittedManifest = JSON.parse(readFileSync(join(DIST, 'custom-elements.json'), 'utf8'));
    const declaration = emittedManifest.modules[0].declarations[0];
    expect(declaration.events).toEqual([]);
    expect(sources.get(MODULE)).not.toContain('dispatchEvent');
  });

  it('names no specifier a blob module cannot resolve, in any emitted script', () => {
    const unresolvable = [...sources].flatMap(([name, source]) =>
      moduleSpecifiers(source)
        .filter(isUnresolvableFromBlob)
        .map((specifier) => `${name} → ${specifier}`),
    );
    expect(unresolvable).toEqual([]);
  });

  it('names the substrate as a bare specifier, so it was externalised rather than bundled', () => {
    const source = sources.get(MODULE) ?? '';
    expect(moduleSpecifiers(source)).toEqual([...REAL_SPECIFIERS]);
    for (const specifier of REAL_SPECIFIERS) {
      expect(countImportEdges(source, specifier), specifier).toBe(1);
    }
  });

  it('carries no copy of the substrate’s own source', () => {
    const source = sources.get(MODULE) ?? '';
    const inlined = SUBSTRATE_SOURCE_FRAGMENTS.filter((fragment) => source.includes(fragment));
    expect(inlined).toEqual([]);
  });
});

describe('the Markdown parser is absent, which is UI-SPEC LY-6 in the bytes', () => {
  it('names the parser nowhere at all — not as a specifier, and not once', () => {
    // THE INVERSION OF THE SIBLINGS' CASE. Each of them counts the parser's import edges to exactly
    // one; this widget must have zero, because it renders no prose of its own.
    const source = sources.get(MODULE) ?? '';
    expect(countImportEdges(source, '@webnubs/markdown')).toBe(0);
    expect(moduleSpecifiers(source)).not.toContain('@webnubs/markdown');
    expect(moduleSpecifiers(source)).not.toContain('@webnubs/markdown-dom');
  });

  it('carries no fragment of the parser’s own source either', () => {
    // Absence of the SPECIFIER and absence of the BYTES are two claims. A bundler told to inline
    // the parser would satisfy the first and violate the second, which is the shape "we removed the
    // dependency" takes when somebody vendored it instead.
    const source = sources.get(MODULE) ?? '';
    const inlined = PARSER_SOURCE_FRAGMENTS.filter((fragment) => source.includes(fragment));
    expect(inlined).toEqual([]);
  });

  it('reads no parser file into the build at all, per the source map', () => {
    // The third direction, and the one the two above cannot cover: a module the bundler READ and
    // then tree-shook to nothing would leave no specifier and no fragment, and would still mean the
    // dependency is on this package's path. The map lists every file the bundler read.
    expect(mapSources.length).toBeGreaterThan(0);
    expect(mapSources.filter((source) => /markdown/.test(source))).toEqual([]);
    expect(mapSources.filter((source) => /micromark|mdast/.test(source))).toEqual([]);
  });

  it('declares neither markdown package, nor the DOM renderer, in the manifest', () => {
    // The manifest half of the same claim. A dependency declared and unused today is a dependency
    // imported tomorrow by whoever notices it is already there.
    const packageManifest = JSON.parse(readFileSync(join(PACKAGE_ROOT, 'package.json'), 'utf8'));
    const all = {
      ...packageManifest.dependencies,
      ...packageManifest.devDependencies,
      ...packageManifest.peerDependencies,
    };
    expect(all['@webnubs/markdown']).toBeUndefined();
    expect(all['@webnubs/markdown-dom']).toBeUndefined();
  });
});

describe('reproducibility of the bytes', () => {
  it('carries no build stamp in any emitted script', () => {
    const stamped = [...sources].flatMap(([name, source]) =>
      BUILD_STAMP_PATTERNS.filter(([, pattern]) => pattern.test(source)).map(
        ([label]) => `${name} → ${label}`,
      ),
    );
    expect(stamped).toEqual([]);
  });

  it('resolved every module it read through a production path', () => {
    // The `NODE_ENV` override's own assertion. On this package it is a weaker claim than on any
    // sibling — see `isDevelopmentBuildSource`'s docstring — because every file the bundler read is
    // this package's own. That is asserted directly rather than left implied, so the day a
    // dependency arrives the change is visible here.
    expect(mapSources.length).toBeGreaterThan(0);
    expect(mapSources.filter(isDevelopmentBuildSource)).toEqual([]);
    expect(mapSources.filter((source) => !source.startsWith('webnubs-widget-container/'))).toEqual(
      [],
    );
  });

  it('carries no absolute build path in the published map', () => {
    // An absolute path inside a source map is the single most common cause of a failing determinism
    // gate, and it is invisible: the module is byte-identical on two machines while the map beside
    // it names two different home directories. Both are published, so both are hashed.
    expect(mapSources.filter((source) => /^(\/|[A-Za-z]:[\\/]|file:)/.test(source))).toEqual([]);
  });

  it('emits one module format, and it is ES', () => {
    const wrong = [...sources].flatMap(([name, source]) =>
      NON_ES_FORMAT_MARKERS.filter(([, pattern]) => pattern.test(source)).map(
        ([label]) => `${name} → ${label}`,
      ),
    );
    expect(wrong).toEqual([]);
    // …and the complement, so "no CommonJS marker" is not satisfied by a file with no exports at
    // all: the module genuinely ends in an ES export statement.
    expect(sources.get(MODULE)).toMatch(/export\s*\{[^}]*WidgetClass[^}]*\}/);
  });
});

describe('the detectors fire against a manufactured violation', () => {
  const source = () => sources.get(MODULE) ?? '';

  it('reports the specifier a code split actually emits', () => {
    expect(moduleSpecifiers('import("./chunk-DkR2.js")')).toEqual(['./chunk-DkR2.js']);
    expect(isUnresolvableFromBlob('./chunk-DkR2.js')).toBe(true);
  });

  it('reports a parent-relative specifier and an origin-rooted one', () => {
    expect(isUnresolvableFromBlob('../shared/util.js')).toBe(true);
    expect(isUnresolvableFromBlob('/assets/chunk.js')).toBe(true);
  });

  it('accepts a bare specifier, so the rule distinguishes rather than rejecting everything', () => {
    expect(isUnresolvableFromBlob('lit')).toBe(false);
    expect(isUnresolvableFromBlob('@webnubs/widget-base/lit')).toBe(false);
  });

  it('finds a specifier in each of the three positions, mangled', () => {
    expect(moduleSpecifiers('import{a as b}from"./x.js";')).toEqual(['./x.js']);
    expect(moduleSpecifiers('await import("./y.js");')).toEqual(['./y.js']);
    expect(moduleSpecifiers('import"./z.js";')).toEqual(['./z.js']);
  });

  it('reports a relative specifier spliced into the REAL built bytes', () => {
    const damaged = `${source()}\nconst rest = await import("./chunk-DkR2.js");\n`;
    expect(damaged).not.toBe(source());
    expect(moduleSpecifiers(damaged).filter(isUnresolvableFromBlob)).toEqual(['./chunk-DkR2.js']);
  });

  it('counts an import edge once per position and not at all for a mention in a string', () => {
    expect(countImportEdges('import{html}from"lit";', 'lit')).toBe(1);
    expect(countImportEdges('const note = "lit is external";', 'lit')).toBe(0);
    expect(countImportEdges('import{a}from"lit";import{b}from"lit";', 'lit')).toBe(2);
  });

  it('finds every substrate fragment in the substrate’s own source', () => {
    // THE POSITIVE CONTROL FOR THE INLINED-COPY ASSERTION, and without it that assertion is the
    // vacuous kind: a fragment misspelled here would be absent from our bundle, absent from Lit,
    // absent from everything, and green forever.
    //
    // Resolved through Lit's own entry rather than from this package, because
    // `@lit/reactive-element` is Lit's dependency and not ours.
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
    for (const fragment of SUBSTRATE_SOURCE_FRAGMENTS) {
      const damaged = `${source()}\nglobalThis.${fragment} ??= [];\n`;
      expect(damaged).not.toBe(source());
      expect(SUBSTRATE_SOURCE_FRAGMENTS.filter((name) => damaged.includes(name))).toEqual([
        fragment,
      ]);
    }
  });

  it('finds every parser fragment in the parser’s own built source', () => {
    // THE POSITIVE CONTROL FOR THE LY-6 ABSENCE, and it is the case that makes that absence mean
    // something. "The parser's fragments are absent from this bundle" is trivially true of a
    // fragment list that is absent from the parser too, which is what a typo produces — and this
    // widget, unlike its five siblings, has no other assertion about the parser to fall back on.
    // Read from the SERVED artifact rather than from `src/`, because `dist/parse.js` is what a
    // host's import map would point at.
    const parser = readFileSync(parserArtifactPath(), 'utf8');
    const missing = PARSER_SOURCE_FRAGMENTS.filter((fragment) => !parser.includes(fragment));
    expect(missing).toEqual([]);
  });

  it('reports a parser copy spliced into the REAL built bytes', () => {
    for (const fragment of PARSER_SOURCE_FRAGMENTS) {
      const damaged = `${source()}\nconst t = { ${fragment}: 1 };\n`;
      expect(damaged).not.toBe(source());
      expect(PARSER_SOURCE_FRAGMENTS.filter((name) => damaged.includes(name))).toEqual([fragment]);
    }
  });

  it('reports a parser IMPORT added to the REAL built bytes', () => {
    const damaged = `import{parseBlock as p}from"@webnubs/markdown";\n${source()}`;
    expect(damaged).not.toBe(source());
    expect(countImportEdges(damaged, '@webnubs/markdown')).toBe(1);
  });

  it('reports the development-build paths a bundle contains when the override is lost', () => {
    expect(isDevelopmentBuildSource('micromark/dev/lib/initialize/document.js')).toBe(true);
    expect(isDevelopmentBuildSource('devlop/lib/development.js')).toBe(true);
  });

  it('accepts the production paths, so the development rule discriminates', () => {
    expect(isDevelopmentBuildSource('micromark/lib/initialize/document.js')).toBe(false);
    expect(isDevelopmentBuildSource('devlop/lib/default.js')).toBe(false);
    // `dev` as a substring of a longer segment is not the development directory.
    expect(isDevelopmentBuildSource('webnubs-widget-container/src/device.js')).toBe(false);
  });

  it('reports a build stamp and a non-ES wrapper in sources that carry them', () => {
    const stamped = 'const BUILT_AT = "2026-09-01T00:00:00Z";';
    expect(BUILD_STAMP_PATTERNS.filter(([, p]) => p.test(stamped)).map(([l]) => l)).toEqual([
      'an ISO timestamp',
    ]);
    const commonjs = 'module.exports = WidgetClass;';
    expect(NON_ES_FORMAT_MARKERS.filter(([, p]) => p.test(commonjs)).map(([l]) => l)).toEqual([
      'a CommonJS export',
    ]);
  });

  it('reports each build stamp spliced into the REAL built bytes, by name', () => {
    for (const [label, payload] of [
      ['an ISO timestamp', 'const at = "2026-09-01T12:00:00Z";'],
      ['an injected build constant', 'const v = __BUILD_HASH__;'],
      ['a git description', 'const v = gitDescribe();'],
      ['a build-time constant', 'const v = buildTimestamp;'],
    ]) {
      const damaged = `${source()}\n${payload}\n`;
      expect(damaged).not.toBe(source());
      expect(
        BUILD_STAMP_PATTERNS.filter(([, pattern]) => pattern.test(damaged)).map(([name]) => name),
      ).toEqual([label]);
    }
  });

  it('does not report a bundled CommonJS dependency’s member access as an output format', () => {
    // THE FALSE POSITIVE THE LOOKBEHIND EXISTS FOR, pinned as a case. A CommonJS OUTPUT assigns to
    // a free `exports`; a bundled CommonJS DEPENDENCY only ever touches one through an object it
    // holds, and the two are one character apart.
    expect(NON_ES_FORMAT_MARKERS.filter(([, p]) => p.test('t.exports.humanize(d);'))).toEqual([]);
    expect(NON_ES_FORMAT_MARKERS.filter(([, p]) => p.test('e.module.exports = x;'))).toEqual([]);
  });

  it('accepts a clean ES module, so the two rules above distinguish rather than reject', () => {
    const clean = 'import{html}from"lit";export{WidgetClass};';
    expect(BUILD_STAMP_PATTERNS.filter(([, p]) => p.test(clean))).toEqual([]);
    expect(NON_ES_FORMAT_MARKERS.filter(([, p]) => p.test(clean))).toEqual([]);
  });

  it('reports a manifest whose CONTENT has drifted', () => {
    // The content comparison is a deep equality between two parses. If either parse silently
    // returned an empty object they would compare nothing and agree, so the comparison is exercised
    // here on a copy with one known change.
    const emittedManifest = JSON.parse(readFileSync(join(DIST, 'custom-elements.json'), 'utf8'));
    const drifted = JSON.parse(JSON.stringify(emittedManifest));
    drifted.modules[0].declarations[0].events.push({ name: 'webnubs-step-changed' });
    expect(drifted).not.toEqual(EXPECTED_MANIFEST);
    expect(emittedManifest).toEqual(EXPECTED_MANIFEST);
  });
});
