// The host artefact, asserted against the BUILT BYTES — because the bytes a host serves are
// the only honest subject for any of these claims.
//
// `packages/viewer/vite.config.js` states seven things about its output: nothing bare
// survives, the two runtime dynamic imports survive, no build stamp reaches the file, the
// i18n catalogue is inlined, no origin is written in, and the source map names no absolute
// path. Every one of those is a property of the OUTPUT and not of the configuration. A
// configuration says what a bundler was asked for; a bundler version, a minifier pass, or a
// dependency's `exports` map decides what it got. Reading this file back would prove that the
// request was made, which nobody doubted.
//
// ── A2 IS WHY THIS FILE EXISTS AT ALL, AND IT IS THE ONE THAT CAN ACTUALLY HURT ──
//
// `src/integrity.js:321` fetches widget module bytes, digests them, builds a `Blob` from THE
// SAME buffer, and `import()`s the resulting object URL. `src/blob-probe.js:68` imports a
// probe URL once at boot so a Content-Security-Policy refusal is named precisely instead of
// being inferred from N per-widget errors. Both are `import(/* @vite-ignore */ someValue)` —
// a dynamic import of a COMPUTED value, which is a load-time mechanism rather than a
// module-graph edge.
//
// A build that statically resolved either — or a minifier that collapsed the indirection into
// a literal, or a bundler configuration change that stopped honouring the ignore hint — would
// DISABLE LOAD-TIME INTEGRITY VERIFICATION WHILE EVERY OTHER TEST IN THIS REPOSITORY STAYED
// GREEN. The unit tests exercise the source, where the call is written correctly; the
// conformance suite loads widgets that were verified by a viewer built from source. Nothing
// else in the tree looks at the shipped bytes. That is the worst available failure shape for
// this project specifically: the central security guarantee gone, and no red anywhere.
//
// ── A5 IS NOT A DUPLICATE OF `no-hardcoded-origin.test.js` ──
//
// That file asserts INTEGRITY-010 over `packages/viewer/src`, which is where an origin gets
// WRITTEN. This asserts it over `packages/viewer/dist`, which is where an origin gets SERVED.
// The two differ by everything the build does: a bundled dependency, an inlined asset, a
// `define` substitution, or a `resolve.conditions` change can all put a hostname in the
// output without touching a line of this package's source. The source scan would report
// nothing and be correct about the source.
//
// ── WHY THIS FILE BUILDS RATHER THAN READING WHATEVER IS IN `dist` ──
//
// Transcribed from `widgets/flashcard/test/single-chunk.test.js` and
// `packages/markdown/test/registry-in-built-bytes.test.js` rather than dropped: a copied file
// that keeps the code and discards the argument has removed the only thing standing between
// the next reader and a tidy-up. `dist` is gitignored, so on a fresh clone it does not exist,
// and both alternatives to building fail QUIETLY:
//
//  - SKIPPING WHEN `dist` IS ABSENT would report success on every machine that has not built,
//    which is every fresh clone and every CI job that runs tests before builds. A check that
//    is skipped by default is a check nobody has evidence about, and in the repository it
//    reads exactly like a passing one.
//  - READING A STALE `dist` would assert yesterday's bytes. A collapsed dynamic import
//    committed this morning would pass here until somebody happened to rebuild, and the test
//    would be green for the entire window in which the defect was reachable.
//
// So "the output is absent" can only mean "the build did not produce it", and that splits
// three ways — it threw, it wrote no `dist`, or it emitted no JavaScript. All three are
// distinguished below and each names `pnpm --filter @webnubs/viewer build`, rather than
// surfacing a bare `ENOENT` on a path. The difference decides whether the next person fixes
// the build or deletes the test.
//
// `NODE_ENV` IS OVERRIDDEN RATHER THAN INHERITED, and that is a measured defect in an earlier
// analog rather than a precaution. Vitest sets `NODE_ENV=test`, and Vite reads `NODE_ENV` in
// preference to the build mode when it decides `isProduction` — so a build launched from
// inside a test resolves the `development` half of every dependency's conditional exports and
// asserts about an artefact nobody ever receives. The failure is not a wrong answer, it is a
// right answer about the wrong bytes.
//
// ── ANTI-VACUITY IS NOT OPTIONAL ON A1, A2 AND A5 ──
//
// All three have "found nothing" as their healthy state, which is indistinguishable from a
// scanner that finds nothing in anything — a regular expression broken by a formatting
// change, a read that returned '', a directory walk that returned no files. Any of those
// would report success forever, and the day it broke would look exactly like every day
// before it. So each of the three is also run against a PLANTED FIXTURE containing exactly
// one violation, where it must report exactly that one. The second is what makes the first
// mean anything, and it follows the two-direction discipline of
// `packages/viewer/test/no-hardcoded-origin.test.js` and `packages/studio-editor/test/tokens.test.js`.

import { execFileSync } from 'node:child_process';
import { readFileSync, readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import process from 'node:process';
import { beforeAll, describe, expect, it } from 'vitest';

const HERE = dirname(fileURLToPath(import.meta.url));
const PACKAGE_ROOT = resolve(HERE, '..');
const DIST = join(PACKAGE_ROOT, 'dist');

/** The one module this package emits. Changing `entryFileNames` changes this. */
const MODULE = 'index.js';

/** Named once, and quoted in every failure this file can produce. */
const BUILD_COMMAND = 'pnpm --filter @webnubs/viewer build';

/**
 * Every module specifier a source names, in each of the three positions one can occupy.
 *
 * The shape is taken from `packages/widget-base/test/no-lit-in-main.test.js`, applied to
 * emitted bytes instead of to source. Both quote styles are matched because the bundler
 * decides the quoting, not Prettier, and a file that arrived double-quoted must not become
 * invisible to this scan. Three separate patterns rather than one general enough to cover all
 * three, because a pattern that general also matches strings that are not specifiers.
 *
 * @param {string} source
 * @returns {string[]} sorted, de-duplicated
 */
export function moduleSpecifiers(source) {
  const patterns = [
    // `… from "spec"` — a named, default, or namespace import, and a re-export.
    /\bfrom\s*["']([^"']*)["']/g,
    // `import("spec")` — the dynamic form with a literal target.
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
 * A specifier this artefact resolves for itself. Everything else is somebody else's problem —
 * which, for a file a host fetches from a URL with no import map, means nobody's.
 *
 * `/rooted` is deliberately NOT treated as relative. It resolves against the serving page's
 * origin rather than against the module, so it is exactly the shape that works on the machine
 * that built it and breaks wherever the artefact is actually mirrored.
 */
const isRelative = (specifier) => specifier.startsWith('./') || specifier.startsWith('../');

/**
 * Every non-relative specifier a source names.
 *
 * @param {string} source
 * @returns {string[]}
 */
export function bareSpecifiers(source) {
  return moduleSpecifiers(source).filter((specifier) => !isRelative(specifier));
}

/**
 * Classify every `import(` call site by whether its argument is a string literal.
 *
 * A regular expression cannot decide this from the call site alone, because the two source
 * sites in this package put a `@vite-ignore` block comment between the parenthesis and the
 * argument, and the bundler keeps it there. So the text after the
 * parenthesis is walked, skipping whitespace and block comments, and the first meaningful
 * character decides: a quote or a backtick means the target was baked in at build time,
 * anything else means it is still computed at run time.
 *
 * A parser would be more correct and is not available here without adding a dependency to a
 * package whose whole point is that it has almost none. The over-report direction is safe:
 * a call site misread as computed when it is literal fails A2's second half, which is a red
 * test somebody investigates, not a silent pass.
 *
 * @param {string} source
 * @returns {{computed: number, literal: string[]}}
 */
export function dynamicImportSites(source) {
  let computed = 0;
  /** @type {string[]} */
  const literal = [];

  for (const match of source.matchAll(/\bimport\s*\(/g)) {
    let i = /** @type {number} */ (match.index) + match[0].length;

    // Skip whitespace and block comments until the argument's first character.
    for (;;) {
      while (i < source.length && /\s/.test(source[i])) i += 1;
      if (source.startsWith('/*', i)) {
        const end = source.indexOf('*/', i + 2);
        if (end === -1) break;
        i = end + 2;
        continue;
      }
      break;
    }

    const first = source[i];
    if (first === '"' || first === "'" || first === '`') {
      const closer = first;
      let j = i + 1;
      let text = '';
      while (j < source.length && source[j] !== closer) {
        if (source[j] === '\\') j += 1;
        text += source[j];
        j += 1;
      }
      literal.push(text);
    } else {
      computed += 1;
    }
  }

  return { computed, literal };
}

/**
 * Patterns that mean a build stamp reached the bytes.
 *
 * Transcribed from `widgets/flashcard/test/single-chunk.test.js`: an ISO date, the two
 * conventional injected-constant spellings, and the `git describe` accessor. Deliberately
 * narrow — a loose pattern over 42 kB of mangled output matches by accident, and a check that
 * fires on noise is a check somebody negotiates away.
 *
 * `pnpm gate:determinism` builds twice within one second and diffs, so it catches a stamp
 * that VARIES between the two runs. It would pass a stamp that is stable today and different
 * tomorrow, which is the more common shape. Grepping the bytes catches both.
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
 * Any scheme followed by an authority — the shape of an absolute URL with a host.
 *
 * Byte-identical to `packages/viewer/test/no-hardcoded-origin.test.js`'s pattern, on purpose:
 * this is the same property carried across the build boundary, not a second property that
 * happens to resemble it. If that file's pattern is ever corrected, this one has to be
 * corrected with it, and identical text is the cheapest way to make that obvious.
 */
const SCHEME_WITH_AUTHORITY = /\b[a-z][a-z0-9+.-]*:\/\/[a-z0-9-]/i;

/** A protocol-relative reference: `//host.tld/…`, which a plain `// comment` is not. */
const PROTOCOL_RELATIVE = /(^|[^:a-z0-9])\/\/[a-z0-9-]+(\.[a-z0-9-]+)+(\/|:|$)/im;

/**
 * Report every origin-shaped thing in one text.
 *
 * @param {string} source
 * @returns {Array<{kind: string, evidence: string}>}
 */
export function scanForOrigins(source) {
  const findings = [];
  const absolute = source.match(SCHEME_WITH_AUTHORITY);
  if (absolute) findings.push({ kind: 'absolute-url', evidence: absolute[0] });
  const relative = source.match(PROTOCOL_RELATIVE);
  if (relative) findings.push({ kind: 'protocol-relative', evidence: relative[0].trim() });
  return findings;
}

/** An absolute filesystem path: POSIX-rooted, or a Windows drive letter. */
const ABSOLUTE_PATH = /^(\/|[A-Za-z]:[\\/])/;

/** @type {string[]} */
let emitted = [];
/** @type {string[]} */
let scripts = [];
/** @type {Map<string, string>} */
let sources = new Map();
/** @type {string[]} */
let mapSources = [];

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
    // Rethrown so the message names the command a reader runs next. A bare `Command failed`
    // with a node path in it reads like a broken test rather than a broken build.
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

  if (scripts.length === 0) {
    // NOT A SKIP, DELIBERATELY. A skipped case reads in the repository exactly like a passing
    // one, and this is the branch where there is nothing whatsoever to assert about.
    throw new Error(
      `the build emitted no JavaScript into ${DIST} (found: ${emitted.join(', ') || 'nothing'}). Run \`${BUILD_COMMAND}\`.`,
    );
  }

  sources = new Map(scripts.map((name) => [name, readFileSync(join(DIST, name), 'utf8')]));

  const mapName = `${MODULE}.map`;
  if (emitted.includes(mapName)) {
    const map = JSON.parse(readFileSync(join(DIST, mapName), 'utf8'));
    mapSources = Array.isArray(map.sources) ? map.sources : [];
  }
}, 120_000);

describe('A0 — the build emitted something before anything is concluded about it', () => {
  it('wrote files into dist', () => {
    // The anti-vacuity floor for every assertion below. An empty directory contains no bare
    // specifier, no build stamp and no origin, so all of A1–A6 would pass over a build that
    // never ran.
    expect(emitted.length).toBeGreaterThan(0);
  });

  it('emitted the entry module and its source map under the names the config fixes', () => {
    expect(emitted).toContain(MODULE);
    expect(emitted).toContain(`${MODULE}.map`);
  });

  it('emitted bytes rather than an empty file', () => {
    for (const [name, source] of sources) {
      expect(source.length, `${name} is empty. Run \`${BUILD_COMMAND}\`.`).toBeGreaterThan(0);
    }
  });
});

describe('A1 — no bare specifier survives into the artefact', () => {
  it('names no specifier the artefact does not resolve itself', () => {
    // Every emitted script, not only the entry. An earlier analog read the single chunk and
    // fell back to '' when there was more than one — so on a code split, the exact input the
    // check existed to catch, the scan ran over nothing and passed.
    for (const [name, source] of sources) {
      // `toEqual([])` rather than a length check: a count says something broke, a list says
      // what — and the specifier is what a reader needs to know which `external` entry or
      // which dependency addition put it there.
      expect(bareSpecifiers(source), `${name} names a specifier it cannot resolve`).toEqual([]);
    }
  });

  it('reports the planted specifier, so the empty result above means something', () => {
    // Anti-vacuity, and required rather than optional. Without this, a scanner broken by a
    // formatting change in the bundler's output reports success forever.
    const planted = `import{a as b}from"./local.js";import x from 'lit';export{x};`;
    expect(bareSpecifiers(planted)).toEqual(['lit']);
  });

  it('reports a planted origin-rooted specifier, which is not relative', () => {
    // `/vendor/lit.js` is the shape that works on the machine that built it and breaks
    // wherever the artefact is mirrored, and it is the one a reader is most likely to assume
    // the scan treats as relative.
    expect(bareSpecifiers(`import"/vendor/lit.js";`)).toEqual(['/vendor/lit.js']);
  });
});

describe('A2 — the two runtime dynamic imports survive as imports of a computed value', () => {
  it('keeps at least two dynamic import sites whose argument is not a literal', () => {
    const { computed } = dynamicImportSites(/** @type {string} */ (sources.get(MODULE)));
    // Two, not exactly two: `integrity.js` and `blob-probe.js` are the two today, and a third
    // added later is not a regression. Fewer than two is the failure this file exists for —
    // a statically resolved integrity import disables verification silently.
    expect(
      computed,
      'the load-time integrity path was statically resolved. `src/integrity.js` imports a Blob object URL and `src/blob-probe.js` imports a probe URL; both must remain imports of a computed value in the emitted bytes, or widget module bytes are no longer verified before they are evaluated.',
    ).toBeGreaterThanOrEqual(2);
  });

  it('bakes no bare specifier into a dynamic import', () => {
    const { literal } = dynamicImportSites(/** @type {string} */ (sources.get(MODULE)));
    expect(literal.filter((specifier) => !isRelative(specifier))).toEqual([]);
  });

  it('reports a planted literal dynamic import, so the count above means something', () => {
    // Anti-vacuity, required. The planted source has one computed site and one literal site,
    // so it exercises both halves of the classifier in one string.
    const planted = `await import(/* @vite-ignore */ url);await import('lit');`;
    const { computed, literal } = dynamicImportSites(planted);
    expect({ computed, literal }).toEqual({ computed: 1, literal: ['lit'] });
  });

  it('classifies a comment-prefixed computed site correctly, which is the shape in the bytes', () => {
    // The two real sites carry `/* @vite-ignore */` between the parenthesis and the argument.
    // A classifier that read the first character after `(` would see `/` and call it computed
    // by accident — right answer, wrong reason, and it would go on being right until the hint
    // was removed. This pins the comment skipping itself.
    expect(dynamicImportSites(`import(/* @vite-ignore */'lit')`)).toEqual({
      computed: 0,
      literal: ['lit'],
    });
  });
});

describe('A3 — no build stamp reached the bytes', () => {
  it.each(BUILD_STAMP_PATTERNS)('contains no %s', (_label, pattern) => {
    for (const [name, source] of sources) {
      const found = source.match(pattern);
      expect(found?.[0], `${name} carries a build stamp`).toBeUndefined();
    }
  });
});

describe('A4 — the i18n catalogue is inlined rather than left for the host to serve', () => {
  it('carries every message from the catalogue in the emitted bytes', () => {
    // Read from the file rather than typed into the test. A transcribed string is a second
    // copy that drifts, and the drift makes this pass while the catalogue changes underneath.
    const catalogue = JSON.parse(readFileSync(join(PACKAGE_ROOT, 'src/i18n/en.json'), 'utf8'));
    const keys = Object.keys(catalogue);

    // Anti-vacuity on the fixture rather than on the scanner: an empty catalogue would make
    // the loop below assert nothing at all.
    expect(keys.length).toBeGreaterThan(0);

    const missing = keys.filter((key) => !sources.get(MODULE)?.includes(catalogue[key]));
    expect(missing, 'the catalogue is not fully inlined').toEqual([]);
  });

  it('emits no JSON file a host would have to serve alongside the module', () => {
    // The point of bundling the catalogue is that the host contract is one file. A `.json`
    // in `dist` means the host must also serve `Content-Type: application/json` correctly and
    // sit above the JSON-modules browser floor, for 1,355 bytes.
    expect(emitted.filter((name) => name.endsWith('.json'))).toEqual([]);
  });
});

describe('A5 — no origin is written into the bytes a host serves', () => {
  it('carries no absolute URL and no protocol-relative reference', () => {
    for (const [name, source] of sources) {
      expect(scanForOrigins(source), `${name} carries an origin`).toEqual([]);
    }
  });

  it('reports a planted absolute URL, so the empty result above means something', () => {
    // Anti-vacuity, required.
    expect(scanForOrigins(`const u = "https://cdn.example.com/v1/viewer.js";`)).toEqual([
      { kind: 'absolute-url', evidence: 'https://c' },
    ]);
  });

  it('reports a planted protocol-relative reference', () => {
    // The evidence carries the delimiter that preceded it, because `PROTOCOL_RELATIVE`
    // matches one non-scheme character before the `//` — that leading group is what keeps a
    // plain `// comment` from reading as a host. The expectation states the real output
    // rather than a tidied one: a fixture that agreed with an idealised value would stop
    // pinning what the scanner actually returns, which is the only thing under test here.
    expect(scanForOrigins(`fetch("//cdn.example.com/v1/")`)).toEqual([
      { kind: 'protocol-relative', evidence: '"//cdn.example.com/' },
    ]);
  });
});

describe('A6 — the source map leaks no absolute path', () => {
  it('names every source relatively', () => {
    // Anti-vacuity: a map with no `sources` at all would satisfy the filter below trivially.
    expect(mapSources.length).toBeGreaterThan(0);

    // The determinism gate would catch a path that VARIES between two builds on one machine.
    // It would pass a path that is stable — which is every path on a CI runner with a fixed
    // checkout directory, and which publishes the builder's directory layout to everyone who
    // fetches the map.
    expect(mapSources.filter((source) => ABSOLUTE_PATH.test(source))).toEqual([]);
  });
});
